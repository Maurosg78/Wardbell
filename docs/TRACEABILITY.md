# Matriz de trazabilidad

Versión 0.1 · 2026-12-19 · Fuente principal de: qué requisito cubre cada parte del código, con qué test y con qué evidencia ([DEVELOPMENT_PLAN §5](DEVELOPMENT_PLAN.md#5-estándares-de-ingeniería-obligatorios)).

Estado: **Hecho** (código y test automático), **Parcial**, **Pendiente**, **Manual/externo** (no automatizable). La evidencia de cada versión son los artefactos de CI `evidence-<commit>` (cobertura y SBOM).

| Requisito | Qué exige | Código | Test | Estado |
|---|---|---|---|---|
| RT-07 | Purga ilegible también en copias | `crypto/key-service.ts` (clave por caso), `purge/purge-service.ts` (`purgeExpired`) | `purge.test.ts` › purge, `crypto.test.ts` | Parcial: la base viva queda limpia; las copias no, mientras la clave viva en la misma base ([R-18](RISKS_AND_OPEN_QUESTIONS.md#3-riesgos)) |
| F-10 / D-014 | Alta, caducidad ≤ 4 h; entrega de la autorización en dos fases (preparada por un rol permitido, recepción declarada por un empleado autenticado con el SHA-256 del contenido) antes de purgar; la auditoría conserva tras la purga el identificador de la exportación y su huella como evidencia derivada y seudonimizada (sin campos personales directos, no anónima; retención a decidir con el DPD) | `PurgeService.discharge`, `prepareExport`, `confirmReceipt`, `purgeExpired`; tabla `authorization_export` | `purge.test.ts` › hand-over (roles, hash erróneo, identificador inválido, reintento, exportación obsoleta, sin autorización, TTL > 4 h); › purge (evidencia en la auditoría tras la purga); `audit.test.ts` (formato exacto de la evidencia) | Parcial (canal de entrega y procedimiento de la clínica pendientes del DPD; roles provisionales; falta la tarea periódica) |
| A15 (local) | Tras purgar no queda nombre ni teléfono | `PurgeService.purgeExpired` | `purge.test.ts` › volcado de todas las tablas | Hecho en local; evidencia final con proveedores, manual/externa |
| RT-08 | Sin terceros en la web del acompañante | `apps/api/src/http/security-headers.ts` (CSP sin orígenes externos) | `app.test.ts` › security headers | Parcial (falta la web, hito 1) |
| RT-10 | Auditoría seudonimizada, sin datos de salud | `apps/api/src/audit/audit.ts`, tabla `audit_event` solo-añadir | `audit.test.ts`, `schema.test.ts` › append-only | Hecho |
| RT-11 | Datos y claves separados por clínica | Clave por clínica (`LocalKeyService`); toda consulta del servicio filtra por `clinic_id` | `crypto.test.ts` › another clinic; `cases.test.ts` › RT-11 | Parcial (falta sesión del personal, hito A) |
| RT-12 | Ningún secreto en el repositorio | `.gitignore`, `.env.example` sin valores, gitleaks en CI | CI `secrets` | Hecho |
| RT-13 | WhatsApp apagable por clínica | `clinic.whatsapp_enabled` falso por defecto | `schema.test.ts` › WhatsApp off | Parcial (falta el adaptador) |
| D-014 | La clínica solo puede acortar 4 h | `clinic.access_ttl_minutes` ≤ 240 | `schema.test.ts` › 4 h | Hecho |
| D-017 | 1 principal + 2 secundarios | Índice `contact_one_primary`, disparador `contact_limit` | `schema.test.ts` › contacts | Hecho |
| F-01 | Caso con autorización; sin ella no hay avisos; revocar corta el acceso | `cases/case-service.ts` (`createCase`, `revokeAuthorization`), índice `patient_authorization_one_active` | `cases.test.ts` › createCase, A4 | Parcial (base técnica; flujo de Admisión en hito A) |
| F-04 / RT-02 / RT-03 | Aviso neutro con enlace genérico, sin datos ni token | `notify/notifier.ts` (`neutralMessage`, `FakeNotifier`) | `cases.test.ts` › neutral text | Parcial (adaptadores reales tras la revisión) |
| F-05 | Línea de tiempo ES/EN con nombre de pila y código | `companion/companion-service.ts`, `GET /api/companion/timeline` | `cases.test.ts` › timeline | Parcial (falta la web) |
| F-06 / D-009 | Solo estados del catálogo de la clínica; deshacer 5 s | `CaseService.sendStatus`, `undoStatus` | `cases.test.ts` › sendStatus, undo | Hecho (lado servidor) |
| RT-04 | Un GET no concede ni cambia nada | `GET /api/companion/timeline` solo lee | `cases.test.ts` › timeline | Hecho para esta ruta |
| RT-06 / A3 / A4 / A6 | Eliminar contacto, revocar autorización o caducar corta el acceso en el siguiente intento | `CompanionService.resolveSession` (sin caché) | `cases.test.ts` › A3, A4, A6 | Hecho |
| ASVS V13/V14 | Configuración segura y cabeceras | `config.ts` (validación, sin producción), `security-headers.ts` | `config.test.ts`, `app.test.ts` | Hecho |
| ASVS V16 | Errores y registros sin datos sensibles | `app.ts` (serializadores sin cuerpos, errores genéricos) | `app.test.ts` › no leaks | Hecho |
| F-02 / D-018 / RT-05 | QR de un solo uso con aprobación en tablet por código corto; credencial distinta del acceso | `claims/claim-service.ts`, `POST /api/claim/request`, `POST /api/claim/poll` | `claims.test.ts` › QR claim | Parcial (falta la web y las rutas del personal, hito A) |
| F-03 | Promover a un secundario a principal | `ClaimService.promoteToPrimary` | `claims.test.ts` › F-03 | Hecho (servicio) |
| Q-15 (P) | Máximo 2 dispositivos por contacto | `ClaimService` (`maxDevicesPerContact`) | `claims.test.ts` › device limit | Hecho (valor provisional) |
| A1 | Un enlace reenviado no da acceso | Aviso sin token; invitación de un solo uso | `cases.test.ts` › neutral text; `claims.test.ts` › forwarded invitation | Hecho |
| A2 | QR fotografiado | Código corto + rechazo del resto; caducidad 15 min | `claims.test.ts` › A2 | Parcial (falta la prueba manual con personas) |
| A5 | Revocar un móvil perdido | `ClaimService.revokeDevice` | `claims.test.ts` › A5 | Hecho (servicio) |
| A7 | Intentos con enlaces inventados | Límite de peticiones global y de 10/min en reclamación; respuesta única 404 | `app.test.ts`, `claims.test.ts` › A7 | Hecho |
| A8 | Previsualización de enlaces | Sin rutas GET de reclamación; token en el fragmento | `claims.test.ts` › A8 | Parcial (falta la prueba manual en apps reales) |
| A2, A8, A15 (final) | Ver [marco técnico §8](TECHNICAL_FRAMEWORK_ES.md#8-plan-de-pruebas-de-abuso) | — | — | Manual/externo |
| D-030 / F-03 | Admisión crea el caso con la sesión del personal; la clínica y la persona salen de la sesión | `staff/staff-session-service.ts`, `POST /api/staff/cases` | `staff.test.ts` › rutas | Parcial (identificación real del personal pendiente, [ADR 0004](adr/0004-sesion-del-personal.md)) |
| RT-05 (tablet) | Emitir el QR y aprobar el móvil desde la tablet con sesión, por rol | `POST /api/staff/contacts/:id/claim-qr`, `POST /api/staff/claims/approve` | `staff.test.ts` › flujo completo | Parcial (falta la web de la tablet) |
| Sesión del personal | Código de un solo uso, bloqueo a los 5 min, 8 h, una sesión por persona (bloqueo por empleado e índice único), solo hashes; provisión por `POST /api/staff/enrollments` | `StaffSessionService`, migración 0005 | `staff.test.ts` › enrolment, sesión, concurrencia, baja y reactivación, y provisión | Hecho como prototipo; valores provisionales |
| D-001 / Q-28 | Datos del caso desde HL7 v2 o FHIR solo como borrador mínimo que confirma Admisión | `intake/hl7v2.ts`, `intake/fhir.ts`, `intake/admission-draft.ts` | `intake.test.ts` | Lectores acotados a ejemplos inventados, no conectores validados; sin conexión ([ADR 0005](adr/0005-origen-de-datos-del-caso.md)) |
