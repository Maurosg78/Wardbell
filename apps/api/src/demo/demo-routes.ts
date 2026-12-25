import { readFileSync } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { hashToken } from '../crypto/tokens.js';
import type { Db } from '../db/pool.js';
import { DEMO_PASSWORD, DEMO_USERS } from './demo-seed.js';
import type { DemoNotifier } from './demo-notifier.js';

/**
 * DEMO ONLY (kept apart from the pilot flow, on purpose). Adds: an access password in front
 * of everything when one is set, a "this is a demo" banner on the staff and companion pages,
 * and the page that shows the simulated messages. Same strict CSP as the rest: no inline code.
 */
const DIR = new URL('../../web/demo/', import.meta.url);
// Fixed file names inside the demo folder; nothing from a request reaches the file system.
// eslint-disable-next-line security/detect-non-literal-fs-filename
const read = (f: string): Buffer => readFileSync(new URL(f, DIR));

const same = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

const BANNER =
  '<div class="demo-banner" role="note">DEMO · datos inventados · los SMS son simulados y no sale ninguno · no escriba datos reales · <a href="/demo">Bandeja de la demo</a></div>';

export function registerDemo(
  app: FastifyInstance,
  opts: { db: Db; notifier: DemoNotifier; accessPassword?: string },
): void {
  const html = read('index.html');
  const js = read('demo.js');
  const css = read('demo.css');

  const gate = opts.accessPassword;
  if (gate) {
    app.addHook('onRequest', async (req, reply) => {
      const header = req.headers.authorization ?? '';
      const given = header.startsWith('Basic ')
        ? Buffer.from(header.slice(6), 'base64').toString('utf8')
        : '';
      const password = given.slice(given.indexOf(':') + 1);
      if (!same(password, gate)) {
        return reply
          .header('www-authenticate', 'Basic realm="WardBell demo", charset="UTF-8"')
          .status(401)
          .send('Demo protegida: pida la contraseña de acceso.');
      }
    });
  }

  // The banner goes into the HTML of the staff and companion pages only (never the API).
  app.addHook('onSend', async (req, reply, payload) => {
    const type = String(reply.getHeader('content-type') ?? '');
    const path = req.url.split('?')[0] ?? '';
    const isPage = path === '/staff' || path === '/c' || path === '/c/claim';
    if (!isPage || !type.startsWith('text/html')) return payload;
    const text = Buffer.isBuffer(payload) ? payload.toString('utf8') : String(payload);
    reply.removeHeader('content-length');
    return text
      .replace('</head>', '<link rel="stylesheet" href="/demo/demo.css"></head>')
      .replace(/<body([^>]*)>/, `<body$1>${BANNER}`);
  });

  app.get('/demo', (_req, reply) => reply.type('text/html; charset=utf-8').send(html));
  app.get('/demo/demo.js', (_req, reply) => reply.type('text/javascript; charset=utf-8').send(js));
  app.get('/demo/demo.css', (_req, reply) => reply.type('text/css; charset=utf-8').send(css));
  app.get('/demo/api/info', () => ({
    password: DEMO_PASSWORD,
    users: DEMO_USERS.map((u) => ({ username: u.username, name: u.name, role: u.role })),
  }));
  // Each message says whether its link still works: a newer link, a "No" or a use cancels it.
  app.get('/demo/api/messages', async () => {
    const out = [];
    for (const m of opts.notifier.list()) {
      const token = m.link.split('#')[1];
      let state = 'sin enlace';
      if (token) {
        const r = await opts.db.query<{ state: string; expires_at: Date }>(
          'SELECT state, expires_at FROM claim_token WHERE token_hash = $1',
          [hashToken(token)],
        );
        const t = r.rows[0];
        if (!t) state = 'desconocido';
        else if (t.state === 'issued') state = t.expires_at > new Date() ? 'vigente' : 'caducado';
        else if (t.state === 'used') state = 'usado';
        else if (t.state === 'cancelled') state = 'anulado';
        else state = t.state;
      }
      out.push({ ...m, linkState: state });
    }
    return { messages: out };
  });
}
