/** Combining acute accent: the stress mark used in Russian learning materials. */
export const STRESS = '́';
const GRAVE = '̀';
const VOWELS = 'аеёиоуыэюяАЕЁИОУЫЭЮЯ';

/**
 * Remove stress marks without breaking letters. NFD splits й and ё into base +
 * combining mark, so we drop only the accents and recompose with NFC; otherwise
 * й would turn into и and lookups would silently fail.
 */
export function stripStress(s: string): string {
  return s.normalize('NFD').replace(/[̀́]/g, '').normalize('NFC');
}

/** Lookup key: no stress, lower case, ё folded to е (most texts write е for ё). */
export function keyOf(s: string): string {
  return stripStress(s).toLowerCase().replace(/ё/g, 'е');
}

export function vowelCount(word: string): number {
  return [...stripStress(word)].filter((c) => VOWELS.includes(c)).length;
}

/** Index (in characters of the unstressed word) of each stressed vowel. */
export function stressPositions(accented: string): number[] {
  const out: number[] = [];
  const chars = [...accented.normalize('NFC')];
  let plain = 0;
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!;
    if (c === STRESS) { out.push(plain - 1); continue; }
    if (c === 'ё' || c === 'Ё') out.push(plain);
    plain++;
  }
  return [...new Set(out)].sort((a, b) => a - b);
}

/**
 * A word's stress is known if it carries a mark or ё, or has one vowel per part
 * (a one-syllable word needs no mark).
 */
export function hasKnownStress(accented: string): boolean {
  if (accented.includes(STRESS) || /[ёЁ]/.test(accented)) return true;
  return accented.split(/[- ]/).every((part) => vowelCount(part) <= 1);
}

/** Convert one OpenRussian notation ("сказа'ть") to Unicode ("сказа́ть"). */
export function fromApostrophe(raw: string): string {
  return raw
    .replace(/`/g, '') // secondary stress: dropped
    .replace(/ѐ/g, 'е').replace(/ѝ/g, 'и').replace(new RegExp(GRAVE, 'g'), '')
    .replace(/á/g, 'а' + STRESS) // stray Latin á in a few verb cells
    .replace(/'/g, STRESS)
    .normalize('NFC');
}

const VALID = /^[а-яё́]+(?:[- ][а-яё́]+)*$/i;
/** A stress mark that does not follow a vowel: the source put it on the wrong letter. */
const MISPLACED = new RegExp(`(^|[^${VOWELS}])${STRESS}`);
/** Latin letters that look the same as Cyrillic ones; the source mixes them in by mistake. */
const LOOKALIKE: Record<string, string> = {
  a: 'а', c: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у',
  A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х',
};

/**
 * Split one dictionary cell into clean variants. Cells may hold several forms
 * ("ра'за, ра'зу", "уда'лось//удало'сь", "до'лжной,(до'лжною)"), a leading "*"
 * marking a rare form, or junk; junk is dropped rather than guessed at.
 * A single word with two marks ("фро'нта'") means either stress is used, so it
 * becomes two variants.
 */
export function cellVariants(cell: string): string[] {
  const out: string[] = [];
  for (let part of cell.split(/\/\/|[,;/]/)) {
    part = part.replace(/[()*]/g, '').trim();
    if (!part || part === '—') continue;
    const word = fromApostrophe(part.replace(/[A-Za-z]/g, (ch) => LOOKALIKE[ch] ?? ch));
    if (!VALID.test(word) || MISPLACED.test(word)) continue;
    const marks = [...word].filter((c) => c === STRESS).length;
    if (marks > 1 && !/[- ]/.test(word)) {
      const plain = [...word];
      plain.forEach((c, i) => {
        if (c !== STRESS) return;
        out.push(plain.filter((ch, j) => ch !== STRESS || j === i).join(''));
      });
    } else out.push(word);
  }
  return [...new Set(out)];
}

/**
 * Put the stress of `accented` onto `original`, keeping the user's capital
 * letters, and restore ё where the dictionary has it.
 */
export function applyStress(original: string, accented: string): string {
  const src = [...stripStress(original)];
  const acc = [...stripStress(accented)];
  if (keyOf(original) !== keyOf(accented)) return original;
  const positions = new Set(stressPositions(accented));
  let out = '';
  src.forEach((c, i) => {
    let ch = c;
    if ((acc[i] === 'ё' || acc[i] === 'Ё') && (c === 'е' || c === 'Е')) ch = c === 'е' ? 'ё' : 'Ё';
    out += ch;
    if (positions.has(i) && ch !== 'ё' && ch !== 'Ё' && vowelCount(original) > 1) out += STRESS;
  });
  return out.normalize('NFC');
}
