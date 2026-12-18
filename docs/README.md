# Base documental de WardBell

Versión 0.1 · 2026-12-18 · Borrador pendiente de revisión por Mauricio

Esta carpeta marca los límites de la cancha y las reglas del juego antes de jugar. Mientras no esté revisada, **no se escribe código, no se instalan dependencias y no se elige arquitectura técnica**.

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
| [CHANGELOG.md](CHANGELOG.md) | Historial común de cambios de toda la carpeta | — |

**Regla de oro:** si un documento dice algo distinto de `DECISION_LOG.md` sobre el estado de una decisión, manda `DECISION_LOG.md` y el otro documento se corrige.

## 3. Cómo se clasifica todo

| Tipo | Dónde vive | Identificador |
|---|---|---|
| Decisión confirmada por Mauricio | DECISION_LOG | `D-###`, estado **Confirmada** |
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

## 5. Documentos de referencia (contexto, no aprobados en bloque)

Estos documentos son contexto del proyecto. Algunas de sus decisiones han cambiado y otras siguen siendo hipótesis. Las diferencias detectadas están en [RISKS_AND_OPEN_QUESTIONS.md §Contradicciones](RISKS_AND_OPEN_QUESTIONS.md#2-contradicciones-detectadas).

- MVP v1 EE. UU.: https://claude.ai/artifact/NwesNjg7Tqi8m794tyoLZA
- MVP Fase 1 España (Piloto Valencia): https://claude.ai/artifact/8V2YvhkKdiEZGoUViQ2tVE
- Auditoría de seguridad y privacidad pre-MVP: https://claude.ai/artifact/1zJJ5ViXwcJxwnfykFC8mm
- Análisis de precio por costes y mercado: https://claude.ai/artifact/8SU319h2womYCxCfEjrki1
- Guion comercial para clínicas de Valencia: https://claude.ai/artifact/2jqHYei4Smg2c5K6eVSKwQ

## 6. Idioma

Estos documentos de gobierno se escriben en español. Los textos de interfaz se citan en el idioma en que se mostrarán (español de España e inglés). El material comercial para clínicas anglosajonas se redactará en inglés cuando toque.
