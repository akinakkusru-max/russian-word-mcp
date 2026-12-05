export type Pos = 'noun' | 'verb' | 'adjective' | 'other';

/** One dictionary entry. Strings carry stress as U+0301. */
export interface Lemma {
  /** Dictionary form(s). */
  w: string[];
  pos: Pos;
  /** English translations, as in the source. */
  en: string;
  /** gender, aspect, aspect partner, animate, indeclinable. */
  i?: Record<string, string>;
  /** Inflected forms by tag (e.g. sg_gen, past_f, decl_m_nom). */
  f: Record<string, string[]>;
}

export interface DictFile {
  version: 1;
  source: string;
  lemmas: Lemma[];
}
