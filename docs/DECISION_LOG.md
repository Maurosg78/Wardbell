# Decision Log

Versión 0.2 · 2026-12-18 · **Fuente principal del estado de cada decisión.** Si otro documento dice algo distinto, manda este.

## Cómo leer este registro

**Estados**

| Estado | Significa |
|---|---|
| **Confirmada** | Mauricio la ha decidido expresamente. Se construye y se mide sobre ella. |
| **Propuesta** | Viene de un documento de referencia, de una auditoría o de Claude. Se usa como opción provisional, pero no está aprobada. |
| **Aplazada** | Decidido que no entra en el piloto. Puede volver en una fase posterior. |
| **Reabierta** | Estaba confirmada y algo obliga a revisarla. |
| **Sustituida** | Reemplazada por otra decisión (se indica cuál). |

**Plantilla de entrada**

```
### D-### · Título
- Fecha · Estado · Decide
- Contexto
- Alternativas consideradas
- Decisión y motivo
- Consecuencias (qué partes del producto afecta)
- Qué nos haría reabrirla
- Enlaces
```

Las decisiones de esta primera versión se registran a partir de lo que Mauricio fijó el 18-dic-2026 en el proyecto y en el mensaje de arranque de esta base documental. Las que vienen solo de los documentos de referencia están como **Propuesta**.

## Índice

| ID | Decisión | Estado |
|---|---|---|
| [D-001](#d-001) | Piloto en clínicas privadas con CMA en Valencia, sin integración con la historia clínica | Confirmada |
| [D-002](#d-002) | Valor principal: experiencia del acompañante y percepción de cuidado | Confirmada |
| [D-003](#d-003) | WardBell no sustituye la conversación clínica ni las malas noticias en persona | Confirmada |
| [D-004](#d-004) | Ahorro de llamadas y liberación de boxes = datos exploratorios, no tesis | Confirmada |
| [D-005](#d-005) | Campana Silenciosa dentro del piloto, activable por clínica | Confirmada |
| [D-006](#d-006) | Parámetros de la Campana (quién la usa, cuándo se activa, escalado) | Propuesta |
| [D-007](#d-007) | Catálogo editable por la clínica aplazado a v1.1; WardBell configura el base | Confirmada |
| [D-008](#d-008) | Estados predefinidos con variables de lugar y demora | Confirmada |
| [D-009](#d-009) | Sin texto libre del personal en el piloto; nota libre a fase 2 | Propuesta |
| [D-010](#d-010) | Pruebas de abuso del enlace antes de usar datos reales | Confirmada |
| [D-011](#d-011) | Criterios de éxito escritos antes de empezar, con oferta de pago real | Confirmada |
| [D-012](#d-012) | Idiomas del piloto: solo español e inglés | Confirmada |
| [D-013](#d-013) | Canal en Valencia: WhatsApp + SMS de respaldo + web del acompañante | Propuesta |
| [D-014](#d-014) | Caducidad del acceso 4 h tras el alta | Confirmada (EE. UU.) · Propuesta (Valencia) |
| [D-015](#d-015) | Dental, fisioterapia y terapias infantiles fuera del piloto | Aplazada |
| [D-016](#d-016) | Mensajes de canal neutros; nombre de pila solo dentro de la web | Confirmada |
| [D-017](#d-017) | Contacto principal y secundarios; avisos de acción solo al principal | Confirmada |
| [D-018](#d-018) | Alta del acompañante por QR | Propuesta (en conflicto) |
| [D-019](#d-019) | Precio: piloto sin coste; precio final derivado del modelo, no fijado | Confirmada · formato Propuesta |
| [D-020](#d-020) | Fase 0: dos semanas de observación en 2 clínicas antes de programar | Confirmada |
| [D-021](#d-021) | Base documental revisada antes de escribir código | Confirmada |
| [D-022](#d-022) | Arquitectura técnica sin elegir; propuestas previas solo como referencia | Confirmada |
| [D-023](#d-023) | Apple/Google Wallet fuera del piloto | Propuesta |
| [D-024](#d-024) | Paciente inconsciente fuera del piloto; autorización antes de la sedación | Propuesta |
| [D-025](#d-025) | Ventana de la Campana ajustada a la duración típica de cada intervención | Propuesta (idea por validar) |

---

### D-001
**Piloto en clínicas privadas con CMA en Valencia, sin integración con la historia clínica**
- 2026-12-18 · **Confirmada** · Mauricio
- **Contexto:** el plan inicial era lanzar en EE. UU. (centros de cirugía ambulatoria). Mauricio vive en Valencia y quiere un mercado laboratorio cercano y una posible solicitud a Lanzadera.
- **Alternativas:** EE. UU. primero; hospitales públicos; España con integración HIS.
- **Motivo:** acceso directo a clínicas, ciclo de venta corto en la privada, validación rápida sin depender de proveedores de historia clínica.
- **Consecuencias:** marco legal RGPD/LOPDGDD/Ley 41/2002; alta manual del caso; EE. UU., Canadá y Australia pasan a fases posteriores.
- **Reabrir si:** la fase 0 muestra que el problema es poco frecuente o que ninguna clínica da acceso al decisor ([PILOT_PLAN §Pausa](PILOT_PLAN.md#7-condiciones-de-pausa-o-parada)).

### D-002
**Valor principal: experiencia del acompañante y percepción de cuidado de la clínica**
- 2026-12-18 · **Confirmada** · Mauricio
- **Contexto:** las primeras versiones vendían ahorro de llamadas y altas más rápidas.
- **Alternativas:** tesis de eficiencia operativa; tesis de puntuación en encuestas.
- **Motivo:** "no todo es dinero"; el acompañante bien tratado puede ser paciente mañana. El ahorro operativo calculado no paga el producto por sí solo.
- **Consecuencias:** el guion comercial, las métricas y el precio se apoyan en experiencia y diferenciación. Fidelización y recomendación quedan como hipótesis ([H-03](ASSUMPTIONS_AND_VALIDATION.md#h-03)).
- **Reabrir si:** los compradores de la fase 0 solo valoran la eficiencia.

### D-003
**WardBell no sustituye la conversación clínica ni la comunicación presencial de malas noticias, retrasos serios o información médica**
- 2026-12-18 · **Confirmada** · Mauricio
- **Consecuencias:** catálogo sin estados clínicos; los avisos de acción solo piden acercarse; revisar la redacción del aviso "Cirujano quiere hablar" ([C-07](RISKS_AND_OPEN_QUESTIONS.md#c-07)); la Campana no es chat médico.
- **Reabrir si:** nunca como principio; solo se revisa su aplicación concreta.

### D-004
**El ahorro de llamadas y la liberación de boxes se miden como datos exploratorios, no como tesis principal ni justificación del precio**
- 2026-12-18 · **Confirmada** · Mauricio
- **Consecuencias:** las metas de reducción de llamadas del documento de EE. UU. (−40 %, −20 %) dejan de ser criterios de éxito ([C-05](RISKS_AND_OPEN_QUESTIONS.md#c-05)).
- **Reabrir si:** un comprador real condiciona la compra a ese ahorro.

### D-005
**La Campana Silenciosa entra en el piloto, activable por clínica**
- 2026-12-18 · **Confirmada** · Mauricio
- **Qué se fija:** es visual y silenciosa; el acompañante puede pedir una actualización; la solicitud queda visible como pendiente hasta que enfermería responde; la interfaz distingue enviada, pendiente y respondida y no sugiere respuesta inmediata; no es canal de urgencias ni chat médico; la respuesta se limita a información logística predefinida; siempre hay un texto claro para emergencias o dudas médicas. Cada clínica acuerda quién la atiende.
- **Persistencia visual (confirmada, 2026-12-18):** la señal visual de la solicitud sigue activa en la consola y la solicitud sigue como pendiente en la web del acompañante hasta que enfermería responde. Un mensaje intermedio de otra persona (por ejemplo, del mostrador) no la marca como respondida. Esto cierra [C-06](RISKS_AND_OPEN_QUESTIONS.md#c-06).
- **Alternativas:** dejarla para fase 2; chat libre.
- **Motivo:** es el diferencial frente a sistemas de un solo sentido y responde a la incertidumbre del acompañante sin abrir un canal clínico.
- **Consecuencias:** [MVP_SCOPE F-08](MVP_SCOPE.md#f-08-campana-silenciosa); métricas propias en el piloto; riesgo de convertirse en cola de trabajo ([R-04](RISKS_AND_OPEN_QUESTIONS.md#r-04)).
- **Reabrir si:** en el piloto las solicitudes pendientes sin respuesta generan más ansiedad que la que resuelven.

### D-006
**Parámetros de la Campana**
- 2026-12-18 · **Propuesta** · origen: documento Fase 1 España
- **Opción provisional (sin cambios en v0.2):** solo el contacto principal; disponible 60 min después del último estado (configurable 30-90); máximo una solicitud cada 60 min; punto ámbar sin sonido en la consola; a los 10 min sin respuesta, también aparece en el mostrador.
- **Ya no está pendiente:** si la respuesta genérica del mostrador cierra la solicitud. No la cierra ([D-005](#d-005)).
- **Sigue pendiente:** si el mostrador puede enviar ese mensaje intermedio y con qué texto ([Q-01](RISKS_AND_OPEN_QUESTIONS.md#q-01)); si la ventana fija de 60 min se sustituye por una ajustada a la intervención ([D-025](#d-025)).
- **Reabrir si:** la observación muestra que la espera razonable sin noticias es distinta de 60 min.

### D-007
**El catálogo editable por la clínica se aplaza a v1.1; en el piloto WardBell configura el catálogo base con cada clínica**
- 2026-12-18 · **Confirmada** · Mauricio
- **Alternativas:** editor con filtro de términos clínicos y revisión de WardBell desde v1.
- **Motivo:** el editor abre una vía para que se cuelen estados clínicos y no es necesario para validar el valor.
- **Consecuencias:** el documento de EE. UU. ("estados editables por el administrador") queda desalineado ([C-02](RISKS_AND_OPEN_QUESTIONS.md#c-02)); WardBell necesita un procedimiento de configuración por clínica.
- **Reabrir si:** el ritmo de cambios pedidos por las clínicas desborda al equipo de WardBell.

### D-008
**Se mantienen los estados predefinidos y las variables de lugar y demora**
- 2026-12-18 · **Confirmada** · Mauricio
- **Consecuencias:** cada opción de variable es un botón propio (lista cerrada, máximo 4 por variable) para mantener 2 toques.

### D-009
**Sin texto libre del personal en el piloto; la nota libre de 80 caracteres queda para fase 2, solo si el piloto la justifica**
- 2026-12-18 · **Propuesta** · origen: documento Fase 1 España; coherente con D-003 y D-005
- **Motivo:** el texto libre es la vía principal por la que se filtraría información clínica.
- **Consecuencias:** botón "Me faltó un estado" para medir la necesidad.

### D-010
**Antes de usar datos reales se prueban los escenarios de abuso del enlace, reenvío, revocación y caducidad**
- 2026-12-18 · **Confirmada** · Mauricio
- **Consecuencias:** criterio de entrada al piloto ([PILOT_PLAN §5](PILOT_PLAN.md#5-criterios-de-entrada-antes-del-primer-caso-real)); escenarios listados en [MVP_SCOPE §Seguridad](MVP_SCOPE.md#5-requisitos-de-seguridad-y-privacidad-del-piloto).

### D-011
**El piloto tiene criterios de éxito escritos antes de empezar, con una oferta de pago real y una decisión del comprador**
- 2026-12-18 · **Confirmada** · Mauricio
- **Consecuencias:** la oferta de pago es concreta (con precio); ni la satisfacción declarada ni el NPS, por sí solos, demuestran valor ni éxito. El umbral exacto está en [PILOT_PLAN](PILOT_PLAN.md) y su cifra sigue como propuesta ([Q-04](RISKS_AND_OPEN_QUESTIONS.md#q-04)).

### D-012
**Idiomas del piloto: solo español (de España) e inglés. Sin lenguas cooficiales**
- 2026-12-18 · **Confirmada** · Mauricio ("hay mucho extranjero en España, ¿podríamos sacarlo en español e inglés?"; "no me interesan los dialectos locales")
- **Alternativas:** añadir valenciano o catalán en fase 2, como proponía el documento de España.
- **Motivo:** el inglés cubre a los pacientes extranjeros; las lenguas cooficiales no aportan al piloto.
- **Consecuencias:** el valenciano y el catalán desaparecen también de la fase 2; no figuran en ninguna hoja de ruta. La consola del personal va en español y la web del acompañante en español e inglés. [C-03](RISKS_AND_OPEN_QUESTIONS.md#c-03) queda cerrada.
- **Reabrir si:** solo si Mauricio lo pide.

### D-013
**Canal en Valencia: WhatsApp Business + SMS de respaldo + web del acompañante**
- 2026-12-18 · **Propuesta** · origen: documento Fase 1 España
- **Alternativas:** solo SMS + web (como en EE. UU.); solo web con QR.
- **Por qué no está confirmada:** la auditoría señala que la política de Meta restringe el uso de WhatsApp para información de salud y que el almacenamiento local en la UE solo está en Alemania ([R-02](RISKS_AND_OPEN_QUESTIONS.md#r-02), [Q-02](RISKS_AND_OPEN_QUESTIONS.md#q-02)).

### D-014
**El acceso del acompañante caduca 4 h después del alta**
- 2026-12-18 · **Confirmada** para la v1 de EE. UU. · **Propuesta** para Valencia
- **Opción provisional en Valencia:** 4 h por defecto, la clínica solo puede acortar (el documento de España permite 2-24 h); purga de datos personales del caso al caducar, tras exportar la autorización a la clínica.

### D-015
**Dental y maxilofacial, fisioterapia y rehabilitación, terapia ocupacional y logopedia infantil quedan fuera del piloto**
- 2026-12-18 · **Aplazada** · Mauricio
- **Consecuencias:** figuran como vía de crecimiento; exigirán modo recurrente y representantes legales de menores.

### D-016
**SMS, WhatsApp y push solo dicen que hay un aviso nuevo; el nombre de pila y el código de caso solo aparecen dentro de la web del acompañante**
- 2026-12-18 · **Confirmada** · Mauricio (decisiones del MVP v1, recogidas igual en el documento de España)

### D-017
**Un contacto principal y hasta dos secundarios; los avisos de acción solo llegan al principal; el mostrador promueve a un secundario en un toque**
- 2026-12-18 · **Confirmada** · Mauricio (decisiones del MVP v1)

### D-018
**Alta del acompañante por QR**
- 2026-12-18 · **Propuesta, en conflicto**
- **Opción A (Mauricio, MVP v1 EE. UU.):** el QR abre la misma web que el enlace del SMS.
- **Opción B (auditoría y documento de España):** el QR es un reclamo de un solo uso válido 15 min y el mostrador aprueba el teléfono en la tablet.
- **Opción provisional para Valencia:** B, por la auditoría. Requiere confirmación ([C-04](RISKS_AND_OPEN_QUESTIONS.md#c-04)).

### D-019
**Precio**
- 2026-12-18 · **Confirmada:** piloto sin coste para la clínica; ninguna cifra está fijada; el precio se deriva de costes y mercado. Sin coste para el acompañante.
- **Propuesta:** cuota por centro en tramos por casos al mes (no por quirófano), con oferta cerrada al final del piloto.
- **Consecuencias:** los "150-250 por quirófano" del documento de EE. UU. y los "150-250 €" del de España quedan como orientativos ([C-01](RISKS_AND_OPEN_QUESTIONS.md#c-01)).

### D-020
**Fase 0: dos semanas de observación de turnos reales en 2 clínicas, antes de programar**
- 2026-12-18 · **Confirmada** · Mauricio ("las dos semanas de observación van antes de programar")
- **Qué se fija:** la observación dura dos semanas y ocurre antes de escribir código del alcance completo.
- **Sigue abierto:** si esas dos semanas cuentan dentro de las 6-8 semanas del piloto o se suman a ellas ([Q-05](RISKS_AND_OPEN_QUESTIONS.md#q-05), [C-08](RISKS_AND_OPEN_QUESTIONS.md#c-08)).
- **Consecuencias:** el calendario de [PILOT_PLAN §2](PILOT_PLAN.md#2-fases-y-calendario) pone la observación antes de la preparación técnica; ningún desarrollo del alcance completo empieza antes de que termine.

### D-021
**No se escribe código hasta que esta base documental esté revisada**
- 2026-12-18 · **Confirmada** · Mauricio

### D-022
**Arquitectura técnica sin elegir**
- 2026-12-18 · **Confirmada** · Mauricio
- **Consecuencias:** proveedores, regiones de nube, base de datos y mecanismos criptográficos que aparecen en los documentos de referencia y en la auditoría son referencias, no decisiones. Lo que el piloto exige se expresa aquí como requisitos, no como tecnologías.

### D-023
**Apple y Google Wallet fuera del piloto**
- 2026-12-18 · **Propuesta** · origen: auditoría (los proveedores no firman acuerdos de encargado y Google guarda el contenido del pase)

### D-024
**Paciente inconsciente fuera del piloto; en CMA la autorización se pide antes de la sedación**
- 2026-12-18 · **Propuesta** · origen: auditoría y documento de España

### D-025
**Ventana de disponibilidad de la Campana ajustada a la duración típica de cada intervención**
- 2026-12-18 · **Propuesta (idea por validar)** · origen: conversaciones recientes con Mauricio. No sustituye los parámetros de [D-006](#d-006).
- **Contexto:** con una ventana fija de 60 min, el momento en que el acompañante puede pedir una actualización puede no coincidir con el ritmo real de la intervención: en las cortas puede llegar tarde, justo en la fase de más incertidumbre, y en las largas puede no corresponder con los momentos en que hay algo que contar.
- **Idea:** que el momento en que la Campana vuelve a estar disponible dependa de la duración típica del tipo de intervención (por ejemplo, cataratas frente a traumatología), configurado por WardBell con cada clínica junto al catálogo base.
- **Alternativas:** ventana fija de 60 min configurable 30-90 por clínica (opción provisional actual); ventana por clínica y unidad; ventana por tipo de intervención (esta idea).
- **Qué hace falta para decidir:** datos de duración por tipo de intervención en la fase 0 y saber si la clínica registra el tipo al crear el caso sin añadir tiempo en Admisión ni datos clínicos ([Q-17](RISKS_AND_OPEN_QUESTIONS.md#q-17)).
- **Riesgo a vigilar:** el tipo de intervención es dato de salud; si se usa, nunca debe mostrarse al acompañante ni viajar por los canales externos. La medición en la fase 0 se hace sin identificar pacientes y con revisión del DPD de la clínica.
- **Límite del piloto:** con la ventana fija no se prueba el efecto de esta idea; el piloto solo aporta indicios ([H-13](ASSUMPTIONS_AND_VALIDATION.md#h-13)).
- **Documentos afectados si se confirma:** [MVP_SCOPE F-01 y F-08](MVP_SCOPE.md#f-08-campana-silenciosa), [D-006](#d-006), [PILOT_PLAN §3 y §6](PILOT_PLAN.md#3-línea-base-fase-0), [H-07](ASSUMPTIONS_AND_VALIDATION.md#h-07), [R-04](RISKS_AND_OPEN_QUESTIONS.md#r-04).

## Historial de este documento

| Fecha | Versión | Cambio |
|---|---|---|
| 2026-12-18 | 0.1 | Registro inicial de 24 decisiones a partir de las decisiones de Mauricio y los documentos de referencia. |
| 2026-12-18 | 0.2 | D-020: dos semanas de observación antes de programar (confirmado); queda abierto si cuentan dentro de las 6-8 semanas. D-012 ampliada. D-005: persistencia visual confirmada, cierra C-06. D-006 acotada. D-011: oferta concreta y NPS explícitos. Nueva D-025 (propuesta). |
