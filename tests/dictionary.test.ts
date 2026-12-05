import { beforeAll, describe, expect, it } from 'vitest';
import { Dictionary, stressText, stressWord, wordInfo } from '../src/dictionary.js';
import { STRESS } from '../src/normalize.js';

let d: Dictionary;
beforeAll(() => { d = Dictionary.load(); });

const s = (w: string) => w.replace(/'/g, STRESS);

describe('stressWord', () => {
  it.each([
    ['сказать', "сказа'ть"],
    ['человек', "челове'к"],
    ['людьми', "людьми'"], // inflected form
    ['красивая', "краси'вая"],
    ['йогурт', "йо'гурт"],
    ['Москва', "Москва'"],
    ['ска́зать', "сказа'ть"], // a wrong stress in the input is replaced
  ])('%s → %s', (input, expected) => {
    const r = stressWord(d, input);
    expect(r.status).toBe('stressed');
    expect(r.result).toBe(s(expected));
  });

  it('restores ё', () => {
    expect(stressWord(d, 'еще').result).toBe('ещё');
  });

  it('needs no mark on one-syllable words', () => {
    expect(stressWord(d, 'кот').status).toBe('single-syllable');
  });

  it.each([
    ['замок', ["за'мок", "замо'к"]], // castle / lock
    ['руки', ["руки'", "ру'ки"]], // gen. sg / nom. pl
    ['стоит', ["стои'т", "сто'ит"]], // stands / costs
  ])('never guesses a homograph: %s', (input, options) => {
    const r = stressWord(d, input);
    expect(r.status).toBe('ambiguous');
    expect(r.result).toBe(input);
    expect(r.options.map((o) => o.stressed).sort()).toEqual(options.map(s).sort());
  });

  it('lists the more common meaning first', () => {
    // рука́ (hand) is far more common than вод; вода́ (water) more common than its rare homograph.
    expect(stressWord(d, 'вода').options[0]!.stressed).toBe(s("вода'"));
  });

  it('reports unknown words instead of inventing stress', () => {
    expect(stressWord(d, 'абвгдейка').status).toBe('unknown');
  });
});

describe('stressText', () => {
  it('stresses a whole sentence and keeps punctuation', () => {
    const r = stressText(d, 'Я думаю, что он хороший человек.');
    expect(r.text).toBe(s("Я ду'маю, что он хоро'ший челове'к."));
  });

  it('leaves ambiguous words as written and lists them', () => {
    const r = stressText(d, 'Это старый замок.');
    expect(r.text).toContain('замок');
    expect(r.ambiguous.map((a) => a.word)).toEqual(['замок']);
  });

  // Coverage on a plain A2-level paragraph. Locks the number published in the README.
  it('covers a typical learner text', () => {
    const text =
      'Меня зовут Анна. Я живу в небольшом городе недалеко от Москвы. Каждое утро я встаю рано, ' +
      'пью кофе и иду на работу пешком. Я работаю учительницей в школе. Мне очень нравится моя работа, ' +
      'потому что дети всегда задают интересные вопросы. Вечером я читаю книги или гуляю с собакой в парке. ' +
      'В выходные мы с друзьями часто ездим за город.';
    const r = stressText(d, text);
    const total = Object.values(r.counts).reduce((a, b) => a + b, 0);
    // Known gap: personal names are not in the dictionary.
    expect(r.unknown).toEqual(['Анна']);
    expect(total).toBe(59);
    // 56 of 59 words resolved; недалеко (two accepted stresses) and парке (rare homograph) are listed.
    expect(r.counts).toEqual({ stressed: 38, 'single-syllable': 18, ambiguous: 2, unknown: 1 });
  });
});

describe('wordInfo', () => {
  it('finds the dictionary form of an inflected word', () => {
    const r = wordInfo(d, 'людьми');
    expect(r.matches[0]!.lemma).toBe(s("челове'к"));
    expect(r.matches[0]!.queryIs).toEqual(['pl_inst']);
  });

  it('returns aspect and partner for verbs', () => {
    const m = wordInfo(d, 'сказать').matches.find((x) => x.pos === 'verb')!;
    expect(m.info.aspect).toBe('perfective');
    expect(m.info.partner).toBe('говорить');
  });
});
