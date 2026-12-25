# ADR 0013 · Modo demo con datos inventados

- Fecha: 2026-12-25 · Estado: **Herramienta de prototipo**, no una decisión de producto. Pedida por Mauricio (25-dic: «sí empezaría», con datos inventados y avisos simulados claramente identificados, separada del flujo de piloto).
- Objetivo: que una persona pueda **probar como usuario** (personal, paciente y acompañante) sin teléfono real y sin conectarse a ninguna clínica.

## Qué es

- Arranque aparte (`src/demo/main.ts`, `npm run demo`), distinto del `main.ts` del piloto, que no se toca.
- Clínica «Clínica Demo WardBell» con cuatro cuentas inventadas (dirección, admisión, enfermería, mostrador), catálogo de ocho estados, lugares y demoras de ejemplo y un caso de ejemplo con una invitación pendiente. La contraseña común se publica en la propia página de demo: solo abre la demo.
- **Los SMS no salen.** Un notificador de demo guarda los últimos 50 en memoria y la página `/demo` los muestra con la marca «SIMULADO» y un enlace para abrirlos. La consola ya avisa de que el envío es simulado.
- Una franja «DEMO · datos inventados · SMS simulados» se inyecta en las páginas del personal y del acompañante, no en la API. Los textos de las pantallas no cambian.
- Puerta de acceso: si se define `DEMO_ACCESS_PASSWORD`, el navegador pide contraseña antes de cualquier ruta. **Es obligatoria fuera de `localhost`**; sin ella el arranque se niega.

## Límites

- Clave de cifrado local y entorno de desarrollo: no es un sistema de producción ni vale para datos reales ([D-022](../DECISION_LOG.md#d-022)).
- En HTTP solo funciona en `localhost`; para usarlo desde un móvil hace falta una dirección con HTTPS (las cookies seguras y la clave del dispositivo lo exigen).
- No hay reinicio automático de los datos: para empezar de cero se recrea la base.
- Publicarlo en internet requiere un alojamiento con PostgreSQL y una cuenta a nombre de Mauricio; aún no se ha elegido ni creado nada.
