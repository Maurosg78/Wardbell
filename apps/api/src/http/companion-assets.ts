import { readFileSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';

/**
 * Static pages of the companion web app (PROVISIONAL, ADR 0009). Fixed files read
 * once at start-up; no path from the request ever reaches the file system. The
 * pages hold no data: everything comes from the companion API with the device
 * cookie. Scripts and styles are external files, so the strict CSP (no inline,
 * no third parties) applies unchanged. The claim token lives in the URL
 * fragment, which the browser never sends to the server.
 */
const DIR = new URL('../../web/companion/', import.meta.url);
const FONTS = new URL('../../web/staff/fonts/', import.meta.url);
const FONT = 'font/woff2';
const FOREVER = 'public, max-age=31536000, immutable';

type Entry = { route: string; dir: URL; file: string; type: string; cache?: string };
const ENTRIES: readonly Entry[] = [
  { route: '/c', dir: DIR, file: 'index.html', type: 'text/html; charset=utf-8' },
  { route: '/c/claim', dir: DIR, file: 'claim.html', type: 'text/html; charset=utf-8' },
  { route: '/c/app.js', dir: DIR, file: 'app.js', type: 'text/javascript; charset=utf-8' },
  { route: '/c/app.css', dir: DIR, file: 'app.css', type: 'text/css; charset=utf-8' },
  {
    route: '/c/fonts/lora-400.woff2',
    dir: FONTS,
    file: 'lora-latin-400-normal.woff2',
    type: FONT,
    cache: FOREVER,
  },
  {
    route: '/c/fonts/lora-500.woff2',
    dir: FONTS,
    file: 'lora-latin-500-normal.woff2',
    type: FONT,
    cache: FOREVER,
  },
  {
    route: '/c/fonts/plus-jakarta-sans.woff2',
    dir: FONTS,
    file: 'plus-jakarta-sans-latin-wght-normal.woff2',
    type: FONT,
    cache: FOREVER,
  },
];

export function registerCompanionAssets(app: FastifyInstance): void {
  for (const e of ENTRIES) {
    // The names come from the fixed ENTRIES list above, never from a request.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    const body = readFileSync(new URL(e.file, e.dir));
    app.get(e.route, async (_req, reply) => {
      if (e.cache) void reply.header('cache-control', e.cache);
      return reply.type(e.type).send(body);
    });
  }
}
