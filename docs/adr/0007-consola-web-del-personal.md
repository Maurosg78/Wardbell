# ADR 0007 · Consola web del personal (primer tramo)

- Fecha: 2026-12-22 · Estado: **Provisional, solo con datos inventados** ([D-022](../DECISION_LOG.md#d-022), [D-031](../DECISION_LOG.md#d-031))
- Contexto: Mauricio quiere una consola web para la tablet o el PC compartido del puesto de enfermería, con entrada por usuario y clave ([ADR 0006](0006-acceso-del-personal-usuario-y-clave.md)).
- Implementado:
  - Tres ficheros estáticos en `/staff` (HTML, JS y CSS), sin dependencias, sin scripts ni estilos en línea y sin terceros: la CSP estricta existente se aplica sin cambios. Se sirven solo si `staffConsoleAssets` está activo; las rutas son tres nombres fijos, nunca una ruta de la petición.
  - Todo el contenido entra con `textContent`; está prohibido construir HTML con datos (regla de ESLint y prueba).
  - `GET /api/staff/console`: una lectura con los casos abiertos de la clínica (nombre de pila y código público), el catálogo, las Campanas pendientes y los recordatorios. Sin teléfonos ni apellidos. La clínica sale de la sesión.
  - Pantalla: entrada y primer acceso con código, lista de casos, enviar estado con lugar y demora opcionales, deshacer 5 s, Campana (punto ámbar, sin sonido, «también en el mostrador» a los 10 min), recordatorios y alta de caso para Admisión. Quien contesta la Campana lo hace al enviar el estado (dos toques). Solo español por ahora.
- **Decisión abierta de diseño (nueva Q-30):** una pantalla fija de puesto necesita refrescarse sola para mostrar la Campana, pero el bloqueo por inactividad de 5 min exige que un refresco automático no mantenga viva la sesión. Provisional: el refresco automático (`?passive=1`) **no** extiende el bloqueo, así que una pantalla sin tocar se bloquea a los 5 min y **deja de recibir avisos**, y la pantalla lo dice. Alternativas: un tiempo de bloqueo mayor en el puesto, una vista bloqueada que solo cuente Campanas sin datos del paciente (exigiría una ruta sin sesión), o un aviso sonoro externo. Lo decide Mauricio con la clínica.
- Límites: sin web del acompañante, sin QR en pantalla, sin inglés, sin gestión de personal ni del catálogo; no probada en tablets reales.
