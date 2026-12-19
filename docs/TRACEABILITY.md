# Matriz de trazabilidad

Versión 0.1 · 2026-12-19 · Fuente principal de: qué requisito cubre cada parte del código, con qué test y con qué evidencia ([DEVELOPMENT_PLAN §5](DEVELOPMENT_PLAN.md#5-estándares-de-ingeniería-obligatorios)).

Estado: **Hecho** (código y test automático), **Parcial**, **Pendiente**, **Manual/externo** (no automatizable). La evidencia de cada versión son los artefactos de CI `evidence-<commit>` (cobertura y SBOM).

| Requisito | Qué exige | Código | Test | Estado |
|---|---|---|---|---|
| RT-07 | Purga ilegible también en copias | `apps/api/src/crypto/key-service.ts` (clave por caso envuelta), tabla `case_key` | `crypto.test.ts`, `schema.test.ts` › purge cascade | Parcial (falta tarea de purga, hito 3) |
| RT-08 | Sin terceros en la web del acompañante | `apps/api/src/http/security-headers.ts` (CSP sin orígenes externos) | `app.test.ts` › security headers | Parcial (falta la web, hito 1) |
| RT-10 | Auditoría seudonimizada, sin datos de salud | `apps/api/src/audit/audit.ts`, tabla `audit_event` solo-añadir | `audit.test.ts`, `schema.test.ts` › append-only | Hecho |
| RT-11 | Datos y claves separados por clínica | Clave de clínica derivada por clínica (`LocalKeyService`) | `crypto.test.ts` › another clinic | Parcial (falta control de acceso por clínica en la API) |
| RT-12 | Ningún secreto en el repositorio | `.gitignore`, `.env.example` sin valores, gitleaks en CI | CI `secrets` | Hecho |
| RT-13 | WhatsApp apagable por clínica | `clinic.whatsapp_enabled` falso por defecto | `schema.test.ts` › WhatsApp off | Parcial (falta el adaptador) |
| D-014 | La clínica solo puede acortar 4 h | `clinic.access_ttl_minutes` ≤ 240 | `schema.test.ts` › 4 h | Hecho |
| D-017 | 1 principal + 2 secundarios | Índice `contact_one_primary`, disparador `contact_limit` | `schema.test.ts` › contacts | Hecho |
| F-01 | Una autorización activa por caso | Índice `patient_authorization_one_active` | `schema.test.ts` › authorisation | Parcial (falta la API, hito 1) |
| ASVS V13/V14 | Configuración segura y cabeceras | `config.ts` (validación, sin producción), `security-headers.ts` | `config.test.ts`, `app.test.ts` | Hecho |
| ASVS V16 | Errores y registros sin datos sensibles | `app.ts` (serializadores sin cuerpos, errores genéricos) | `app.test.ts` › no leaks | Hecho |
| A2, A8, A15 (final) | Ver [marco técnico §8](TECHNICAL_FRAMEWORK_ES.md#8-plan-de-pruebas-de-abuso) | — | — | Manual/externo |
