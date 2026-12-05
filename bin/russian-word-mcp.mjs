#!/usr/bin/env node
// Runs the TypeScript server through tsx, so no build step is needed.
import { register } from 'tsx/esm/api';
register();
await import('../src/server.ts');
