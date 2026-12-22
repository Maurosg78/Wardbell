# Plan de desarrollo del prototipo del MVP

Versión 0.1 · 2026-12-19 · Estado: **Confirmado como plan de trabajo** ([D-028](DECISION_LOG.md#d-028)) · Fuente principal de: estrategia de escritura de código, orden de construcción, estándares de ingeniería obligatorios y límites del prototipo.

Este plan no cambia el alcance ([MVP_SCOPE.md](MVP_SCOPE.md)) ni elige proveedores ([D-022](DECISION_LOG.md#d-022)). Revisado en tres rondas por un colega revisor antes de aprobarse.

## 1. Punto de partida

- Mauricio autorizó empezar el prototipo el 19-dic-2026, partiendo de sus observaciones clínicas ([D-020](DECISION_LOG.md#d-020)). Dar la base documental por revisada sigue pendiente de su confirmación ([D-021](DECISION_LOG.md#d-021)).
- El código vive en este repositorio público hasta tener un MVP viable; se cerrará antes de lanzarlo ([D-027](DECISION_LOG.md#d-027)).
- **Todo lo que se construya antes de la revisión legal y de seguridad es un prototipo con datos inventados.** Programar algo no lo convierte en decisión: ningún `D-###` cambia de estado por estar implementado, y la revisión puede obligar a cambiarlo o a descartarlo.

## 2. Qué se puede construir ya y qué espera

| Se construye como prototipo, con datos inventados | Espera a la revisión legal y de seguridad |
|---|---|
| Modelo de datos ([marco técnico §5.1](TECHNICAL_FRAMEWORK_ES.md#51-entidades)), sin plazos de retención fijados | Alojamiento, región, gestor de claves real y proveedores de WhatsApp y SMS |
| Credenciales QR y acceso detrás de una interfaz ([D-018](DECISION_LOG.md#d-018)) | Valores definitivos de caducidad del QR, código corto y límite de dispositivos ([Q-15](RISKS_AND_OPEN_QUESTIONS.md#q-15), [Q-21](RISKS_AND_OPEN_QUESTIONS.md#q-21)) |
| Purga por destrucción de la clave del caso con un gestor de claves local de pruebas | Plazos de retención de auditoría y copias; entrega de la autorización a la clínica |
| Pruebas de abuso automatizables | Cualquier despliegue fuera del entorno local o con teléfonos reales |

Se mantiene una lista de piezas provisionales (en `docs/adr/`) que dice, para cada una, qué pregunta de la revisión puede cambiarla.

## 3. Qué depende de las observaciones clínicas

| Duda | Fuente | Decisión que se toma | Si sigue abierta |
|---|---|---|---|
| ¿Tablet compartida o dispositivo por persona? (RT-09) | Observaciones de Mauricio; después, la clínica | Modelo de sesión del personal y tiempo de bloqueo | No se construye la versión definitiva; en desarrollo se usa una configuración temporal restrictiva (sesión individual, bloqueo corto) que solo vale para pruebas |
| ¿Quién atiende la Campana y qué pasa si sigue pendiente? ([Q-01](RISKS_AND_OPEN_QUESTIONS.md#q-01), [Q-07](RISKS_AND_OPEN_QUESTIONS.md#q-07)) | Observaciones de Mauricio; cada clínica lo firma | Rol que responde y escalado | La Campana (hito B) no se empieza |
| ¿Qué estados, lugares y demoras hacen falta? ([Q-16](RISKS_AND_OPEN_QUESTIONS.md#q-16), [D-008](DECISION_LOG.md#d-008)) | Observaciones de Mauricio; la supervisora de cada clínica lo revisa. Punto de partida: la inferencia por validar de la [nota de investigación](research/2026-12-19-flujo-cma-estados.md) | Catálogo base de ejemplo | Catálogo mínimo de 4 estados (Q-16) |
| ¿Quién crea el caso y cuándo se pide la autorización? (F-01, [Q-23](RISKS_AND_OPEN_QUESTIONS.md#q-23), [Q-25](RISKS_AND_OPEN_QUESTIONS.md#q-25)) | Observaciones de Mauricio | Rol y momento del alta del caso y del QR | El flujo de Admisión (hito A) espera |

## 4. Principios

1. Stack de construcción y proveedores se deciden por separado. Lo que afecte a seguridad, residencia de datos, claves, sesiones o auditoría es provisional hasta la revisión.
2. Canal (WhatsApp/SMS), gestor de claves y almacenamiento empiezan con implementaciones de prueba detrás de una interfaz.
3. Cada escenario de abuso (A1-A18 del [marco técnico §8](TECHNICAL_FRAMEWORK_ES.md#8-plan-de-pruebas-de-abuso)) se prueba con su criterio y evidencia; se automatiza cuando sea viable. A2 (foto del QR con aprobación humana), A8 (previsualización en apps reales) y la evidencia final de A15 (con los proveedores elegidos) necesitan prueba manual o externa. Ninguna prueba sustituye la revisión de seguridad externa.
4. Solo datos inventados en todos los entornos hasta cumplir [PILOT_PLAN §5](PILOT_PLAN.md#5-criterios-de-entrada-antes-del-primer-caso-real).
5. Lo que depende de cada clínica (catálogo, lugares, demoras, parámetros de la Campana, caducidad) es configuración, no código.
6. Cambios pequeños, cada uno enlazado a su `F-##` y `D-###`. Web del acompañante en ES/EN desde el principio ([D-012](DECISION_LOG.md#d-012)); consola del personal en español.

## 5. Estándares de ingeniería obligatorios

Se aplican desde la primera línea. Un cambio que no los cumpla no se integra.

- **Seguridad de aplicación:** OWASP ASVS nivel 2 como lista de requisitos verificables; OWASP Top 10 y OWASP Cheat Sheets (sesiones, autenticación, CSRF, cabeceras, almacenamiento criptográfico). Modelo de amenazas STRIDE de una página antes de cada hito que toque credenciales o datos personales.
- **Privacidad desde el diseño (art. 25 RGPD):** minimización; cifrado en tránsito y de los campos personales en reposo con la clave del caso; registros y errores sin datos personales ni cuerpos de petición.
- **Credenciales:** tokens de 128 bits de un generador criptográfico; solo su hash en la base de datos; comparación en tiempo constante; nada se concede ni se consume con un GET.
- **Repositorio público:** ningún secreto, clave, dato real ni teléfono real. Escaneo de secretos en CI y en local antes de cada commit.
- **Cadena de suministro:** dependencias mínimas y fijadas con lockfile; auditoría de dependencias y análisis estático (SAST) en CI; actualizaciones automáticas revisadas; inventario de dependencias (SBOM) por versión.
- **Flujo de trabajo:** rama principal protegida; todo entra por pull request con CI en verde y revisión; commits convencionales; Mauricio ve el diff antes de cada subida.
- **Calidad:** TypeScript en modo estricto; linter y formateador; tests unitarios, de integración contra PostgreSQL real y de extremo a extremo para cada flujo `F-##`; migraciones versionadas.
- **Accesibilidad e idioma:** WCAG 2.1 AA ([F-05](MVP_SCOPE.md#f-05-web-del-acompañante)) con pruebas automáticas y revisión manual; textos ES/EN fuera del código.
- **Web del acompañante:** sin scripts, fuentes ni analítica de terceros (RT-08); política de seguridad de contenidos (CSP) estricta.
- **Operación:** configuración por variables de entorno (12-factor); registros estructurados; decisiones técnicas como ADR en `docs/adr/`, enlazadas al DECISION_LOG.
- **Preparado para auditoría externa** (nivel de firmas como Deloitte o Bureau Veritas, petición de Mauricio): matriz de trazabilidad requisito (`F-##`, `RT-##`, `A#`, control ASVS) → código → test → evidencia; cada pull request deja registro de qué cambia, quién lo revisó y qué pruebas pasaron; las evidencias de CI (resultados de tests, cobertura, SAST, auditoría de dependencias, SBOM) se conservan por versión; cobertura mínima del 80 % de líneas en el dominio y del 100 % de las reglas de acceso y purga; controles organizados para poder mapearse a ISO/IEC 27001:2022 Anexo A y al ENS si la clínica lo pide.

## 6. Stack de construcción (provisional)

TypeScript, Node.js LTS, PostgreSQL (portable a todas las opciones de alojamiento del [marco técnico §4.1](TECHNICAL_FRAMEWORK_ES.md#41-alojamiento)), una API propia y dos webs (consola del personal y web del acompañante), con tiempo real mediante eventos del servidor (SSE). Sin plataforma gestionada (BaaS) mientras dure la revisión. Se revisa con una matriz frente a RT-01 a RT-13 antes de la revisión de seguridad.

## 7. Orden de construcción

**No dependen de las observaciones** (se apoyan en D-010, D-016, D-017, D-018):
- **Hito 0.** Esqueleto, CI con los controles del §5, modelo de datos y registro de auditoría.
- **Hito 1.** Base técnica en local con casos ficticios: reglas del caso y de su autorización (sin autorización no hay QR ni avisos; revocar corta el acceso), mostrar un estado al acompañante (F-05, F-06), revocar (A3, A4), aviso neutro con adaptador de prueba (F-04). No implementa quién crea el caso ni cuándo: eso es el hito A.
- **Hito 2.** QR de un solo uso con código corto y aprobación en tablet (F-02), dispositivo vinculado, invitación y cambio de principal (F-03). A1-A8 automatizables.
- **Hito 3.** Caducidad y purga (F-10), con prueba local de purga. No es la evidencia de A15.

**Dependen de las observaciones** (solo cuando la decisión del §3 está cerrada):
- **Hito A.** Sesión del personal en la tablet y flujo de Admisión.
- **Hito B.** Campana (F-08), avisos de acción (F-07), variables (F-09) y "Me faltó un estado" (F-11).

**Antes de datos reales:** proveedores elegidos tras la revisión, adaptadores reales, entorno en la UE, A1-A18 con evidencia (A15 final con los proveedores elegidos), accesibilidad verificada y revisión de seguridad externa.

## 8. Estimación

Sin calendario comprometido. Se mide el tiempo real del hito 1 y, con ese dato, se estima el resto separando construcción, revisión y correcciones.

## Historial de este documento

| Fecha | Versión | Cambio |
|---|---|---|
| 2026-12-19 | 0.1 | Primera versión a partir de la propuesta v2.2, revisada por un colega, y de la autorización de Mauricio para programar. |
