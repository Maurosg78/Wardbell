# Decision Log

Versión 0.7 · 2026-12-22 · **Fuente principal del estado de cada decisión.** Si otro documento dice algo distinto, manda este.

## Cómo leer este registro

**Estados**

| Estado | Significa |
|---|---|
| **Confirmada** | Mauricio la ha decidido expresamente. Se construye y se mide sobre ella. |
| **Confirmada con condición** | Mauricio la ha decidido, pero depende de una condición externa que todavía no se ha cumplido (por ejemplo, la aprobación del DPD de una clínica). No se trata como confirmada hasta que la condición se cumple, y se indica qué pasa si no se cumple. |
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
| [D-006](#d-006) | Parámetros de la Campana (quién la usa, cuándo se activa, escalado) | Confirmada en parte (disponibilidad y aviso, 20-dic) · resto Propuesta |
| [D-007](#d-007) | Catálogo editable por la clínica aplazado a v1.1; WardBell configura el base | Confirmada |
| [D-008](#d-008) | Estados predefinidos con variables de lugar y demora | Confirmada |
| [D-009](#d-009) | Sin texto libre del personal en el piloto; nota libre a fase 2 | Propuesta |
| [D-010](#d-010) | Pruebas de abuso del enlace antes de usar datos reales | Confirmada |
| [D-011](#d-011) | Criterios de éxito escritos antes de empezar; umbral mínimo: 1 de 2 clínicas firma una oferta de pago real | Confirmada |
| [D-012](#d-012) | Idiomas del piloto: solo español e inglés | Confirmada |
| [D-013](#d-013) | Canal en Valencia: WhatsApp Business principal + SMS de respaldo, solo con aprobación del DPD de cada clínica; si no, SMS + web | Confirmada con condición |
| [D-014](#d-014) | Caducidad del acceso 4 h tras el alta | Confirmada (EE. UU.) · Propuesta (Valencia) |
| [D-015](#d-015) | Dental, fisioterapia y terapias infantiles fuera del piloto | Aplazada |
| [D-016](#d-016) | Mensajes de canal neutros; nombre de pila solo dentro de la web | Confirmada |
| [D-017](#d-017) | Contacto principal y secundarios; avisos de acción solo al principal | Confirmada |
| [D-018](#d-018) | Alta por QR: token de reclamación de un solo uso, caducidad breve y aprobación en la tablet | Confirmada |
| [D-019](#d-019) | Precio: piloto sin coste; oferta por centro en tramos por casos al mes; cifra derivada del modelo, no fijada | Confirmada (formato) · cifra pendiente |
| [D-020](#d-020) | Observación antes de programar; desde el 19-dic el prototipo parte de las observaciones clínicas de Mauricio | Confirmada (modificada 19-dic) |
| [D-021](#d-021) | Base documental revisada antes de escribir código | Requisito confirmado · revisión de la base: pendiente de confirmar |
| [D-022](#d-022) | Arquitectura técnica sin elegir; propuestas previas solo como referencia | Confirmada |
| [D-023](#d-023) | Apple/Google Wallet fuera del piloto | Propuesta |
| [D-024](#d-024) | Paciente inconsciente fuera del piloto; autorización antes de la sedación | Propuesta |
| [D-025](#d-025) | Ventana de la Campana ajustada a la duración típica de cada intervención | Propuesta (idea por validar) |
| [D-026](#d-026) | Revisión legal externa de privacidad sanitaria, alcance y precio cerrados, tope 2.500 € + IVA | Confirmada |
| [D-027](#d-027) | El código va en este repositorio público hasta tener un MVP viable; se cerrará antes de lanzarlo | Confirmada |
| [D-028](#d-028) | Plan de desarrollo del prototipo y estándares de ingeniería obligatorios | Confirmada |
| [D-029](#d-029) | Términos de uso: solo actualizaciones de estado; lo clínico, solo con el profesional responsable | Confirmada |
| [D-030](#d-030) | El caso lo crea quien esté en Admisión, con la mínima fricción; el piloto va sin conexión al sistema de la clínica | Confirmada |
| [D-031](#d-031) | La consola es una tablet o PC compartido del puesto de enfermería, con acceso por enlace web y usuario y clave; envían estado Admisión y enfermería | Confirmada (cuentas individuales y bloqueo: Propuesta) |
| [D-035](#d-035) | La Campana la cierra cualquier estado de Admisión o enfermería; cada estado admite solo lugares y demoras coherentes | Cambio ordenado por Mauricio (25-dic), a revisar con la clínica |
| [D-036](#d-036) | Mensaje propio opcional de hasta 80 caracteres con cada estado, solo en la página del acompañante | Cambio ordenado por Mauricio (25-dic), a revisar con la clínica y el DPD |
| [D-034](#d-034) | Doble factor (llaves FIDO2; alternativa TOTP) y recuperación por otro administrador para todo el personal | Propuesta (solo texto, sin código) |
| [D-033](#d-033) | Prueba de posesión de la clave del dispositivo en cada petición del acompañante | Propuesta (implementada en el prototipo) |
| [D-032](#d-032) | Alta del acompañante: el paciente autoriza en la tablet a la persona que elige; SMS neutro y el contacto entra con el nombre de pila del paciente | Propuesta (en construcción en el prototipo por orden de Mauricio) |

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
- **Confirmado (2026-12-20, Mauricio: "la campana está disponible de inmediato con la advertencia que luego se reinicia en una hora y que la posibilidad de contestar está directamente relacionada con la capacidad de responder"):** la Campana está disponible desde el inicio del caso, sin esperar 60 min tras el último estado. Tras una solicitud, vuelve a estar disponible al cabo de una hora. Junto al botón, el acompañante ve que la respuesta depende de la capacidad del equipo para responder en ese momento. Sustituye la "disponibilidad 60 min tras el último estado" de la opción provisional.
- **Sigue como propuesta:** solo el contacto principal ([Q-07](RISKS_AND_OPEN_QUESTIONS.md#q-07)) y el escalado al mostrador a los 10 min ([Q-01](RISKS_AND_OPEN_QUESTIONS.md#q-01)).
- **Reabrir si:** la observación muestra que la espera razonable sin noticias es distinta de 60 min.

### D-007
**El catálogo editable por la clínica se aplaza a v1.1; en el piloto WardBell configura el catálogo base con cada clínica**
- 2026-12-18 · **Confirmada** · Mauricio
- **Alternativas:** editor con filtro de términos clínicos y revisión de WardBell desde v1.
- **Motivo:** el editor abre una vía para que se cuelen estados clínicos y no es necesario para validar el valor.
- **Consecuencias:** el documento de EE. UU. ("estados editables por el administrador") queda desalineado ([C-02](RISKS_AND_OPEN_QUESTIONS.md#c-02)); WardBell necesita un procedimiento de configuración por clínica.
- **Reabrir si:** el ritmo de cambios pedidos por las clínicas desborda al equipo de WardBell.
- **Catálogo base (2026-12-20, Mauricio: "por ahora partimos con esos"):** se parte de los 8 estados de la [nota de investigación §3](research/2026-12-19-flujo-cma-estados.md#3-catálogo-de-partida-inferencia-por-validar), que cada clínica puede ajustar con WardBell. Sigue abierto si el acompañante entra en la readaptación. Enviar audio, foto o vídeo es una idea por estudiar, no alcance ([Q-27](RISKS_AND_OPEN_QUESTIONS.md#q-27)).

### D-008
**Se mantienen los estados predefinidos y las variables de lugar y demora**
- 2026-12-18 · **Confirmada** · Mauricio
- **Consecuencias:** cada opción de variable es un botón propio (lista cerrada, máximo 4 por variable) para mantener 2 toques.
- **Ejemplo de demora (Mauricio, 2026-12-20):** "la cirugía ha empezado después de lo previsto; el paciente aún está en el procedimiento". Los motivos de demora describen tiempos y lugares, nunca el estado clínico ([D-029](#d-029)).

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
- **Umbral mínimo (confirmado, 2026-12-19, "Para cerrar estas preguntas, propongo estas decisiones", 19-dic):** al menos una de las dos clínicas firma una oferta de pago real, con precio concreto y tramos por casos al mes.
- **Cómo se interpreta:** es una señal inicial de disposición a pagar, **no** una validación de mercado.
- **Consecuencias:** ni la satisfacción declarada ni el NPS, por sí solos, demuestran valor ni éxito. Detalle en [PILOT_PLAN §4](PILOT_PLAN.md#4-criterios-de-éxito). Cierra [Q-04](RISKS_AND_OPEN_QUESTIONS.md#q-04) y [C-05](RISKS_AND_OPEN_QUESTIONS.md#c-05).

### D-012
**Idiomas del piloto: solo español (de España) e inglés. Sin lenguas cooficiales**
- 2026-12-18 · **Confirmada** · Mauricio ("hay mucho extranjero en España, ¿podríamos sacarlo en español e inglés?"; "no me interesan los dialectos locales")
- **Alternativas:** añadir valenciano o catalán en fase 2, como proponía el documento de España.
- **Motivo:** el inglés cubre a los pacientes extranjeros; las lenguas cooficiales no aportan al piloto.
- **Consecuencias:** el valenciano y el catalán desaparecen también de la fase 2; no figuran en ninguna hoja de ruta. La consola del personal va en español y la web del acompañante en español e inglés. [C-03](RISKS_AND_OPEN_QUESTIONS.md#c-03) queda cerrada.
- **Reabrir si:** solo si Mauricio lo pide.

### D-013
**Canal en Valencia: WhatsApp Business como principal y SMS de respaldo; si el DPD de la clínica no lo aprueba, SMS + web**
- 2026-12-18 · Propuesta (documento Fase 1 España) → 2026-12-19 · **Confirmada con condición** · Mauricio ("Para cerrar estas preguntas, propongo estas decisiones", 19-dic)
- **Qué se fija:** en ambos canales los mensajes son neutros y solo llevan un enlace.
- **Condición:** la elección depende de la revisión y aprobación del DPD **de cada clínica**. Hasta que ese DPD la apruebe, WhatsApp no se usa en esa clínica.
- **Si no se cumple:** en esa clínica se usan SMS y web. Puede haber clínicas con canales distintos durante el piloto.
- **Alternativas:** solo SMS + web (como en EE. UU.); solo web con QR.
- **Riesgos que siguen vigentes:** la auditoría señala que la política de Meta restringe el uso de WhatsApp para información de salud y que el almacenamiento local en la UE solo está en Alemania ([R-02](RISKS_AND_OPEN_QUESTIONS.md#r-02), [H-09](ASSUMPTIONS_AND_VALIDATION.md#h-09)).
- **Consecuencias:** la revisión legal externa ([D-026](#d-026)) debe cubrir WhatsApp para que el DPD de la clínica tenga base para decidir. El proveedor concreto de WhatsApp y de SMS sigue sin elegir ([D-022](#d-022)). Cierra [Q-02](RISKS_AND_OPEN_QUESTIONS.md#q-02).
- **Reabrir si:** ningún DPD lo aprueba, o la política de Meta cambia.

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
**Alta del acompañante por QR: token de reclamación de un solo uso, con caducidad breve y aprobación en la tablet**
- 2026-12-18 · Propuesta en conflicto → 2026-12-19 · **Confirmada** · Mauricio ("Para cerrar estas preguntas, propongo estas decisiones", 19-dic)
- **Qué se fija:** el QR lleva un token de reclamación de un solo uso, con caducidad breve, y el mostrador aprueba el teléfono en la tablet. Ese token es distinto del acceso posterior del acompañante, que es revocable y caduca según la política del caso ([D-014](#d-014)).
- **Alternativa descartada para Valencia:** el QR abre la misma web que el enlace del SMS (decisión del MVP v1 de EE. UU., que no cambia).
- **Sigue como propuesta:** la duración exacta del token (15 min en el documento de España).
- **Consecuencias:** [MVP_SCOPE F-02](MVP_SCOPE.md#f-02-alta-del-acompañante); escenarios de abuso A1 y A2. Cierra [Q-03](RISKS_AND_OPEN_QUESTIONS.md#q-03) y [C-04](RISKS_AND_OPEN_QUESTIONS.md#c-04).

### D-019
**Precio**
- 2026-12-18 · **Confirmada:** piloto sin coste para la clínica; ninguna cifra está fijada; el precio se deriva de costes y mercado. Sin coste para el acompañante.
- **Confirmado (2026-12-19, "Para cerrar estas preguntas, propongo estas decisiones", 19-dic):** la oferta del piloto es por centro, con precio concreto y tramos por casos al mes (no por quirófano).
- **Sigue pendiente:** la cifra de cada tramo, que sale del modelo de precio antes de presentar la oferta.
- **Consecuencias:** los "150-250 por quirófano" del documento de EE. UU. y los "150-250 €" del de España quedan como orientativos ([C-01](RISKS_AND_OPEN_QUESTIONS.md#c-01), parcialmente resuelta).

### D-020
**Fase 0: dos semanas de observación de turnos reales en 2 clínicas, antes de programar**
- 2026-12-18 · **Confirmada** · Mauricio ("las dos semanas de observación van antes de programar")
- **Qué se fija:** la observación dura dos semanas y ocurre antes de escribir código del alcance completo.
- **Confirmado (2026-12-19, "Para cerrar estas preguntas, propongo estas decisiones", 19-dic):** las dos semanas de observación van separadas de las 6-8 semanas de uso real del piloto; no cuentan dentro de ellas. Cierra [Q-05](RISKS_AND_OPEN_QUESTIONS.md#q-05) y [C-08](RISKS_AND_OPEN_QUESTIONS.md#c-08).
- **Consecuencias (hasta el 19-dic):** el calendario de [PILOT_PLAN §2](PILOT_PLAN.md#2-fases-y-calendario) ponía la observación antes de la preparación técnica.
- **Modificada (2026-12-19, Mauricio: "comienza con las observaciones clínicas mías, soy un clínico con más de 20 años de experiencia"; confirmado expresamente el mismo día: "ambas preguntas sí"):** el prototipo con datos inventados empieza ya y parte de las observaciones clínicas de Mauricio en lugar de esperar a la observación en clínicas. Lo que dependía de la observación (sesión de la tablet, Campana, catálogo, flujo de Admisión) se alimenta primero de esas observaciones ([DEVELOPMENT_PLAN §3](DEVELOPMENT_PLAN.md#3-qué-depende-de-las-observaciones-clínicas)).
- **Pendiente de confirmar:** si la observación de dos semanas en clínicas se mantiene antes del uso real como línea base del piloto ([PILOT_PLAN §3](PILOT_PLAN.md#3-línea-base-fase-0)). Opción provisional: sí, porque el criterio principal y las métricas exploratorias la necesitan.

### D-021
**No se escribe código hasta que esta base documental esté revisada**
- 2026-12-18 · **Confirmada** · Mauricio
- **Precisión (2026-12-19):** Mauricio autoriza empezar el prototipo con datos inventados ("comienza con las observaciones clínicas mías", [D-020](#d-020)). Autorizar el prototipo **no** equivale a dar la base documental por revisada: eso sigue pendiente de que Mauricio lo confirme expresamente. Mientras tanto, el prototipo no cambia el estado de ninguna decisión ([DEVELOPMENT_PLAN §1](DEVELOPMENT_PLAN.md#1-punto-de-partida)).

### D-022
**Arquitectura técnica sin elegir**
- 2026-12-18 · **Confirmada** · Mauricio
- **Consecuencias:** proveedores, regiones de nube, base de datos y mecanismos criptográficos que aparecen en los documentos de referencia y en la auditoría son referencias, no decisiones. Lo que el piloto exige se expresa aquí como requisitos, no como tecnologías.
- **Precisión (2026-12-19, Mauricio):** la arquitectura y los proveedores se mantienen como propuestas hasta terminar la revisión legal ([D-026](#d-026)) y la de seguridad. Se puede avanzar en paralelo con el marco técnico de España como documentación y opciones comparadas. No se tratan datos reales antes.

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

### D-026
**Revisión legal externa especializada en privacidad sanitaria, con alcance y precio cerrados y tope inicial de 2.500 € + IVA**
- 2026-12-19 · **Confirmada** · Mauricio ("Para cerrar estas preguntas, propongo estas decisiones", 19-dic)
- **Qué se fija:** se contrata una revisión externa de privacidad sanitaria con alcance y precio cerrados, tope inicial 2.500 € + IVA.
- **Reparto de papeles:** el DPD de cada clínica asesora y revisa la EIPD; la clínica, como responsable del tratamiento, decide y documenta esa evaluación. La revisión externa trabaja para WardBell.
- **Si los presupuestos superan el tope o piden ampliar el alcance:** se vuelve a decidir antes de contratar.
- **Alcance mínimo propuesto (pendiente de confirmar):** contrato de encargado, texto de autorización del paciente, aviso de privacidad del acompañante, base para la EIPD de la clínica, uso de WhatsApp ([D-013](#d-013)) y clasificación como producto sanitario ([H-11](ASSUMPTIONS_AND_VALIDATION.md#h-11)).
- **Sigue abierto:** si WardBell designa DPD propio o externo ([Q-19](RISKS_AND_OPEN_QUESTIONS.md#q-19)).
- **Consecuencias:** cierra [Q-06](RISKS_AND_OPEN_QUESTIONS.md#q-06). Ningún dato real se trata hasta que la revisión termine y se cumplan los criterios de entrada de [PILOT_PLAN §5](PILOT_PLAN.md#5-criterios-de-entrada-antes-del-primer-caso-real).

### D-027
**El código va en este repositorio público hasta tener un MVP viable; se cerrará antes de lanzarlo**
- 2026-12-19 · **Confirmada** · Mauricio ("va todo al mismo repositorio público, lo cerraré una vez tengamos un MVP viable y antes de sacarlo a la luz pública"; confirmado expresamente el mismo día: "ambas preguntas sí")
- **Alternativas:** repositorio privado para el código desde el principio (recomendado por el colega revisor y por Claude).
- **Consecuencias:** nunca se suben secretos, claves, datos reales ni teléfonos reales; escaneo de secretos obligatorio ([DEVELOPMENT_PLAN §5](DEVELOPMENT_PLAN.md#5-estándares-de-ingeniería-obligatorios)). Cerrar el repositorio más adelante no retira las copias que otros hayan hecho mientras era público ([R-13](RISKS_AND_OPEN_QUESTIONS.md#3-riesgos)).
- **Reabrir si:** aparece un competidor que copia el código o la revisión de seguridad lo desaconseja.

### D-028
**Plan de desarrollo del prototipo y estándares de ingeniería obligatorios**
- 2026-12-19 · **Confirmada** · Mauricio ("programar y escribir código según las mejores prácticas del mercado; si estas no están incorporadas en los archivos debes hacerlo mandatoriamente")
- **Qué se fija:** [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md): prototipo con datos inventados, hitos 0-3 independientes de las observaciones e hitos A-B dependientes, y estándares obligatorios (OWASP ASVS nivel 2, privacidad desde el diseño, cadena de suministro, revisión por pull request, tests, WCAG 2.1 AA).
- **No cambia:** [D-022](#d-022). El stack de construcción es provisional y los proveedores se eligen tras la revisión legal y de seguridad.
- **Sigue abierto:** quién es la persona responsable técnica que acepta el trabajo.

### D-029
**Términos de uso: WardBell da actualizaciones de estado del procedimiento; lo clínico se habla solo con el profesional responsable**
- 2026-12-20 · **Confirmada** · Mauricio ("los términos de uso deben advertir que jamás se dará información delicada de los procedimientos, que es una actualización de estado de procedimiento, pero que la vía oficial cuando se requiera hablar del tratamiento o procedimiento en sí mismo es SOLO con el profesional que está a cargo del procedimiento, no con la enfermera, asistente, anestesista, etc.")
- **Qué se fija:** los términos de uso y el aviso al acompañante dicen que WardBell nunca da información delicada del procedimiento, solo su estado. Para hablar del tratamiento o del procedimiento, la vía oficial es únicamente el profesional responsable del procedimiento, no enfermería, auxiliares ni anestesia.
- **Consecuencias:** desarrolla [D-003](#d-003). Afecta al texto fijo de la Campana ([MVP_SCOPE F-08](MVP_SCOPE.md#f-08-campana-silenciosa)), al aviso de privacidad del acompañante y al texto de autorización ([Q-26](RISKS_AND_OPEN_QUESTIONS.md#q-26)). La redacción final pasa por la revisión legal externa ([D-026](#d-026)).
- **Reabrir si:** nunca como principio; solo se revisa su redacción.

### D-030
**El caso lo crea quien esté en Admisión, con la mínima fricción**
- 2026-12-20 · **Confirmada** · Mauricio ("es quien esté en admisión del paciente, con muy poca fricción; la mayor parte debiéramos sacarla de la misma ficha de ingreso")
- **Qué se fija:** quien atiende la admisión crea el caso; no hace falta un rol nuevo.
- **Confirmado (2026-12-22, tarjeta de decisión, opción «Sin EMR; investigar en paralelo»):** el piloto va sin conexión al sistema de la clínica ([D-001](#d-001) se mantiene), con alta manual en Admisión de menos de 30 s. En paralelo se pregunta a las 2 clínicas qué sistema usan y qué exponen (HL7, FHIR, exportación). Integrar queda para fase 2 si es viable. Cierra [Q-28](RISKS_AND_OPEN_QUESTIONS.md#q-28).
- **Consecuencias:** en el prototipo, el rol `admission` crea el caso.

### D-031
**Consola compartida del puesto de enfermería: enlace web con usuario y clave; envían estado Admisión y enfermería**
- 2026-12-22 · **Confirmada** · Mauricio ("será la tablet o pantalla de pc de la estación de enfermería, por eso me gustaría más que entraran por link web y mediante user y clave, habiéndose dado de alta previamente"; sobre quién envía cada estado: "ambos")
- **Qué se fija:** la consola es una tablet o pantalla de PC del puesto de enfermería; se entra por enlace web con usuario y clave, con las cuentas dadas de alta de antemano. Envían estados tanto Admisión como enfermería. Cierra [Q-29](RISKS_AND_OPEN_QUESTIONS.md#q-29).
- **Propuesta, sin confirmar:** una cuenta por persona (no una del puesto), bloqueo por inactividad de 5 min, cambio rápido de usuario, bloqueo de la cuenta tras 5 fallos. Que el mostrador y el administrador no envíen estados es una inferencia provisional.
- **Consecuencias:** [ADR 0006](adr/0006-acceso-del-personal-usuario-y-clave.md); rutas `POST /api/staff/cases/:id/statuses` y `.../undo` para Admisión y enfermería.
- **Reabrir si:** la revisión de seguridad o el DPD exigen otro método (SSO, doble factor) o el puesto compartido no permite cuentas individuales.

### D-032
**Alta del acompañante: el paciente autoriza a quien elige; SMS neutro; el contacto entra con el nombre de pila del paciente**
- 2026-12-23 · **Propuesta** · Mauricio dio luz verde para programarla en el prototipo (23-dic: «comienza, tienes luz verde», «era también para programar este flujo en el prototipo»). No pasa a Confirmada hasta su aprobación expresa y la revisión del DPD y del abogado.
- **Qué se propone** (palabras de Mauricio entre comillas): Admisión escribe «nombre y teléfono de la persona designada»; el paciente ve a quién informará y qué recibirá («orientación general», con ejemplos) y pulsa él mismo; el SMS no lleva nombre; al abrirlo, el contacto responde si quiere recibir los avisos y escribe el nombre de pila del paciente («el sr xx quiere mantenerlo informado…», «desea que le lleguen las actualizaciones»); cotejo tolerante con tildes y mayúsculas, «disparar la alerta solo en caso de evidente error de nombre o que diga que no». Prefijo +34 por defecto y cambiable.
- **Cambios frente a lo que dijo Mauricio, por seguridad (a revisar con él):** el nombre del paciente **no va en el SMS** (informe: si el número está mal, un desconocido sabría que alguien tiene un procedimiento; se lee en la pantalla bloqueada); el texto de la pantalla del contacto no nombra ni quirófano ni recuperación antes del cotejo; la pregunta «¿quiere recibir los avisos?» se hace al abrir el enlace.
- **Revisión del 24-dic:** «No» es definitivo para esa persona y caso (sin reenvío); el paciente decide persona por persona; la retirada la hace por ahora el personal y el texto lo dice; la tablet del paciente no conserva los demás casos. El cotejo del nombre de pila es provisional y solo para datos inventados ([Q-31](RISKS_AND_OPEN_QUESTIONS.md#q-31)).
- **Relación con otras decisiones:** [D-018](#d-018) (QR con aprobación del mostrador) **no se modifica**; en este diseño pasa a respaldo. Si Mauricio aprueba D-032 habrá que revisar D-018, [D-016](#d-016) (mensajes neutros: se mantiene) y la base jurídica del informe (consentimiento explícito del paciente, arts. 6.1.a y 9.2.a del RGPD, pendiente del DPD).
- **Consecuencias:** [ADR 0010](adr/0010-invitacion-sms-y-nombre-de-pila.md); [MVP_SCOPE F-02](MVP_SCOPE.md#f-02-alta-del-acompañante); escenarios de abuso A1 y A2.
- **Reabrir si:** el DPD o el abogado no aceptan el nombre de pila como comprobación (variante reforzada: confirmación en el mostrador o código de activación para el ausente) o el SMS no es viable en algún país.


### D-033

- **Decisión (propuesta):** cada petición del acompañante lleva una firma con la clave del dispositivo, hora y nonce de un solo uso; la cookie sola ya no basta. Detalle y límites en el [ADR 0011](adr/0011-prueba-de-posesion-del-dispositivo.md).
- **Estado:** Propuesta, implementada en el prototipo con datos inventados por orden de Mauricio («comienza con tu propuesta», 24-dic). Nada pasa a Confirmada sin su aprobación expresa.
- **Alcance:** solo el acompañante. Personal y puesto siguen con cookie portadora.
- **Relación con otras decisiones:** cumple en parte la condición del [ADR 0003](adr/0003-reclamacion-y-dispositivos.md); no cierra por sí sola los criterios de entrada de [PILOT_PLAN §5](PILOT_PLAN.md#5-criterios-de-entrada-antes-del-primer-caso-real).


### D-034

- **Decisión (propuesta):** todo el personal usa un segundo factor (llaves FIDO2 de la clínica con respaldo; alternativa TOTP en dispositivo de trabajo) y se recupera por códigos de un solo uso o por el restablecimiento de otro administrador, nunca por correo o SMS. Detalle en el [ADR 0012](adr/0012-doble-factor-y-recuperacion-del-personal.md).
- **Estado:** Propuesta, solo por escrito, para revisar con una clínica y su DPD. Sin código.
- **Relación con otras decisiones:** condición de entrada de [PILOT_PLAN §5](PILOT_PLAN.md#5-criterios-de-entrada-antes-del-primer-caso-real); completa el [ADR 0006](adr/0006-acceso-del-personal-usuario-y-clave.md). Preguntas abiertas en Q-32.


### D-035

- **Decisión:** (1) cualquier estado que envíe Admisión o enfermería para un caso con la Campana pendiente la cierra; antes solo la cerraba enfermería. El mostrador no envía estados y por tanto sigue sin poder cerrarla. (2) Cada estado del catálogo declara qué lugares y demoras admite (ninguno, una lista o cualquiera) y el servidor rechaza el resto; la consola solo ofrece los que encajan.
- **Origen:** al probar la demo, Mauricio vio «En quirófano» con el lugar «Mostrador» invitando a acercarse ahora, y la Campana pendiente tras un estado de Admisión; el 25-dic ordenó corregirlo («comienza con las mejoras»).
- **Estado:** cambio ordenado por Mauricio, en el prototipo con datos inventados. **Modifica en parte [D-005](#d-005)** (confirmada: «hasta que enfermería responde» pasa a «hasta que Admisión o enfermería envía un estado»). Falta revisarlo con una clínica: [Q-01](RISKS_AND_OPEN_QUESTIONS.md#q-01) sigue abierta para el mensaje intermedio del mostrador.
- **Consecuencias:** el catálogo de cada clínica define sus reglas de lugar y demora; en la demo, el lugar solo dice dónde está y no lleva texto de «acérquese» (lo dice el estado).

### D-036

**Mensaje propio opcional (hasta 80 caracteres) con cualquier estado, informativo o de petición**
- 2026-12-25 · **Cambio ordenado por Mauricio** (prototipo con datos inventados) · modifica en parte [D-009](#d-009)
- **Decisión:** Admisión y enfermería pueden añadir a un estado un texto propio opcional, de 80 caracteres como máximo. Se guarda cifrado con la clave del caso, se muestra solo dentro de la página del acompañante y nunca en el SMS. La consola avisa de no escribir datos clínicos ni de salud. No hay texto libre en ningún otro sitio (catálogo, lugares, demoras).
- **Origen:** al probar la demo, Mauricio pidió poder enviar un mensaje personalizado tanto con un estado como al pedir algo al acompañante.
- **Motivo del riesgo:** [D-009](#d-009) razonaba que el texto libre es la vía principal por la que se filtraría información clínica. Esta decisión lo acepta de forma acotada; el aviso en la consola no basta como control y no impide que alguien escriba algo clínico.
- **Falta:** revisarlo con una clínica y su DPD; decidir si el texto se purga con el caso (hoy sí, va cifrado con la clave del caso); decidir si conviene una lista de palabras bloqueadas o revisión posterior; términos de uso de [D-029](#d-029) deben recoger que el texto no puede ser clínico. Registrado como [Q-33](RISKS_AND_OPEN_QUESTIONS.md#q-33).

## Historial de este documento

| Fecha | Versión | Cambio |
|---|---|---|
| 2026-12-18 | 0.1 | Registro inicial de 24 decisiones a partir de las decisiones de Mauricio y los documentos de referencia. |
| 2026-12-18 | 0.2 | D-020: dos semanas de observación antes de programar (confirmado); queda abierto si cuentan dentro de las 6-8 semanas. D-012 ampliada. D-005: persistencia visual confirmada, cierra C-06. D-006 acotada. D-011: oferta concreta y NPS explícitos. Nueva D-025 (propuesta). |
| 2026-12-19 | 0.3 | Nuevo estado "Confirmada con condición". D-011, D-018, D-019 (formato), D-020 y D-026 confirmadas; D-013 confirmada con condición (DPD de cada clínica). D-022: arquitectura y proveedores siguen como propuesta hasta la revisión legal y de seguridad. |
| 2026-12-19 | 0.4 | D-020 modificada: el prototipo parte de las observaciones clínicas de Mauricio. D-021: autorizar el prototipo no da la base por revisada (pendiente). Nuevas D-027 (código en el repositorio público hasta el MVP viable) y D-028 (plan de desarrollo y estándares obligatorios). |
| 2026-12-20 | 0.5 | Respuestas clínicas de Mauricio: D-006 en parte confirmada (Campana disponible de inmediato, se reinicia en una hora, aviso de capacidad); D-007 catálogo base de 8 estados; D-008 ejemplo de demora; nuevas D-029 (términos de uso) y D-030 (Admisión crea el caso). |
| 2026-12-22 | 0.6 | D-030 confirmada también en su parte de integración: el piloto va sin EMR y D-001 se mantiene; se investiga en paralelo qué expone el sistema de cada clínica. Cierra Q-28. |
| 2026-12-22 | 0.7 | Nueva D-031: consola compartida del puesto de enfermería con acceso por usuario y clave; envían estado Admisión y enfermería (cierra Q-29). |
| 2026-12-23 | 0.8 | Nueva D-032 (propuesta): el paciente autoriza en la tablet a quien elige; SMS neutro; el contacto entra con el nombre de pila del paciente. D-018 no se modifica. |
| 2026-12-24 | 0.9 | Nueva D-033 (propuesta): prueba de posesión de la clave del dispositivo en cada petición del acompañante. |
| 2026-12-25 | 0.10 | Nueva D-034 (propuesta): doble factor y recuperación del personal, solo por escrito. |
| 2026-12-25 | 0.11 | Nueva D-035: la Campana la cierra cualquier estado de Admisión o enfermería (modifica en parte D-005); cada estado admite solo lugares y demoras coherentes. |
| 2026-12-25 | 0.12 | Nueva D-036: mensaje propio opcional de 80 caracteres con cada estado (modifica en parte D-009). |
