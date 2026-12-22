# WardBell

WardBell acompaña al acompañante durante la espera de una intervención: el equipo de la clínica envía estados logísticos predefinidos y el familiar los ve en el móvil sin instalar nada.

**Estado del repositorio:** documentación y, desde el 19-dic-2026, un prototipo en construcción que solo usa datos inventados ([plan de desarrollo](docs/DEVELOPMENT_PLAN.md)). No trata datos reales. Proveedores y despliegue siguen sin elegir.

Empieza por [`docs/README.md`](docs/README.md).

## Desarrollo local

Requisitos: Node.js 22 y PostgreSQL 16. Solo datos inventados.

```bash
npm ci
cp .env.example .env   # rellena las dos claves con valores aleatorios locales
npm run migrate
npm test               # necesita TEST_DATABASE_URL o la base local wardbell_test
npm run lint && npm run typecheck
```

Estándares obligatorios: [docs/DEVELOPMENT_PLAN.md §5](docs/DEVELOPMENT_PLAN.md). Trazabilidad: [docs/TRACEABILITY.md](docs/TRACEABILITY.md). Seguridad: [SECURITY.md](SECURITY.md).
