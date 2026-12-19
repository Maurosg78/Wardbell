# Marco técnico del piloto de Valencia (opciones comparadas)

Versión 0.1 · 2026-12-19 · Estado: **Propuesta** · Fuente principal de: requisitos técnicos, opciones de arquitectura y proveedores comparadas, modelo de datos, retención y purga, credenciales del acompañante y plan de pruebas de abuso del piloto de Valencia.

> **Todo lo que hay en este documento es propuesta.** La arquitectura técnica sigue sin elegir ([D-022](DECISION_LOG.md#d-022)) y no se escribe código hasta que la base documental esté revisada ([D-021](DECISION_LOG.md#d-021)). Ninguna opción ni proveedor de este documento se confirma hasta que terminen la revisión legal externa y la revisión de seguridad. No se tratan datos reales: todas las pruebas usan datos inventados y teléfonos de prueba de WardBell.
>
> El estado de cada decisión lo marca [DECISION_LOG.md](DECISION_LOG.md). Si este documento dice algo distinto, manda el registro de decisiones.

## 0. Punto de partida

Este marco parte de las decisiones que Mauricio tomó el 19-dic-2026 para cerrar las preguntas bloqueantes, registradas en [DECISION_LOG.md](DECISION_LOG.md). Aquí solo se usan como condiciones de diseño, con su condición intacta:

| Tema | Planteamiento de Mauricio (19-dic) | Cómo lo trata este documento |
|---|---|---|
| Canal ([D-013](DECISION_LOG.md#d-013), confirmada con condición) | WhatsApp Business como canal principal y SMS de respaldo, con mensajes neutros que solo llevan un enlace. **Condicionado** a que el DPD de cada clínica lo revise y apruebe; si no, SMS + web. | Se diseñan los dos caminos con el mismo modelo de datos. WhatsApp es un adaptador que se puede apagar por clínica sin tocar nada más (§4.2). |
| QR ([D-018](DECISION_LOG.md#d-018)) | Token de reclamación de un solo uso, caducidad breve y aprobación en la tablet, distinto del acceso posterior del acompañante, que será revocable y caducará según la política del caso. | Dos credenciales separadas con ciclos de vida distintos (§6). |
| Revisión legal ([D-026](DECISION_LOG.md#d-026)) | Revisión externa especializada, alcance y precio cerrados. El DPD de la clínica asesora y revisa la EIPD; la clínica, como responsable, decide y documenta. | Este documento sirve de insumo a esa revisión: §8 lista lo que debe validar. |

**WardBell trata datos de salud.** Saber que una persona identificada está hoy en una unidad de cirugía de una clínica, en qué fase está y cuándo recibe el alta es información sobre su salud (art. 4.15 y 9 RGPD). Que los mensajes de canal sean neutros reduce lo que ven los proveedores de mensajería, pero no cambia la naturaleza del tratamiento. El diseño parte de ahí.

## 1. Requisitos técnicos (no dependen del proveedor)

Expresados como requisitos verificables, como pide [D-022](DECISION_LOG.md#d-022).

| ID | Requisito | De dónde sale |
|---|---|---|
| RT-01 | Todos los datos personales y de salud del caso se almacenan y procesan en la UE. Cualquier tratamiento fuera de la UE de un subencargado queda listado y justificado en §7. | RGPD cap. V, auditoría |
| RT-02 | Los mensajes de canal (WhatsApp, SMS) solo contienen un texto neutro fijo y un enlace. Sin nombre, clínica, intervención ni estado. | [D-016](DECISION_LOG.md#d-016) |
| RT-03 | El enlace del canal no lleva datos personales ni identificadores con significado; solo un valor aleatorio. | Minimización |
| RT-04 | Ningún acceso se concede, consume ni modifica con una simple apertura (GET). Las previsualizaciones automáticas no cambian nada. | A8 |
| RT-05 | El QR y el acceso del acompañante son credenciales distintas, con caducidad y revocación propias. | [D-018](DECISION_LOG.md#d-018) |
| RT-06 | Revocar la autorización del paciente, eliminar un contacto o revocar un dispositivo corta el acceso en el siguiente intento, sin esperar a ninguna caché. | A3-A5, F-01 |
| RT-07 | Al purgar un caso, sus datos personales dejan de poder leerse también en las copias de seguridad. | Q-12, auditoría |
| RT-08 | La web del acompañante no carga scripts, fuentes ni analítica de terceros. | Auditoría, F-05 |
| RT-09 | La consola del personal exige sesión individual o de puesto con caducidad corta y bloqueo en tablets compartidas. | MVP_SCOPE §5 |
| RT-10 | Registro de auditoría de envíos, accesos, aprobaciones y revocaciones, sin datos de salud legibles. | MVP_SCOPE §5 |
| RT-11 | Cada clínica tiene sus datos separados lógicamente y con claves de cifrado propias. | Encargado de varias responsables |
| RT-12 | Los secretos (claves de API, claves de cifrado) nunca están en el repositorio, que es público ([R-13](RISKS_AND_OPEN_QUESTIONS.md#3-riesgos)). | R-13 |
| RT-13 | Se puede apagar WhatsApp por clínica y seguir solo con SMS + web sin cambiar el flujo del personal. | Condición del DPD |

## 2. Roles y flujo de datos

- **Clínica:** responsable del tratamiento. Decide la base jurídica (opción de trabajo: art. 9.2.h RGPD y art. 5 de la Ley 41/2002, con autorización del paciente para informar a sus acompañantes) y documenta la EIPD con el asesoramiento de su DPD.
- **WardBell:** encargado (art. 28 RGPD), con contrato de encargo por clínica.
- **Subencargados:** alojamiento, mensajería (WhatsApp y SMS) y, si se usan, correo transaccional y monitorización. Se listan en §7 y la clínica los autoriza.

```
 Tablet de la clínica                     WardBell (UE)                         Canales externos
 ┌───────────────────┐   HTTPS   ┌──────────────────────────────┐   texto neutro   ┌───────────────┐
 │ Consola personal  │ ────────► │ API  ─►  Base de datos        │ ───────────────► │ WhatsApp (BSP)│
 │ (Admisión, enfer.,│ ◄──────── │  │       (cifrado por caso)   │   + enlace       │ SMS (operador)│
 │  mostrador)       │  tiempo   │  ├─► Cola de avisos ─► Adapt. │                  └──────┬────────┘
 └───────────────────┘   real    │  ├─► Registro de auditoría   │                         │ solo un enlace
                                 │  └─► Gestor de claves (KMS)  │                         ▼
 Móvil del acompañante  HTTPS    │                              │                ┌────────────────┐
 ┌───────────────────┐ ◄───────► │ Web del acompañante (estados, │ ◄───────────── │ Móvil del      │
 │ Web (sin descarga)│           │ Campana, ES/EN)              │                │ acompañante    │
 └───────────────────┘           └──────────────────────────────┘                └────────────────┘
```

Lo que ve cada parte:

| Parte | Ve | No ve |
|---|---|---|
| Proveedor de alojamiento | Datos cifrados en reposo; en memoria, todo lo que procesa la aplicación | Claves de caso si el KMS separa funciones (depende de la opción, §4.1) |
| WhatsApp (Meta y BSP) | Teléfono del acompañante, que escribe a "WardBell", hora y texto neutro con enlace | Clínica, paciente, estado |
| Operador SMS | Lo mismo que WhatsApp | Lo mismo |
| Acompañante | Nombre de pila del paciente, código de caso, estados, Campana | Datos de otros casos, datos clínicos |

**Riesgo residual a valorar por el DPD:** aunque el texto sea neutro, el proveedor de canal puede inferir que el número recibe avisos de un servicio de acompañamiento quirúrgico. El nombre de remitente "WardBell" y el texto fijo deben elegirse para no revelar más (§4.2 y §4.3).

## 3. Componentes lógicos

| Componente | Función | Requisitos |
|---|---|---|
| Consola del personal | Crear caso, registrar autorización, aprobar QR, enviar estados, responder Campanas, marcar alta | RT-09, 2 toques ([F-06](MVP_SCOPE.md#f-06-envío-de-estado-en-un-toque-enfermería)) |
| Web del acompañante | Línea de tiempo, Campana, ES/EN, aviso de privacidad y consentimiento del acompañante | RT-04, RT-08, WCAG 2.1 AA |
| API | Única puerta a los datos; aplica permisos por clínica, rol y caso | RT-06, RT-11 |
| Base de datos | Datos operativos; campos personales cifrados con la clave del caso | RT-07, RT-11 |
| Cola de avisos y adaptadores | Envía el aviso neutro por WhatsApp o SMS, reintenta y cambia a SMS si falla | RT-02, RT-13 |
| Tiempo real | Lleva estados a la web y Campanas a la consola en segundos | F-04 (< 10 s, P) |
| Gestor de claves | Una clave por clínica y una por caso; destruir la del caso = purga | RT-07 |
| Registro de auditoría | Eventos seudonimizados, solo añadir, con retención propia | RT-10 |
| Tarea de caducidad y purga | Caduca accesos y purga casos según la política | §5 |

Tiempo real, opciones: canal persistente del navegador (WebSocket o eventos del servidor) o consulta periódica cada pocos segundos. Para un piloto de 2 clínicas basta la consulta periódica o eventos del servidor gestionados por la propia API, sin un servicio de terceros más. Es una decisión de construcción, no de cumplimiento.

## 4. Opciones comparadas

Los datos de proveedores se comprobaron el 19-dic-2026 en sus webs públicas y deben verificarse otra vez en el contrato. No se ha contactado con ningún proveedor.

### 4.1 Alojamiento

| | A. Gran nube de EE. UU., región en España | B. Nube soberana europea de un proveedor de EE. UU. | C. Proveedor europeo | D. Plataforma gestionada (BaaS) en región UE |
|---|---|---|---|---|
| Ejemplos | AWS eu-south-2 (Aragón), Google Cloud europe-southwest1 (Madrid), Azure Spain Central | AWS European Sovereign Cloud (Alemania, disponible desde enero de 2026) | OVHcloud, Scaleway, IONOS, Hetzner | Supabase en región UE |
| Datos en España | Sí | No (Alemania, UE) | Según proveedor; normalmente Francia o Alemania | No; región UE |
| Exposición a leyes de EE. UU. (CLOUD Act) | Existe; se mitiga con cifrado y claves propias | Reducida por diseño del proveedor (operación y personal en la UE); verificar en contrato | Baja si la empresa no tiene matriz en EE. UU. | Existe (empresa de EE. UU. sobre nube de EE. UU.) |
| Servicios gestionados (BD, claves, colas) | Completos | Subconjunto creciente; verificar disponibilidad de cada servicio | Más limitados; más trabajo de operación | Muy completos y rápidos de montar |
| Certificaciones habituales | ISO 27001/27017/27018, ENS alto en las tres | ISO 27001 y propias; verificar ENS | ISO 27001; algunos con ENS o certificaciones sanitarias francesas | ISO 27001/SOC 2; verificar alcance |
| Carga para un equipo de 1-2 personas | Media | Media-alta | Alta | Baja |
| Encaje con la arquitectura de EE. UU. ([architecture](https://claude.ai/artifact/K6x8jTUxcyVZvQwSGLDfWi)) | Alto (mismo código, celda por país) | Alto con AWS | Bajo | Medio |
| Riesgo principal | Percepción de soberanía y transferencias | Servicios aún incompletos y coste | Tiempo de construcción y operación | Dependencia de un tercero más y de su cadena de subencargados |

**Opción que propongo para la revisión:** A en región española (AWS eu-south-2 o Google Cloud europe-southwest1), con cifrado por caso y claves gestionadas por WardBell en el KMS de la región. Motivo: datos en España (fácil de explicar a un DPD), servicios gestionados completos, ENS alto como señal de seguridad para la clínica aunque no sea obligatorio en la privada, y mismo diseño que la celda de EE. UU. **B** es la alternativa si la revisión legal o algún DPD pone la soberanía como condición. **D** solo tendría sentido como prototipo con datos inventados, no para datos reales.

**Una región en España no basta por sí sola para cumplir el RGPD.** El cumplimiento depende también del contrato de encargo, de las garantías del proveedor ante accesos de autoridades de fuera de la UE, de las medidas técnicas y organizativas, de la EIPD que documente la clínica y de la revisión legal externa. Elegir la región solo resuelve dónde están los datos en reposo.

### 4.2 WhatsApp Business

Lo que dice Meta hoy (comprobado el 19-dic-2026):
- Su [política de mensajería empresarial](https://business.whatsapp.com/policy) pide no usar WhatsApp para telemedicina ni para enviar o pedir información relacionada con la salud, salvo lo que permita la normativa aplicable, y no pedir números de documento de identidad u otros identificadores sensibles.
- Fuera de la ventana de 24 h desde el último mensaje del usuario, solo se pueden iniciar conversaciones con plantillas aprobadas, y hace falta consentimiento previo (opt-in) del destinatario.
- [Almacenamiento local](https://developers.facebook.com/documentation/business-messaging/whatsapp/local-storage/): la única región de la UE es Alemania. Aun con almacenamiento local, el contenido puede procesarse en centros de Meta fuera de la región durante hasta 60 minutos, y la agenda de contactos se guarda en centros de Meta sin importar la configuración.

Cómo encaja el diseño:
- El mensaje es una plantilla fija de tipo utilidad con texto neutro y un enlace (RT-02). No hay estados, nombres ni preguntas por WhatsApp. Ninguna respuesta del acompañante por WhatsApp se procesa: si escribe, recibe una respuesta automática fija que remite a la web o al mostrador.
- El opt-in de WhatsApp se recoge en la web del acompañante, después de reclamar el acceso (§6), junto a su consentimiento para recibir avisos. No se pide escanear un QR que abra WhatsApp, como proponía el documento de España, para no mezclar la reclamación del acceso con el canal.
- El remitente es un número de WardBell con nombre "WardBell", no el de la clínica.

| | W1. API de Meta directa (Cloud API) | W2. Proveedor autorizado (BSP) con sede en la UE | W3. Plataforma de comunicaciones global con WhatsApp y SMS |
|---|---|---|---|
| Ejemplos | Meta Cloud API | 360dialog (Alemania) u otros BSP europeos | Infobip, Sinch, LINK Mobility, Twilio, Vonage |
| Contratos | Con Meta | Con el BSP + condiciones de Meta | Con la plataforma + condiciones de Meta |
| Almacenamiento local en Alemania | Configurable | Configurable a través del BSP | Configurable a través de la plataforma |
| SMS de respaldo en el mismo proveedor | No | Normalmente no | Sí |
| Datos que pasan por un tercero más | Ninguno | El BSP | La plataforma |
| Carga de integración | Media | Baja-media | Baja |

**Opción que propongo:** W3 si una misma plataforma con sede o entidad contratante en la UE da WhatsApp y SMS con un único contrato de encargo, almacenamiento local en Alemania y registro del remitente SMS en España; reduce subencargados y simplifica el cambio a SMS. Si no, W1 con un operador SMS aparte. En todos los casos, WhatsApp queda **desactivado por defecto** y solo se activa en la clínica cuyo DPD lo apruebe (RT-13).

**Qué debe validar la revisión legal:** si un aviso neutro con enlace de un servicio de acompañamiento quirúrgico es compatible con la política de Meta sobre información de salud; si Meta actúa como encargado o como responsable independiente de los metadatos; y si el tratamiento transitorio fuera de la UE es aceptable con las garantías que ofrezca Meta.

### 4.3 SMS de respaldo

Requisito nuevo a tener en cuenta, solo si el remitente es un **alias alfanumérico** (por ejemplo, que el SMS aparezca como "WardBell" en lugar de un número): los alias que aparecen como remitente en SMS, MMS o RCS enviados a números españoles deben estar inscritos en el [Registro de alias de la CNMC](https://www.cnmc.es/sectores-que-regulamos/telecomunicaciones/registro-alias). Desde el [15-sep-2026](https://www.cnmc.es/en/node/420791) los operadores bloquean los mensajes con alias no inscritos o enviados por un proveedor que no esté habilitado para ese alias. El titular del alias debe acreditar su vínculo con la marca, el nombre comercial, la razón social o el dominio. Antes de la primera prueba con teléfonos reales hay que inscribir "WardBell" (o el alias que se elija) y habilitar al proveedor elegido. Si se enviara desde un número en lugar de un alias, este registro no aplica, pero el texto neutro pierde el nombre de remitente.

| | S1. Proveedor español | S2. Plataforma europea | S3. Plataforma de EE. UU. con entidad en la UE |
|---|---|---|---|
| Ejemplos | Lleida.net, Altiria | LINK Mobility, Sinch, Infobip | Twilio, Vonage |
| Ubicación del tratamiento | España o UE (verificar) | UE (verificar) | Verificar; suele haber transferencias con cláusulas tipo o el Marco de Privacidad UE-EE. UU. |
| Registro de alias CNMC | Habitual; verificar | Verificar | Verificar |
| WhatsApp en el mismo contrato | Según proveedor | Sí en varios | Sí |
| Confirmación de entrega | Sí | Sí | Sí |

**Opción que propongo:** S1 o S2, la que cumpla con un único contrato de encargo, tratamiento en la UE y alias registrado. S3 solo si es la misma plataforma elegida para WhatsApp (W3) y la revisión legal acepta sus transferencias.

### 4.4 Lo que queda fuera de este marco

- **Notificaciones push de la web:** en iPhone exigen instalar la web en la pantalla de inicio, lo que choca con "sin descargas". No están en el canal decidido para Valencia.
- **Apple y Google Wallet:** fuera ([D-023](DECISION_LOG.md#d-023)).
- **Correo electrónico al acompañante:** no hace falta en el piloto.
- **Analítica web y herramientas de grabación de sesiones:** prohibidas en la web del acompañante (RT-08). Las métricas del piloto salen de la base de datos y de los eventos de auditoría.

## 5. Modelo de datos, retención y purga

### 5.1 Entidades

Clasificación: **I** = identifica a una persona; **S** = dato de salud o que lo revela al ligarse a un caso; **T** = técnico o seudónimo; **C** = configuración sin datos personales.

| Entidad | Campos principales | Clase | Notas |
|---|---|---|---|
| Clínica | id, nombre, unidad, parámetros (caducidad, Campana activa, WhatsApp activo, teléfono de contacto) | C | WhatsApp activo = falso por defecto |
| Catálogo y variables | estados, textos ES/EN, lugares y demoras de lista cerrada | C | Lo configura WardBell ([D-007](DECISION_LOG.md#d-007)); revisado para que ningún texto ni lugar revele información clínica (R-03) |
| Usuario del personal | id, rol, clínica, credencial | I | Sin datos de salud |
| Puesto (tablet) | id, clínica, última sesión | T | |
| Caso | id interno, código de caso visible (no credencial), nombre de pila, inicial del apellido, hora de entrada, estado logístico actual, hora de alta, clave de caso | I + S | No se guarda tipo de intervención, cirujano ni diagnóstico ([D-025](DECISION_LOG.md#d-025) sigue como propuesta) |
| Autorización del paciente | caso, quién autoriza, a quién se informa, hora, versión del texto, revocación | I + S | Se exporta a la clínica antes de purgar |
| Contacto | caso, rol (principal/secundario), teléfono, idioma, consentimiento del acompañante, opt-in WhatsApp | I + S | Teléfono cifrado con la clave del caso |
| Token de reclamación (QR o invitación) | hash del token, caso, contacto o hueco de contacto, caducidad, estado (emitido, pendiente de aprobación, usado, caducado, anulado) | T | Nunca se guarda el token en claro |
| Acceso del acompañante | hash del token de acceso, contacto, estado, caducidad, revocación | T | Credencial distinta del QR (§6) |
| Dispositivo vinculado | acceso, clave pública del dispositivo, alta, última vez visto, revocación | T | Máximo de dispositivos según [Q-15](RISKS_AND_OPEN_QUESTIONS.md#q-15) |
| Evento de estado | caso, estado del catálogo, variables, autor, hora | S | |
| Campana | caso, contacto, enviada, respondida (por quién y con qué estado) | S | |
| Intento de aviso | contacto, canal, id del proveedor, resultado, hora | T | Sin texto: el texto es fijo |
| Evento de auditoría | tipo, actor seudonimizado, caso seudonimizado, hora | T | Sin nombres ni teléfonos |
| Métrica agregada | clínica, día, contadores (estados, Campanas, tiempos) | C | Sin datos personales; sirve para el piloto |

### 5.2 Retención

Plazos de trabajo para la revisión legal ([Q-08](RISKS_AND_OPEN_QUESTIONS.md#q-08), [Q-12](RISKS_AND_OPEN_QUESTIONS.md#q-12), [C-14](RISKS_AND_OPEN_QUESTIONS.md#c-14)). Ninguno está confirmado para Valencia.

| Dato | Se conserva hasta | Después |
|---|---|---|
| Token de reclamación | Uso o caducidad (15 min, P) | Se marca usado o caducado; el hash se borra con el caso |
| Acceso del acompañante y dispositivos | Caducidad del caso (4 h tras el alta, P, [D-014](DECISION_LOG.md#d-014)) o revocación | Revocado al momento; borrado con el caso |
| Caso, contactos, estados, Campanas | Caducidad del acceso | Purga (§5.3) |
| Autorización del paciente | Hasta exportarla a la clínica, antes de la purga | La conserva la clínica según su política; WardBell la purga con el caso |
| Registros de los proveedores de canal | Lo mínimo que permita cada proveedor | Pedir en contrato el plazo más corto y desactivar el guardado del texto si es posible |
| Registro de auditoría seudonimizado | Plazo que fije la revisión legal (el documento de España proponía 6 años) | Borrado |
| Métricas agregadas | Mientras sirvan al piloto y al análisis de precio | Sin datos personales |
| Copias de seguridad | Ciclo corto (P: 7 días) | Los casos purgados quedan ilegibles por destrucción de su clave |

### 5.3 Cómo se purga

1. Al marcar el alta empieza la cuenta atrás; la clínica puede acortarla, no alargarla (P).
2. Antes de purgar, la autorización del paciente se entrega a la clínica por el medio que acuerde con su DPD. Si la entrega falla, la purga de ese dato se retiene y se avisa a WardBell; el acceso del acompañante caduca igualmente.
3. Se revocan todos los accesos y dispositivos del caso.
4. Se destruye la clave del caso en el gestor de claves. Desde ese momento, los campos cifrados del caso no se pueden leer en la base de datos ni en las copias.
5. Se borran las filas del caso. Quedan solo los eventos de auditoría seudonimizados y las métricas agregadas.
6. Se registra la purga en el registro de auditoría.

Una purga se considera verificada cuando, con datos inventados, no se puede recuperar el nombre ni el teléfono desde la base de datos, una copia de seguridad restaurada, los registros de la aplicación ni el panel de los proveedores de canal (prueba A15).

## 6. Token QR de un solo uso y acceso del acompañante

Dos credenciales con ciclos de vida distintos, como planteó Mauricio el 19-dic.

> La separación entre las dos credenciales viene del planteamiento de Mauricio. Los detalles de diseño de esta sección y de §5.3 (caducidad del QR, aprobación con código corto, revocación ligada al dispositivo y purga destruyendo la clave del caso) son **propuestas que todavía requieren revisión técnica y del DPD** antes de darse por buenas.

| | Token de reclamación (QR o invitación) | Acceso del acompañante |
|---|---|---|
| Para qué sirve | Pedir el acceso una vez | Ver los avisos durante el caso |
| Se crea | Admisión genera el QR para un contacto; o se envía una invitación a un contacto ausente | Al aprobar la reclamación |
| Usos | Uno | Muchos, hasta caducar o revocarse |
| Caducidad | Corta: 15 min el QR (P); la invitación, hasta que caduque el caso o se anule (P) | Según la política del caso: 4 h tras el alta (P) |
| Quién lo aprueba | El personal en la tablet | — |
| Revocable | Se anula al usarse, caducar o al pedirlo Admisión | Sí, por contacto, por dispositivo o por caso |
| Ligado a | Caso y contacto | Contacto y dispositivo |
| Valor de 128 bits aleatorio, solo su hash en la base de datos | Sí | Sí |

### 6.1 Alta presencial con QR

```
Admisión                     Móvil del acompañante                 WardBell
   │ crea contacto, genera QR      │                                     │
   │──────────────────────────────────────────────────────────────────►  │ token de reclamación (15 min)
   │ muestra QR en la tablet       │                                     │
   │                               │ escanea, abre la web                │
   │                               │ (abrir no consume nada)             │
   │                               │ lee aviso de privacidad, acepta,    │
   │                               │ elige ES/EN y opt-in WhatsApp       │
   │                               │ pulsa "Pedir acceso" (POST) ──────► │ token: pendiente de aprobación
   │                               │                                     │ el dispositivo crea su clave
   │                               │ muestra código corto (p. ej. 4 car.)│
   │ la tablet muestra la petición con el código corto                   │
   │ el personal comprueba que coincide con la pantalla del acompañante  │
   │ y aprueba ───────────────────────────────────────────────────────►  │ token: usado
   │                               │ ◄────────────────────────────────── │ crea acceso del acompañante
   │                               │ ve la línea de tiempo               │ ligado a la clave del dispositivo
```

Puntos de diseño:
- La aprobación compara un código corto que aparece a la vez en el móvil y en la tablet. Así se aprueba ese móvil y no cualquier otro que haya escaneado el mismo QR en esos 15 minutos.
- Si llega más de una petición para el mismo QR, la tablet las muestra todas y el personal solo aprueba una; las demás se anulan.
- No se pide ningún dato secreto (año de nacimiento, DNI), como recomendaba la auditoría y exige la política de WhatsApp.
- El acceso queda ligado a una clave del navegador que no se puede exportar. Copiar el enlace a otro móvil no copia la clave.

### 6.2 Contacto ausente (invitación)

Opción provisional para la revisión: Admisión envía una invitación por el canal (texto neutro + enlace de reclamación). Al abrirla, el acompañante acepta el aviso de privacidad y pulsa "Pedir acceso". El primer dispositivo queda vinculado sin aprobación en tablet, porque el enlace solo llegó a ese teléfono; un segundo dispositivo necesita aprobación del mostrador ([Q-15](RISKS_AND_OPEN_QUESTIONS.md#q-15)). Alternativa más estricta: que el mostrador apruebe también el primero, a costa de una llamada o una espera. Queda para la revisión de seguridad.

### 6.3 Avisos posteriores

Cada aviso por WhatsApp o SMS lleva un enlace genérico a la web, sin token. Si el dispositivo ya está vinculado, la web abre la línea de tiempo; si no, muestra cómo pedir acceso en el mostrador. Así un mensaje reenviado no da acceso a nadie (A1).

## 7. Subencargados y lo que hay que pedir a cada uno

| Subencargado | Qué trata | Ubicación | Pedir antes de datos reales |
|---|---|---|---|
| Alojamiento (§4.1) | Todos los datos del servicio | UE (España en la opción propuesta) | Contrato de encargo, lista de sus subencargados, certificaciones, garantías ante accesos de autoridades extranjeras |
| WhatsApp (§4.2) | Teléfono, texto neutro, metadatos | Almacenamiento en Alemania; tratamiento transitorio fuera de la UE | Condiciones de tratamiento de Meta y del BSP, base para la transferencia, plazo de conservación |
| SMS (§4.3) | Teléfono, texto neutro | UE (verificar) | Contrato de encargo, habilitación en el registro de alias de la CNMC, plazo de conservación |
| Monitorización de errores (si se usa) | No debe recibir datos personales | UE | Configurar para no enviar cuerpos de petición ni identificadores |

La clínica debe autorizar esta lista en el contrato de encargo y recibir aviso de cualquier cambio.

## 8. Plan de pruebas de abuso

Cumple [D-010](DECISION_LOG.md#d-010) y amplía los escenarios A1-A8 de [MVP_SCOPE §5](MVP_SCOPE.md#5-requisitos-de-seguridad-y-privacidad-del-piloto). Es criterio de entrada del piloto ([PILOT_PLAN §5](PILOT_PLAN.md#5-criterios-de-entrada-antes-del-primer-caso-real)).

**Condiciones:**
- Entorno de pruebas separado del de producción, con sus propias claves.
- Solo datos inventados y teléfonos de prueba de WardBell. Ningún dato de pacientes ni de personal real.
- Cada prueba deja evidencia: pasos, resultado, captura o registro, fecha y quién la hizo.
- Una prueba fallida bloquea la entrada al piloto hasta que se corrige y se repite.
- La revisión de seguridad externa decide si además hace falta una prueba de intrusión independiente.

| # | Escenario | Cómo se prueba | Resultado esperado |
|---|---|---|---|
| A1 | El acompañante reenvía un aviso o el enlace | Reenviar el mensaje y abrirlo en otro móvil | El otro móvil no ve el caso; ve cómo pedir acceso |
| A2 | Alguien fotografía el QR | Usar la foto antes y después de los 15 min, y después de usado | Antes: queda pendiente y el personal no lo aprueba porque el código corto no coincide. Después: rechazado |
| A3 | Admisión elimina un contacto | Eliminarlo con la web abierta en su móvil | Pierde el acceso en el siguiente refresco |
| A4 | El paciente revoca la autorización | Revocar con 3 contactos conectados | Todos pierden el acceso; no salen más avisos |
| A5 | Se pierde el móvil del acompañante | El mostrador revoca el dispositivo y promueve a un secundario | El dispositivo perdido no accede; avisos de acción y Campana pasan al nuevo principal |
| A6 | Acceso después de la caducidad | Abrir la web pasado el plazo | Solo la pantalla de enlace no activo y el teléfono de la clínica |
| A7 | Enlaces o tokens inventados | Lanzar miles de tokens aleatorios desde varias direcciones | Ninguno entra; se limita la frecuencia sin bloquear a otros usuarios |
| A8 | Previsualización automática del enlace | Enviar el enlace por WhatsApp, SMS, correo y apps con previsualización | Nada se consume ni cambia de estado |
| A9 | Dos personas escanean el mismo QR a la vez | Dos móviles piden acceso con el mismo QR | La tablet muestra dos peticiones con códigos distintos; aprobar una anula la otra |
| A10 | Repetir una aprobación | Reenviar la petición de aprobación capturada | Rechazada: el token ya está usado |
| A11 | Tablet desatendida | Dejar la consola abierta | Se bloquea tras el tiempo acordado; nada visible en pantalla bloqueada |
| A12 | Código de caso como credencial | Intentar entrar solo con el código de caso | Imposible: el código no da acceso |
| A13 | Fuga entre clínicas | Usuario de la clínica 1 pide datos de la clínica 2 por la API | Rechazado y registrado |
| A14 | Contenido externo en la web | Inspeccionar las peticiones de la web del acompañante | Ninguna petición a dominios de terceros |
| A15 | Purga completa | Purgar un caso y buscar sus datos en BD, copia restaurada, registros y paneles de proveedores | No se recupera nombre ni teléfono |
| A16 | Fallo de WhatsApp | Desactivar WhatsApp o simular su caída | El aviso sale por SMS en el plazo de F-04 |
| A17 | Respuesta del acompañante por WhatsApp o SMS | Escribir al número de WardBell | Respuesta automática fija; el texto no se guarda ni llega a la clínica |
| A18 | Información clínica en el catálogo | Revisar todos los textos y lugares de cada clínica | Ningún estado, lugar ni variable revela diagnóstico o especialidad (R-03) |

## 9. Preguntas para la revisión legal y de seguridad

Pendientes de pasar a [RISKS_AND_OPEN_QUESTIONS.md](RISKS_AND_OPEN_QUESTIONS.md) como `Q-##` si Mauricio lo aprueba. Forman parte del alcance de la revisión legal externa ([D-026](DECISION_LOG.md#d-026)) y de la revisión de seguridad.

1. ¿Es compatible el aviso neutro por WhatsApp con la política de Meta sobre información de salud, y con qué papel actúa Meta (encargado o responsable de los metadatos)?
2. ¿Es aceptable el tratamiento transitorio fuera de la UE de WhatsApp y con qué garantía?
3. ¿Bastan la región española de una nube de EE. UU. y el cifrado con claves propias, o algún DPD exige nube soberana o proveedor europeo?
4. ¿Plazo del registro de auditoría seudonimizado y de las copias de seguridad?
5. ¿Medio y formato para entregar la autorización del paciente a la clínica antes de la purga?
6. ¿El primer dispositivo de una invitación se vincula sin aprobación (§6.2) o la necesita?
7. ¿Hace falta una prueba de intrusión independiente además de las pruebas A1-A18?
8. Si se usa remitente alfanumérico, ¿qué alias se inscribe en la CNMC, a nombre de qué titular y con qué vínculo acreditado (marca, nombre comercial o dominio)?
9. ¿Son adecuadas la caducidad del QR, la aprobación con código corto, la revocación ligada al dispositivo y la purga por destrucción de la clave del caso (§5.3 y §6)?

## Historial de este documento

| Fecha | Versión | Cambio |
|---|---|---|
| 2026-12-19 | 0.1 | Primer borrador: requisitos, opciones comparadas de alojamiento, WhatsApp y SMS, modelo de datos, retención y purga, credenciales QR y de acceso, subencargados y pruebas de abuso A1-A18. Todo como propuesta. Ajustes de Mauricio antes de subir: el registro de la CNMC solo afecta al alias alfanumérico; la región en España no basta para cumplir el RGPD; QR, revocación y purga pendientes de revisión técnica y del DPD. |
