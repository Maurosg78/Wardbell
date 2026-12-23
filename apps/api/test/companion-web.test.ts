import { readFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/http/app.js';
import { testDb } from './helpers.js';

// The companion web pages (PROVISIONAL, ADR 0009). Static files only; no data.
const db = testDb();
const on = await buildApp({
  db,
  companionAssets: true,
  logLevel: 'silent',
  rateLimitPerMinute: 10_000,
});
const off = await buildApp({ db, logLevel: 'silent', rateLimitPerMinute: 10_000 });
afterAll(async () => {
  await on.close();
  await off.close();
  await db.end();
});
const get = (url: string) => on.inject({ method: 'GET', url });
const read = (f: string) =>
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  readFileSync(new URL(`../web/companion/${f}`, import.meta.url), 'utf8');

describe('companion pages', () => {
  it('serve the two pages, the script, the style and the fonts under the strict CSP', async () => {
    for (const url of ['/c', '/c/claim']) {
      const page = await get(url);
      expect(page.statusCode).toBe(200);
      expect(page.headers['content-type']).toContain('text/html');
      const csp = String(page.headers['content-security-policy']);
      expect(csp).toContain("script-src 'self'");
      expect(csp).not.toContain('unsafe-inline');
      expect(page.headers['x-frame-options']).toBe('DENY');
    }
    expect((await get('/c/app.js')).headers['content-type']).toContain('text/javascript');
    expect((await get('/c/app.css')).headers['content-type']).toContain('text/css');
    for (const f of ['lora-400', 'lora-500', 'plus-jakarta-sans']) {
      const font = await get(`/c/fonts/${f}.woff2`);
      expect(font.statusCode).toBe(200);
      expect(font.headers['content-type']).toBe('font/woff2');
    }
  });

  it('serve nothing else, and nothing at all unless enabled', async () => {
    expect((await get('/c/other.js')).statusCode).toBe(404);
    expect((await get('/c/fonts/other.woff2')).statusCode).toBe(404);
    expect((await get('/c/app.js/../../etc/passwd')).statusCode).toBe(404);
    expect((await off.inject({ method: 'GET', url: '/c' })).statusCode).toBe(404);
    expect((await off.inject({ method: 'GET', url: '/c/claim' })).statusCode).toBe(404);
  });

  it('have no inline script, inline handler or third-party origin', () => {
    for (const f of ['index.html', 'claim.html']) {
      const html = read(f);
      for (const m of html.matchAll(/<script\b[^>]*>/gi)) expect(m[0]).toContain('src="/c/');
      expect(html).not.toMatch(/\son[a-z]+\s*=/i);
      expect(html).not.toMatch(/https?:\/\//i);
      expect(html).toContain('name="referrer" content="no-referrer"');
      // One small live region for new updates; the page itself is not live.
      expect(html).toMatch(/id="live"[^>]*aria-live="polite"/);
      expect(html).not.toMatch(/<main[^>]*aria-live/);
    }
    const css = read('app.css');
    for (const m of css.matchAll(/url\(([^)]*)\)/g)) expect(m[1]).toMatch(/^'\/c\/fonts\//);
    expect(css).not.toMatch(/@import|https?:/);
    expect(read('app.js')).not.toMatch(
      /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|localStorage|sessionStorage|document\.cookie/,
    );
  });

  it('take the claim token from the fragment and remove it from the address bar first', () => {
    const js = read('app.js');
    expect(js).toContain('location.hash');
    expect(js).toContain('history.replaceState');
    // The device key is created non-extractable.
    expect(js).toMatch(/generateKey\(\s*\{[^}]*\},\s*false,/);
  });
});
