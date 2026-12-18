# Risks and Open Questions

Versión 0.1 · 2026-12-18 · Estado: **Borrador** · Fuente principal de: riesgos, contradicciones detectadas, preguntas abiertas, bloqueos y próximos pasos.

Cuando una pregunta o contradicción se resuelve, se marca como **Cerrada** con enlace a la decisión en [DECISION_LOG.md](DECISION_LOG.md). No se borra.

## 1. Preguntas abiertas priorizadas

### 1.1 Bloquean la definición del MVP

Sin respuesta, no se pueden cerrar los criterios de aceptación ni firmar el piloto con una clínica.

| Prioridad | ID | Pregunta | Qué bloquea | Opción que propongo |
|---|---|---|---|---|
| 1 | <a id="q-01"></a>Q-01 | **¿Quién atiende la Campana y cuándo cuenta como respondida?** En el documento de España, el mostrador puede contestar "El equipo le informará en breve" a los 10 min. ¿Eso cierra la solicitud o debe seguir pendiente hasta que responda enfermería? | Criterios de F-08, protocolo por clínica, métricas de la Campana | La respuesta genérica del mostrador **no** cierra la solicitud: queda como "pendiente, el equipo está avisado" hasta que enfermería responda con un estado del catálogo. |
| 2 | <a id="q-02"></a>Q-02 | **¿Qué canal usamos en Valencia para el aviso neutro: WhatsApp + SMS de respaldo, o solo SMS + web?** | Flujo de alta, paquete legal, lista de subencargados, coste por caso | Mantener WhatsApp como propuesta solo si el abogado o DPD lo valida (H-09); preparar SMS + web como alternativa equivalente. |
| 3 | <a id="q-03"></a>Q-03 | **¿Cómo se da de alta el acompañante con el QR?** El MVP de EE. UU. decidió "QR = mismo enlace"; la auditoría pide QR de un solo uso con aprobación en la tablet. | F-02, escenarios de abuso A1-A2, tiempo de Admisión | QR de un solo uso con aprobación en la tablet para Valencia. |
| 4 | <a id="q-04"></a>Q-04 | **¿Confirmas el criterio principal "al menos 1 clínica firma al precio ofrecido" y que la oferta será por centro en tramos por casos al mes?** No hace falta la cifra ahora, sí el formato. | Criterios que se firman con la clínica antes de empezar | Sí a ambos; la cifra sale del modelo de precio antes del cierre. |
| 5 | <a id="q-05"></a>Q-05 | **¿La fase 0 de observación va antes del piloto o dentro de sus 8 semanas? ¿Qué umbral decide seguir o parar?** | Calendario, compromiso con la clínica, criterio de parada | Fase 0 de 1-2 semanas antes del piloto, fuera de las 8 semanas. Seguir si el decisor lo ve prioritario y el problema aparece en la mayoría de los casos observados. |
| 6 | <a id="q-06"></a>Q-06 | **¿Quién hace la revisión legal (abogado o DPD) y con qué presupuesto? ¿WardBell designa DPD propio o externo?** | Uso de datos reales: contrato de encargado, EIPD, textos de autorización y privacidad | DPD externo y revisión legal acotada a un paquete reutilizable para todas las clínicas del piloto. |

### 1.2 No bloquean: opción provisional, pendiente de confirmar

| ID | Pregunta | Opción provisional (pendiente de confirmar) |
|---|---|---|
| <a id="q-07"></a>Q-07 | ¿Solo el contacto principal puede usar la Campana? | Sí, solo el principal, para no multiplicar solicitudes. |
| <a id="q-08"></a>Q-08 | ¿La caducidad de 4 h es configurable entre 2 y 24 h o la clínica solo puede acortarla? | 4 h por defecto; la clínica solo puede acortar. |
| <a id="q-09"></a>Q-09 | ¿Cómo se redacta el aviso de que alguien quiere hablar con el acompañante? | "El equipo quiere hablar con usted. Por favor, acérquese a [lugar]." Sin nombrar al cirujano. |
| <a id="q-10"></a>Q-10 | ¿Aplicamos al catálogo de Valencia las correcciones de copy ya decididas para EE. UU.? | Sí: nombre de pila en lugar de "su familiar"; sin "es algo habitual"; revisar "descansando tranquilo". |
| <a id="q-11"></a>Q-11 | ¿WardBell es producto sanitario? | Se asume que no, con estados solo logísticos; se confirma con un especialista antes del piloto. |
| <a id="q-12"></a>Q-12 | ¿Qué se conserva tras la caducidad? | Se purgan los datos personales del caso; la autorización se entrega antes a la clínica; queda un registro de auditoría seudonimizado (plazo a validar legalmente). |
| <a id="q-13"></a>Q-13 | ¿Cuántas clínicas en el piloto? | 2, las mismas de la fase 0 si dan su conformidad. |
| <a id="q-14"></a>Q-14 | ¿Quién aprueba cambios del catálogo durante el piloto? | WardBell propone y la supervisora de enfermería de la clínica aprueba. |
| <a id="q-15"></a>Q-15 | ¿Límite de dispositivos por contacto y cómo se aprueba uno nuevo? | 2 dispositivos; el tercero requiere aprobación del mostrador. |
| <a id="q-16"></a>Q-16 | ¿Hay estados mínimos obligatorios por caso? | Sí: al menos "Admitido", "En quirófano", "Fin de intervención" y "Alta"; el resto según clínica. |

## 2. Contradicciones detectadas

Ninguna se ha resuelto en silencio. Cada una queda abierta hasta que Mauricio decida.

| ID | Tema | Lo que dice una fuente | Lo que dice otra | Relación |
|---|---|---|---|---|
| <a id="c-01"></a>C-01 | Precio | MVP EE. UU.: "decidido", 150-250 USD por quirófano al mes | Análisis de precio: el cobro por quirófano no se sostiene; tramos por casos. Documento de España: 150-250 € orientativo. Guion: 150-250 €/mes por centro. Mauricio: el precio es un resultado, la cifra no está fijada. | [D-019](DECISION_LOG.md#d-019) |
| <a id="c-02"></a>C-02 | Catálogo | MVP EE. UU.: "10 a 12 estados predefinidos editables por el administrador" | Mauricio: editor aplazado a v1.1; WardBell configura el catálogo base | [D-007](DECISION_LOG.md#d-007) |
| <a id="c-03"></a>C-03 | Idiomas · **Cerrada** | Documento de España: "catalán y valenciano, candidatos de fase 2" | Mauricio: solo español e inglés, sin lenguas cooficiales | Cerrada por [D-012](DECISION_LOG.md#d-012) (Confirmada): valenciano y catalán fuera también de la fase 2 |
| <a id="c-04"></a>C-04 | Alta por QR | Decisión del MVP EE. UU.: el QR es el mismo enlace del SMS | Auditoría y documento de España: QR de un solo uso, 15 min, aprobado en la tablet | [D-018](DECISION_LOG.md#d-018), [Q-03](#q-03) |
| <a id="c-05"></a>C-05 | Métricas de éxito | MVP EE. UU.: éxito si se cumplen adopción + 2 de impacto (−40 % llamadas, −20 % recogida, satisfacción ≥ 4,5, ≥ 2 contratos) | Mauricio: llamadas y boxes son exploratorios; satisfacción sola no basta; criterio principal = oferta de pago y decisión del comprador. Documento de España: ≥ 1 clínica firma. | [D-004](DECISION_LOG.md#d-004), [D-011](DECISION_LOG.md#d-011) |
| <a id="c-06"></a>C-06 | Campana respondida | Documento de España: a los 10 min el mostrador puede responder "El equipo le informará en breve" | Mauricio: la solicitud permanece pendiente hasta que enfermería responda | [D-006](DECISION_LOG.md#d-006), [Q-01](#q-01) |
| <a id="c-07"></a>C-07 | Aviso de conversación | Catálogo (ambos documentos): "El cirujano quiere hablar con usted" | Guion comercial: "El equipo quiere hablar con usted"; principio de no dejar al familiar interpretando una mala noticia | [D-003](DECISION_LOG.md#d-003), [Q-09](#q-09) |
| <a id="c-08"></a>C-08 | Duración del piloto | Guion: 8 semanas = 1 de observación + 7 con WardBell | Documento de España: fase 0 de 1-2 semanas antes de programar, y piloto de 6 a 8 semanas | [D-020](DECISION_LOG.md#d-020), [Q-05](#q-05) |
| <a id="c-09"></a>C-09 | Copy | Catálogos: "Su familiar", "Es algo habitual" / "This is common", "descansando tranquilo" / "resting comfortably" | Decisiones de copy de Mauricio: usar el nombre de pila; rechazados "su familiar", "esto es habitual" y "descansando cómodamente" | [Q-10](#q-10) |
| <a id="c-10"></a>C-10 | Caducidad configurable | Ambos documentos: configurable entre 2 y 24 h | Decisión de arquitectura de EE. UU.: la clínica solo puede acortar | [D-014](DECISION_LOG.md#d-014), [Q-08](#q-08) |
| <a id="c-11"></a>C-11 | Arquitectura | Documento de España marca como "Diseñado" la región de nube, el borrado criptográfico, etc. | Mauricio: no se elige arquitectura técnica todavía | [D-022](DECISION_LOG.md#d-022) |
| <a id="c-12"></a>C-12 | Canal WhatsApp | Documento de España: WhatsApp como canal principal | Auditoría: la política de Meta restringe información de salud; almacenamiento local UE solo en Alemania | [D-013](DECISION_LOG.md#d-013), [Q-02](#q-02) |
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
| R-08 | Se usan datos reales sin el paquete legal completo | Baja | Fatal | Criterios de entrada del piloto | Q-06 |
| R-09 | El precio aceptable no cubre el coste de servir | Media | Alto | Precio derivado del modelo; oferta real al cierre | H-10 |
| R-10 | WardBell se considera producto sanitario | Baja | Alto | Estados solo logísticos; consulta a especialista | H-11 |
| R-11 | Todo depende de una sola persona (observación, venta, configuración, soporte) | Alta | Medio | Acotar a 2 clínicas; documentar procedimientos | Q-13 |

## 4. Bloqueos actuales

- El repositorio de GitHub no se ha podido crear desde la sesión de Claude; Mauricio lo crea y se vincula después.
- No hay revisión legal contratada (Q-06): bloquea el uso de datos reales, no la fase 0.

## 5. Próximos pasos

1. Mauricio revisa esta base documental y responde Q-01 a Q-06.
2. Registrar sus respuestas en DECISION_LOG y cerrar las contradicciones afectadas.
3. Confirmar o corregir las opciones provisionales Q-07 a Q-16.
4. Elegir las 2 clínicas de la fase 0 y pedir la conversación con la supervisora y con gerencia.
5. Preparar la hoja de observación de la fase 0 (documento, sin código).
6. Solo después de la revisión: decidir arquitectura técnica (D-022) y empezar a construir.

## Historial de este documento

| Fecha | Versión | Cambio |
|---|---|---|
| 2026-12-18 | 0.1 | Primer borrador: 16 preguntas, 14 contradicciones y 11 riesgos. |
| 2026-12-18 | 0.2 | C-03 cerrada por D-012. |
