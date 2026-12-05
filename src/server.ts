import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { Dictionary, stressText, wordInfo } from './dictionary.js';

const dict = Dictionary.load();

const server = new McpServer({ name: 'russian-word-mcp', version: '0.1.0' });

server.registerTool(
  'stress_text',
  {
    title: 'Add stress marks to Russian text',
    description:
      'Adds stress marks (combining acute accent) to every Russian word found in the OpenRussian dictionary, ' +
      'and restores ё. Words whose stress depends on meaning or case (замок, руки) are left unmarked and listed ' +
      'with every option, so you can pick by context instead of guessing. Unknown words are listed too.',
    inputSchema: { text: z.string().min(1).max(20000).describe('Russian text, with or without stress marks') },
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
    inputSchema: { word: z.string().min(1).max(100).describe('One Russian word, any form') },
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

await server.connect(new StdioServerTransport());
