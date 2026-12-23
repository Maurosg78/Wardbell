# ADR 0009 · Web del acompañante (primer tramo)

- Fecha: 2026-12-23 · Estado: **Provisional, solo con datos inventados** ([D-022](../DECISION_LOG.md#d-022)). Ejecuta F-02, F-05 y F-08 con la API ya existente; no cambia reglas de negocio.
- Implementado (tres páginas estáticas en `/c`, `/c/claim`, más script, estilo y fuentes):
  - **Entrada** (`/c/claim#token`): el token viaja en el fragmento de la URL, que el navegador no envía al servidor, y se **borra de la barra de direcciones antes de nada** (`history.replaceState`). Aviso de privacidad en español o inglés, casilla de aceptación y botón. El navegador crea una clave P-256 **no extraíble** (WebCrypto), guarda el par en IndexedDB y envía solo la parte pública a `POST /api/claim/request`.
  - **Invitación a distancia:** si el enlace es una invitación, el primer dispositivo queda vinculado y pasa a la línea de tiempo. **QR:** la pantalla muestra el código corto de 4 caracteres para que Admisión lo apruebe en su consola; el teléfono consulta `POST /api/claim/poll` cada 8 s (los endpoints de reclamación comparten un límite estricto por IP; el secreto de la petición vive solo en memoria, un refresco pide un código nuevo).
  - **Línea de tiempo** (`/c`): nombre de pila, código de caso, aviso actual con lugar, indicaciones («dónde ir y para qué»), «puede acercarse ahora» y demora, anteriores, hora del último aviso, teléfono de la clínica y la frase de que esto no sustituye hablar con el equipo. Refresco cada 20 s. ES/EN.
  - **Campana** (solo contacto principal, la API lo exige): botón, estado pendiente persistente, respondida y próxima hora disponible; avisa de que la respuesta depende de la capacidad del equipo (D-006).
- Seguridad: sin scripts ni estilos en línea ni terceros (CSP sin cambios), nada de HTML construido con datos, sin `localStorage`, `sessionStorage` ni `document.cookie`; el SMS y el aviso nunca llevan estado ni nombre (sigue siendo así: aquí solo se ve tras vincular). La sesión es la cookie `wb_session` existente (ADR 0003).
- **Límites conocidos:**
  - La clave del dispositivo se registra, pero la cookie sigue siendo portadora: la **prueba de posesión** sigue pendiente y bloquea datos reales (ADR 0003).
  - Sin «voy para allá» (no existe en la API), sin avisos push ni service worker (a propósito: nada de datos de salud en caché sin decidirlo), sin instalar como aplicación, sin pantalla de aprobación de QR en la consola.
  - Si el acompañante refresca la pantalla del código, hay que pedir uno nuevo. Con varios teléfonos en la misma red Wi-Fi, el límite por IP puede cortar el sondeo.
  - Solo ES/EN. La revisión de textos por hablantes nativos sigue pendiente.
