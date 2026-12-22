# Base documental de WardBell

Versión 0.2 · 2026-12-18 · Borrador pendiente de revisión por Mauricio

Esta carpeta marca los límites de la cancha y las reglas del juego. Desde el 19-dic-2026 Mauricio autoriza construir un **prototipo con datos inventados** según [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) ([D-020](DECISION_LOG.md#d-020), [D-028](DECISION_LOG.md#d-028)); dar la base por revisada sigue pendiente ([D-021](DECISION_LOG.md#d-021)). La arquitectura de despliegue y los proveedores siguen sin elegir ([D-022](DECISION_LOG.md#d-022)).

## 1. Qué problema resuelve WardBell y para quién (resumen)

Durante una cirugía mayor ambulatoria (CMA) el paciente pasa entre 3 y 6 horas en la clínica. Su acompañante espera sin saber en qué fase está, pregunta en el mostrador, no se atreve a alejarse y a veces no está cuando hay que recogerlo o cuando el equipo quiere hablar con él. Hoy la norma en la privada de Valencia es "espere en la sala y le llamaremos".

WardBell permite que la enfermería envíe en segundos estados logísticos predefinidos (sin información clínica) y que el acompañante los vea en el móvil, sin descargar una app ni crear cuentas. Si la clínica lo activa, el acompañante puede pedir una actualización de forma silenciosa (Campana Silenciosa).

- **Comprador:** gerencia o dirección de clínicas privadas con unidad de CMA en Valencia.
- **Usuarios:** enfermería (preoperatorio, quirófano, URPA), Admisión/mostrador y acompañantes.
- **Valor principal:** mejor experiencia del acompañante y percepción de cuidado de la clínica.
- **Límite que no se negocia:** WardBell acompaña la espera; no sustituye la conversación clínica ni la comunicación presencial de malas noticias, retrasos serios o información médica.

Detalle completo en [PRODUCT_CHARTER.md](PRODUCT_CHARTER.md).

## 2. Mapa de documentos y fuente principal de cada tema

Cada tema tiene **una sola fuente principal**. Los demás documentos enlazan a ella en lugar de copiarla.

| Documento | Es la fuente principal de… | No contiene (enlaza) |
|---|---|---|
| [PRODUCT_CHARTER.md](PRODUCT_CHARTER.md) | Propósito, problema, usuarios, propuesta de valor, principios y límites | Estado de las decisiones, métricas |
| [MVP_SCOPE.md](MVP_SCOPE.md) | Qué entra y qué no en el piloto, funcionalidades, flujos y criterios de aceptación | Por qué se decidió (→ DECISION_LOG) |
| [DECISION_LOG.md](DECISION_LOG.md) | **El estado de cada decisión** (confirmada, propuesta, aplazada, reabierta) | — |
| [ASSUMPTIONS_AND_VALIDATION.md](ASSUMPTIONS_AND_VALIDATION.md) | Hipótesis, evidencia, prueba prevista y criterio de confirmación o descarte | Métricas operativas del piloto (→ PILOT_PLAN) |
| [PILOT_PLAN.md](PILOT_PLAN.md) | Clínicas objetivo, línea base, métricas, medición, criterios de éxito y condiciones de pausa | Hipótesis de fondo (→ ASSUMPTIONS) |
| [RISKS_AND_OPEN_QUESTIONS.md](RISKS_AND_OPEN_QUESTIONS.md) | Riesgos, contradicciones detectadas, preguntas abiertas priorizadas, bloqueos y próximos pasos | — |
| [TECHNICAL_FRAMEWORK_ES.md](TECHNICAL_FRAMEWORK_ES.md) | Requisitos técnicos, opciones comparadas de arquitectura y proveedores, modelo de datos, retención y purga, credenciales del acompañante y pruebas de abuso del piloto de Valencia. **Todo como propuesta** ([D-022](DECISION_LOG.md#d-022)) | Estado de las decisiones (→ DECISION_LOG), alcance funcional (→ MVP_SCOPE) |
| [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) | Estrategia de escritura de código, orden de construcción, estándares de ingeniería obligatorios y límites del prototipo ([D-028](DECISION_LOG.md#d-028)) | Alcance (→ MVP_SCOPE), opciones de arquitectura (→ TECHNICAL_FRAMEWORK_ES) |
| [research/](research/) | Notas de investigación con referencias y límites de la evidencia (no son decisiones) | Decisiones (→ DECISION_LOG) |
| [COMPANION_ONBOARDING_SCENARIOS.md](COMPANION_ONBOARDING_SCENARIOS.md) | Escenarios por investigar de incorporación y autorización de acompañantes (no son decisiones ni alcance) | Decisiones, hipótesis y preguntas (→ DECISION_LOG, ASSUMPTIONS, RISKS) |
| [CHANGELOG.md](CHANGELOG.md) | Historial común de cambios de toda la carpeta | — |

**Regla de oro:** si un documento dice algo distinto de `DECISION_LOG.md` sobre el estado de una decisión, manda `DECISION_LOG.md` y el otro documento se corrige.

## 3. Cómo se clasifica todo

| Tipo | Dónde vive | Identificador |
|---|---|---|
| Decisión confirmada por Mauricio | DECISION_LOG | `D-###`, estado **Confirmada** |
| Decisión que depende de una condición externa | DECISION_LOG | `D-###`, estado **Confirmada con condición** |
| Propuesta pendiente de confirmar | DECISION_LOG | `D-###`, estado **Propuesta** |
| Idea aplazada o fuera del piloto | DECISION_LOG (decisión) + MVP_SCOPE §Fuera | `D-###`, estado **Aplazada** |
| Hipótesis a validar | ASSUMPTIONS_AND_VALIDATION | `H-##` |
| Riesgo | RISKS_AND_OPEN_QUESTIONS | `R-##` |
| Contradicción entre fuentes | RISKS_AND_OPEN_QUESTIONS | `C-##` |
| Pregunta abierta | RISKS_AND_OPEN_QUESTIONS | `Q-##` (bloqueante o con opción provisional) |

Nada pasa de conversación, hipótesis o sugerencia a decisión **Confirmada** sin que Mauricio lo diga expresamente. Si hay duda, el estado es **Propuesta**.

## 4. Cómo se trabaja con estos documentos

Cuando se acuerde una decisión o cambie el alcance:

1. Registrar o actualizar la entrada en `DECISION_LOG.md` (qué cambió, por qué, qué partes afecta, qué criterios o riesgos hay que revisar).
2. Actualizar los documentos afectados, enlazando a la decisión (`D-###`).
3. Añadir una línea en `CHANGELOG.md`.
4. Si la decisión resuelve una pregunta (`Q-##`) o contradicción (`C-##`), marcarla como cerrada con enlace a la decisión.

## 5. Estrategia de resolución de conflictos

Un conflicto es cualquier diferencia entre dos fuentes sobre lo mismo: dos documentos de `docs/`, un documento de referencia y una decisión, o una conversación reciente y lo que está escrito.

### 5.1 Qué fuente prevalece

De mayor a menor:

1. **Lo que Mauricio dice expresamente**, en el proyecto o en una revisión. Hasta que se registra, se trata como pendiente de registrar, no como ya aplicado.
2. **`DECISION_LOG.md`**, para el estado de cualquier decisión.
3. **El documento que es fuente principal del tema** (tabla del §2), para el detalle.
4. **Los demás documentos de `docs/`**, que solo resumen y enlazan.
5. **Los documentos de referencia** (§6), que son contexto histórico. `docs/` prevalece sobre ellos como referencia de trabajo, pero eso no convierte en decidido lo que en `docs/` es solo una propuesta (ver §5.3).

Dentro del mismo nivel prevalece lo más reciente. Una propuesta, una hipótesis o una idea discutida **nunca** prevalece sobre una decisión Confirmada, aunque sea más reciente.

### 5.2 Cómo se marca un conflicto

- Se abre una entrada `C-##` en [RISKS_AND_OPEN_QUESTIONS.md §2](RISKS_AND_OPEN_QUESTIONS.md#2-contradicciones-detectadas) con las dos posiciones, su fuente y la decisión relacionada.
- Si el conflicto afecta a una decisión Confirmada, esa decisión pasa a **Reabierta** solo si Mauricio lo pide; si no, se mantiene y se corrige el documento que discrepa.
- Mientras siga abierto, el texto afectado de cada documento enlaza al `C-##` en lugar de elegir una versión.

### 5.3 Quién lo cierra y cómo

| Tipo de conflicto | Quién lo cierra | Cómo |
|---|---|---|
| **Evidente**: un documento contradice una decisión Confirmada, un enlace roto, una cifra copiada mal | Quien edite la documentación (incluido Claude) | Se corrige el documento que discrepa, se marca el `C-##` como Cerrado con el motivo y se anota en el CHANGELOG |
| **De fondo**: dos opciones razonables, o algo que cambia alcance, precio, riesgo legal o experiencia | Solo Mauricio | Se formula como pregunta `Q-##` con una opción provisional; al decidir, se registra la decisión y se cierran el `Q-##` y el `C-##` |
| **Con un documento de referencia** | Depende de lo que diga `docs/` | Si `docs/` recoge una decisión **Confirmada**, se trabaja con ella y se anota el `C-##` para que el documento de referencia no se reutilice sin corregir. Si en `docs/` solo hay una propuesta, hipótesis o nada, el conflicto sustantivo queda **abierto** como `Q-##` hasta que decida Mauricio; mientras tanto `docs/` sirve solo como referencia de trabajo provisional |

### 5.4 Cómo se registra

Cada cierre deja rastro en tres sitios: la entrada `C-##` (estado y enlace), la decisión afectada en `DECISION_LOG.md` (si cambia) y una línea en `CHANGELOG.md`. No se borra ninguna entrada cerrada.

## 6. Documentos de referencia (contexto, no aprobados en bloque)

Estos documentos son contexto del proyecto. Algunas de sus decisiones han cambiado y otras siguen siendo hipótesis. Las diferencias detectadas están en [RISKS_AND_OPEN_QUESTIONS.md §Contradicciones](RISKS_AND_OPEN_QUESTIONS.md#2-contradicciones-detectadas).

- MVP v1 EE. UU.: https://claude.ai/artifact/NwesNjg7Tqi8m794tyoLZA
- MVP Fase 1 España (Piloto Valencia): https://claude.ai/artifact/8V2YvhkKdiEZGoUViQ2tVE
- Auditoría de seguridad y privacidad pre-MVP: https://claude.ai/artifact/1zJJ5ViXwcJxwnfykFC8mm
- Análisis de precio por costes y mercado: https://claude.ai/artifact/8SU319h2womYCxCfEjrki1
- Guion comercial para clínicas de Valencia: https://claude.ai/artifact/2jqHYei4Smg2c5K6eVSKwQ

## 7. Idioma

Estos documentos de gobierno se escriben en español. Los textos de interfaz se citan en el idioma en que se mostrarán (español de España e inglés). El material comercial para clínicas anglosajonas se redactará en inglés cuando toque.
