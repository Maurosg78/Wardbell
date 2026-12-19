# Assumptions and Validation

Versión 0.4 · 2026-12-19 · Estado: **Borrador** · Fuente principal de: hipótesis, evidencia, prueba prevista, responsable y criterio para confirmar o descartar.

Una hipótesis no es una decisión. Cuando se confirma o descarta, se registra la consecuencia en [DECISION_LOG.md](DECISION_LOG.md). Las métricas y umbrales del piloto se definen en [PILOT_PLAN.md](PILOT_PLAN.md); aquí solo se enlazan.

**Estados:** Sin probar · En prueba · Confirmada · Descartada · Reformulada.
**Responsable:** Mauricio por defecto hasta que haya equipo. "Por asignar" cuando requiere a alguien externo.

## Resumen

| ID | Hipótesis | Riesgo si es falsa | Cuándo se prueba | Estado |
|---|---|---|---|---|
| [H-01](#h-01) | La incertidumbre del acompañante es frecuente y la clínica la reconoce | Fatal | Fase 0 | Sin probar |
| [H-02](#h-02) | El comprador paga por experiencia y diferenciación, no solo por eficiencia | Fatal | Fase 0 y cierre del piloto | Sin probar |
| [H-03](#h-03) | Mejora fidelización y recomendación | Alto a largo plazo | Fuera del alcance del piloto | Sin probar |
| [H-04](#h-04) | Enfermería envía los estados de forma constante, también en picos | Fatal | Piloto | Sin probar |
| [H-05](#h-05) | Los acompañantes se dan de alta sin ayuda de WardBell | Alto | Piloto | Sin probar |
| [H-06](#h-06) | Reduce llamadas, interrupciones y tiempos de recogida | Bajo (exploratoria) | Fase 0 vs piloto | Sin probar |
| [H-07](#h-07) | La Campana reduce la incertidumbre sin convertirse en otra cola de trabajo | Alto | Piloto | Sin probar |
| [H-08](#h-08) | Un catálogo base sin texto libre cubre las situaciones reales | Medio | Fase 0 y piloto | Sin probar |
| [H-09](#h-09) | WhatsApp es un canal legal y aceptable para el aviso neutro | Alto | Antes del piloto (legal) | Sin probar |
| [H-10](#h-10) | Un precio por centro en tramos por casos es aceptable | Alto | Cierre del piloto | Sin probar |
| [H-11](#h-11) | Con estados solo logísticos, WardBell no es producto sanitario | Alto | Antes del piloto (legal) | Sin probar |
| [H-12](#h-12) | Los avisos no hacen que el acompañante se sienta tratado de forma impersonal | Alto | Piloto | Sin probar |
| [H-14](#h-14) | Algunos pacientes capaces prefieren invitar ellos mismos a sus acompañantes, episodio a episodio | Bajo | Fase 0 (entrevistas) | Sin probar |
| [H-15](#h-15) | Hipótesis por comprobar: en la CMA privada sería poco frecuente que un paciente llegue sin poder comunicarse, y la clínica lo resolvería fuera de WardBell | Medio | Fase 0 | Sin probar |
| [H-13](#h-13) | Ajustar la disponibilidad de la Campana a la duración típica de la intervención puede mejorar el momento en que el acompañante puede pedir una actualización | Medio | Fase 0 (datos) y piloto | Sin probar |

---

### H-01
**La incertidumbre del acompañante durante la CMA es frecuente y la clínica la reconoce como problema**
- **Evidencia disponible:** guías de CMA de clínicas de Valencia que dicen "espere en la sala y le llamaremos"; al menos ocho hospitales españoles han montado sistemas propios desde 2017 (informe de España). No hay observación propia.
- **Prueba prevista:** fase 0 de dos semanas en 2 clínicas, antes de programar ([D-020](DECISION_LOG.md#d-020)): contar consultas e interrupciones por caso, veces que no se localiza al acompañante y momentos sin información.
- **Confirmar si:** el problema aparece en la mayoría de los casos observados y el personal lo reconoce. (Umbral exacto pendiente: [Q-18](RISKS_AND_OPEN_QUESTIONS.md#q-18).)
- **Descartar si:** aparece pocas veces por caso o la clínica no lo considera relevante.
- **Responsable:** Mauricio.

### H-02
**El comprador está dispuesto a pagar por experiencia y diferenciación de marca**
- **Evidencia disponible:** ninguna directa. El análisis de precio indica que el ahorro operativo por sí solo no paga el producto.
- **Prueba prevista:** en fase 0, preguntar a gerencia si es prioritario y con qué presupuesto; al cierre del piloto, oferta con precio concreto.
- **Señal a favor si:** se cumple el criterio principal de [PILOT_PLAN §4](PILOT_PLAN.md#4-criterios-de-éxito) (al menos 1 de las 2 clínicas firma). Con dos clínicas es una señal inicial de disposición a pagar, no la confirmación de la hipótesis en el mercado ([D-011](DECISION_LOG.md#d-011)).
- **Descartar si:** ninguna clínica acepta la oferta, o solo la aceptaría por ahorro de personal.
- **Responsable:** Mauricio.

### H-03
**Un acompañante bien informado vuelve como paciente o recomienda la clínica**
- **Evidencia disponible:** ninguna propia.
- **Prueba prevista:** el piloto es demasiado corto para probarla. Solo se recogen señales exploratorias (comentarios, reseñas que mencionan la información a familiares).
- **Confirmar o descartar:** no en el piloto. No se usa como argumento comercial con cifras.
- **Responsable:** Mauricio.

### H-04
**Enfermería envía los estados de forma constante, también en horas punta**
- **Evidencia disponible:** ninguna. Es el principal riesgo de adopción.
- **Prueba prevista:** comparar estados enviados con el flujo observado; contar estados omitidos en picos.
- **Confirmar si:** se envía el mínimo de estados por caso acordado con la clínica en la mayoría de los casos, sin recordatorios de WardBell.
- **Descartar si:** los envíos caen en picos o dependen de que alguien de WardBell esté presente.
- **Responsable:** Mauricio con la supervisora de cada clínica.

### H-05
**Los acompañantes se dan de alta sin ayuda de WardBell**
- **Prueba prevista:** casos con al menos un contacto dado de alta frente a casos totales, por turno.
- **Confirmar si:** se alcanza el umbral de adopción de [PILOT_PLAN](PILOT_PLAN.md) sin intervención de WardBell.
- **Responsable:** Mauricio.

### H-06
**WardBell reduce llamadas, interrupciones en el mostrador y el tiempo de recogida**
- **Evidencia disponible:** estimaciones del análisis de precio (no verificadas).
- **Prueba prevista:** línea base de la fase 0 frente a una semana del piloto.
- **Uso:** dato de contexto. No es criterio de éxito ni justifica el precio ([D-004](DECISION_LOG.md#d-004)).
- **Responsable:** Mauricio.

### H-07
**La Campana Silenciosa reduce la incertidumbre sin convertirse en otra cola de trabajo**
- **Prueba prevista:** Campanas por caso, tiempo hasta la respuesta, solicitudes que quedan pendientes, y cómo se sintió el acompañante que la usó.
- **Confirmar si:** el personal la atiende con el protocolo acordado y los acompañantes que la usan no se sienten peor atendidos.
- **Descartar o reformular si:** muchas solicitudes quedan pendientes, o enfermería la percibe como carga.
- **Responsable:** Mauricio con la supervisora de cada clínica.

### H-08
**Un catálogo base sin texto libre cubre las situaciones reales**
- **Prueba prevista:** registros de "Me faltó un estado" y observación de fase 0.
- **Confirmar si:** las necesidades no cubiertas son escasas y se resuelven añadiendo estados o variables.
- **Responsable:** Mauricio.

### H-09
**WhatsApp es un canal legal y aceptable para el aviso neutro en España**
- **Evidencia disponible:** la auditoría señala restricciones de la política de Meta para información de salud y almacenamiento local en la UE solo en Alemania.
- **Prueba prevista:** revisión legal externa ([D-026](DECISION_LOG.md#d-026)), lectura de la política vigente de Meta y aprobación del DPD de cada clínica ([D-013](DECISION_LOG.md#d-013)).
- **Confirmar (por clínica) si:** el DPD de la clínica aprueba el aviso neutro por WhatsApp con Meta como subencargado.
- **Si no:** esa clínica usa SMS + web.
- **Responsable:** Mauricio (contratar la revisión); decide el DPD de cada clínica.

### H-10
**Un precio por centro en tramos por casos al mes es aceptable para la clínica**
- **Evidencia disponible:** análisis de precio para EE. UU.; estimación para España con supuestos no verificados.
- **Prueba prevista:** oferta cerrada al final del piloto.
- **Responsable:** Mauricio.

### H-11
**Con estados solo logísticos, WardBell no es producto sanitario**
- **Prueba prevista:** consulta dentro de la revisión legal externa si cabe en el tope ([D-026](DECISION_LOG.md#d-026)); si no, se decide aparte.
- **Responsable:** Mauricio.

### H-12
**Los avisos no hacen que el acompañante se sienta tratado de forma impersonal**
- **Por qué importa:** el principio [D-003](DECISION_LOG.md#d-003) dice que WardBell no sustituye la conversación.
- **Prueba prevista:** pregunta "¿Se sintió acompañado por el equipo?" y lectura de comentarios uno a uno.
- **Descartar si:** aparecen comentarios de trato impersonal o de malas noticias recibidas por el móvil.
- **Responsable:** Mauricio.

### H-13
**Ajustar la disponibilidad de la Campana a la duración típica de la intervención puede mejorar el momento en que el acompañante puede pedir una actualización**
- **Origen:** idea de conversaciones recientes, registrada como [D-025](DECISION_LOG.md#d-025) (Propuesta).
- **Evidencia disponible:** ninguna.
- **Naturaleza:** hipótesis para orientar una decisión futura. El piloto mantiene la ventana fija de [D-006](DECISION_LOG.md#d-006), así que **no prueba directamente el efecto** de una ventana adaptativa; solo reúne indicios para decidir si merece la pena construirla y probarla después.
- **Evidencia que puede obtenerse sin implementar el ajuste:**
  - *Fase 0:* duración real agrupada por categoría amplia de intervención y minuto en que el acompañante hace su primera consulta, para ver si las curvas difieren entre categorías.
  - *Piloto con ventana fija:* a qué minuto tras el último estado se pide la Campana y cuántas veces se intenta mientras está bloqueada (solo si contar esos intentos no exige registrar el tipo de intervención).
- **Protección de datos:** la medición de la fase 0 no identifica pacientes: hoja anónima, sin nombres, número de historia ni fechas de nacimiento; categorías amplias (por ejemplo, "oftalmología", "traumatología"), resultados solo agregados. Queda sujeta a la revisión del DPD de la clínica y, si procede, a la EIPD antes de empezar.
- **Indicio a favor si:** las duraciones y el momento de la primera consulta difieren claramente entre categorías, y en el piloto se concentran intentos con la Campana bloqueada en algunos casos.
- **Indicio en contra si:** las duraciones son parecidas, o registrar el tipo de intervención añadiría tiempo en Admisión o datos clínicos al sistema.
- **Responsable:** Mauricio.

### H-14
**Algunos pacientes capaces prefieren invitar ellos mismos a sus acompañantes, episodio a episodio**
- **Origen:** escenario E1 de [COMPANION_ONBOARDING_SCENARIOS.md](COMPANION_ONBOARDING_SCENARIOS.md). No es una decisión ni cambia el alcance.
- **Prueba prevista:** preguntar en la fase 0 a Admisión y a pacientes recurrentes cómo eligen hoy a quién se informa.
- **Señal a favor si:** los pacientes recurrentes quieren elegir o cambiar acompañantes en cada visita.
- **Responsable:** Mauricio.

### H-15
**Hipótesis por comprobar: en la CMA privada sería poco frecuente que un paciente llegue sin poder comunicarse, y la clínica lo resolvería fuera de WardBell**
- **Estado:** sin evidencia. No es una conclusión sobre la frecuencia de estos casos.
- **Origen:** escenario E3 de [COMPANION_ONBOARDING_SCENARIOS.md](COMPANION_ONBOARDING_SCENARIOS.md); coherente con [D-024](DECISION_LOG.md#d-024) (Propuesta).
- **Prueba prevista:** preguntar en la fase 0 cuántas veces ocurre y cómo se informa hoy a la familia.
- **Si es falsa:** habría que valorar con la clínica y su DPD si el escenario entra en una fase posterior; nunca por defecto.
- **Responsable:** Mauricio.

## Historial de este documento

| Fecha | Versión | Cambio |
|---|---|---|
| 2026-12-18 | 0.1 | Primer borrador con 12 hipótesis. |
| 2026-12-18 | 0.2 | H-01: fase 0 de dos semanas y umbral en Q-18. Nueva H-13 (ventana de la Campana por tipo de intervención), descrita como hipótesis orientativa: qué evidencia se obtiene sin implementar el ajuste y medición sin identificar pacientes. |
| 2026-12-19 | 0.3 | H-02: el umbral del piloto es una señal inicial, no confirmación. H-09 y H-11 ligadas a la revisión legal externa y al DPD de cada clínica. |
| 2026-12-19 | 0.4 | Nuevas H-14 y H-15, ligadas a los escenarios de incorporación de acompañantes. H-15 formulada como hipótesis por comprobar. Historial ordenado cronológicamente. |
