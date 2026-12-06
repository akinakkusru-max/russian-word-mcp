import { beforeAll, describe, expect, it } from 'vitest';
import { Dictionary } from '../src/dictionary.js';
import { inflect, inflectionTable } from '../src/inflect.js';
import { STRESS } from '../src/normalize.js';

let d: Dictionary;
beforeAll(() => { d = Dictionary.load(); });

const s = (w: string) => w.replace(/'/g, STRESS);

describe('inflect (one form)', () => {
  it.each([
    ['книгами', 'pl_gen', "кни'г"], // from any form of the noun
    ['читаю', 'past_f', "чита'ла"], // verb
    ['новая', 'decl_m_inst', "но'вым"], // adjective
    ['человек', 'pl_inst', "людьми'"], // irregular plural
  ])('%s → %s = %s', (word, form, expected) => {
    const r = inflect(d, word, form);
    expect(r[0]!.forms).toContain(s(expected));
  });

  it('keeps every variant the dictionary gives', () => {
    expect(inflect(d, 'книга', 'sg_inst')[0]!.forms).toEqual([s("кни'гой"), s("кни'гою")]);
  });

  it('returns nothing when the form does not fit the word', () => {
    expect(inflect(d, 'книга', 'past_f')).toEqual([]);
    expect(inflect(d, 'qwerty', 'sg_gen')).toEqual([]);
  });
});

describe('inflectionTable', () => {
  it('shows a noun by case and number', () => {
    const t = inflectionTable(d, 'книгами')!;
    expect(t).toContain(s("| genitive | кни'ги | кни'г |"));
    expect(t).toContain(s("кни'гой, кни'гою"));
    expect(t).toContain('feminine');
  });

  it('marks animate nouns and lists partners cleanly', () => {
    expect(inflectionTable(d, 'человек')).toContain('masculine, animate');
    expect(inflectionTable(d, 'стечь')).toContain('aspect partner: стекать, течь');
  });

  it('calls the personal forms "present" for imperfective and "future" for perfective verbs', () => {
    const imp = inflectionTable(d, 'читать')!;
    expect(imp).toContain('Present');
    expect(imp).toContain(s("| я | чита'ю |"));
    expect(imp).toContain('прочитать');
    const perf = inflectionTable(d, 'прочитать')!;
    expect(perf).toContain('Future');
    expect(perf).not.toContain('Present');
  });

  it('shows an adjective by case and gender, with short forms', () => {
    const t = inflectionTable(d, 'новая')!;
    expect(t).toContain(s("| nominative | но'вый | но'вая | но'вое | но'вые |"));
    expect(t).toContain(s("Short forms: нов, нова', но'во, но'вы / новы'"));
  });

  it('says when a word does not inflect, and returns null for unknown words', () => {
    expect(inflectionTable(d, 'и')).toContain('does not inflect');
    expect(inflectionTable(d, 'qwerty')).toBeNull();
  });
});
