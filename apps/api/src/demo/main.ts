import { AuditLog } from '../audit/audit.js';
import { BellService } from '../bell/bell-service.js';
import { CaseService } from '../cases/case-service.js';
import { ClaimService } from '../claims/claim-service.js';
import { CompanionService } from '../companion/companion-service.js';
import { loadConfig } from '../config/config.js';
import { ConsoleService } from '../console/console-service.js';
import { LocalKeyService } from '../crypto/key-service.js';
import { createPool } from '../db/pool.js';
import { migrateUp } from '../db/migrate.js';
import { buildApp } from '../http/app.js';
import { ReminderService } from '../reminders/reminder-service.js';
import { StaffSessionService } from '../staff/staff-session-service.js';
import { StationService } from '../station/station-service.js';
import { DemoNotifier } from './demo-notifier.js';
import { registerDemo } from './demo-routes.js';
import { seedDemo } from './demo-seed.js';

/**
 * DEMO ENTRY POINT (apart from the pilot's `main.ts`). Wires every service with invented
 * data and a notifier that sends nothing. Never for real data: the key is the local one.
 *   DEMO_ACCESS_PASSWORD   password asked by the browser before anything (required off localhost)
 *   DEMO_HOST              address to listen on (default 127.0.0.1)
 *   DEMO_PUBLIC_URL        base of the links in the simulated SMS (default http://localhost:PORT)
 */
const config = loadConfig();
const host = process.env.DEMO_HOST ?? '127.0.0.1';
const accessPassword = process.env.DEMO_ACCESS_PASSWORD;
const loopback = host === '127.0.0.1' || host === 'localhost' || host === '::1';
if (!loopback && !accessPassword) {
  throw new Error('DEMO_ACCESS_PASSWORD is required when the demo listens beyond this machine.');
}

const db = createPool(config.databaseUrl);
await migrateUp(db);
const keys = new LocalKeyService(config.localMasterKey);
const audit = new AuditLog(config.auditPseudonymKey);
const notifier = new DemoNotifier();
const publicBaseUrl = process.env.DEMO_PUBLIC_URL ?? `http://localhost:${String(config.port)}`;
const base = { db, keys, audit, notifier, publicBaseUrl };

const staff = new StaffSessionService({ db, audit });
const bell = new BellService(db, audit);
const reminders = new ReminderService(db);
const cases = new CaseService(base);
const claims = new ClaimService(base);

const app = await buildApp({
  db,
  staff,
  cases,
  claims,
  bell,
  reminders,
  companion: new CompanionService(db, keys),
  console: new ConsoleService({ db, keys, bell, reminders }),
  station: new StationService({ db, audit }),
  staffConsoleAssets: true,
  companionAssets: true,
});
registerDemo(app, { db, notifier, ...(accessPassword ? { accessPassword } : {}) });
await seedDemo({ db, audit, staff, cases, claims });

const shutdown = async (): Promise<void> => {
  await app.close();
  await db.end();
};
process.once('SIGTERM', () => void shutdown());
process.once('SIGINT', () => void shutdown());

await app.listen({ port: config.port, host });
process.stdout.write(`WardBell DEMO (invented data, simulated SMS): ${publicBaseUrl}/demo\n`);
