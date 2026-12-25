# MVP Scope: piloto CMA Valencia

Versión 0.4 · 2026-12-20 · Estado: **Borrador** · Fuente principal de: qué entra y qué no, funcionalidades, flujos y criterios de aceptación.

El porqué de cada elemento está en [DECISION_LOG.md](DECISION_LOG.md). Junto a cada funcionalidad se indica la decisión de la que depende y su estado. Lo que dependa de una decisión **Propuesta** puede cambiar.

## 1. Flujo que cubre el piloto

Un único flujo: desde que el paciente llega a Admisión hasta que el acompañante pierde el acceso tras el alta, en una unidad de CMA de una clínica privada de Valencia, sin integraciones ([D-001](DECISION_LOG.md#d-001)).

```
Admisión            Acompañante             Enfermería               Alta
crea el caso  →  se da de alta (QR o  →  envía estados en  →  marca el alta → acceso
+ autorización     invitación) y ve       2 toques; responde     caduca y se purga
del paciente       la web de avisos       Campanas pendientes
```

## 2. Dentro y fuera del piloto

| Dentro del piloto | Estado | Fuera del piloto | Estado |
|---|---|---|---|
| Consola del personal en español, usable en tablet y escritorio | Confirmado | Apps nativas | Aplazado |
| Alta manual del caso en Admisión | Confirmado ([D-001](DECISION_LOG.md#d-001)) | Integración con historia clínica, admisión o agenda quirúrgica | Aplazado |
| 1 contacto principal + hasta 2 secundarios | Confirmado ([D-017](DECISION_LOG.md#d-017)) | Flujo de paciente inconsciente | Propuesto fuera ([D-024](DECISION_LOG.md#d-024)) |
| Web del acompañante sin login ni descarga, en español e inglés | Confirmado ([D-012](DECISION_LOG.md#d-012)) | Valenciano, catalán y otras lenguas, tampoco en fase 2 | Fuera, confirmado ([D-012](DECISION_LOG.md#d-012)) |
| Aviso neutro por canal externo + contenido solo en la web | Confirmado ([D-016](DECISION_LOG.md#d-016)) | Proveedores concretos de mensajería y nube | Sin elegir ([D-022](DECISION_LOG.md#d-022)) |
| WhatsApp Business principal + SMS de respaldo; SMS + web si el DPD de la clínica no aprueba WhatsApp | Confirmado con condición ([D-013](DECISION_LOG.md#d-013)) | | |
| Catálogo base de estados configurado por WardBell con cada clínica | Confirmado ([D-007](DECISION_LOG.md#d-007)) | Editor de catálogo para la clínica | v1.1 ([D-007](DECISION_LOG.md#d-007)) |
| Variables de lista cerrada: lugar y demora | Confirmado ([D-008](DECISION_LOG.md#d-008)) | Variables con texto o números libres | Fuera |
| Avisos de acción con confirmación, solo al principal | Confirmado ([D-017](DECISION_LOG.md#d-017)) | Mensaje propio opcional de 80 caracteres con cada estado | Cambio ordenado en el prototipo ([D-036](DECISION_LOG.md#d-036), modifica en parte D-009); a revisar con clínica y DPD |
| Campana Silenciosa, activable por clínica | Confirmado ([D-005](DECISION_LOG.md#d-005)) | Chat libre familia-personal | Fuera ([D-003](DECISION_LOG.md#d-003)) |
| Caducidad del acceso y purga tras el alta | Propuesta en Valencia ([D-014](DECISION_LOG.md#d-014)) | Apple/Google Wallet | Propuesto fuera ([D-023](DECISION_LOG.md#d-023)) |
| Registro de auditoría de envíos y accesos | Propuesto | Pantalla de sala de espera | Fuera |
| Preguntas breves al acompañante al cierre | Propuesto ([PILOT_PLAN](PILOT_PLAN.md)) | Analítica entre clínicas, facturación automática | Fuera |
| Informe semanal básico para la clínica | Propuesto | Segmentos recurrentes (dental, fisio, terapias) | Aplazado ([D-015](DECISION_LOG.md#d-015)) |

## 3. Funcionalidades y criterios de aceptación

Los criterios son verificables por una persona sin conocer el código. Las cifras marcadas con (P) son propuestas pendientes de confirmar.

### F-01 Creación del caso y autorización del paciente
Admisión introduce nombre de pila e inicial del apellido, y los teléfonos de 1 a 3 contactos, marcando el principal. Se registra quién autoriza, a quién se informa y que el paciente puede revocarlo.
- Sin autorización registrada no se genera QR ni se envía nada.
- La autorización se pide antes de la sedación.
- El caso se crea en menos de 30 s (P) y genera un código de caso visible que nunca sirve como credencial.
- Revocar la autorización corta el acceso de todos los contactos del caso en el momento.

### F-02 Alta del acompañante
Confirmado en [D-018](DECISION_LOG.md#d-018); el canal depende de [D-013](DECISION_LOG.md#d-013) (confirmado con condición).
- El QR lleva un token de reclamación de un solo uso, con caducidad breve (15 min, P), y el mostrador aprueba el teléfono en la tablet.
- Ese token es distinto del acceso posterior del acompañante, que es revocable y caduca según la política del caso ([D-014](DECISION_LOG.md#d-014)).
- Invitación por mensaje para contactos ausentes (P).
- El alta se completa en menos de 15 s (P).
- El acompañante da su propio consentimiento y ve el aviso de privacidad antes de recibir avisos.
- Un QR fotografiado o reutilizado no da acceso.

### F-03 Reasignación del contacto principal
- Admisión o enfermería promueve a un secundario en un toque.
- Los avisos de acción y las Campanas pendientes pasan al nuevo principal.
- El cambio queda registrado.

### F-04 Aviso neutro
- Por WhatsApp Business o, como respaldo, SMS; en una clínica cuyo DPD no apruebe WhatsApp, solo SMS ([D-013](DECISION_LOG.md#d-013)).
- El mensaje externo es neutro y solo lleva un enlace: dice que hay un aviso nuevo, con remitente "WardBell", sin nombre, clínica, intervención ni estado.
- El aviso llega en menos de 10 s en el 95 % de los casos (P).

### F-05 Web del acompañante
- Muestra nombre de pila y código de caso, línea de tiempo, selector ES/EN y el teléfono de la clínica para dudas médicas.
- Muestra siempre, en lugar visible, el texto de emergencias y dudas médicas.
- Funciona sin instalar nada y con el Wi-Fi de invitados; legible con texto ampliado (WCAG 2.1 AA).
- Sin scripts de terceros (P, auditoría).

### F-06 Envío de estado en un toque (enfermería)
- De abrir la lista a estado enviado: menos de 3 s y como máximo 2 toques.
- Sin pantalla de confirmación; "Deshacer" disponible durante 5 s (P).
- Único texto libre: el mensaje propio opcional de 80 caracteres de un estado ([D-036](DECISION_LOG.md#d-036)), cifrado, solo en la página del acompañante y nunca en el SMS; ningún otro campo es libre.

### F-07 Avisos de acción con confirmación
- Solo llegan al contacto principal.
- El principal confirma con "Voy de camino".
- Sin confirmación en 5 min (P), se reenvía y se alerta a enfermería, que puede reasignar el principal.
- El texto solo pide acercarse; nunca anticipa el contenido de la conversación ([D-003](DECISION_LOG.md#d-003), [C-07](RISKS_AND_OPEN_QUESTIONS.md#c-07)).

### F-08 Campana Silenciosa
Confirmado en [D-005](DECISION_LOG.md#d-005), incluida la persistencia visual; parámetros en [D-006](DECISION_LOG.md#d-006) (confirmada en parte); ventana ajustada a la intervención en [D-025](DECISION_LOG.md#d-025) (Propuesta, idea por validar).
- Se activa o desactiva por clínica.
- En la web del acompañante hay tres estados visualmente distintos:
  - **Enviada:** confirmación inmediata de que la solicitud se registró, con la hora.
  - **Pendiente:** "Solicitud pendiente desde las 11:42", visible hasta que Admisión o enfermería envíe un estado de ese caso ([D-035](DECISION_LOG.md#d-035)). Ningún texto promete plazo ni respuesta inmediata.
  - **Respondida:** solo cuando Admisión o enfermería envía un estado del catálogo para el caso ([D-035](DECISION_LOG.md#d-035)); la respuesta aparece en la línea de tiempo y la solicitud se cierra.
- Un mensaje intermedio de otra persona (por ejemplo, del mostrador) no cambia el estado a respondida ([D-005](DECISION_LOG.md#d-005); si ese mensaje existe es [Q-01](RISKS_AND_OPEN_QUESTIONS.md#q-01)).
- Texto fijo junto al botón: no es para urgencias; para una urgencia o una duda médica, acérquese al mostrador o llame a la clínica. Para hablar del tratamiento o del procedimiento, la vía es el profesional responsable del procedimiento ([D-029](DECISION_LOG.md#d-029)).
- Confirmado ([D-006](DECISION_LOG.md#d-006), 20-dic): disponible desde el inicio del caso; tras una solicitud, vuelve a estar disponible al cabo de una hora; junto al botón se avisa de que la respuesta depende de la capacidad del equipo en ese momento.
- En la consola: indicador visual sin sonido ni vibración, con el tiempo transcurrido, que sigue activo hasta que enfermería responde.
- Responder cuesta 2 toques y solo se puede responder con estados del catálogo.
- Cada clínica deja escrito antes del piloto quién atiende la Campana y qué pasa si sigue pendiente.
- Provisional ([D-006](DECISION_LOG.md#d-006)): solo el principal la usa; a los 10 min sin respuesta aparece también en el mostrador. La idea de ajustar la ventana a la duración típica de la intervención ([D-025](DECISION_LOG.md#d-025)) no sustituye estos valores mientras no se confirme.

### F-09 Variables de un toque
- Lugar y demora, con lista cerrada definida con cada clínica. Ejemplo de demora confirmado: "la cirugía ha empezado después de lo previsto; el paciente aún está en el procedimiento" ([D-008](DECISION_LOG.md#d-008)).
- Cada opción es un botón propio en la consola; máximo 4 por variable (P).

### F-10 Alta, caducidad y purga
- Al marcar el alta, el acceso caduca a las 4 h (Propuesta en Valencia, [D-014](DECISION_LOG.md#d-014)).
- Antes de purgar, la autorización se entrega a la clínica.
- Tras caducar, la web solo muestra que el enlace ya no está activo y el teléfono de la clínica.

### F-11 Registro "Me faltó un estado"
- Enfermería puede registrar en un toque que necesitó un estado que no existe, sin datos del paciente.

## 4. Catálogo base

El catálogo base y sus textos se acuerdan con cada clínica durante la configuración. El punto de partida es el catálogo del documento de España, con estas correcciones pendientes antes de usarlo ([C-09](RISKS_AND_OPEN_QUESTIONS.md#c-09)):
- Sustituir "Su familiar" por el nombre de pila.
- Eliminar "Es algo habitual" del estado "Se alarga".
- Revisar "descansando tranquilo".
- Revisar el aviso "Cirujano quiere hablar" ([C-07](RISKS_AND_OPEN_QUESTIONS.md#c-07)).

No se incluyen estados del tipo "estable", "todo bien", complicaciones ni traslados: se comunican siempre en persona o por teléfono.

## 5. Requisitos de seguridad y privacidad del piloto

Expresados como requisitos, sin elegir tecnología ([D-022](DECISION_LOG.md#d-022)).

**Escenarios de abuso que deben probarse antes del primer caso real** ([D-010](DECISION_LOG.md#d-010)):

| # | Escenario | Resultado esperado |
|---|---|---|
| A1 | El acompañante reenvía el enlace a otra persona | El nuevo dispositivo no accede sin aprobación, o queda dentro del límite de dispositivos acordado |
| A2 | Alguien fotografía el QR | El QR caducado o ya usado no da acceso |
| A3 | Admisión elimina un contacto | Su acceso se corta al momento |
| A4 | El paciente revoca la autorización | Se corta el acceso de todos los contactos |
| A5 | Se pierde el teléfono del acompañante | El mostrador revoca ese dispositivo; el principal puede reasignarse |
| A6 | Acceso tras la caducidad | Solo se ve la pantalla de enlace no activo |
| A7 | Intentos repetidos con enlaces inventados | Se bloquean sin afectar a otros usuarios |
| A8 | Previsualización automática del enlace por apps de mensajería | No consume ni altera el acceso |

Además: auditoría de envíos y accesos sin datos de salud legibles; sesión del personal que caduca en tablets compartidas; contrato de encargado firmado y EIPD antes de datos reales ([PILOT_PLAN §5](PILOT_PLAN.md#5-criterios-de-entrada-antes-del-primer-caso-real)).

## Historial de este documento

| Fecha | Versión | Cambio |
|---|---|---|
| 2026-12-18 | 0.1 | Primer borrador del alcance del piloto de Valencia. |
| 2026-12-18 | 0.2 | F-08: respondida solo por enfermería, persistencia visual y referencia a D-025. Idiomas: valenciano y catalán fuera también de fase 2. |
| 2026-12-19 | 0.3 | Canal confirmado con condición (D-013); F-02 con QR confirmado (D-018); F-04 con canal y respaldo. |
| 2026-12-20 | 0.4 | F-08: disponibilidad inmediata, reinicio a la hora y aviso de capacidad (D-006); vía oficial para lo clínico (D-029). F-09: ejemplo de demora. |
