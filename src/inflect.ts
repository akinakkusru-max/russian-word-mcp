import type { Dictionary } from './dictionary.js';
import type { Lemma } from './types.js';

const CASES = ['nom', 'gen', 'dat', 'acc', 'inst', 'prep'] as const;
const CASE_NAMES: Record<string, string> = {
  nom: 'nominative', gen: 'genitive', dat: 'dative', acc: 'accusative', inst: 'instrumental', prep: 'prepositional',
};
const PERSONS: [string, string][] = [
  ['я', 'sg1'], ['ты', 'sg2'], ['он / она / оно', 'sg3'], ['мы', 'pl1'], ['вы', 'pl2'], ['они', 'pl3'],
];
const GENDERS: Record<string, string> = { m: 'masculine', f: 'feminine', n: 'neuter', both: 'common gender', pl: 'plural only' };
const list = (v: string) => v.split(/[;,]/).map((x) => x.trim()).filter(Boolean).join(', ');

/** Every form tag the dictionary uses, for the tool's input schema. */
export const FORM_TAGS = [
  ...CASES.flatMap((c) => [`sg_${c}`, `pl_${c}`]),
  ...PERSONS.map(([, p]) => `presfut_${p}`),
  'past_m', 'past_f', 'past_n', 'past_pl', 'imperative_sg', 'imperative_pl',
  ...['m', 'f', 'n', 'pl'].flatMap((g) => CASES.map((c) => `decl_${g}_${c}`)),
  'short_m', 'short_f', 'short_n', 'short_pl', 'comparative', 'superlative',
] as const;

/** Entries for a word in any form, most common first. */
function entries(d: Dictionary, word: string): number[] {
  const ids = [...new Set(d.find(word).map((h) => h.lemma))];
  return ids.sort((a, b) => d.rank[a]! - d.rank[b]!);
}

export interface InflectResult {
  lemma: string;
  pos: string;
  form: string;
  forms: string[];
}

/** One form of a word given in any form: ("книгами", "pl_gen") → кни́г. */
export function inflect(d: Dictionary, word: string, form: string): InflectResult[] {
  return entries(d, word)
    .map((id) => d.lemmas[id]!)
    .filter((l) => l.f[form]?.length)
    .map((l) => ({ lemma: l.w[0]!, pos: l.pos, form, forms: l.f[form]! }));
}

const cell = (l: Lemma, tag: string) => l.f[tag]?.join(', ') || '—';
const row = (cells: string[]) => `| ${cells.join(' | ')} |`;

function nounTable(l: Lemma): string[] {
  const info = [l.i?.gender && GENDERS[l.i.gender], l.i?.animate === 'yes' && 'animate', l.i?.indeclinable === 'yes' && 'indeclinable', l.i?.partner && `pair: ${list(l.i.partner)}`]
    .filter(Boolean).join(', ');
  return [
    `**${l.w[0]}** (noun${info ? `, ${info}` : ''}): ${l.en}`,
    '',
    row(['Case', 'Singular', 'Plural']),
    row(['---', '---', '---']),
    ...CASES.map((c) => row([CASE_NAMES[c]!, cell(l, `sg_${c}`), cell(l, `pl_${c}`)])),
  ];
}

function verbTable(l: Lemma): string[] {
  const perfective = l.i?.aspect === 'perfective';
  const partner = l.i?.partner ? `; aspect partner: ${list(l.i.partner)}` : '';
  return [
    `**${l.w[0]}** (verb${l.i?.aspect ? `, ${l.i.aspect}` : ''}${partner}): ${l.en}`,
    '',
    row(['Person', perfective ? 'Future' : l.i?.aspect === 'both' ? 'Present / Future' : 'Present']),
    row(['---', '---']),
    ...PERSONS.map(([who, p]) => row([who, cell(l, `presfut_${p}`)])),
    '',
    `Past: ${['m', 'f', 'n', 'pl'].map((g) => `${g} ${cell(l, `past_${g}`)}`).join(', ')}`,
    `Imperative: ${cell(l, 'imperative_sg')}, ${cell(l, 'imperative_pl')}`,
    ...(l.i?.aspect === 'imperfective' ? ['Future: буду / будешь … + infinitive'] : []),
  ];
}

function adjectiveTable(l: Lemma): string[] {
  const variants = (tag: string) => l.f[tag]?.join(' / ');
  const short = ['short_m', 'short_f', 'short_n', 'short_pl'].map(variants).filter(Boolean);
  const extra = [
    short.length ? `Short forms: ${short.join(', ')}` : '',
    variants('comparative') ? `Comparative: ${variants('comparative')}` : '',
    variants('superlative') ? `Superlative: ${variants('superlative')}` : '',
  ].filter(Boolean);
  return [
    `**${l.w[0]}** (adjective): ${l.en}`,
    '',
    row(['Case', 'Masculine', 'Feminine', 'Neuter', 'Plural']),
    row(['---', '---', '---', '---', '---']),
    ...CASES.map((c) => row([CASE_NAMES[c]!, ...['m', 'f', 'n', 'pl'].map((g) => cell(l, `decl_${g}_${c}`))])),
    ...(extra.length ? ['', ...extra] : []),
  ];
}

function table(l: Lemma): string[] {
  if (Object.keys(l.f).length === 0) return [`**${l.w[0]}** (${l.pos}): ${l.en}`, '', 'This word does not inflect.'];
  if (l.pos === 'noun') return nounTable(l);
  if (l.pos === 'verb') return verbTable(l);
  if (l.pos === 'adjective') return adjectiveTable(l);
  return [`**${l.w[0]}** (${l.pos}): ${l.en}`, '', ...Object.entries(l.f).map(([t, f]) => `${t}: ${f.join(', ')}`)];
}

/** Readable inflection tables (Markdown) for a word in any form; null when unknown. */
export function inflectionTable(d: Dictionary, word: string, limit = 3): string | null {
  const ids = entries(d, word);
  if (ids.length === 0) return null;
  const parts = ids.slice(0, limit).map((id) => table(d.lemmas[id]!).join('\n'));
  if (ids.length > limit) parts.push(`(${ids.length - limit} more entries share this spelling)`);
  return parts.join('\n\n');
}
