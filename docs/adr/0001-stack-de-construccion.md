# ADR 0001 · Stack de construcción del prototipo

- Fecha: 2026-12-19 · Estado: **Provisional** ([D-022](../DECISION_LOG.md#d-022), [D-028](../DECISION_LOG.md#d-028))
- Contexto: hace falta un stack portable a todas las opciones de alojamiento del [marco técnico §4.1](../TECHNICAL_FRAMEWORK_ES.md#41-alojamiento), apto para un equipo pequeño y auditable.
- Decisión provisional: TypeScript 6 en modo estricto, Node.js 22 LTS, Fastify 5, PostgreSQL 16 con SQL explícito (sin ORM) y migraciones versionadas reversibles, Zod 4 para validar entradas y configuración, Vitest para tests contra PostgreSQL real.
- Motivo: pocas dependencias, todas mantenidas y populares; SQL visible para auditar qué datos se tratan; PostgreSQL está gestionado en todas las nubes candidatas.
- Qué puede cambiarla: la revisión de seguridad o la matriz frente a RT-01..RT-13; la persona responsable técnica.
- Versiones fijadas a propósito (22-dic): TypeScript se queda en 6.0.x porque `typescript-eslint` 8.x exige TypeScript anterior a 6.1 y una subida mayor rompe `npm ci` (lo comprobó la CI en el PR de Dependabot que proponía la 7.1.2). `@types/node` se queda en la línea 22 porque el entorno de ejecución es Node 22 LTS. Dependabot ignora esas subidas mayores hasta que `typescript-eslint` admita TypeScript 7 y se decida cambiar de Node.
