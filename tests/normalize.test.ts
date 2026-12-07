import { describe, expect, it } from 'vitest';
import { applyStress, cellVariants, keyOf, STRESS, stressPositions, stripStress } from '../src/normalize.js';

describe('stripStress', () => {
  it('removes stress marks but keeps й and ё intact', () => {
    // NFD splits й into и + breve; a careless strip would turn йогурт into иогурт.
    expect(stripStress('йо́гурт')).toBe('йогурт');
    expect(stripStress('ещё')).toBe('ещё');
    expect(stripStress('сказа́ть')).toBe('сказать');
  });

  it('keyOf folds ё to е and ignores case', () => {
    expect(keyOf('Ещё')).toBe(keyOf('еще'));
  });
});

describe('cellVariants (OpenRussian notation)', () => {
  it('converts apostrophes to combining acute accents', () => {
    expect(cellVariants("сказа'ть")).toEqual([`сказа${STRESS}ть`]);
  });

  it('splits multi-form cells and drops rare-form markers and parentheses', () => {
    expect(cellVariants("ра'за, ра'зу")).toHaveLength(2);
    expect(cellVariants("уда'лось//удало'сь")).toHaveLength(2);
    expect(cellVariants("до'лжной,(до'лжною)")).toHaveLength(2);
    expect(cellVariants("*све'ты")).toEqual([`све${STRESS}ты`]);
  });

  it('drops secondary stress and junk instead of guessing', () => {
    expect(cellVariants("ме`жплане'тен")).toEqual([`межплане${STRESS}тен`]);
    expect(cellVariants("взъе'лась$II(взъедатлась")).toEqual([]);
    expect(cellVariants('серёг=>')).toEqual([]);
  });

  it('drops a form whose stress mark follows a consonant (a typo in the source)', () => {
    // OpenRussian has "такс'ист": the mark sits on с, so the stressed vowel is unknown.
    expect(cellVariants("такс'ист")).toEqual([]);
    expect(cellVariants("такс'ист, такси'ст")).toEqual([`такси${STRESS}ст`]);
  });

  it('repairs Latin letters that look like Cyrillic ones', () => {
    // "киcлы'" uses a Latin c; the word is otherwise fine, so it is kept.
    expect(cellVariants("киcлы'")).toEqual([`кислы${STRESS}`]);
    expect(cellVariants("цини'чeн")).toEqual([`цини${STRESS}чен`]);
    // A Latin letter with no Cyrillic twin is junk and is dropped.
    expect(cellVariants("де'йствующt")).toEqual([]);
  });

  it('turns a double-stressed single word into two variants', () => {
    expect(cellVariants("фро'нта'").map(stressPositions)).toEqual([[2], [5]]);
  });
});

describe('applyStress', () => {
  it('keeps the writer\'s capital letters and restores ё', () => {
    expect(applyStress('Москва', `москва${STRESS}`)).toBe(`Москва${STRESS}`);
    expect(applyStress('еще', 'ещё')).toBe('ещё');
  });
});
