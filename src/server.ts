import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import { Dictionary, stressText, wordInfo } from './dictionary.js';
import { FORM_TAGS, inflect, inflectionTable } from './inflect.js';

const dict = Dictionary.load();
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };

// One factory serves both protocol eras: serveStdio answers a 2026-07-28 client
// (server/discover) and a 2025-era client (initialize) from the same tools.
function createServer(): McpServer {
  const server = new McpServer({ name: 'russian-word-mcp', version });

  server.registerTool(
    'stress_text',
    {
      title: 'Add stress marks to Russian text',
      description:
        'Adds stress marks (combining acute accent) to every Russian word found in the OpenRussian dictionary, ' +
        'and restores ё. Words whose stress depends on meaning or case (замок, руки) are left unmarked and listed ' +
        'with every option, so you can pick by context instead of guessing. Unknown words are listed too.',
      inputSchema: z.object({ text: z.string().min(1).max(20000).describe('Russian text, with or without stress marks') }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ text }) => {
      const r = stressText(dict, text);
      const lines = [r.text];
      if (r.ambiguous.length) {
        lines.push('', 'Ambiguous (choose by context; options listed most common word first):');
        for (const a of r.ambiguous) {
          lines.push(`- ${a.word}: ` + a.options.map((o) => `${o.stressed} [${o.sources.slice(0, 3).join('; ')}]`).join(' | '));
        }
      }
      if (r.unknown.length) lines.push('', `Not in dictionary (left as written): ${r.unknown.join(', ')}`);
      return { content: [{ type: 'text', text: lines.join('\n') }] };
    },
  );

  server.registerTool(
    'word_info',
    {
      title: 'Look up a Russian word in any form',
      description:
        'Finds the dictionary entry for a Russian word in any inflected form (людьми → человек, plural instrumental) ' +
        'and returns part of speech, English translation, gender or aspect and aspect partner, and the full ' +
        'stressed inflection table. Several entries are returned when the spelling is shared.',
      inputSchema: z.object({ word: z.string().min(1).max(100).describe('One Russian word, any form') }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ word }) => {
      const r = wordInfo(dict, word.trim());
      if (r.matches.length === 0) {
        return { content: [{ type: 'text', text: `"${word}" is not in the dictionary.` }] };
      }
      return { content: [{ type: 'text', text: JSON.stringify(r, null, 2) }] };
    },
  );

  server.registerTool(
    'inflect',
    {
      title: 'Decline or conjugate a Russian word',
      description:
        'Takes a Russian word in any form. Without `form`, returns readable stressed tables: nouns by case and number, ' +
        'verbs by person (present for imperfective, future for perfective) with past and imperative, adjectives by case ' +
        'and gender with short forms. With `form`, returns just that form, for example word "книгами" + form "pl_gen" ' +
        'gives кни́г. Tags: sg_/pl_ + nom|gen|dat|acc|inst|prep (nouns); presfut_sg1..pl3, past_m|f|n|pl, ' +
        'imperative_sg|pl (verbs); decl_m|f|n|pl_ + case, short_m|f|n|pl, comparative, superlative (adjectives).',
      inputSchema: z.object({
        word: z.string().min(1).max(100).describe('One Russian word, any form'),
        form: z.enum(FORM_TAGS).optional().describe('Return only this form, e.g. pl_gen, past_f, decl_f_acc'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ word, form }) => {
      const w = word.trim();
      if (form) {
        const r = inflect(dict, w, form);
        const text = r.length
          ? r.map((x) => `${x.lemma} (${x.pos}), ${form}: ${x.forms.join(', ')}`).join('\n')
          : `No ${form} form found for "${w}" (unknown word, or the form does not fit its part of speech).`;
        return { content: [{ type: 'text', text }] };
      }
      return { content: [{ type: 'text', text: inflectionTable(dict, w) ?? `"${w}" is not in the dictionary.` }] };
    },
  );

  return server;
}

serveStdio(createServer);
