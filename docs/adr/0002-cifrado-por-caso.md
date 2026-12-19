# ADR 0002 · Cifrado por caso y purga criptográfica

- Fecha: 2026-12-19 · Estado: **Provisional, pendiente de revisión técnica y del DPD** ([marco técnico §5.3](../TECHNICAL_FRAMEWORK_ES.md#53-cómo-se-purga), [DEVELOPMENT_PLAN §2](../DEVELOPMENT_PLAN.md#2-qué-se-puede-construir-ya-y-qué-espera))
- Decisión provisional: cada caso tiene una clave de datos aleatoria de 256 bits. Los campos personales se cifran con AES-256-GCM, y los datos asociados atan cada valor a su caso y su columna. La clave del caso solo se guarda envuelta con una clave de clínica. Para purgar, se borra la clave envuelta.
- Implementación de pruebas: `LocalKeyService` deriva la clave de clínica de una clave maestra local con HKDF-SHA256. Solo vale para datos inventados: la configuración rechaza el modo producción.
- Pendiente de la revisión: el gestor de claves real (KMS de la región elegida), la rotación de claves, la separación de funciones y si la purga por borrado de la clave basta para el DPD, con copias de seguridad de ciclo corto.
- Preguntas que pueden cambiarla: [marco técnico §9](../TECHNICAL_FRAMEWORK_ES.md#9-preguntas-para-la-revisión-legal-y-de-seguridad), preguntas 4 y 9.
