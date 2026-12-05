import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { applyStress, hasKnownStress, keyOf, stressPositions, vowelCount } from './normalize.js';
import type { DictFile, Lemma } from './types.js';

export interface FormHit {
  lemma: number;
  /** "lemma" for the dictionary form, otherwise the source tag (sg_gen, past_f...). */
  tag: string;
  form: string;
}

export class Dictionary {
  readonly lemmas: Lemma[];
  readonly source: string;
  /** Frequency rank within the entry's part of speech (the source lists words most common first). */
  readonly rank: number[];
  private readonly index = new Map<string, FormHit[]>();

  constructor(file: DictFile) {
    this.lemmas = file.lemmas;
    this.source = file.source;
    const seen: Record<string, number> = {};
    this.rank = file.lemmas.map((l) => (seen[l.pos] = (seen[l.pos] ?? 0) + 1));
    file.lemmas.forEach((lemma, id) => {
      for (const w of lemma.w) this.add(w, { lemma: id, tag: 'lemma', form: w });
      for (const [tag, forms] of Object.entries(lemma.f)) for (const form of forms) this.add(form, { lemma: id, tag, form });
    });
  }

  static load(path = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'dictionary.json.gz')): Dictionary {
    return new Dictionary(JSON.parse(gunzipSync(readFileSync(path)).toString('utf8')));
  }

  private add(form: string, hit: FormHit): void {
    const k = keyOf(form);
    const list = this.index.get(k);
    if (list) list.push(hit); else this.index.set(k, [hit]);
  }

  /** Every dictionary form that spells `word` (stress and ё ignored). */
  find(word: string): FormHit[] {
    return this.index.get(keyOf(word)) ?? [];
  }

  get formCount(): number {
    return this.index.size;
  }
}

export type StressStatus = 'stressed' | 'single-syllable' | 'ambiguous' | 'unknown';

export interface StressOption {
  stressed: string;
  /** Best frequency rank among the entries behind this option (1 = most common). */
  rank: number;
  /** Which dictionary entries give this stress, e.g. "замок (noun, sg_nom): lock". */
  sources: string[];
}

export interface WordStress {
  word: string;
  status: StressStatus;
  /** The word with stress, when there is exactly one answer. */
  result: string;
  options: StressOption[];
}

const describe = (d: Dictionary, lemmaId: number, tags: string[]) => {
  const l = d.lemmas[lemmaId]!;
  const gloss = l.en.split(/[,;]/)[0]?.trim();
  return `${l.w[0]} (${l.pos}${tags.length ? `: ${tags.join(', ')}` : ''})${gloss ? `: ${gloss}` : ''}`;
};

/**
 * Stress one word. Homographs with different stress (за́мок / замо́к, ру́ки / руки́)
 * are reported as ambiguous with every option; the word is never guessed.
 */
export function stressWord(d: Dictionary, word: string): WordStress {
  if (vowelCount(word) <= 1) {
    return { word, status: 'single-syllable', result: applyStress(word, word), options: [] };
  }
  const byPattern = new Map<string, { opt: StressOption; tags: Map<number, string[]> }>();
  for (const h of d.find(word)) {
    if (!hasKnownStress(h.form)) continue;
    const pattern = stressPositions(h.form).join(',') + '|' + /[ёЁ]/.test(h.form);
    const entry = byPattern.get(pattern)
      ?? { opt: { stressed: applyStress(word, h.form), rank: Infinity, sources: [] }, tags: new Map() };
    const tags = entry.tags.get(h.lemma) ?? [];
    if (h.tag !== 'lemma' && !tags.includes(h.tag)) tags.push(h.tag);
    entry.tags.set(h.lemma, tags);
    entry.opt.rank = Math.min(entry.opt.rank, d.rank[h.lemma]!);
    byPattern.set(pattern, entry);
  }
  // One source line per dictionary entry: "за́мок (noun: sg_nom, sg_acc): castle".
  for (const { opt, tags } of byPattern.values()) {
    opt.sources = [...tags.entries()].map(([id, t]) => describe(d, id, t));
  }
  // Most common meaning first. Ordering only: an ambiguous word is never auto-resolved.
  const options = [...byPattern.values()].map((e) => e.opt).sort((a, b) => a.rank - b.rank);
  if (options.length === 0) return { word, status: 'unknown', result: word, options };
  if (options.length > 1) return { word, status: 'ambiguous', result: word, options };
  return { word, status: 'stressed', result: options[0]!.stressed, options };
}

export interface TextStress {
  text: string;
  ambiguous: WordStress[];
  unknown: string[];
  counts: Record<StressStatus, number>;
}

const WORD = /[А-Яа-яЁё́]+(?:-[А-Яа-яЁё́]+)*/g;

/** Stress every word of a text. Ambiguous and unknown words are left as written and listed. */
export function stressText(d: Dictionary, text: string): TextStress {
  const ambiguous: WordStress[] = [];
  const unknown: string[] = [];
  const counts: Record<StressStatus, number> = { stressed: 0, 'single-syllable': 0, ambiguous: 0, unknown: 0 };
  const out = text.replace(WORD, (w) => {
    let r = stressWord(d, w);
    // Hyphenated words missing from the dictionary: stress each part on its own.
    if (r.status === 'unknown' && w.includes('-')) {
      const parts = w.split('-').map((p) => stressWord(d, p));
      if (parts.every((p) => p.status === 'stressed' || p.status === 'single-syllable')) {
        r = { word: w, status: 'stressed', result: parts.map((p) => p.result).join('-'), options: [] };
      }
    }
    counts[r.status]++;
    if (r.status === 'ambiguous' && !ambiguous.some((a) => keyOf(a.word) === keyOf(w))) ambiguous.push(r);
    if (r.status === 'unknown' && !unknown.includes(w)) unknown.push(w);
    return r.result;
  });
  return { text: out, ambiguous, unknown, counts };
}

export interface WordInfo {
  query: string;
  matches: {
    lemma: string;
    pos: string;
    translation: string;
    info: Record<string, string>;
    /** How the query relates to this entry: "dictionary form" or the tags it matches. */
    queryIs: string[];
    forms: Record<string, string[]>;
  }[];
}

/** Dictionary entries for a word in any form: "людьми" finds человек (pl_inst). */
export function wordInfo(d: Dictionary, word: string): WordInfo {
  const byLemma = new Map<number, string[]>();
  for (const h of d.find(word)) {
    const tags = byLemma.get(h.lemma) ?? [];
    const label = h.tag === 'lemma' ? 'dictionary form' : h.tag;
    if (!tags.includes(label)) tags.push(label);
    byLemma.set(h.lemma, tags);
  }
  return {
    query: word,
    matches: [...byLemma.entries()].map(([id, tags]) => {
      const l = d.lemmas[id]!;
      return { lemma: l.w.join(' / '), pos: l.pos, translation: l.en, info: l.i ?? {}, queryIs: tags, forms: l.f };
    }),
  };
}
