# Escenarios de incorporación y autorización de acompañantes

Versión 0.1 · 2026-12-19 · Estado: **Escenarios por investigar** · Fuente principal de: los escenarios de cómo un acompañante llega a recibir actualizaciones y quién lo autoriza.

**Qué es y qué no es este documento.** Recoge escenarios para investigar con las clínicas y sus DPD. **No** son decisiones de producto, **no** cambian el alcance del piloto ([MVP_SCOPE.md](MVP_SCOPE.md)) y **no** implican código. El estado de cualquier decisión citada vive en [DECISION_LOG.md](DECISION_LOG.md); las hipótesis, en [ASSUMPTIONS_AND_VALIDATION.md](ASSUMPTIONS_AND_VALIDATION.md); las preguntas, en [RISKS_AND_OPEN_QUESTIONS.md](RISKS_AND_OPEN_QUESTIONS.md). Los mecanismos técnicos (token de reclamación, acceso revocable, dispositivos) se describen en el marco técnico de España, [TECHNICAL_FRAMEWORK_ES.md §6](TECHNICAL_FRAMEWORK_ES.md#6-token-qr-de-un-solo-uso-y-acceso-del-acompañante), todavía como propuesta; aquí no se repiten ni se contradicen.

## 1. Reglas que ningún escenario puede saltarse

### 1.1 Decisiones confirmadas que ya aplican

| Decisión | Qué implica para todos los escenarios |
|---|---|
| [D-003](DECISION_LOG.md#d-003) | WardBell no sustituye la conversación clínica; lo que vea el acompañante es solo logístico. |
| [D-016](DECISION_LOG.md#d-016) | Los mensajes externos son neutros; el nombre de pila y el código de caso solo se ven dentro de la web. |
| [D-017](DECISION_LOG.md#d-017) | Un contacto principal y hasta dos secundarios; los avisos de acción solo al principal. |
| [D-018](DECISION_LOG.md#d-018) | El QR lleva un token de reclamación de un solo uso, con caducidad breve y aprobación en la tablet, distinto del acceso posterior, que es revocable y caduca según la política del caso. |
| [D-010](DECISION_LOG.md#d-010) | Antes de datos reales se prueban abuso, reenvío, revocación y caducidad. |
| [D-026](DECISION_LOG.md#d-026) | La EIPD la decide y documenta la clínica con su DPD; hay revisión legal externa antes de datos reales. |

### 1.2 Principios de investigación (no son decisiones nuevas)

- **Aportar datos no es estar autorizado.** Que alguien dé un nombre, un teléfono o información para identificar al paciente no le da derecho a recibir actualizaciones.
- **Tener un QR no es estar autorizado.** Un QR solo sirve para iniciar una reclamación que alguien autorizado debe aprobar ([D-018](DECISION_LOG.md#d-018)).
- **Ser familiar no es estar autorizado.** La relación familiar o de hecho no concede acceso por sí sola.
- **Una excepción legal no es un permiso general.** Que la ley permita informar a personas vinculadas en ciertas circunstancias (por ejemplo, cuando el paciente no puede decidir) no autoriza por sí sola a mostrar estados de WardBell. Esa cuestión queda sujeta a la revisión del protocolo asistencial y legal de cada clínica y de su DPD.
- **Un episodio, una autorización.** Ninguna invitación ni QR debería dar acceso a episodios futuros.

## 2. Resumen de escenarios

| # | Escenario | Situación en el piloto | Hipótesis y preguntas |
|---|---|---|---|
| E1 | Paciente habitual y capaz que invita con un QR | Fuera del alcance actual; por investigar | [H-14](ASSUMPTIONS_AND_VALIDATION.md#h-14), [Q-22](RISKS_AND_OPEN_QUESTIONS.md#q-22) |
| E2 | Paciente capaz sin contacto registrado | Cercano al flujo actual (F-01, F-02); detalles por investigar | [Q-23](RISKS_AND_OPEN_QUESTIONS.md#q-23) |
| E3 | Paciente que no puede comunicarse | Fuera del piloto según [D-024](DECISION_LOG.md#d-024) (Propuesta); solo investigación | [H-15](ASSUMPTIONS_AND_VALIDATION.md#h-15), [Q-24](RISKS_AND_OPEN_QUESTIONS.md#q-24) |
| E4 | Registro o invitación iniciados por el personal | Parcialmente dentro (Admisión crea el caso); el papel de enfermería, por investigar | [Q-25](RISKS_AND_OPEN_QUESTIONS.md#q-25) |

Pregunta transversal a todos: qué texto de autorización cubre qué tipo de estados en cada escenario ([Q-26](RISKS_AND_OPEN_QUESTIONS.md#q-26)).

## 3. Escenarios

### E1. Paciente habitual y capaz: invita con un QR

Un paciente que vuelve a la clínica (por ejemplo, para la segunda intervención de cataratas) quiere invitar él mismo a las personas que elija.

| Aspecto | Opción a evaluar (sin decidir) |
|---|---|
| Quién lo inicia | El paciente, en Admisión o desde su propio móvil. |
| Datos que se recogen | Nombre de pila o alias del acompañante y su teléfono, introducidos por el paciente o por el acompañante al reclamar. |
| Verificación de identidad | Del paciente: la que haga la clínica en Admisión. Del acompañante: posesión del teléfono al que llega la invitación o aprobación del dispositivo en la tablet. |
| Verificación de autorización | El paciente confirma a quién invita **en este episodio**. La autorización de un episodio anterior no se reutiliza. |
| Quién aprueba el acceso | El paciente decide; el personal confirma en la tablet que la invitación sale de él y la vincula al caso actual. |
| Qué ve el acompañante | Lo mismo que cualquier acompañante del caso: estados logísticos, nombre de pila y código de caso. Nada de episodios anteriores ni futuros. |
| Cómo se revoca | El paciente o el personal la revocan en un toque; revocar la autorización del paciente corta todos los accesos (A3, A4). |
| Cuándo caduca | La invitación, al usarse o al caducar el caso; el acceso, según la política del caso ([D-014](DECISION_LOG.md#d-014)). |

**Cómo evitar acceso a episodios futuros (opciones a evaluar):**
- El QR del paciente no es un pase permanente: solo inicia una invitación limitada al episodio actual, revocable y con caducidad.
- Cada episodio nuevo crea un caso nuevo con autorización nueva; los acompañantes de la vez anterior, si los hay, se proponen pero no se activan sin confirmar.
- No se guarda una "lista de acompañantes habituales" que se active sola.

**Dudas para la clínica y su DPD:** si el paciente puede invitar desde su móvil o solo en Admisión; si guardar acompañantes de episodios anteriores para proponerlos es compatible con la purga tras el alta; cómo se documenta la autorización de cada episodio.

### E2. Paciente capaz sin contacto registrado

El paciente llega sin haber designado acompañante, o la persona que le acompaña no está registrada.

| Aspecto | Opción a evaluar (sin decidir) |
|---|---|
| Quién lo inicia | El paciente, con ayuda del personal si la necesita. |
| Datos que se recogen | Nombre de pila del acompañante, su teléfono y su papel (principal o secundario). |
| Verificación de identidad | Si el acompañante está presente: escanea el QR y el personal aprueba su dispositivo en la tablet comparando un código corto ([D-018](DECISION_LOG.md#d-018)). Si no está: invitación al teléfono que dicte el paciente. |
| Verificación de autorización | El paciente confirma en voz alta o en la tablet **a quién** incluye y **qué** recibirá (estados logísticos; avisos de acción solo si es el principal). Se registra quién autoriza, a quién y cuándo (F-01). |
| Quién aprueba el acceso | El paciente autoriza; el personal registra y aprueba el dispositivo. |
| Qué ve el acompañante | Estados logísticos del caso según su papel. |
| Cómo se revoca | El paciente o el personal; revocar la autorización corta el acceso al momento. |
| Cuándo caduca | Token de reclamación: breve (15 min, P, [Q-21](RISKS_AND_OPEN_QUESTIONS.md#q-21)); acceso: según la política del caso. |

**Dudas para la clínica y su DPD:** cómo se comprueba que el teléfono dictado pertenece a la persona elegida; qué pasa si el paciente se equivoca de número; si la confirmación verbal basta o hace falta firma en la tablet; si se recoge antes de la sedación siempre.

### E3. Paciente que no puede comunicarse

El paciente llega sin poder comunicarse (por ejemplo, inconsciente). Un familiar o una persona vinculada está presente.

Este escenario está **fuera del piloto** mientras [D-024](DECISION_LOG.md#d-024) siga así; se documenta solo para investigar.

Hay que separar dos cosas:

| | Aportar datos | Estar autorizado para recibir actualizaciones |
|---|---|---|
| Qué es | Ayudar a identificar al paciente o facilitar un contacto (nombre, teléfono, relación) | Recibir estados de WardBell sobre el paciente |
| Quién puede | Cualquier persona presente, sin que eso le dé ningún derecho | Solo quien autorice el protocolo asistencial y legal de la clínica |
| Qué genera en WardBell | Opción a evaluar: nada, o un contacto en estado "no autorizado" sin acceso | Un acceso, solo después de esa autorización |

| Aspecto | Opción a evaluar (sin decidir) |
|---|---|
| Quién lo inicia | El personal de la clínica, no la persona que aporta los datos. |
| Datos que se recogen | Los mínimos para el protocolo de la clínica; si se guardan en WardBell, en estado no autorizado y sin acceso. |
| Verificación de identidad | Según el protocolo de la clínica; WardBell no la sustituye. |
| Verificación de autorización | La decide el protocolo asistencial y legal de la clínica. Ni la relación familiar ni tener un QR la conceden. La posible excepción legal para informar a personas vinculadas **no** se interpreta como permiso para mostrar estados de WardBell. |
| Quién aprueba el acceso | La persona que designe el protocolo de la clínica, si es que lo permite. |
| Qué ve el acompañante | Nada hasta que haya autorización. Si la hay, el mismo contenido logístico que en otros casos. |
| Cómo se revoca | Por el personal y, cuando el paciente recupere la capacidad, por el propio paciente, que puede retirar o confirmar el acceso. |
| Cuándo caduca | Según la política del caso; opción a evaluar: caducidad más corta o revisión obligatoria cuando el paciente pueda decidir. |

**Dudas para la clínica y su DPD:** si este escenario tiene cabida en la CMA o solo en Urgencias; qué base jurídica cubriría mostrar estados sin la autorización del paciente; si guardar datos de una persona no autorizada está justificado; qué pasa cuando el paciente recupera la capacidad y no está de acuerdo.

### E4. Iniciativa del personal

La enfermera o Admisión inician el registro o generan una invitación con los datos que aporta el paciente o un tercero.

| Aspecto | Opción a evaluar (sin decidir) |
|---|---|
| Quién lo inicia | Admisión (ya previsto en F-01) o enfermería (por investigar), siempre con un paciente que puede autorizar. |
| Datos que se recogen | Los del contacto, más quién del personal lo inicia y por qué. |
| Comprobaciones | La invitación no se activa sin una autorización registrada del paciente (F-01). Si la inicia enfermería, queda como borrador hasta que esa autorización exista. |
| Verificación de identidad | Del acompañante, igual que en E2 (QR con aprobación, o invitación al teléfono indicado). |
| Quién autoriza el acceso | El paciente. El personal registra, no autoriza por su cuenta. E4 no sirve para activar E3: como E3 no se usa en el piloto, quién podría autorizar en ese caso **no** está resuelto y queda como investigación futura ([Q-24](RISKS_AND_OPEN_QUESTIONS.md#q-24)). |
| Qué ve el acompañante | Según su papel, como en E2. |
| Cómo se revoca | Cualquier persona del personal con permiso y el paciente. |
| Cuándo caduca | Borrador sin autorización: caducidad corta (por definir). Acceso: según la política del caso. |

**Dudas para la clínica y su DPD:** qué roles del personal pueden iniciar una invitación; si debe quedar registrado quién la inició; si enfermería puede hacerlo sin pasar por Admisión; qué se hace con los borradores que nunca se autorizan.

## 4. Antes de usar datos reales

Solo los flujos que se usen de verdad en el piloto deben quedar resueltos antes de tratar datos reales. Hoy son E2 y la parte de E4 que hace Admisión con un paciente capaz. **E1 y E3 quedan fuera del piloto y como investigación futura**: no son condición para empezar.

Para los flujos que se usen, el protocolo asistencial y legal de cada clínica y su DPD deben responder:
1. Qué texto de autorización usa el paciente y qué tipo de estados cubre ([Q-26](RISKS_AND_OPEN_QUESTIONS.md#q-26)).
2. Quién del personal puede iniciar invitaciones y quién aprobar dispositivos.
3. Cómo se documenta cada autorización antes de la purga del caso.
4. Que ninguna excepción legal se use como permiso general para mostrar estados de WardBell.

Si alguna clínica quisiera usar E1, E3 o que enfermería inicie invitaciones, haría falta una decisión de Mauricio y la revisión de esa clínica y su DPD antes de activarlo.

Estos puntos se añaden a los temas de la revisión legal externa ([D-026](DECISION_LOG.md#d-026), [Q-20](RISKS_AND_OPEN_QUESTIONS.md#q-20)) como propuesta, sin cambiar los criterios de entrada de [PILOT_PLAN](PILOT_PLAN.md) hasta que Mauricio lo decida.

## Historial de este documento

| Fecha | Versión | Cambio |
|---|---|---|
| 2026-12-19 | 0.1 | Primer borrador: cuatro escenarios por investigar, a petición de Mauricio. §4 limitada a los flujos que se usen en el piloto (E1 y E3, investigación futura); E4 aclara que no activa E3. |
