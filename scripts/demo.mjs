// Start the real server over stdio, call its tools like an AI app does, and print
// each call followed by the server's answer. Used to record the README demo.
// Run: npm run demo
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const type = async (s) => {
  for (const ch of s) {
    process.stdout.write(ch);
    await sleep(45);
  }
  process.stdout.write('\n');
};

const client = new Client({ name: 'demo', version: '0.0.0' });
await client.connect(new StdioClientTransport({ command: 'node', args: ['bin/russian-word-mcp.mjs'] }));
const { tools } = await client.listTools();
console.log(`connected: ${tools.map((t) => t.name).join(', ')}`);

const calls = [
  ['stress_text', { text: 'Это старый замок. Я думаю, что он хороший человек.' }, 'stress_text("Это старый замок. Я думаю, что он хороший человек.")'],
  ['inflect', { word: 'книгами', form: 'pl_gen' }, 'inflect("книгами", form: "pl_gen")'],
  ['inflect', { word: 'людей' }, 'inflect("людей")'],
];
for (const [name, args, shown] of calls) {
  await sleep(700);
  process.stdout.write('\n> ');
  await type(shown);
  const r = await client.callTool({ name, arguments: args });
  process.stdout.write(r.content.map((c) => c.text).join('\n').trim() + '\n');
  await sleep(1800);
}
await client.close();
