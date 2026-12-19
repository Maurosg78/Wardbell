# ADR 0003 · Reclamación del acceso y dispositivos vinculados

- Fecha: 2026-12-20 · Estado: **Provisional, pendiente de revisión técnica y del DPD** ([D-018](../DECISION_LOG.md#d-018), [marco técnico §6](../TECHNICAL_FRAMEWORK_ES.md#6-token-qr-de-un-solo-uso-y-acceso-del-acompañante))
- Implementado (prototipo):
  - Token de reclamación (QR o invitación) de 256 bits. Solo se guarda su hash, es de un solo uso y emitir uno nuevo cancela el anterior.
  - El móvil pide acceso solo con POST, después de aceptar el aviso de privacidad. Recibe un código corto de 4 caracteres y un secreto de consulta.
  - El personal teclea en la tablet el código que ve en el móvil. Se aprueba esa petición y se rechazan las demás del mismo token (A2).
  - La sesión del dispositivo se crea y se entrega una sola vez, en la primera consulta tras la aprobación, en una cookie `HttpOnly; Secure; SameSite=Strict`.
  - En la invitación, el token viaja en el fragmento de la URL, que el navegador no envía al servidor. El primer dispositivo se vincula sin pasar por la tablet (§6.2).
  - Las rutas de reclamación tienen un límite de 10 intentos por minuto por cliente (A7) y no existe ninguna ruta GET (A8).
- Valores provisionales: QR de 15 min ([Q-21](../RISKS_AND_OPEN_QUESTIONS.md#q-21)), invitación de 24 h, 2 dispositivos por contacto ([Q-15](../RISKS_AND_OPEN_QUESTIONS.md#q-15)) y vinculación automática del primer dispositivo de una invitación ([marco técnico §9](../TECHNICAL_FRAMEWORK_ES.md#9-preguntas-para-la-revisión-legal-y-de-seguridad), pregunta 6).
- Pendiente: la prueba de posesión de la clave del dispositivo en cada petición. Hoy se guarda la clave pública, pero la cookie de sesión funciona como secreto portador. Las rutas del personal (aprobar, revocar, promover) solo existen como servicio hasta el hito A, que incluye la sesión del personal.
