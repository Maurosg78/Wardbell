import type { AuditLog } from '../audit/audit.js';
import type { CaseService } from '../cases/case-service.js';
import type { ClaimService } from '../claims/claim-service.js';
import type { Db } from '../db/pool.js';
import type { StaffSessionService } from '../staff/staff-session-service.js';

/**
 * DEMO ONLY: an invented clinic, invented people, an invented catalogue. The password is
 * published on the demo page on purpose; it opens nothing but this demo. Idempotent: if the
 * demo clinic exists nothing is added.
 */
export const DEMO_CLINIC = 'Clínica Demo WardBell';
export const DEMO_PASSWORD = 'WardBell-demo-2026';
export const DEMO_USERS = [
  { username: 'admin-demo', name: 'Dirección Demo', role: 'clinic_admin' },
  { username: 'admision-demo', name: 'Ana Admisión', role: 'admission' },
  { username: 'enfermeria-demo', name: 'Nuria Enfermería', role: 'nurse' },
  { username: 'mostrador-demo', name: 'Marta Mostrador', role: 'desk' },
] as const;

export type DemoDeps = {
  db: Db;
  audit: AuditLog;
  staff: StaffSessionService;
  cases: CaseService;
  claims: ClaimService;
};

export async function seedDemo(
  d: DemoDeps,
  clinicName: string = DEMO_CLINIC,
  usernameSuffix = '',
): Promise<{ created: boolean }> {
  const exists = await d.db.query('SELECT 1 FROM clinic WHERE name = $1', [clinicName]);
  if (exists.rowCount) return { created: false };

  const clinic = await d.db.query<{ id: string }>(
    `INSERT INTO clinic (name, unit_name, contact_phone, bell_enabled)
     VALUES ($1, 'CMA (demo)', '+34 600 000 000', true) RETURNING id`,
    [clinicName],
  );
  const clinicId = clinic.rows[0]?.id;
  if (!clinicId) throw new Error('clinic insert returned no id');

  const ids: Record<string, string> = {};
  const first = DEMO_USERS[0];
  const adminRow = await d.db.query<{ id: string }>(
    `INSERT INTO staff_user (clinic_id, role, display_name) VALUES ($1, $2, $3) RETURNING id`,
    [clinicId, first.role, first.name],
  );
  const adminId = adminRow.rows[0]?.id;
  if (!adminId) throw new Error('admin insert returned no id');
  ids[first.username] = adminId;
  for (const u of DEMO_USERS.slice(1)) {
    ids[u.username] = (await d.staff.createUser(clinicId, adminId, u.name, u.role)).staffId;
  }
  for (const u of DEMO_USERS) {
    const staffId = ids[u.username];
    if (!staffId) throw new Error('missing demo user');
    const { code } = await d.staff.issueEnrollment(clinicId, adminId, staffId);
    await d.staff.activate(code, u.username + usernameSuffix, DEMO_PASSWORD);
  }

  const statuses: readonly [string, 'info' | 'action', string, string][] = [
    ['admitted', 'info', 'Ingresado', 'Admitted'],
    ['in_prep', 'info', 'En preparación', 'Getting ready'],
    ['in_or', 'info', 'En quirófano', 'In the operating room'],
    ['surgery_done', 'info', 'Intervención finalizada', 'Procedure finished'],
    ['in_recovery', 'info', 'En recuperación', 'In recovery'],
    ['delay', 'info', 'La intervención se retrasa', 'The procedure is running late'],
    ['come_to_desk', 'action', 'Acérquese al mostrador', 'Please come to the front desk'],
    ['ready_to_leave', 'action', 'Ya puede recoger a la persona', 'You can come and collect them'],
  ];
  let order = 1;
  for (const [code, kind, es, en] of statuses) {
    await d.db.query(
      `INSERT INTO catalog_status (clinic_id, code, kind, label_es, label_en, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [clinicId, code, kind, es, en, order++],
    );
  }
  await d.db.query(
    `INSERT INTO variable_option (clinic_id, variable, code, label_es, label_en, sort_order,
        directions_es, directions_en, purpose_es, purpose_en, go_now)
     VALUES ($1,'place','desk','Mostrador','Front desk',1,
        'Planta baja, junto a la entrada','Ground floor, by the entrance',
        'Para recoger el informe de alta','To collect the discharge report',true),
            ($1,'place','recovery_room','Sala de recuperación','Recovery room',2,
        'Primera planta, a la derecha','First floor, on the right',
        'Para acompañar a la persona','To be with the person',false)`,
    [clinicId],
  );
  await d.db.query(
    `INSERT INTO variable_option (clinic_id, variable, code, label_es, label_en, sort_order)
     VALUES ($1,'delay','15min','Unos 15 minutos','About 15 minutes',1),
            ($1,'delay','30min','Unos 30 minutos','About 30 minutes',2)`,
    [clinicId],
  );

  // One invented case with a pending invitation, so the companion side can be tried at once.
  const admissionId = ids['admision-demo'];
  if (!admissionId) throw new Error('missing admission user');
  const made = await d.cases.createCase({
    clinicId,
    staffId: admissionId,
    firstName: 'Lucía',
    lastInitial: 'G',
    authorization: {
      grantedBy: 'Paciente (demo)',
      textVersion: 'v0.2-borrador',
      channel: 'tablet',
    },
    contacts: [
      { phone: '+34600000111', role: 'primary', language: 'es', name: 'Persona de ejemplo' },
    ],
  });
  const contact = made.contacts[0];
  if (contact) await d.claims.sendInvite(clinicId, admissionId, contact.contactId);
  return { created: true };
}
