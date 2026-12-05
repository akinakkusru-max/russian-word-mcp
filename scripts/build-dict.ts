// Build data/dictionary.json.gz from the OpenRussian CSV export in raw/.
// Source: https://github.com/Badestrand/russian-dictionary (CC BY-SA 4.0).
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { cellVariants } from '../src/normalize.js';
import type { DictFile, Lemma, Pos } from '../src/types.js';

const FILES: [string, Pos][] = [['nouns', 'noun'], ['verbs', 'verb'], ['adjectives', 'adjective'], ['others', 'other']];
const META = new Set(['bare', 'accented', 'translations_en', 'translations_de', 'gender', 'partner', 'aspect',
  'animate', 'indeclinable', 'sg_only', 'pl_only']);

const lemmas: Lemma[] = [];
const stats = { rows: 0, kept: 0, droppedCells: 0 };

for (const [file, pos] of FILES) {
  const [header, ...rows] = readFileSync(`raw/${file}.csv`, 'utf8').split(/\r?\n/).map((l) => l.split('\t'));
  const col = (row: string[], name: string) => row[header!.indexOf(name)]?.trim() ?? '';
  for (const row of rows) {
    if (row.length < 2 || !row[0]) continue;
    stats.rows++;
    const lemmaVariants = cellVariants(col(row, 'accented'));
    if (lemmaVariants.length === 0) { stats.droppedCells++; continue; }
    const forms: Record<string, string[]> = {};
    header!.forEach((h, i) => {
      if (META.has(h) || !row[i]?.trim()) return;
      const v = cellVariants(row[i]!);
      if (v.length) forms[h] = v;
      else stats.droppedCells++;
    });
    const lemma: Lemma = { w: lemmaVariants, pos, en: col(row, 'translations_en'), f: forms };
    const info: Record<string, string> = {};
    for (const k of ['gender', 'aspect', 'partner']) if (col(row, k)) info[k] = col(row, k);
    if (col(row, 'animate') === '1') info.animate = 'yes';
    if (col(row, 'indeclinable') === '1') info.indeclinable = 'yes';
    if (Object.keys(info).length) lemma.i = info;
    lemmas.push(lemma);
    stats.kept++;
  }
}

const out: DictFile = {
  version: 1,
  source: 'OpenRussian.org dictionary export (github.com/Badestrand/russian-dictionary), CC BY-SA 4.0',
  lemmas,
};
const json = JSON.stringify(out);
writeFileSync('data/dictionary.json.gz', gzipSync(json, { level: 9 }));
console.log({ ...stats, jsonMB: +(json.length / 1e6).toFixed(1) });
