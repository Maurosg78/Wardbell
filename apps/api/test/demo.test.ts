import { afterAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/audit/audit.js';
import { CaseService } from '../src/cases/case-service.js';
import { ClaimService } from '../src/claims/claim-service.js';
import { DemoNotifier } from '../src/demo/demo-notifier.js';
import { registerDemo } from '../src/demo/demo-routes.js';
import { DEMO_PASSWORD, seedDemo } from '../src/demo/demo-seed.js';
import { LocalKeyService } from '../src/crypto/key-service.js';
import { buildApp } from '../src/http/app.js';
import { StaffSessionService } from '../src/staff/staff-session-service.js';
import { testDb, testKey } from './helpers.js';

// The demo is apart from the pilot flow: invented people, simulated messages, a gate and a banner.
const db = testDb();
const keys = new LocalKeyService(testKey());
const audit = new AuditLog(testKey());
const notifier = new DemoNotifier();
const base = { db, keys, audit, notifier, publicBaseUrl: 'http://localhost:3000' };
const staff = new StaffSessionService({ db, audit });
const cases = new CaseService(base);
const claims = new ClaimService(base);

const app = await buildApp({
  db,
  staff,
  staffConsoleAssets: true,
  companionAssets: true,
  logLevel: 'silent',
  rateLimitPerMinute: 10_000,
});
registerDemo(app, { db, notifier, accessPassword: 'clave-de-acceso-demo' });

const basic = (pw: string) => ({
  authorization: 'Basic ' + Buffer.from(`demo:${pw}`).toString('base64'),
});
const ok = basic('clave-de-acceso-demo');

// A name of its own per run: the test database keeps what earlier runs created.
const run = String(Date.now() % 1_000_000);
const clinicName = `Clínica Demo de prueba ${run}`;

afterAll(async () => {
  await app.close();
  await db.end();
});

describe('demo mode (invented data, simulated messages)', () => {
  it('asks for the access password before anything, with a constant-time comparison', async () => {
    for (const url of ['/demo', '/staff', '/c', '/api/staff/console', '/demo/api/messages']) {
      const res = await app.inject({ url });
      expect(res.statusCode).toBe(401);
      expect(res.headers['www-authenticate']).toContain('Basic');
    }
    expect((await app.inject({ url: '/demo', headers: basic('otra') })).statusCode).toBe(401);
    expect((await app.inject({ url: '/demo', headers: basic('') })).statusCode).toBe(401);
    expect((await app.inject({ url: '/demo', headers: ok })).statusCode).toBe(200);
  });

  it('puts the demo banner on the staff and companion pages, never on the API', async () => {
    for (const url of ['/staff', '/c', '/c/claim']) {
      const res = await app.inject({ url, headers: ok });
      expect(res.statusCode).toBe(200);
      expect(res.body).toContain('class="demo-banner"');
      expect(res.body).toContain('/demo/demo.css');
      expect(res.headers['content-security-policy']).toContain("script-src 'self'");
    }
    const api = await app.inject({ url: '/demo/api/info', headers: ok });
    expect(api.body).not.toContain('demo-banner');
    expect(api.json<{ password: string }>().password).toBe(DEMO_PASSWORD);
  });

  it('seeds an invented clinic once, and its people can log in', async () => {
    expect((await seedDemo({ db, audit, staff, cases, claims }, clinicName, run)).created).toBe(
      true,
    );
    expect((await seedDemo({ db, audit, staff, cases, claims }, clinicName, run)).created).toBe(
      false,
    );
    const login = await app.inject({
      method: 'POST',
      url: '/api/staff/login',
      payload: { username: 'admision-demo' + run, password: DEMO_PASSWORD },
      headers: ok,
    });
    expect(login.statusCode).toBe(200);
  });

  it('shows the simulated message of the example case, neutral and marked as simulated', async () => {
    const res = await app.inject({ url: '/demo/api/messages', headers: ok });
    const { messages } = res.json<{ messages: { to: string; text: string; link: string }[] }>();
    const sms = messages.find((m) => m.to === '+34600000111');
    expect(sms?.link).toContain('/c/claim#');
    expect(sms?.text).not.toMatch(/Luc[ií]a|Demo/);
    const page = await app.inject({ url: '/demo/demo.js', headers: ok });
    expect(page.body).toContain('SIMULADO');
  });

  it('marks which links still work: a newer link makes the older one "anulado"', async () => {
    const list = async () =>
      (await app.inject({ url: '/demo/api/messages', headers: ok })).json<{
        messages: { to: string; linkState: string }[];
      }>().messages;
    const first = (await list()).find((m) => m.to === '+34600000111');
    expect(first?.linkState).toBe('vigente');
    const c = await db.query<{ id: string; clinic_id: string; staff_id: string }>(
      `SELECT ct.id, pc.clinic_id,
              (SELECT id FROM staff_user WHERE clinic_id = pc.clinic_id AND role = 'admission') AS staff_id
         FROM contact ct JOIN patient_case pc ON pc.id = ct.case_id
        WHERE pc.clinic_id = (SELECT id FROM clinic WHERE name = $1)
        LIMIT 1`,
      [clinicName],
    );
    const row = c.rows[0]!;
    await claims.sendInvite(row.clinic_id, row.staff_id, row.id);
    const after = (await list()).filter((m) => m.to === '+34600000111');
    expect(after.map((m) => m.linkState)).toEqual(['vigente', 'anulado']);
  });

  it('keeps only the latest 50 messages', () => {
    const n = new DemoNotifier();
    for (let i = 0; i < 60; i += 1) {
      void n.send({ to: String(i), language: 'es', text: 't', link: 'l' });
    }
    expect(n.list()).toHaveLength(50);
    expect(n.list()[0]?.to).toBe('59');
  });
});
