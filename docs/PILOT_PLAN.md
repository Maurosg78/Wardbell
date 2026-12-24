# Pilot Plan: CMA Valencia

Versión 0.4 · 2026-12-19 · Estado: **Borrador** · Fuente principal de: clínicas y participantes, línea base, métricas, medición, criterios de éxito y condiciones de pausa.

Las hipótesis que este plan pone a prueba están en [ASSUMPTIONS_AND_VALIDATION.md](ASSUMPTIONS_AND_VALIDATION.md). El alcance funcional, en [MVP_SCOPE.md](MVP_SCOPE.md). Las cifras marcadas con (P) son propuestas pendientes de confirmar.

**Regla:** estos criterios se cierran por escrito y se firman con cada clínica **antes** de empezar ([D-011](DECISION_LOG.md#d-011)). Después no se cambian para que el resultado "salga bien".

## 1. Clínicas y participantes objetivo

| Elemento | Propuesta |
|---|---|
| Número de clínicas | 2 para la fase 0 y 2 para el piloto ([D-011](DECISION_LOG.md#d-011) se formula sobre dos clínicas) |
| Tipo | Clínicas privadas de Valencia con unidad de CMA, una unidad por clínica |
| Volumen orientativo | 15 a 40 casos al día por unidad (P, sin verificar) |
| Orden de prospección | El del guion comercial, empezando por contactos personales de Mauricio |
| Participantes por clínica | Gerencia o dirección (decisor), supervisora de enfermería de quirófano o CMA, personal de Admisión, enfermería de preoperatorio, quirófano y URPA, acompañantes |
| Quién de WardBell | Mauricio |

Por cada clínica se deja escrito antes de empezar: el decisor de compra, la persona que atiende la Campana, qué pasa si una solicitud sigue pendiente, el catálogo base y las variables de lugar y demora.

## 2. Fases y calendario

| Fase | Duración | Qué pasa | Salida |
|---|---|---|---|
| Fase 0: observación | 2 semanas. Desde el 19-dic ya no bloquea la programación: el prototipo parte de las observaciones clínicas de Mauricio ([D-020](DECISION_LOG.md#d-020)); se mantiene antes del uso real como línea base (provisional) | Observar turnos reales, medir la línea base, hablar con el decisor | Decisión de seguir, cambiar o parar |
| Preparación | Por definir | Paquete legal, configuración del catálogo, pruebas de abuso, formación | Criterios de entrada cumplidos |
| Piloto | 6 a 8 semanas de uso real, separadas de la observación ([D-020](DECISION_LOG.md#d-020)) | Uso real con criterios firmados | Datos y oferta de pago |
| Cierre | 1 semana | Oferta con precio cerrado y decisión del comprador | Resultado del piloto |

Las dos semanas de observación van separadas de las 6-8 semanas de uso real. Desde el 19-dic no bloquean la programación del prototipo ([D-020](DECISION_LOG.md#d-020)). La preparación incluye la revisión legal externa ([D-026](DECISION_LOG.md#d-026)).

## 3. Línea base (fase 0)

| Qué | Cómo se mide | Quién |
|---|---|---|
| Consultas de acompañantes en el mostrador y llamadas por caso | Conteo manual por turno | Mauricio, con hoja de registro |
| Minutos por consulta | Muestra cronometrada | Mauricio |
| Veces que no se localiza al acompañante cuando se le necesita | Registro de enfermería y observación | Supervisora + Mauricio |
| Tiempo desde "listo para salir" hasta la salida real | Hora anotada | Enfermería URPA |
| Momentos del día en que el acompañante se queda sin información | Observación y conversación | Mauricio |
| Duración real por categoría amplia de intervención y momento en que el acompañante empieza a preguntar | Hoja anónima: categoría, hora de entrada y salida de quirófano, hora de la primera consulta del acompañante. Sin nombres, número de historia ni datos que identifiquen al paciente; solo resultados agregados. Sujeto a revisión del DPD de la clínica | Mauricio + enfermería (indicio para [D-025](DECISION_LOG.md#d-025) / [H-13](ASSUMPTIONS_AND_VALIDATION.md#h-13)) |
| Prioridad y presupuesto para el decisor | Conversación con gerencia | Mauricio |

## 4. Criterios de éxito

| Nivel | Métrica | Cómo se mide | Umbral | Estado del umbral |
|---|---|---|---|---|
| **Principal** | Oferta de pago real y decisión del comprador | Oferta con precio concreto y tramos por casos al mes, presentada a gerencia antes de cerrar el piloto | Al menos 1 de las 2 clínicas firma. Señal inicial de disposición a pagar, no validación de mercado | Confirmado ([D-011](DECISION_LOG.md#d-011)) |
| Experiencia | ¿Supo en todo momento qué estaba pasando? | Pregunta al cierre en la web (Sí / En parte / No) | ≥ 80 % Sí | Propuesta |
| Experiencia | ¿Se sintió acompañado por el equipo? | Pregunta al cierre (Sí / En parte / No) con comentario opcional | ≥ 80 % Sí; comentarios leídos uno a uno | Propuesta |
| Adopción | Casos con al menos un contacto dado de alta | Casos con contacto / casos totales, por turno | ≥ 70 % sin recordatorios de WardBell | Propuesta |
| Adopción | Estados enviados por caso y estados omitidos en picos | Registro de envíos frente al flujo observado | Mínimo acordado con cada clínica | Propuesta |
| Seguridad | Incidentes de privacidad | Incidentes reportados | 0 | Propuesta |

**Lo que no cuenta como éxito por sí solo** ([D-011](DECISION_LOG.md#d-011)): satisfacción declarada, NPS alto, aperturas, rapidez de envío ni reducción de llamadas. Sin una oferta de pago concreta y una decisión real del comprador, el piloto no se da por validado.

## 5. Criterios de entrada (antes del primer caso real)

- [ ] Revisión legal externa contratada (alcance y precio cerrados, tope 2.500 € + IVA) y terminada ([D-026](DECISION_LOG.md#d-026)).
- [ ] Contrato de encargado firmado con la clínica.
- [ ] EIPD decidida y documentada por la clínica, con asesoría y revisión de su DPD.
- [ ] Canal aprobado por el DPD de la clínica: WhatsApp + SMS o, si no lo aprueba, SMS + web ([D-013](DECISION_LOG.md#d-013)).
- [ ] Texto de autorización del paciente y aviso de privacidad del acompañante revisados en la revisión legal externa.
- [ ] Cerrados los riesgos de sesión portadora (cookies del acompañante, del personal y del puesto): prueba de posesión de la clave del dispositivo en cada petición, doble factor y recuperación de contraseña del personal; las alertas CodeQL #2–#7, #9, #10 y #11 se reabren y se resuelven, no se descartan ([ADR 0003](adr/0003-reclamacion-y-dispositivos.md)).
- [ ] Revisión de seguridad terminada; arquitectura y proveedores elegidos después de ella ([D-022](DECISION_LOG.md#d-022)).
- [ ] Escenarios de abuso A1 a A8 de [MVP_SCOPE §5](MVP_SCOPE.md#5-requisitos-de-seguridad-y-privacidad-del-piloto) probados con resultado esperado ([D-010](DECISION_LOG.md#d-010)).
- [ ] Catálogo base y variables revisados por la supervisora de la clínica.
- [ ] Protocolo de la Campana firmado (quién atiende, qué pasa si sigue pendiente).
- [ ] Criterios de éxito y oferta de pago prevista firmados con gerencia.
- [ ] Formación del personal hecha.

## 6. Métricas exploratorias (contexto, no éxito)

| Métrica | Cómo se mide |
|---|---|
| Consultas en mostrador, minutos por consulta, tiempo de recogida | Línea base de fase 0 frente a una semana del piloto (P: semana 5) |
| Altas por QR, aperturas, mensajes de respaldo, tiempo de envío | Telemetría |
| Campana: solicitudes por caso, tiempo hasta la respuesta de enfermería, solicitudes pendientes al cierre, cómo se sintió quien la usó | Telemetría + pregunta al cierre |
| "Me faltó un estado" | Registro en consola |
| Señal de marca: la clínica menciona WardBell en su comunicación; reseñas sobre la información a familiares | Conversación con gerencia; reseñas públicas |
| NPS del acompañante | Pregunta 0-10 |

## 7. Condiciones de pausa o parada

Se **pausa** el piloto en una clínica si:
- hay un incidente de privacidad o un acceso indebido confirmado;
- se transmite información clínica o una mala noticia por WardBell;
- la Campana acumula solicitudes pendientes sin protocolo que las atienda;
- el personal deja de enviar estados y la clínica no quiere corregirlo.

Se **para** o se replantea el piloto si:
- en la fase 0 el problema aparece pocas veces por caso, el decisor no lo ve prioritario o no hay acceso al decisor;
- tras la pausa la causa no se puede corregir en una semana (P).

## Historial de este documento

| Fecha | Versión | Cambio |
|---|---|---|
| 2026-12-18 | 0.1 | Primer borrador a partir del documento de España, el guion comercial y las decisiones de Mauricio. |
| 2026-12-18 | 0.2 | Fase 0: dos semanas antes de programar (D-020). Línea base: duración por categoría de intervención sin identificar pacientes y sujeta a revisión del DPD (indicio para D-025). Campana: tiempo hasta la respuesta de enfermería. |
| 2026-12-19 | 0.3 | Umbral principal confirmado (1 de 2 clínicas, señal inicial). Observación separada de las 6-8 semanas. Criterios de entrada: revisión legal externa, EIPD de la clínica con su DPD, canal aprobado por el DPD, revisión de seguridad. |
| 2026-12-19 | 0.4 | Fase 0: ya no bloquea la programación del prototipo (D-020 modificada); se mantiene como línea base antes del uso real (provisional). |
