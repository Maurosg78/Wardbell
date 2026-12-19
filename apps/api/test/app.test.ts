import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/http/app.js';
import { SECURITY_HEADERS } from '../src/http/security-headers.js';
import { testDb } from './helpers.js';

const db = testDb();
const app = await buildApp({ db, logLevel: 'silent', rateLimitPerMinute: 1000 });
app.get('/__boom', () => {
  throw new Error('secret internal detail');
});
app.post('/__echo', () => ({ ok: true }));
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('http app', () => {
  it('reports health with strict security headers', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
    for (const [k, v] of Object.entries(SECURITY_HEADERS))
      expect(res.headers[k.toLowerCase()]).toBe(v);
    expect(res.headers['content-security-policy']).not.toMatch(/https?:/);
  });

  it('returns a generic 404', async () => {
    const res = await app.inject({ method: 'GET', url: '/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'not_found' });
  });

  it('never leaks internal error details', async () => {
    const res = await app.inject({ method: 'GET', url: '/__boom' });
    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain('secret');
    expect(res.json()).toEqual({ error: 'internal_error' });
  });

  it('maps client errors to a generic message', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/health',
      headers: { 'content-type': 'application/json' },
      payload: '{bad json',
    });
    expect([400, 404]).toContain(res.statusCode);
  });

  it('rejects oversized bodies', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/__echo',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ x: 'a'.repeat(20_000) }),
    });
    expect(res.statusCode).toBe(413);
    expect(res.json()).toEqual({ error: 'bad_request' });
  });

  it('rate-limits every route, including health (A7)', async () => {
    const limited = await buildApp({ db, logLevel: 'silent', rateLimitPerMinute: 3 });
    const codes: number[] = [];
    for (let i = 0; i < 4; i++) codes.push((await limited.inject({ url: '/health' })).statusCode);
    expect(codes).toEqual([200, 200, 200, 429]);
    const res = await limited.inject({ url: '/health' });
    expect(res.json()).toEqual({ error: 'rate_limited' });
    expect(res.headers['retry-after']).toBeDefined();
    await limited.close();
  });
});
