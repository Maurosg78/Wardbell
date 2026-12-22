# ADR 0008 · Credencial del puesto para la pantalla bloqueada

- Fecha: 2026-12-22 · Estado: **Provisional, solo con datos inventados** ([D-022](../DECISION_LOG.md#d-022)). Cierra la parte técnica de la [Q-30](../RISKS_AND_OPEN_QUESTIONS.md#q-30) por la vía que decidió Mauricio.
- Decisión de Mauricio (22-dic): la pantalla bloqueada puede mostrar **solo cuántas Campanas hay pendientes**, sin identificadores, estados ni datos del paciente. Condición suya: como la sesión del personal ya caducó, el mecanismo que entrega el total debe **identificar de forma segura el puesto y limitar la respuesta a su clínica**; que no muestre datos reduce la exposición, pero no resuelve por sí solo el acceso al endpoint.
- Mecanismo:
  1. **Alta del puesto.** Un administrador de la clínica registra la pantalla (`POST /api/staff/stations`, nombre de 1 a 60 caracteres) y recibe un código de un solo uso, de 15 minutos, mostrado una vez. Solo se guarda su hash.
  2. **Vinculación.** En la pantalla, «Vincular este puesto» canjea el código (`POST /api/station/pair`, con límite por IP) por la **credencial del puesto**: 256 bits aleatorios, solo su hash en la base de datos, cookie `wb_station` (`HttpOnly; Secure; SameSite=Strict; Path=/api/station`, 90 días). Los fallos (código desconocido, caducado, usado) son indistinguibles.
  3. **Lectura.** `GET /api/station/bells` devuelve exactamente `{"pending": n}` (sin caché). La clínica sale **de la credencial**, nunca de la petición: un parámetro `clinicId` se ignora. Límite de 30 por minuto y por IP.
  4. **Revocación.** `POST /api/staff/stations/:id/revoke` (administrador de esa clínica) la anula al instante.
  5. **Auditoría:** `station.pairing_issued`, `station.paired`, `station.revoked`, sin datos personales. No se audita cada consulta.
- Qué NO abre la credencial: ninguna ruta de `/api/staff` ni de `/api/companion`; no es una sesión del personal y una sesión del personal no sirve como credencial del puesto (prueba). Con el puesto vinculado, la consola bloqueada muestra «N Campanas pendientes en la clínica. Entre para atender.» y nada más; sin vincular, avisa de que bloqueada no recibe avisos.
- Riesgos y límites (a decidir antes de datos reales):
  - Es un **secreto portador** en cookie, como las del acompañante y el personal: quien robe la cookie del puesto puede leer ese número. El daño está acotado a un entero de su clínica, pero la prueba de posesión del dispositivo sigue pendiente y puede reabrir la alerta de CodeQL «Clear text storage» de las cookies (ADR 0003, 0004 y 0006): se decidirá con Mauricio, no se cierra sola.
  - El número revela que hay actividad pendiente a quien vea la pantalla; el responsable de la clínica decide dónde se coloca el puesto.
  - Vida de 90 días y vinculación manual: provisionales. Sin pantalla de administración todavía: el alta del puesto es solo por API.
  - Un puesto robado se revoca, pero hasta entonces sigue leyendo. Sin 2FA ni recuperación, sigue bloqueando el uso con datos reales.
