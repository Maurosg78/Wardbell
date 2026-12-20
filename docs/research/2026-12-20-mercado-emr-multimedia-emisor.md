# Cómo resuelven productos similares la integración, el contenido multimedia y quién envía

Versión 0.1 · 2026-12-20 · Estado: **Investigación** (no son decisiones ni alcance). Responde a [Q-27, Q-28 y Q-29](../RISKS_AND_OPEN_QUESTIONS.md). **[V]** = comprobado en la página citada; **[I]** = inferencia por validar. No se encontró información de Updates.Surgery, CareSync, Ready Responders ni de los sistemas clínicos de IMED, Ribera y Vithas.

## 1. Integración con la historia clínica

- [V] Vocera Ease funciona sin integración: el personal escanea el móvil del paciente o del representante en el registro, o escribe el número, y los contactos reciben un SMS. [FAQ](https://vocera.stryker.com/s/vocera-ease-faqs) · [Health First](https://www.healthcareitnews.com/news/health-first-surgeon-family-communication-app-comforts-patients-and-loved-ones)
- [V] Epic "Visit Messaging" lo envía la enfermera desde Epic y es unidireccional. [Hamilton](https://www.hamiltonhealthsciences.ca/?p=46060)
- [V] Un ensayo generó los SMS automáticamente desde el sistema de quirófano: 6.149 cuidadores, satisfacción 4,5/5, errores técnicos en el 3,3 % de los casos; no midió la carga del personal. [JMIR Perioper Med 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9084444)
- [V] Paneles alimentados por lo que ya documenta el personal (SIS Charts Tracker) o por localización (MYSPHERA, Vall d'Hebron, Virgen del Rocío). [SIS](https://blog.sisfirst.com/sis-announces-launch-of-asc-patient-tracking-solution) · [CIO](https://www.cio.com/sanidad/sistema-de-seguimiento-digital-de-los-pacientes-quirurgicos-en-vall-dhebron)
- [V] En hospitales públicos valencianos (2019), un código alfanumérico entregado en el ingreso y leído en el área quirúrgica cambia el estado; funciona solo el día de la cirugía. [esmartcity](https://www.esmartcity.es/2019/08/02/app-informa-familiares-pacientes-intervenidos-hospitales-valencia-registra-4300-descargas)
- [I] No se encontró un caso documentado de producto que empiece sin integración y la añada después. Hay que preguntar a cada clínica qué sistema usa y si tiene motor de integración: no consta que HL7 o FHIR existan en las clínicas privadas españolas. HLA usa Green Cube ([CIO](https://www.cio.com/sanidad/el-grupo-hospitalario-hla-actualiza-su-ti-con-azure)); Quirónsalud, Vithas e IMED sin confirmar.

## 2. Fotos, vídeo y audio

- [V] Ease envía texto, fotos, vídeo y videollamada; desaparecen 60 s después de verlos y no se guardan en el dispositivo. La familia solo responde con emojis. [Stryker](https://www.stryker.com/us/en/smart-care/products/vocera-ease.html)
- [V] Salvaguardas de los hospitales: formulario de consentimiento ([Orlando Health](https://www.orlandohealth.com/patients-and-visitors/ease-app-for-surgery/ease-app-faq)); fotos solo si el procedimiento lo permite y complicaciones siempre en persona ([Wake Forest](https://www.wakehealth.edu/patient-and-family-resources/services-and-amenities/ease)). Ninguna explica si bloquean capturas de pantalla.
- [V] SurgiTrak, Epic, Cádiz y MYSPHERA envían solo texto de estado.
- [V] La AEPD sancionó con 10.000 € la publicación de fotos de pacientes sin consentimiento, como datos de salud. [Tirant](https://prime.tirant.com/es/actualidad-prime/sancion-de-10-000-euros-por-publicar-imagenes-de-pacientes-de-estetica/) Su guía sanitaria pide canales alternativos y compartir lo mínimo. [AEPD](https://www.aepd.es/guias/guia-profesionales-sector-sanitario.pdf)
- [I] Imágenes de pacientes exigirían además consentimiento expreso por la Ley Orgánica 1/1982 (no se pudo abrir el BOE) y afectan a la imagen del personal.

## 3. Quién envía y desde qué dispositivo

- [V] Ease: una persona designada; en Orlando, la enfermera circulante con un dispositivo asignado. Epic: la enfermera de quirófano; Iowa prohíbe enviar SMS desde móviles personales. [Iowa](https://epicsupport.sites.uiowa.edu/node/1116)
- [V] Envío automático: desde la documentación (SIS, Centricity), por localización (MYSPHERA) o por lectura de código (Valencia, Cádiz).
- [V] No hay medidas publicadas de la carga del personal. Ensayo de 115 participantes con tres mensajes: ansiedad 3,12 → 2,48 sobre 5; subía en cirugías largas, más con mensajes; efecto pequeño. [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC8060044)
- [V] No se encontró ningún producto con botón de "pedir actualización": Campana es diferenciadora y sin referencia externa para su gestión de expectativas.

## Ideas por valorar (todas [I], sin decisión)

1. Alta manual con envío de un mensaje de prueba al activar el caso; envío automático como evolución futura.
2. Dispositivos de la clínica, no móviles personales.
3. Sin fotos, vídeo ni audio del paciente en el piloto. Si se estudia, contenido de la clínica (audio de bienvenida, foto de la sala).
4. Evitar promesas de hora que se cumplen tarde.
