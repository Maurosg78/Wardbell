import { readFileSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';

/**
 * Static pages of the staff console (hito B web, PROVISIONAL). Three fixed
 * files read once at start-up; no path from the request ever reaches the file
 * system. Pages hold no data: everything comes from the authenticated API.
 * Scripts and styles are external files, so the strict CSP (no inline, no
 * third parties) applies unchanged.
 */
const DIR = new URL('../../web/staff/', import.meta.url);

const FONT = 'font/woff2';
const FILES: readonly { route: string; file: string; type: string; cache?: string }[] = [
  { route: '/staff', file: 'index.html', type: 'text/html; charset=utf-8' },
  { route: '/staff/app.js', file: 'app.js', type: 'text/javascript; charset=utf-8' },
  { route: '/staff/app.css', file: 'app.css', type: 'text/css; charset=utf-8' },
  // Fuentes libres (OFL) alojadas aquí: Lora y Plus Jakarta Sans.
  {
    route: '/staff/fonts/lora-400.woff2',
    file: 'fonts/lora-latin-400-normal.woff2',
    type: FONT,
    cache: 'public, max-age=31536000, immutable',
  },
  {
    route: '/staff/fonts/lora-500.woff2',
    file: 'fonts/lora-latin-500-normal.woff2',
    type: FONT,
    cache: 'public, max-age=31536000, immutable',
  },
  {
    route: '/staff/fonts/plus-jakarta-sans.woff2',
    file: 'fonts/plus-jakarta-sans-latin-wght-normal.woff2',
    type: FONT,
    cache: 'public, max-age=31536000, immutable',
  },
];

export function registerStaffConsoleAssets(app: FastifyInstance): void {
  for (const f of FILES) {
    // The names come from the fixed FILES list above, never from a request.
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    const body = readFileSync(new URL(f.file, DIR));
    app.get(f.route, async (_req, reply) => {
      if (f.cache) void reply.header('cache-control', f.cache);
      return reply.type(f.type).send(body);
    });
  }
}
