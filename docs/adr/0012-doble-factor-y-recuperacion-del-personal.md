# ADR 0012 · Doble factor y recuperación de acceso del personal (propuesta, sin código)

- Fecha: 2026-12-25 · Estado: **Propuesta para revisión** (Mauricio, 25-dic: preparar por escrito antes de programar). Nada de esto está implementado ni confirmado ([D-034](../DECISION_LOG.md#d-034)). Para revisar con una clínica y su DPD.
- Parte de [ADR 0004](0004-sesion-del-personal.md), [ADR 0006](0006-acceso-del-personal-usuario-y-clave.md) y [PILOT_PLAN §5](../PILOT_PLAN.md#5-criterios-de-entrada-antes-del-primer-caso-real): sin doble factor ni recuperación de clave no hay datos reales.

## Qué se propone

1. **Quién.** Todo el personal con cuenta (admisión, enfermería, mostrador, administrador de clínica), sin excepción de rol. Sin segundo factor enrolado no hay sesión.
2. **Cuándo se pide.** Al iniciar sesión con usuario y clave. El bloqueo por inactividad (5 min) no repite el segundo factor: vuelve a pedir la clave, para no frenar la planta. El límite de 8 h sí obliga a empezar de nuevo, con segundo factor.
3. **Qué factor.** Recomendación: **TOTP** (RFC 6238, app autenticadora), sin SMS para el personal (cambio de SIM, y el SMS ya es el canal de los acompañantes). Alternativa a valorar con la clínica: **llaves FIDO2/WebAuthn** que aporta la clínica, más resistentes al engaño y sin móvil personal, más caras y con logística de reposición. El secreto TOTP se guarda cifrado con la clave de la clínica; el código no se acepta dos veces (se recuerda el último periodo usado); ventana de ±1 periodo; 5 fallos seguidos bloquean 15 min, como la clave.
4. **Alta.** El código de un solo uso del administrador (ADR 0004) sigue siendo el inicio. En la misma activación la persona elige usuario y clave y enrola el segundo factor; si no lo completa, el código no se gasta. Se entregan 10 **códigos de recuperación** de un solo uso, que se muestran una vez.
5. **Recuperación (sin autoservicio por correo ni SMS).**
   - Si la persona conserva un código de recuperación: entra, y debe enrolar un factor nuevo en esa sesión.
   - Si no: lo restablece **otro administrador de la clínica**, en persona y comprobando quién es. El restablecimiento borra clave y factor, revoca todas sus sesiones y emite un código de alta nuevo. Un administrador no puede restablecerse a sí mismo; por eso cada clínica necesita **al menos dos administradores**.
   - Si no hay otro administrador: soporte de WardBell, con la verificación que acuerde la clínica con su DPD. Este caso es el más delicado y queda abierto.
   - La persona recibe un aviso de que su cuenta se ha restablecido.
6. **Cambio de clave por la persona:** con la clave actual y el segundo factor; cierra sus demás sesiones.
7. **Revocación de sesiones:** al restablecer, dar de baja, cambiar la clave o usar un código de recuperación se cierran todas las sesiones de esa persona. La credencial del puesto ([ADR 0008](0008-credencial-del-puesto.md)) no cambia; vincular o revocar un puesto exige una sesión con segundo factor de un administrador.
8. **Auditoría (seudonimizada, sin secretos):** enrolado, segundo factor correcto y fallido, código de recuperación usado, restablecimiento (quién a quién), baja, cambio de clave, sesiones cerradas.

## Qué no resuelve

- No identifica a la persona real detrás de la cuenta (eso es SSO de la clínica u otra comprobación de identidad en el alta).
- No protege un puesto desbloqueado y abandonado dentro de sus 5 min de inactividad.
- TOTP no resiste el engaño en tiempo real (una web falsa que pide el código); WebAuthn sí.
- Las cookies del personal y del puesto siguen siendo portadoras; ligarlas a una clave del dispositivo es otra decisión.

## A decidir (Q-32)

1. ¿TOTP en el móvil personal del empleado o llaves FIDO2 de la clínica? (implica cuestiones laborales y de coste).
2. ¿Quién es administrador y quién es su sustituto en cada clínica? ¿Se acepta el mínimo de dos?
3. ¿Soporte de WardBell restablece cuentas, y con qué verificación?
4. ¿Segundo factor en cada inicio de sesión o una vez por turno en el puesto?
5. Plazo de los códigos de recuperación y si se permite imprimirlos.

## Plan de construcción si se aprueba (PRs pequeños)

1. Migración y TOTP: enrolar, verificar, sin reutilización, bloqueo, auditoría; la sesión exige factor.
2. Códigos de recuperación y restablecimiento por otro administrador, con revocación de sesiones y aviso.
3. Cambio de clave por la persona y pantallas de consola; pruebas de abuso (repetición de código, fuerza bruta, administrador que se restablece a sí mismo, otra clínica).
