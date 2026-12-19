# Product Charter: WardBell

Versión 0.2 · 2026-12-18 · Estado: **Borrador** · Fuente principal de: propósito, problema, usuarios, propuesta de valor, principios y límites.

El estado de cada decisión citada aquí vive en [DECISION_LOG.md](DECISION_LOG.md). Las hipótesis, en [ASSUMPTIONS_AND_VALIDATION.md](ASSUMPTIONS_AND_VALIDATION.md).

## 1. Propósito

Que ningún acompañante pase la espera de una intervención sin saber qué está pasando, y que la clínica pueda demostrar con hechos que cuida también de quien espera.

## 2. Problema

En una unidad de CMA el paciente entra y sale en 3 a 6 horas. Durante ese tiempo el acompañante:

- no sabe en qué fase está la intervención ni si "tarda más de lo normal";
- pregunta en el mostrador o llama, o no se atreve a alejarse de la sala;
- a veces no está localizable cuando el equipo quiere hablar con él o cuando hay que recoger al paciente.

Hoy la práctica habitual en la privada es "espere en la sala y le llamaremos". El coste principal es la **incertidumbre del acompañante** y la imagen de cuidado que se lleva de la clínica. El coste operativo (interrupciones, tiempo de localización) existe, pero no es la tesis principal ([D-004](DECISION_LOG.md#d-004)).

## 3. Para quién

| Rol | Quién es | Qué necesita de WardBell |
|---|---|---|
| Comprador | Gerencia o dirección de una clínica privada con CMA en Valencia | Diferenciar la experiencia de su clínica con poco esfuerzo y sin obra, hardware ni integración |
| Enfermería | Preoperatorio, quirófano, URPA, readaptación al medio | Informar sin perder tiempo clínico: enviar un estado en segundos, sin escribir |
| Admisión / mostrador | Personal administrativo | Dar de alta al acompañante rápido y recibir menos preguntas repetidas |
| Acompañante principal | Persona vinculada que designa el paciente | Saber qué pasa, poder alejarse, enterarse a tiempo cuando debe acercarse, pedir una actualización de forma discreta, sentirse partícipe de la espera |
| Acompañantes secundarios | Hasta 2 personas más | Saber qué pasa, sin recibir avisos de acción |
| Paciente | Persona intervenida | Decidir a quién se informa y poder revocarlo |

## 4. Propuesta de valor

1. **Principal: experiencia del acompañante y percepción de cuidado.** El acompañante sabe qué está pasando y se siente atendido. Es una señal de cuidado que la clínica puede incorporar a su marca.
2. **Diferenciación** frente a otras clínicas privadas: operativo en días, sin pulseras, pantallas, descargas ni integración con la historia clínica.
3. **Hipótesis, no resultado:** fidelización y recomendación ([H-03](ASSUMPTIONS_AND_VALIDATION.md#h-03)). No se presentan como retorno demostrado.
4. **Dato exploratorio, no argumento de precio:** menos llamadas, menos interrupciones en el mostrador, recogidas más ágiles ([H-06](ASSUMPTIONS_AND_VALIDATION.md#h-06)).

## 5. Principios de producto

| # | Principio | Consecuencia práctica |
|---|---|---|
| P1 | **WardBell acompaña la espera, no sustituye la conversación.** | Malas noticias, retrasos serios e información médica se comunican en persona. Un aviso de acción solo pide que el acompañante se acerque; nunca deja al familiar interpretando una mala noticia desde el teléfono. |
| P2 | **Solo información logística predefinida.** | Sin texto libre en los envíos del personal. Sin diagnósticos, resultados, procedimiento ni cirujano. |
| P3 | **Nada de salud en canales de terceros.** | Los mensajes que salen por SMS, WhatsApp o push solo dicen que hay un aviso nuevo. El contenido se ve dentro de la web del acompañante. |
| P4 | **Tratamos datos de salud y lo decimos.** | Vincular a una persona con una clínica y un estado ya es dato de salud. Nunca se dirá "WardBell no trata datos de salud". |
| P5 | **Cero fricción para el acompañante.** | Sin descargas, sin contraseñas, sin cuentas. |
| P6 | **Cero carga añadida para enfermería.** | Enviar un estado cuesta menos de 3 segundos y como máximo 2 toques. |
| P7 | **La Campana Silenciosa no es urgencias ni chat médico.** | Visual y silenciosa. Distingue enviada, pendiente y respondida. No promete respuesta inmediata. Siempre muestra un texto claro para emergencias o dudas médicas. |
| P8 | **Caducidad por defecto.** | El acceso del acompañante caduca automáticamente unas horas después del alta. |
| P9 | **Seguridad probada antes de datos reales.** | Los escenarios de abuso del enlace, reenvío, revocación y caducidad se prueban antes del primer caso real. |
| P10 | **Medir antes de afirmar.** | Los criterios de éxito se escriben antes de empezar. La satisfacción declarada no basta; el éxito requiere una decisión de compra real. |
| P11 | **El precio es un resultado.** | Se deriva de costes y mercado, no de una intuición. Ninguna cifra llega a una clínica sin trazarse al modelo. |

## 6. Límites del producto (qué NO es WardBell)

- No es un canal de urgencias.
- No es un chat entre familia y personal.
- No transmite información clínica, diagnósticos ni resultados.
- No sustituye a la llamada o la conversación presencial con el cirujano o la enfermería.
- No se integra con la historia clínica en el piloto.
- No es un sistema de localización de pacientes ni usa hardware.
- No pretende ser producto sanitario (a confirmar: [Q-11](RISKS_AND_OPEN_QUESTIONS.md#q-11)).

## 7. Contexto de mercado (resumen)

- **Piloto actual:** clínicas privadas con CMA en Valencia ([D-001](DECISION_LOG.md#d-001)).
- **Mercados posteriores:** EE. UU. (centros de cirugía ambulatoria), Canadá y Australia. Su definición está en los documentos de referencia y no se gobierna todavía desde aquí.
- **Vías de crecimiento posteriores, fuera del piloto:** dental y maxilofacial, fisioterapia y rehabilitación, terapia ocupacional y logopedia infantil ([D-015](DECISION_LOG.md#d-015)).

## Historial de este documento

| Fecha | Versión | Cambio |
|---|---|---|
| 2026-12-18 | 0.1 | Primer borrador a partir de los documentos de referencia y de los principios vigentes de Mauricio. |
| 2026-12-18 | 0.2 | Necesidad del acompañante principal reformulada: pedir una actualización no se presenta como una molestia. |
