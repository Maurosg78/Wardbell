# ADR 0012 · Doble factor y recuperación de acceso del personal (propuesta, sin código)

- Fecha: 2026-12-25 · Estado: **Propuesta para revisión** (Mauricio, 25-dic: preparar por escrito antes de programar). Nada de esto está implementado ni confirmado ([D-034](../DECISION_LOG.md#d-034)). Para revisar con una clínica y su DPD.
- Parte de [ADR 0004](0004-sesion-del-personal.md), [ADR 0006](0006-acceso-del-personal-usuario-y-clave.md) y [PILOT_PLAN §5](../PILOT_PLAN.md#5-criterios-de-entrada-antes-del-primer-caso-real): sin doble factor ni recuperación de clave no hay datos reales.

## Qué se propone

1. **Quién.** Todo el personal con cuenta (admisión, enfermería, mostrador, administrador de clínica), sin excepción de rol. Sin segundo factor enrolado no hay sesión.
2. **Cuándo se pide.** En **cada inicio de sesión** con usuario y clave («una vez por turno» es ambiguo en un puesto compartido). El bloqueo por inactividad (5 min) no repite el segundo factor: vuelve a pedir la clave, para no frenar la planta. Al expirar la sesión (límite de 8 h) se vuelve a pedir.
3. **Qué factor.** **Llaves FIDO2/WebAuthn de la clínica**, con una llave de respaldo por persona: nadie depende de su móvil personal y resisten el engaño por web falsa. Si una clínica no puede gestionarlas, alternativa: **TOTP (RFC 6238) en un dispositivo de trabajo**, nunca en el móvil personal. **Sin SMS** para el personal (cambio de SIM). Con TOTP, el secreto se guarda cifrado con la clave de la clínica, el código no se acepta dos veces, ventana de ±1 periodo y 5 fallos bloquean 15 min, como la clave.
4. **Alta.** El código de un solo uso del administrador (ADR 0004) sigue siendo el inicio. En la misma activación la persona elige usuario y clave y enrola el segundo factor (llave y llave de respaldo); si no lo completa, el código no se gasta. Se entregan **códigos de recuperación** de un solo uso, que se muestran una vez y quedan bajo custodia del empleado según el procedimiento de la clínica; WardBell no puede recuperarlos.
5. **Recuperación (sin autoservicio por correo ni SMS).**
   - Si la persona conserva un código de recuperación: entra, y debe enrolar un factor nuevo en esa sesión.
   - Si no: lo restablece **otro administrador de la clínica**, en persona y comprobando quién es. El restablecimiento borra clave y factor, revoca todas sus sesiones y emite un código de alta nuevo. Un administrador no puede restablecerse a sí mismo; por eso cada clínica nomina **al menos dos administradores** (titular y sustituto); las acciones quedan auditadas.
   - Si ambos administradores pierden el acceso: **procedimiento excepcional acordado de antemano entre la clínica y su DPD**. Soporte de WardBell **no puede restablecer cuentas ni saltarse el control de la clínica**: solo ejecuta una instrucción autorizada por ese procedimiento y deja registro.
   - La persona recibe un aviso de que su cuenta se ha restablecido.
6. **Cambio de clave por la persona:** con la clave actual y el segundo factor; cierra sus demás sesiones.
7. **Revocación de sesiones:** al restablecer, dar de baja, cambiar la clave o usar un código de recuperación se cierran todas las sesiones de esa persona. La credencial del puesto ([ADR 0008](0008-credencial-del-puesto.md)) no cambia; vincular o revocar un puesto exige una sesión con segundo factor de un administrador.
8. **Auditoría (seudonimizada, sin secretos):** enrolado, segundo factor correcto y fallido, código de recuperación usado, restablecimiento (quién a quién), baja, cambio de clave, sesiones cerradas.

## Qué no resuelve

- No identifica a la persona real detrás de la cuenta (eso es SSO de la clínica u otra comprobación de identidad en el alta).
- No protege un puesto desbloqueado y abandonado dentro de sus 5 min de inactividad.
- Si una clínica usa TOTP, ese factor no resiste el engaño en tiempo real (una web falsa que pide el código); las llaves sí.
- Las cookies del personal y del puesto siguen siendo portadoras; ligarlas a una clave del dispositivo es otra decisión.

## Q-32: recomendación recibida de Mauricio (25-dic), incorporada a esta propuesta

Sigue siendo **propuesta**, no Confirmada: falta la revisión con una clínica y su DPD.

1. Factor: llaves FIDO2 de la clínica con llave de respaldo; alternativa TOTP en dispositivo de trabajo; no SMS.
2. Mínimo dos administradores nominados (titular y sustituto); ninguno restablece su propia cuenta.
3. Soporte de WardBell no restablece cuentas; si ambos administradores pierden el acceso, procedimiento excepcional pactado con el DPD.
4. Segundo factor en cada inicio de sesión; tras el bloqueo breve basta la clave.
5. Códigos de recuperación de un solo uso, mostrados una vez y custodiados por el empleado; WardBell no puede recuperarlos.

Pendiente de concretar con la clínica: coste y reposición de las llaves, el texto del procedimiento excepcional y qué navegadores del puesto admiten WebAuthn.

## Plan de construcción si se aprueba (PRs pequeños)

1. Migración y segundo factor (WebAuthn y, si hace falta, TOTP): enrolar, verificar, sin reutilización, bloqueo, auditoría; la sesión exige factor.
2. Códigos de recuperación y restablecimiento por otro administrador, con revocación de sesiones y aviso.
3. Cambio de clave por la persona y pantallas de consola; pruebas de abuso (repetición de código, fuerza bruta, administrador que se restablece a sí mismo, otra clínica).
