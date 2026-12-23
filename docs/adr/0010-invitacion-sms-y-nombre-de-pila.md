# ADR 0010 · Alta del acompañante por SMS con el nombre de pila del paciente

- Fecha: 2026-12-23 · Estado: **Provisional, solo con datos inventados** ([D-022](../DECISION_LOG.md#d-022)). Ejecuta la opción de mínima fricción del informe «Cómo dar acceso al acompañante» y las indicaciones de Mauricio del 23-dic ([D-032](../DECISION_LOG.md#d-032), propuesta). **No modifica [D-018](../DECISION_LOG.md#d-018)**: el QR con aprobación del mostrador sigue existiendo, como respaldo.
- Pendiente de revisión por el DPD de cada clínica y por la revisión legal externa ([D-026](../DECISION_LOG.md#d-026)). Los textos son borrador.

## Flujo implementado

1. **Admisión** escribe el nombre de pila y la inicial del paciente y, por cada persona a informar (hasta tres, [D-017](../DECISION_LOG.md#d-017)): nombre, prefijo (por defecto +34, editable) y teléfono móvil. No aprueba nada ni teclea códigos.
2. **El paciente autoriza.** La consola le muestra a pantalla completa (sin nada de otros casos) el texto de autorización, ejemplos de avisos reales del catálogo, el nombre y el número de cada persona en grande, y un campo «le conoce como» ya relleno y editable. Botones: «Autorizo a informar a …», «Corregir datos» y «No informar a nadie» (no se guarda nada y no se avisa a nadie). Con un +34 que no empieza por 6 o 7 avisa de que parece un fijo, que no recibiría el SMS.
3. **Se crea el caso** con la autorización registrada por el paciente (`channel = 'tablet'`, empleado que atendió, versión del texto `v0.2-borrador`) y se envía **un SMS neutro por persona**: «WardBell: tiene una invitación para recibir avisos. Ábrala aquí: [enlace]». Sin nombre del paciente, clínica ni procedimiento (si el número estuviera mal, un desconocido no aprende nada, y no se lee en la pantalla bloqueada). Un envío fallido se enseña a Admisión con «Reintentar».
4. **El contacto abre el enlace** (token de un solo uso en el fragmento de la URL, ADR 0003): pantalla única con un aviso de privacidad breve, el campo «nombre de pila de la persona a la que acompaña» y dos botones: «Sí, quiero recibirlos» y «No». El nombre del paciente no aparece en ningún momento antes de que él lo escriba, y el texto de esa pantalla evita ejemplos como «quirófano».
5. **Cotejo del nombre** (`claims/name-match.ts`, propuesta nuestra salvo lo que pidió Mauricio: tolerar tildes, mayúsculas y alertar solo ante un error evidente o un «No»):
   - Vale: tildes, mayúsculas, espacios y guiones; una parte de un nombre compuesto («Carmen» por «María del Carmen»); un apellido añadido (no se comprueba); una letra mal o dos letras vecinas cambiadas en nombres de **cinco o más letras**; el nombre por el que el paciente dijo que le conocen («Paco»).
   - No vale: otro nombre; una letra mal en un nombre corto («Ada» por «Ana»); solo partículas o solo un apellido.
   - Nunca se dice cuánto se acercó el intento. Un fallo suelto solo dice «No coincide…» y cuántos intentos quedan. **Tres fallos** anulan el enlace y avisan a Admisión.
6. **«No»** anula el enlace, no se envían más SMS a esa persona y Admisión ve «no quiere recibir avisos» para decírselo al paciente.
7. **Con el nombre correcto** queda vinculado el primer móvil (clave de dispositivo no extraíble, ADR 0009) y el enlace queda gastado. Ya no hay vinculación automática del primer móvil.
8. **Consola:** cada caso lista a sus acompañantes con su estado (vinculado, enlace sin abrir —para revisar el número—, no quiere avisos, enlace bloqueado, caducado, sin enlace) **sin enseñar teléfonos**, con «Enviar enlace nuevo» (que además borra la marca de «no quiere»), y un aviso con «Entendido» por cada «No» o bloqueo. Esos avisos solo los ven Admisión y el administrador de la clínica.

## Datos y registro

- Nuevos campos cifrados con la clave del caso: nombre del contacto y «le conoce como». Migración `0010`; el teléfono sigue cifrado como antes.
- La autorización guarda canal y empleado que atendió. **Falta** (antes de datos reales): incluir en la prueba que se entrega a la clínica la persona autorizada, su teléfono y qué avisos verá (hoy solo lleva quién autorizó, versión del texto y fechas) y la retirada de una persona.
- Auditoría: nuevos tipos `claim.declined` y `claim.rejected` con motivo (`contact_declined`, `name_attempts`); nunca nombres ni teléfonos.

## Rutas

`POST /api/claim/info` (qué pantalla enseñar; mismo 404 para cualquier token inservible), `POST /api/claim/decline`, `POST /api/staff/alerts/:id/seen`; `POST /api/claim/request` admite `patientName` (obligatorio en una invitación) y responde 200 `name_mismatch` o `blocked`. `POST /api/staff/cases` con `authorization.channel = 'tablet'` envía las invitaciones y devuelve el resultado de cada una. Todas con el límite estricto por IP; ninguna se ejecuta con un GET.

## Riesgos que se aceptan en este prototipo (informe, «Qué se pierde»)

- No detiene a un conocido que sepa el nombre del paciente y tenga el enlace reenviado antes de abrirlo. Un nombre muy común se puede acertar; el límite de tres intentos lo reduce, no lo elimina.
- Un teléfono mal escrito se descubre más tarde: la consola muestra «sin abrir». No hay aún un recordatorio automático.
- La variante reforzada (confirmación del mostrador o código de activación para el ausente) **no está construida**; queda en reserva si el DPD no acepta el nombre de pila.

## Pendiente de este tramo

- Página «Lo que ha decidido» del paciente y retirada de una persona (hoy solo el personal puede quitar un contacto).
- Enlace al aviso de privacidad completo desde la pantalla del acompañante, y su texto revisado por el DPD.
- Recordatorio a Admisión si un enlace sigue sin abrirse pasado un tiempo, y la pantalla de aprobación del QR como respaldo (ya no es la vía principal).
- Teléfonos extranjeros: lista corta de países con remitente probado (según el informe, Twilio exige registrar el remitente en 53 países) y SMS real; el prototipo usa un notificador simulado.
- Coste por alta del SMS, aún sin calcular.
