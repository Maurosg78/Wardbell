# ADR 0006 · Acceso del personal por enlace web con usuario y clave

- Fecha: 2026-12-22 · Estado: **Provisional, pendiente de revisión de seguridad y del DPD de cada clínica** ([D-022](../DECISION_LOG.md#d-022)). Complementa el [ADR 0004](0004-sesion-del-personal.md); no lo sustituye.
- Contexto: la consola será una tablet o un PC compartido del puesto de enfermería. Mauricio (22-dic) prefiere que el personal entre por un enlace web con usuario y clave, dados de alta de antemano ([D-031](../DECISION_LOG.md#d-031)).
- Implementado (prototipo, solo con datos inventados):
  - **Alta previa:** un administrador de la clínica crea a la persona (`POST /api/staff/users`, nombre y rol) y le entrega en mano el código de un solo uso del ADR 0004.
  - **Primer uso:** con ese código la persona elige su usuario y su clave (`POST /api/staff/activate`). Si la clave o el usuario no valen, el código no se gasta.
  - **Entrada:** `POST /api/staff/login`. La cookie y el bloqueo por inactividad (5 min) y el límite de 8 h son los del ADR 0004. Entrar cierra la sesión anterior de la misma persona, que es el «cambio rápido de usuario» en un puesto compartido.
  - **Claves:** scrypt (node:crypto) con sal propia y comparación en tiempo constante; los parámetros viajan con el hash. Política por longitud (12 a 128 caracteres, sin reglas de composición ni caducidad), sin el usuario dentro de la clave ni claves habituales.
  - **Fallos indistinguibles:** usuario desconocido, clave errónea, cuenta bloqueada y persona dada de baja devuelven lo mismo y tardan lo mismo (hash ficticio). Cinco fallos seguidos bloquean la cuenta 15 minutos, incluso con la clave correcta.
  - Auditoría: alta de la persona, activación, entrada, fallos y bloqueo, sin guardar claves ni usuarios.
- Recomendación aceptada solo en parte: **una cuenta por persona**, no una del puesto (Mauricio pidió usuario y clave, que lo implica; la cuenta compartida queda descartada por trazabilidad). Bloqueo por inactividad y cambio rápido de usuario son propuesta.
- Límites conocidos: el bloqueo de cuenta permite que un tercero bloquee a una persona a propósito (compromiso asumido; alternativa: retardo progresivo). Sin doble factor, sin recuperación de clave (hoy se emite otro código y se reactiva por la vía del ADR 0004) y sin cambio de clave por la persona. Un puesto compartido sigue exigiendo cerrar sesión al irse.
- Pendiente de la revisión de seguridad: identificación real del personal (SSO de la clínica o doble factor), recuperación y rotación de claves, y la prueba de posesión del dispositivo.
