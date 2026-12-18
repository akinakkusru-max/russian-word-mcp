import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
const text = (r: unknown) => ((r as { content: { text: string }[] }).content[0]!.text);

// End to end: start the real server over stdio, the way an AI app would.
// Run every check twice: once as a 2025-era client (initialize handshake) and
// once as a client pinned to the 2026-07-28 revision (server/discover).
describe.each([
  { era: '2025 (initialize)', versionNegotiation: { mode: 'legacy' as const }, modern: false },
  { era: '2026-07-28 (server/discover)', versionNegotiation: { mode: { pin: '2026-07-28' } }, modern: true },
])('MCP server, $era client', ({ versionNegotiation, modern }) => {
  let client: Client;

  beforeAll(async () => {
    client = new Client({ name: 'test', version: '0.0.0' }, { versionNegotiation });
    await client.connect(new StdioClientTransport({ command: 'node', args: ['bin/russian-word-mcp.mjs'] }));
  }, 60_000);

  afterAll(async () => { await client?.close(); });

  it('speaks the requested protocol revision and reports the package version', () => {
    const negotiated = client.getNegotiatedProtocolVersion();
    if (modern) expect(negotiated).toBe('2026-07-28');
    else expect(negotiated).not.toBe('2026-07-28');
    expect(client.getServerVersion()?.version).toBe(pkg.version);
  });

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
