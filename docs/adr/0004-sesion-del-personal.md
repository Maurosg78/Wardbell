# ADR 0004 · Sesión individual del personal en la tablet

- Fecha: 2026-12-22 · Estado: **Provisional, pendiente de revisión de seguridad y del DPD de cada clínica** ([D-022](../DECISION_LOG.md#d-022))
- Contexto: el hito A necesita que el personal de Admisión cree casos y apruebe el móvil del acompañante ([D-030](../DECISION_LOG.md#d-030), [D-018](../DECISION_LOG.md#d-018)). Aún no está decidido si la tablet es compartida o individual ni cómo se identifica de verdad cada persona (acceso único de la clínica, doble factor, etc.).
- Implementado (prototipo, solo con datos inventados):
  - Un administrador de la clínica entrega a una persona de su clínica un código de un solo uso (15 min). Solo se guarda su hash. Un código nuevo anula el anterior.
  - **Provisión del personal en este prototipo:** el administrador usa `POST /api/staff/enrollments` con el identificador de la persona y recibe el código una sola vez; se lo entrega en mano. Las personas y el primer administrador se dan de alta en la base de datos con datos inventados; no hay pantalla de gestión de personal. Falta la interfaz de la tablet.
  - El código se canjea por una sesión individual, en una cookie `HttpOnly; Secure; SameSite=Strict` con `Path=/api/staff`, que el resto de rutas no ven. Solo se guarda el hash.
  - Bloqueo por inactividad de 5 minutos y límite absoluto de 8 horas. Una sola sesión por persona: abrir una cierra la anterior. Emitir y canjear códigos se serializan por persona con un bloqueo de la fila del empleado, y un índice único parcial en la base de datos impide dos sesiones vivas aunque falle el código. Hay pruebas de concurrencia; quitar el bloqueo hace fallar una de ellas. Desactivar a la persona corta el acceso al instante.
  - Crear un caso exige rol de Admisión o administrador. Emitir el QR y aprobar el móvil exigen Admisión, mostrador o administrador. La clínica y la persona salen siempre de la sesión, nunca del cuerpo de la petición.
  - Todas las rutas son POST con cuerpo JSON: un formulario de otra página se rechaza (415) y no hay rutas GET.
  - Se audita el código emitido, la sesión iniciada, la cerrada y los códigos erróneos, sin guardar secretos.
- Valores provisionales (los más restrictivos defendibles hasta decidir): sesión individual, bloqueo de 5 min, 8 h, código de 15 min, roles por ruta.
- Pendiente: cómo se identifica realmente el personal (SSO de la clínica o doble factor), si la tablet es compartida (sesión por persona sobre un dispositivo común) y la prueba de posesión del dispositivo ([ADR 0003](0003-reclamacion-y-dispositivos.md)). Hasta entonces no se usa con datos reales.
