import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

// End to end: start the real server over stdio, the way an AI app would.
let client: Client;

beforeAll(async () => {
  client = new Client({ name: 'test', version: '0.0.0' });
  await client.connect(new StdioClientTransport({ command: 'node', args: ['bin/russian-word-mcp.mjs'] }));
}, 60_000);

afterAll(async () => { await client?.close(); });

const text = (r: unknown) => ((r as { content: { text: string }[] }).content[0]!.text);

describe('MCP server', () => {
  it('lists all three tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['inflect', 'stress_text', 'word_info']);
  });

  it('stress_text returns stressed text and lists homographs', async () => {
    const r = await client.callTool({ name: 'stress_text', arguments: { text: 'Это старый замок.' } });
    expect(text(r)).toContain('ста́рый');
    expect(text(r)).toContain('Ambiguous');
  });

  it('word_info answers for an inflected form', async () => {
    const r = await client.callTool({ name: 'word_info', arguments: { word: 'людьми' } });
    expect(JSON.parse(text(r)).matches[0].queryIs).toEqual(['pl_inst']);
  });

  it('inflect returns one form or a full table', async () => {
    const one = await client.callTool({ name: 'inflect', arguments: { word: 'книгами', form: 'pl_gen' } });
    expect(text(one)).toBe('кни́га (noun), pl_gen: кни́г');
    const table = await client.callTool({ name: 'inflect', arguments: { word: 'людей' } });
    expect(text(table)).toContain('| instrumental | челове́ком | людьми́ |');
  });

  it('inflect rejects an unknown form tag', async () => {
    const r = await client.callTool({ name: 'inflect', arguments: { word: 'книга', form: 'genitive' } });
    expect((r as { isError?: boolean }).isError).toBe(true);
  });
});
