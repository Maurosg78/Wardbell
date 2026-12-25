# Risks and Open Questions

Versión 0.9 · 2026-12-22 · Estado: **Borrador** · Fuente principal de: riesgos, contradicciones detectadas, preguntas abiertas, bloqueos y próximos pasos.

Cuando una pregunta o contradicción se resuelve, se marca como **Cerrada** con enlace a la decisión en [DECISION_LOG.md](DECISION_LOG.md). No se borra.

## 1. Preguntas abiertas priorizadas

### 1.1 Bloquean la definición del MVP

**Ninguna desde el 19-dic-2026.** Mauricio respondió las cinco preguntas bloqueantes ("Para cerrar estas preguntas, propongo estas decisiones", 19-dic). Quedan **condiciones externas** que no bloquean la definición, pero sí el uso de datos reales:
- el DPD de cada clínica aprueba o no WhatsApp ([D-013](DECISION_LOG.md#d-013));
- los presupuestos de la revisión legal caben en el tope de 2.500 € + IVA ([D-026](DECISION_LOG.md#d-026));
- revisión de seguridad terminada antes de elegir arquitectura y proveedores ([D-022](DECISION_LOG.md#d-022)).

Preguntas que antes eran bloqueantes (cerradas):

| ID | Pregunta | Estado |
|---|---|---|
| <a id="q-02"></a>Q-02 | ¿Qué canal usamos en Valencia? | Cerrada por [D-013](DECISION_LOG.md#d-013) (confirmada con condición): WhatsApp + SMS si lo aprueba el DPD de cada clínica; si no, SMS + web |
| <a id="q-03"></a>Q-03 | ¿Cómo se da de alta el acompañante con el QR? | Cerrada por [D-018](DECISION_LOG.md#d-018): token de reclamación de un solo uso, caducidad breve, aprobación en la tablet |
| <a id="q-04"></a>Q-04 | ¿Criterio principal y formato de la oferta? | Cerrada por [D-011](DECISION_LOG.md#d-011) y [D-019](DECISION_LOG.md#d-019): 1 de 2 clínicas firma una oferta real por centro en tramos; señal inicial, no validación |
| <a id="q-05"></a>Q-05 | ¿La observación cuenta dentro de las 6-8 semanas? | Cerrada por [D-020](DECISION_LOG.md#d-020): no, va separada y antes |
| <a id="q-06"></a>Q-06 | ¿Quién hace la revisión legal y con qué presupuesto? | Cerrada por [D-026](DECISION_LOG.md#d-026): revisión externa, alcance y precio cerrados, tope 2.500 € + IVA. Lo del DPD de WardBell pasa a [Q-19](#q-19) |

### 1.2 No bloquean: opción provisional, pendiente de confirmar

| ID | Pregunta | Opción provisional (pendiente de confirmar) |
|---|---|---|
| <a id="q-01"></a>Q-01 | **Campana: ¿puede el mostrador enviar un mensaje intermedio a los 10 min, y quién de enfermería responde en cada clínica?** Ya está decidido que ese mensaje no cierra la solicitud ([D-005](DECISION_LOG.md#d-005)). Antes era bloqueante; ahora tiene opción provisional. | Sí: el mostrador puede enviar "El equipo está avisado y le informará en breve", que aparece en la línea de tiempo sin cambiar el estado a respondida. Cada clínica nombra el rol de enfermería que responde. |
| <a id="q-07"></a>Q-07 | ¿Solo el contacto principal puede usar la Campana? (La disponibilidad inmediata, el reinicio a la hora y el aviso de capacidad ya están confirmados en [D-006](DECISION_LOG.md#d-006).) | Sí, solo el principal, para no multiplicar solicitudes. |
| <a id="q-08"></a>Q-08 | ¿La caducidad de 4 h es configurable entre 2 y 24 h o la clínica solo puede acortarla? | 4 h por defecto; la clínica solo puede acortar. |
| <a id="q-09"></a>Q-09 | ¿Cómo se redacta el aviso de que alguien quiere hablar con el acompañante? | "El equipo quiere hablar con usted. Por favor, acérquese a [lugar]." Sin nombrar al cirujano. |
| <a id="q-10"></a>Q-10 | ¿Aplicamos al catálogo de Valencia las correcciones de copy ya decididas para EE. UU.? | Sí: nombre de pila en lugar de "su familiar"; sin "es algo habitual"; revisar "descansando tranquilo". |
| <a id="q-11"></a>Q-11 | ¿WardBell es producto sanitario? | Se asume que no, con estados solo logísticos; se confirma con un especialista antes del piloto. |
| <a id="q-12"></a>Q-12 | ¿Qué se conserva tras la caducidad? | Se purgan los datos personales del caso; la autorización se entrega antes a la clínica; queda un registro de auditoría seudonimizado (plazo a validar legalmente). |
| <a id="q-13"></a>Q-13 | ¿Cuántas clínicas en el piloto? | 2, las mismas de la fase 0 si dan su conformidad. |
| <a id="q-14"></a>Q-14 | ¿Quién aprueba cambios del catálogo durante el piloto? | WardBell propone y la supervisora de enfermería de la clínica aprueba. |
| <a id="q-15"></a>Q-15 | ¿Límite de dispositivos por contacto y cómo se aprueba uno nuevo? | 2 dispositivos; el tercero requiere aprobación del mostrador. |
| <a id="q-16"></a>Q-16 | ¿Hay estados mínimos obligatorios por caso? | Sí: al menos "Admitido", "En quirófano", "Fin de intervención" y "Alta"; el resto según clínica. |
| <a id="q-19"></a>Q-19 | ¿WardBell designa DPD propio o externo? (Antes iba dentro de Q-06.) | Externo, y solo si la revisión legal lo considera necesario para un encargado de este tamaño. |
| <a id="q-20"></a>Q-20 | ¿Qué alcance exacto se pide a la revisión legal externa? | Contrato de encargado, autorización del paciente, aviso de privacidad del acompañante, base para la EIPD de la clínica, WhatsApp y clasificación como producto sanitario ([D-026](DECISION_LOG.md#d-026)). |
| <a id="q-21"></a>Q-21 | ¿Cuánto dura el token de reclamación del QR? | 15 min, como en el documento de España ([D-018](DECISION_LOG.md#d-018)). |
| <a id="q-22"></a>Q-22 | E1: ¿puede un paciente capaz invitar a sus acompañantes con un QR, y cómo se evita que ese QR dé acceso a episodios futuros? ([COMPANION_ONBOARDING_SCENARIOS.md](COMPANION_ONBOARDING_SCENARIOS.md)) | Fuera del piloto. Si se estudia, el QR solo inicia una invitación limitada al episodio actual, revocable y con caducidad. |
| <a id="q-23"></a>Q-23 | E2: si el paciente no tenía contacto registrado, ¿cómo se confirma a quién quiere incluir, que el teléfono es de esa persona y qué recibirá? | El paciente confirma en la tablet a quién y con qué papel; el dispositivo se aprueba con QR y código corto si el acompañante está presente, o por invitación al teléfono dictado si no. |
| <a id="q-24"></a>Q-24 | E3: si el paciente no puede comunicarse, ¿quién puede autorizar que alguien reciba estados, y se guardan en WardBell los datos de quien solo aporta información? | Fuera del piloto ([D-024](DECISION_LOG.md#d-024)). Aportar datos no da acceso; ni la relación familiar ni un QR autorizan; ninguna excepción legal se toma como permiso para mostrar estados. Lo decide el protocolo de cada clínica con su DPD. |
| <a id="q-25"></a>Q-25 | E4: ¿puede enfermería iniciar el registro o generar una invitación, qué comprobaciones requiere y quién autoriza? | Puede preparar un borrador, pero no se activa sin autorización registrada del paciente; queda registrado quién lo inició. |
| <a id="q-26"></a>Q-26 | ¿Qué texto de autorización usa el paciente en cada escenario admitido y qué tipo de estados cubre? | Un único texto para E2 y E4 que cubre solo estados logísticos; E1 y E3 no se admiten en el piloto. A revisar en la revisión legal externa ([Q-20](#q-20)). |
| <a id="q-27"></a>Q-27 | ¿Puede el personal enviar audio, foto o vídeo al acompañante? (Mauricio, 20-dic: "vemos la posibilidad de mandar archivos de audio y foto/video".) | Fuera del piloto, como idea por estudiar. Una foto o un audio del paciente es dato de salud y de imagen, permite comunicar contenido clínico que el catálogo cerrado evita ([D-003](DECISION_LOG.md#d-003), [D-009](DECISION_LOG.md#d-009), [D-029](DECISION_LOG.md#d-029)) y amplía la revisión legal. Si se estudia, empezar por contenido de la clínica, no del paciente (por ejemplo, un audio fijo de bienvenida o una foto de la sala de espera). |
| <a id="q-28"></a>Q-28 | **Cerrada por [D-030](DECISION_LOG.md#d-030) (22-dic).** Piloto sin conexión al sistema de la clínica; alta manual en Admisión. | Se pregunta en paralelo a las 2 clínicas qué sistema usan y qué exponen (HL7, FHIR, exportación); integración en fase 2 si es viable. |
| <a id="q-29"></a>Q-29 | **Cerrada por [D-031](DECISION_LOG.md#d-031) (22-dic).** Envían estado Admisión y enfermería, desde la tablet o PC compartido del puesto de enfermería. | Pendiente de confirmar: si el mostrador o el administrador también envían; hoy no. |
| <a id="q-30"></a>Q-30 | Una pantalla fija del puesto de enfermería, ¿debe seguir recibiendo avisos de Campana aunque nadie la toque, o se bloquea a los 5 min como el resto de sesiones? ([ADR 0007](adr/0007-consola-web-del-personal.md)) | **Decidido por Mauricio (22-dic), provisional:** la pantalla bloqueada muestra solo el total de Campanas pendientes de su clínica, sin identificadores ni datos del paciente, con una credencial propia del puesto que identifica la pantalla y limita la respuesta a su clínica ([ADR 0008](adr/0008-credencial-del-puesto.md)). El refresco automático sigue sin extender el bloqueo. Falta: prueba de posesión del dispositivo, pantalla de administración y decidir con la clínica dónde se coloca el puesto. |
| <a id="q-31"></a>Q-31 | **Bloquea datos reales.** El nombre de pila del paciente, ¿basta como comprobación de quién recibió el enlace? Alguien que conozca al paciente puede acertarlo (revisión del 24-dic, [ADR 0010](adr/0010-invitacion-sms-y-nombre-de-pila.md)). Y la prueba de autorización ¿qué debe incluir para acreditar el consentimiento de cada persona? | Provisional: el cotejo del nombre queda **solo para el prototipo con datos inventados**. Antes de un piloto real con el DPD: una comprobación independiente (por ejemplo un código que el paciente da por otro canal) o limitar el alta remota a quien pueda confirmarse en persona; y la prueba que se entrega a la clínica debe llevar, por cada persona, su nombre, teléfono, avisos permitidos, fecha y retirada (RGPD art. 7.1 y 7.3). |
| <a id="q-17"></a>Q-17 | ¿La ventana de la Campana se ajusta a la duración típica de cada intervención ([D-025](DECISION_LOG.md#d-025))? Afecta a MVP_SCOPE F-01 y F-08, D-006, PILOT_PLAN y H-13. | No por ahora: se mantiene la ventana fija de 60 min (configurable 30-90) y la fase 0 recoge duraciones por tipo para decidir. |
| <a id="q-18"></a>Q-18 | ¿Qué umbral de la fase 0 decide seguir, cambiar o parar? (Antes iba dentro de Q-05.) | Seguir si el decisor lo ve prioritario y el problema aparece en la mayoría de los casos observados. |

## 2. Contradicciones detectadas

Ninguna se ha resuelto en silencio. Cada una queda abierta hasta que Mauricio decida.

| ID | Tema | Lo que dice una fuente | Lo que dice otra | Relación |
|---|---|---|---|---|
| <a id="c-01"></a>C-01 | Precio · **Parcialmente resuelta** | MVP EE. UU.: "decidido", 150-250 USD por quirófano al mes | Análisis de precio: el cobro por quirófano no se sostiene; tramos por casos. Documento de España: 150-250 € orientativo. Guion: 150-250 €/mes por centro. Mauricio: el precio es un resultado, la cifra no está fijada. | Formato resuelto por [D-019](DECISION_LOG.md#d-019) (por centro, tramos por casos). Abierta la cifra |
| <a id="c-02"></a>C-02 | Catálogo | MVP EE. UU.: "10 a 12 estados predefinidos editables por el administrador" | Mauricio: editor aplazado a v1.1; WardBell configura el catálogo base | [D-007](DECISION_LOG.md#d-007) |
| <a id="c-03"></a>C-03 | Idiomas · **Cerrada** | Documento de España: "catalán y valenciano, candidatos de fase 2" | Mauricio: solo español e inglés, sin lenguas cooficiales | Cerrada por [D-012](DECISION_LOG.md#d-012) (Confirmada): valenciano y catalán fuera también de la fase 2 |
| <a id="c-04"></a>C-04 | Alta por QR · **Cerrada** | Decisión del MVP EE. UU.: el QR es el mismo enlace del SMS | Auditoría y documento de España: QR de un solo uso, 15 min, aprobado en la tablet | Cerrada por [D-018](DECISION_LOG.md#d-018) para Valencia: token de un solo uso; la decisión de EE. UU. no cambia |
| <a id="c-05"></a>C-05 | Métricas de éxito · **Cerrada** | MVP EE. UU.: éxito si se cumplen adopción + 2 de impacto (−40 % llamadas, −20 % recogida, satisfacción ≥ 4,5, ≥ 2 contratos) | Mauricio: llamadas y boxes son exploratorios; satisfacción sola no basta; criterio principal = oferta de pago y decisión del comprador. Documento de España: ≥ 1 clínica firma. | Cerrada por [D-004](DECISION_LOG.md#d-004) y [D-011](DECISION_LOG.md#d-011): 1 de 2 clínicas firma; el resto es exploratorio |
| <a id="c-06"></a>C-06 | Campana respondida · **Cerrada** | Documento de España: a los 10 min el mostrador puede responder "El equipo le informará en breve" | Mauricio: la solicitud permanece pendiente hasta que enfermería responda | Cerrada por [D-005](DECISION_LOG.md#d-005): el mensaje del mostrador no la cierra. Queda abierto si ese mensaje existe ([Q-01](#q-01)) |
| <a id="c-07"></a>C-07 | Aviso de conversación | Catálogo (ambos documentos): "El cirujano quiere hablar con usted" | Guion comercial: "El equipo quiere hablar con usted"; principio de no dejar al familiar interpretando una mala noticia | [D-003](DECISION_LOG.md#d-003), [Q-09](#q-09) |
| <a id="c-08"></a>C-08 | Duración del piloto · **Cerrada** | Guion: 8 semanas = 1 de observación + 7 con WardBell | Documento de España: fase 0 de 1-2 semanas antes de programar, y piloto de 6 a 8 semanas | Resuelto por [D-020](DECISION_LOG.md#d-020): 2 semanas de observación antes de programar. El guion comercial se ha corregido para reflejarlo (18-dic). Cerrado el 19-dic: van separadas de las 6-8 semanas ([Q-05](#q-05)) |
| <a id="c-09"></a>C-09 | Copy | Catálogos: "Su familiar", "Es algo habitual" / "This is common", "descansando tranquilo" / "resting comfortably" | Decisiones de copy de Mauricio: usar el nombre de pila; rechazados "su familiar", "esto es habitual" y "descansando cómodamente" | [Q-10](#q-10) |
| <a id="c-10"></a>C-10 | Caducidad configurable | Ambos documentos: configurable entre 2 y 24 h | Decisión de arquitectura de EE. UU.: la clínica solo puede acortar | [D-014](DECISION_LOG.md#d-014), [Q-08](#q-08) |
| <a id="c-11"></a>C-11 | Arquitectura | Documento de España marca como "Diseñado" la región de nube, el borrado criptográfico, etc. | Mauricio: no se elige arquitectura técnica todavía | [D-022](DECISION_LOG.md#d-022) |
| <a id="c-12"></a>C-12 | Canal WhatsApp · **Pendiente de condición** | Documento de España: WhatsApp como canal principal | Auditoría: la política de Meta restringe información de salud; almacenamiento local UE solo en Alemania | [D-013](DECISION_LOG.md#d-013): WhatsApp solo con aprobación del DPD de cada clínica; si no, SMS + web. Se cierra clínica a clínica |
| <a id="c-13"></a>C-13 | Propuesta de valor | MVP EE. UU.: valor para el centro = menos interrupciones, altas más rápidas y mejor encuesta | Mauricio: valor principal = experiencia del acompañante y percepción de cuidado | [D-002](DECISION_LOG.md#d-002) |
| <a id="c-14"></a>C-14 | Retención | MVP EE. UU.: purga "según la política de retención"; documento de copy: retención "abierta" | Documento de España: purga al caducar + auditoría seudonimizada 6 años | [Q-12](#q-12) |

## 3. Riesgos

Probabilidad e impacto: Alta / Media / Baja (estimación inicial, sin datos).

| ID | Riesgo | Prob. | Impacto | Mitigación prevista | Ligado a |
|---|---|---|---|---|---|
| R-01 | Enfermería deja de enviar estados en horas punta | Media | Alto | 2 toques, catálogo corto, observación previa, supervisora implicada | H-04 |
| <a id="r-02"></a>R-02 | WhatsApp no es legalmente viable o Meta lo restringe | Media | Alto | Aviso neutro sin datos de salud; alternativa SMS + web preparada | H-09, Q-02 |
| R-03 | Se filtra información clínica por el catálogo o por una variable (ej. un lugar llamado "Consulta de oncología") | Baja | Alto | Catálogo configurado y revisado por WardBell; sin texto libre | D-007, D-009 |
| <a id="r-04"></a>R-04 | La Campana se convierte en otra cola de trabajo o deja solicitudes pendientes que generan más ansiedad | Media | Alto | Protocolo firmado por clínica, sin sonido, límite de frecuencia, métricas propias | D-005, H-07 |
| R-05 | El acompañante interpreta una mala noticia a partir de un aviso | Media | Alto | Avisos de acción que solo piden acercarse; malas noticias siempre en persona | D-003, Q-09 |
| R-06 | Enlace reenviado, QR fotografiado o acceso tras la caducidad | Media | Alto | Escenarios A1-A8 probados antes de datos reales | D-010 |
| R-07 | No se consigue acceso al decisor de compra | Media | Fatal | Contactos personales primero; criterio de parada en fase 0 | H-02 |
| R-08 | Se usan datos reales sin el paquete legal completo | Baja | Fatal | Criterios de entrada del piloto; revisión legal externa ([D-026](DECISION_LOG.md#d-026)) | D-026 |
| R-09 | El precio aceptable no cubre el coste de servir | Media | Alto | Precio derivado del modelo; oferta real al cierre | H-10 |
| R-10 | WardBell se considera producto sanitario | Baja | Alto | Estados solo logísticos; consulta a especialista | H-11 |
| R-15 | La revisión legal no cabe en el tope de 2.500 € + IVA o pide más alcance, y retrasa el piloto | Media | Medio | Pedir varios presupuestos con alcance cerrado; volver a decidir antes de contratar ([D-026](DECISION_LOG.md#d-026)) | D-026, Q-20 |
| R-16 | Clínicas con canales distintos (una con WhatsApp, otra solo SMS) complican comparar resultados | Media | Bajo | Registrar el canal de cada clínica y analizar por clínica | D-013 |
| R-17 | Un familiar presente o alguien con un QR recibe estados sin la autorización del paciente | Baja | Alto | Aportar datos o tener un QR no autoriza; aprobación en tablet; flujos usados en el piloto revisados con cada clínica y su DPD ([COMPANION_ONBOARDING_SCENARIOS.md](COMPANION_ONBOARDING_SCENARIOS.md)) | D-018, Q-24 |
| R-18 | **Técnico:** la purga por destrucción de la clave del caso no protege una copia de seguridad hecha antes de la purga si la clave envuelta vive en la misma base de datos (hallazgo del prototipo, hito 3) | Alta si no se corrige | Alto | Destruir de forma irreversible la clave específica de cada caso, guardada fuera de las copias de la base de datos (un KMS por sí solo no basta si conserva la clave que la desenvuelve), o reconocer que los datos son recuperables hasta que caduquen las copias, con un plazo corto documentado en la EIPD; decidir en la revisión de seguridad ([ADR 0002](adr/0002-cifrado-por-caso.md)) | — |
| R-11 | Todo depende de una sola persona (observación, venta, configuración, soporte) | Alta | Medio | Acotar a 2 clínicas; documentar procedimientos | Q-13 |
| R-12 | **Documental:** los documentos de referencia (MVP EE. UU., Fase 1 España) siguen con textos y cifras superadas y pueden reutilizarse por error en material para clínicas | Media | Medio | `docs/` es la referencia de trabajo; lo que no está confirmado queda abierto ([README §5](README.md#5-estrategia-de-resolución-de-conflictos)); cada diferencia queda como `C-##` | C-01 a C-14 |
| R-13 | **Documental:** el repositorio es público y contiene estrategia, precios y riesgos | Alta mientras siga público | Medio | Mauricio ha decidido mantener el repositorio público por ahora (19-dic: "no lo pasaré a privado por ahora"). No hay plan ni fecha para cambiar la visibilidad. Mientras sea público, no se publican datos personales, secretos ni contenido que Mauricio no quiera hacer público; ante la duda, se le pregunta antes de subir. Desde el 19-dic también contiene el código del prototipo ([D-027](DECISION_LOG.md#d-027)): escaneo de secretos obligatorio; cerrarlo más adelante no retira las copias hechas mientras fue público | — |
| R-14 | **Documental:** existe una copia de `docs/` en los archivos del proyecto además del repositorio y pueden divergir | Media | Bajo | El repositorio es la versión de trabajo; la copia del proyecto solo se usa para compartir y se sobrescribe desde el repositorio | — |

## 4. Bloqueos actuales

- Ninguna pregunta bloquea ya la definición del MVP.
- El uso de datos reales queda bloqueado hasta cumplir los criterios de entrada de [PILOT_PLAN §5](PILOT_PLAN.md#5-criterios-de-entrada-antes-del-primer-caso-real): revisión legal externa terminada, EIPD documentada por la clínica, canal aprobado por su DPD y revisión de seguridad.

## 5. Próximos pasos

1. Pedir presupuestos de revisión legal externa con alcance cerrado (Q-20) y tope de 2.500 € + IVA.
2. Elegir las 2 clínicas de la fase 0 y pedir la conversación con la supervisora y con gerencia.
3. Preparar la hoja anónima de observación de la fase 0 (documento, sin código).
4. Marco técnico de España como documentación y opciones comparadas, sin elegir arquitectura ni proveedores ([D-022](DECISION_LOG.md#d-022)).
5. Confirmar o corregir las opciones provisionales Q-01 y Q-07 a Q-29. Q-28 está cerrada por D-030.
6. Revisar con cada clínica y su DPD, antes de usar datos reales, los flujos de incorporación que se usen en el piloto (E2 y la parte de E4 que hace Admisión). E1 y E3 quedan como investigación futura.
7. Prototipo con datos inventados según [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md), partiendo de las observaciones clínicas de Mauricio ([D-020](DECISION_LOG.md#d-020) modificada); los hitos A y B esperan a sus respuestas.

## Historial de este documento

| Fecha | Versión | Cambio |
|---|---|---|
| 2026-12-18 | 0.1 | Primer borrador: 16 preguntas, 14 contradicciones y 11 riesgos. |
| 2026-12-18 | 0.2 | C-03 cerrada por D-012. C-06 cerrada por D-005. Q-01 deja de ser bloqueante (opción provisional). Nueva Q-17. Q-05 acotada a si la observación cuenta dentro del piloto; el umbral pasa a Q-18. C-08 parcialmente resuelta por D-020. Nuevos riesgos documentales R-12 a R-14. Bloqueo del repositorio resuelto. R-13 recoge que el repositorio es público por ahora y qué no se publica. |
| 2026-12-19 | 0.3 | R-13: repositorio público por decisión de Mauricio, sin plan ni fecha para cambiarlo. |
| 2026-12-19 | 0.4 | Q-02 a Q-06 cerradas por decisiones de Mauricio; ya no hay preguntas bloqueantes. Nuevas Q-19 a Q-21 y R-15, R-16. C-04, C-05 y C-08 cerradas; C-01 parcialmente resuelta; C-12 pendiente de la condición del DPD. Bloqueos y próximos pasos actualizados. |
| 2026-12-19 | 0.5 | Nuevas Q-22 a Q-26 y R-17 por los escenarios de incorporación de acompañantes. |
| 2026-12-19 | 0.6 | R-13 incluye el código del prototipo (D-027). Próximo paso 7 actualizado por D-020 modificada. |
| 2026-12-20 | 0.7 | Nuevo R-18: la purga criptográfica no cubre copias de seguridad si la clave vive en la misma base de datos. |
| 2026-12-20 | 0.8 | Nuevas Q-27 (audio, foto y vídeo), Q-28 (datos de la ficha de ingreso e integración con el sistema de la clínica, choca con D-001) y Q-29 (quién envía cada estado). Q-07 remite a D-006. |
| 2026-12-22 | 0.9 | Q-28 cerrada por D-030: el piloto va sin EMR. |

**Q-31 · addenda (24-dic, revisión por pares del PR 11).** (a) Antes de datos reales hay que cerrar con el DPD cómo se presenta y se registra la aceptación del acompañante: hoy el navegador envía `privacyAccepted: true` al pulsar «Sí, quiero recibirlos», sin un aviso completo con la información que prevé el proyecto; la pantalla ya no dice que los avisos «no contienen información clínica» (revelan que la persona recibe atención sanitaria). (b) La retirada inmediata solo existe en la consola para casos abiertos; en casos cerrados el acceso caduca solo. Falta decidir si hace falta una vía operativa para cerrados. (c) El envío es simulado (`FakeNotifier`) y la consola lo indica.

**Q-32 · Doble factor y recuperación del personal (25-dic).** Abiertas, para Mauricio, la clínica y su DPD ([ADR 0012](adr/0012-doble-factor-y-recuperacion-del-personal.md)): TOTP en el móvil personal o llaves FIDO2 de la clínica; quién es administrador y su sustituto (mínimo dos); si soporte de WardBell restablece cuentas y con qué verificación; segundo factor en cada inicio o una vez por turno; códigos de recuperación impresos. **Recomendación de Mauricio (25-dic) incorporada al ADR como propuesta:** llaves FIDO2 de la clínica con respaldo (alternativa TOTP en dispositivo de trabajo, sin SMS); mínimo dos administradores; soporte de WardBell no restablece cuentas; segundo factor en cada inicio; códigos de recuperación custodiados por el empleado. Abierto: coste y reposición de llaves, procedimiento excepcional con el DPD, navegadores del puesto.

**Q-33 · Mensaje propio de 80 caracteres con cada estado (25-dic).** [D-036](DECISION_LOG.md#d-036), ordenado por Mauricio, reintroduce texto libre acotado que [D-009](DECISION_LOG.md#d-009) había aplazado. Abiertas: si la clínica y su DPD lo aceptan; cómo se evita que alguien escriba datos clínicos (hoy solo un aviso en la consola); si se guarda registro de quién escribió qué (hoy no se audita el contenido); términos de uso de [D-029](DECISION_LOG.md#d-029).
