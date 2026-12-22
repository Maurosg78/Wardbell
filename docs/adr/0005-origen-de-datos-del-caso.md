# ADR 0005 · Origen de los datos del caso: alta manual hoy, HL7 v2 y FHIR preparados

- Fecha: 2026-12-22 · Estado: **Provisional** ([D-001](../DECISION_LOG.md#d-001), [D-030](../DECISION_LOG.md#d-030): el piloto va sin conexión a ningún sistema de la clínica)
- Contexto: Mauricio quiere dejar el código preparado para conectarse más adelante a los puertos HL7 o FHIR que tengan las clínicas. Qué sistemas usan y qué exponen lo investiga otro hilo ([Q-28](../RISKS_AND_OPEN_QUESTIONS.md#q-28)).
- Implementado (`apps/api/src/intake/`), sin conectar con nada:
  - Un **borrador de admisión** con tres campos: nombre de pila, inicial del apellido y hasta tres teléfonos. Es lo único que puede entrar desde fuera.
  - Un lector de mensajes HL7 v2 de admisión (ADT^A01 y A04) y otro de recursos FHIR R4 (Patient y RelatedPerson). Leen solo el nombre y los teléfonos; ignoran diagnóstico, procedimiento, identificadores, fecha de nacimiento y dirección aunque el mensaje los traiga. Probados con mensajes inventados.
  - `toCreateCaseInput` convierte el borrador en la entrada exacta del alta manual. Los roles de los contactos y la autorización del paciente los pone siempre Admisión.
- **Alcance honesto:** son lectores acotados a ejemplos inventados, no conectores interoperables validados con ningún sistema clínico. El lector HL7 asume, por ejemplo, el teléfono en el primer componente de XTN, y un sistema real puede ponerlo en otro sitio. Cada interfaz real necesita su propio perfil y pruebas con mensajes de ejemplo de la propia clínica.
- Aporte del hilo de investigación de EMR (sin decisión de Mauricio y sin probar con ningún sistema real): no hay cuota de mercado pública; en los programas de clínica pequeña no se hallaron HL7 ni FHIR publicados sino API REST propias, y lo realista es precargar el caso desde la agenda. Si se confirma, el primer conector sería REST o webhook y alimentaría este mismo borrador.
- Reglas que se mantienen: un sistema externo no crea casos por sí solo ni puede dar la autorización; el alta manual sigue siendo la primera y única vía del piloto.
- Pendiente: el transporte (cómo se recibe el mensaje o se consulta la API), la autenticación con el sistema de cada clínica, el perfil real de sus mensajes y su revisión por el DPD. Nada de esto se decide hasta conocer qué sistema usa cada clínica.
