import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { SourceRecord } from '../types.js';
import { createUsageRouter } from './usage.js';

const records: SourceRecord[] = [
  { date: '2026-10-01', service: 'search', region: 'test', requests: 10, errors: 1, p95_ms: 5, cost_usd: 1, sourceRecord: 1 },
];
const filteredEndpoints = ['/summary', '/trends', '/services', '/insights'];

describe('service query parameter validation', () => {
  let server: Server;
  let origin: string;

  beforeAll(async () => {
    const app = express();
    app.use('/api/usage', createUsageRouter(records));
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port');
    origin = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });

  it.each(filteredEndpoints)('rejects repeated service parameters on %s', async (endpoint) => {
    const response = await fetch(`${origin}/api/usage${endpoint}?service=search&service=search`);
    expect(response.status).toBe(400);
  });

  it.each(filteredEndpoints)('rejects array-style service parameters on %s', async (endpoint) => {
    const response = await fetch(`${origin}/api/usage${endpoint}?service%5B%5D=search`);
    expect(response.status).toBe(400);
  });

  it('continues to accept one exact service value', async () => {
    const response = await fetch(`${origin}/api/usage/summary?service=search`);
    expect(response.status).toBe(200);
    expect((await response.json()).service).toBe('search');
  });
});
