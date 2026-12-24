import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { BellService } from '../src/bell/bell-service.js';
import { CaseService } from '../src/cases/case-service.js';
import { CompanionService } from '../src/companion/companion-service.js';
import { ConsoleService } from '../src/console/console-service.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { hashToken, newSecretToken } from '../src/crypto/tokens.js';
import { buildApp, STAFF_COOKIE } from '../src/http/app.js';
import { FakeNotifier } from '../src/notify/notifier.js';
import { ReminderService } from '../src/reminders/reminder-service.js';
import { STAFF_SESSION_POLICY, StaffSessionService } from '../src/staff/staff-session-service.js';
import { NO_PROOF, seedClinic, testDb, testKey } from './helpers.js';

// Invented data only. The console is PROVISIONAL (hito B web).
const db = testDb();
const keys = new LocalKeyService(testKey());
const audit = new AuditLog(testKey());
let clock = new Date('2026-12-22T09:00:00Z');
const now = () => clock;
const minutes = (n: number) => {
  clock = new Date(clock.getTime() + n * 60_000);
};
const cases = new CaseService({
  db,
  keys,
  audit,
  notifier: new FakeNotifier(),
  publicBaseUrl: 'https://wardbell.invalid',
  now,
});
const bell = new BellService(db, audit, now);
const reminders = new ReminderService(db, now);
const app = await buildApp({
  db,
  companion: new CompanionService(db, keys, now, NO_PROOF),
  cases,
  bell,
  reminders,
  console: new ConsoleService({ db, keys, bell, reminders }),
  staff: new StaffSessionService({ db, audit, now }),
  staffConsoleAssets: true,
  logLevel: 'silent',
  rateLimitPerMinute: 10_000,
});

let clinicId: string;
let nurse: string;
let other: { clinicId: string; staffId: string };
const one = async (sql: string, params: unknown[]): Promise<string> =>
  (await db.query<{ id: string }>(`${sql} RETURNING id`, params)).rows[0]!.id;

beforeAll(async () => {
  ({ clinicId, staffId: nurse } = await seedClinic(db));
  await db.query("UPDATE staff_user SET role = 'nurse' WHERE id = $1", [nurse]);
  other = await seedClinic(db);
  await one(
    `INSERT INTO catalog_status (clinic_id, code, kind, label_es, label_en, sort_order)
     VALUES ($1,'in_or','info','En quirófano','In the operating room',1)`,
    [clinicId],
  );
  await one(
    `INSERT INTO catalog_status (clinic_id, code, kind, label_es, label_en, sort_order)
     VALUES ($1,'in_or','info','Ajeno','Foreign',1)`,
    [other.clinicId],
  );
  await one(
    `INSERT INTO variable_option (clinic_id, variable, code, label_es, label_en, sort_order)
     VALUES ($1,'place','desk','Mostrador','Front desk',1)`,
    [clinicId],
  );
});
afterAll(async () => {
  await app.close();
  await db.end();
});

async function session(staffId: string): Promise<string> {
  const token = newSecretToken();
  await db.query('UPDATE staff_session SET revoked_at = now() WHERE staff_id = $1', [staffId]);
  await db.query(
    `INSERT INTO staff_session (staff_id, token_hash, created_at, last_seen_at, expires_at)
     VALUES ($1,$2,$3,$3,$4)`,
    [staffId, hashToken(token), clock, new Date(clock.getTime() + 8 * 3_600_000)],
  );
  return `${STAFF_COOKIE}=${token}`;
}
const get = (url: string, cookie?: string) =>
  app.inject({ method: 'GET', url, ...(cookie ? { headers: { cookie } } : {}) });

describe('console snapshot', () => {
  it('needs a session and shows only the clinic’s own open cases and catalogue', async () => {
    expect((await get('/api/staff/console')).statusCode).toBe(401);
    const mine = await cases.createCase({
      clinicId,
      staffId: nurse,
      firstName: 'Lucía',
      lastInitial: 'G',
      authorization: { grantedBy: 'Paciente', textVersion: 'v0.1' },
      contacts: [{ phone: '+34600000444', role: 'primary', language: 'es' }],
    });
    await cases.createCase({
      clinicId: other.clinicId,
      staffId: other.staffId,
      firstName: 'Ajeno',
      lastInitial: 'X',
      authorization: { grantedBy: 'Paciente', textVersion: 'v0.1' },
      contacts: [{ phone: '+34600000445', role: 'primary', language: 'es' }],
    });
    const res = await get('/api/staff/console', await session(nurse));
    expect(res.statusCode).toBe(200);
    const snap = res.json<{
      role: string;
      cases: { caseId: string; firstName: string; publicCode: string }[];
      catalog: { statuses: { label: string }[]; places: { label: string }[] };
    }>();
    expect(snap.role).toBe('nurse');
    expect(snap.cases.map((c) => c.caseId)).toContain(mine.caseId);
    expect(snap.cases.find((c) => c.caseId === mine.caseId)?.firstName).toBe('Lucía');
    expect(JSON.stringify(snap)).not.toContain('Ajeno');
    expect(snap.catalog.statuses.map((s) => s.label)).toEqual(['En quirófano']);
    expect(snap.catalog.places.map((p) => p.label)).toEqual(['Mostrador']);
    // Phones and last names never reach the console.
    expect(JSON.stringify(snap)).not.toContain('+34600');
  });

  it('a passive refresh does not extend the idle lock; an active one does', async () => {
    const cookie = await session(nurse);
    minutes(STAFF_SESSION_POLICY.idleMinutes - 1);
    expect((await get('/api/staff/console?passive=1', cookie)).statusCode).toBe(200);
    minutes(2); // 1 minute past the idle limit counted from the last real activity
    expect((await get('/api/staff/console?passive=1', cookie)).statusCode).toBe(401);

    const cookie2 = await session(nurse);
    minutes(STAFF_SESSION_POLICY.idleMinutes - 1);
    expect((await get('/api/staff/console', cookie2)).statusCode).toBe(200); // active: extends
    minutes(STAFF_SESSION_POLICY.idleMinutes - 1);
    expect((await get('/api/staff/console', cookie2)).statusCode).toBe(200);
  });
});

describe('static pages', () => {
  it('serves the three files with the right types and the strict headers', async () => {
    const page = await get('/staff');
    expect(page.statusCode).toBe(200);
    expect(page.headers['content-type']).toContain('text/html');
    expect(String(page.headers['content-security-policy'])).toContain("script-src 'self'");
    expect(String(page.headers['content-security-policy'])).not.toContain('unsafe-inline');
    expect(page.headers['x-frame-options']).toBe('DENY');
    expect((await get('/staff/app.js')).headers['content-type']).toContain('text/javascript');
    expect((await get('/staff/app.css')).headers['content-type']).toContain('text/css');
    for (const f of ['lora-400', 'lora-500', 'plus-jakarta-sans']) {
      const font = await get(`/staff/fonts/${f}.woff2`);
      expect(font.statusCode).toBe(200);
      expect(font.headers['content-type']).toBe('font/woff2');
    }
    expect((await get('/staff/fonts/other.woff2')).statusCode).toBe(404);
    expect((await get('/staff/app.js/../../etc/passwd')).statusCode).toBe(404);
    expect((await get('/staff/other.js')).statusCode).toBe(404);
  });

  it('the stylesheet loads nothing from outside', () => {
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    const css = readFileSync(new URL('../web/staff/app.css', import.meta.url), 'utf8');
    for (const m of css.matchAll(/url\(([^)]*)\)/g)) expect(m[1]).toMatch(/^'\/staff\/fonts\//);
    expect(css).not.toMatch(/@import|https?:/);
  });

  it('has no inline script, inline handler or third-party origin', () => {
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    const html = readFileSync(new URL('../web/staff/index.html', import.meta.url), 'utf8');
    for (const m of html.matchAll(/<script\b[^>]*>/gi)) expect(m[0]).toContain('src="/staff/');
    expect(html).not.toMatch(/\son[a-z]+\s*=/i);
    expect(html).not.toMatch(/https?:\/\//i);
    // eslint-disable-next-line security/detect-non-literal-fs-filename
    const js = readFileSync(new URL('../web/staff/app.js', import.meta.url), 'utf8');
    expect(js).not.toMatch(
      /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/,
    );
    expect(js).not.toMatch(/https?:\/\//i);
  });

  it('does not serve the pages unless enabled', async () => {
    const bare = await buildApp({ db, logLevel: 'silent' });
    expect((await bare.inject({ method: 'GET', url: '/staff' })).statusCode).toBe(404);
    await bare.close();
  });
});
