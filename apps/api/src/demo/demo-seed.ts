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

  // Which places and delays go with each status (D-035): "En quirófano" never offers the desk.
  type Seed = {
    code: string;
    kind: 'info' | 'action';
    es: string;
    en: string;
    places: readonly string[] | 'none';
    delay: boolean;
  };
  const statuses: readonly Seed[] = [
    {
      code: 'admitted',
      kind: 'info',
      es: 'Ingresado',
      en: 'Admitted',
      places: 'none',
      delay: false,
    },
    {
      code: 'in_prep',
      kind: 'info',
      es: 'En preparación',
      en: 'Getting ready',
      places: 'none',
      delay: false,
    },
    {
      code: 'in_or',
      kind: 'info',
      es: 'En quirófano',
      en: 'In the operating room',
      places: 'none',
      delay: false,
    },
    {
      code: 'surgery_done',
      kind: 'info',
      es: 'Intervención finalizada',
      en: 'Procedure finished',
      places: 'none',
      delay: false,
    },
    {
      code: 'in_recovery',
      kind: 'info',
      es: 'En recuperación',
      en: 'In recovery',
      places: ['recovery_room'],
      delay: false,
    },
    {
      code: 'delay',
      kind: 'info',
      es: 'La intervención se retrasa',
      en: 'The procedure is running late',
      places: 'none',
      delay: true,
    },
    {
      code: 'come_to_desk',
      kind: 'action',
      es: 'Acérquese al mostrador',
      en: 'Please come to the front desk',
      places: ['desk'],
      delay: false,
    },
    {
      code: 'ready_to_leave',
      kind: 'action',
      es: 'Ya puede recoger a la persona',
      en: 'You can come and collect them',
      places: ['desk', 'recovery_room'],
      delay: false,
    },
  ];
  const statusIds: Record<string, string> = {};
  let order = 1;
  for (const st of statuses) {
    const r = await d.db.query<{ id: string }>(
      `INSERT INTO catalog_status (clinic_id, code, kind, label_es, label_en, sort_order, place_policy, delay_policy)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        clinicId,
        st.code,
        st.kind,
        st.es,
        st.en,
        order++,
        st.places === 'none' ? 'none' : 'listed',
        st.delay ? 'any' : 'none',
      ],
    );
    const id = r.rows[0]?.id;
    if (!id) throw new Error('status insert returned no id');
    statusIds[st.code] = id;
  }
  // A place says only where it is. It carries no purpose and no "go now": what the companion
  // is asked to do is said by the status ("Acérquese al mostrador"), never by the place, or
  // the same line would follow every status that uses that place.
  await d.db.query(
    `INSERT INTO variable_option (clinic_id, variable, code, label_es, label_en, sort_order,
        directions_es, directions_en)
     VALUES ($1,'place','desk','Mostrador','Front desk',1,
        'Planta baja, junto a la entrada','Ground floor, by the entrance'),
            ($1,'place','recovery_room','Sala de recuperación','Recovery room',2,
        'Primera planta, a la derecha','First floor, on the right')`,
    [clinicId],
  );
  await d.db.query(
    `INSERT INTO variable_option (clinic_id, variable, code, label_es, label_en, sort_order)
     VALUES ($1,'delay','15min','Unos 15 minutos','About 15 minutes',1),
            ($1,'delay','30min','Unos 30 minutos','About 30 minutes',2)`,
    [clinicId],
  );

  for (const st of statuses) {
    if (st.places === 'none') continue;
    for (const place of st.places) {
      await d.db.query(
        `INSERT INTO status_place (status_id, place_option_id)
         SELECT $1, id FROM variable_option WHERE clinic_id = $2 AND variable = 'place' AND code = $3`,
        [statusIds[st.code], clinicId, place],
      );
    }
  }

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
