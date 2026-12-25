# ADR 0011 · Prueba de posesión de la clave del dispositivo (acompañante)

- Fecha: 2026-12-24 · Estado: **Provisional** ([D-022](../DECISION_LOG.md#d-022)); implementado en el prototipo con datos inventados. Responde al riesgo anotado en el [ADR 0003](0003-reclamacion-y-dispositivos.md) y en el [ADR 0009](0009-web-del-acompanante.md): hasta ahora la cookie de sesión del acompañante era un secreto portador.
- Alcance: **solo el acompañante**. Las cookies del personal y del puesto siguen siendo portadoras (ADR 0004, 0006, 0008); su protección va con el doble factor y la recuperación de contraseña.

## Qué cambia

- La clave del dispositivo (ECDSA P-256, no extraíble, generada en el móvil al vincularse) firma **cada petición** de `/api/companion/*`. El servidor la comprueba contra la clave pública guardada al vincular.
- Cabecera `x-wb-proof: v1.<segundos>.<nonce>.<firma>`. El texto firmado incluye método, ruta con consulta, hora y nonce. La cookie es `HttpOnly`: la página no la ve, por eso no forma parte del texto; la firma se valida con la clave del dispositivo al que pertenece esa cookie.
- Hora dentro de ±120 s y nonce de un solo uso por dispositivo (tabla `device_proof_nonce`, se purga a los 4 min): una petición capturada no se puede repetir.
- Un 401 devuelve `x-wb-time`; el móvil corrige su reloj y reintenta **una vez**, para que un teléfono con la hora mal puesta no quede fuera.
- Cookie robada sin la clave, firma de otra clave, firma movida a otra petición u otro dispositivo, firma repetida o caducada: **401**, igual que cualquier otro fallo (sin pistas).

## Límites (no resuelto)

- Si alguien tiene el móvil desbloqueado puede usar la sesión: la clave no extraíble impide copiarla, no usarla desde el propio dispositivo. Un bloqueo del móvil o una verificación del usuario es otra decisión.
- La clave no extraíble depende de que el navegador lo cumpla; no hay atestación del dispositivo.
- Escribir un nonce en cada lectura carga la base de datos; con más volumen habrá que pasarlo a memoria compartida.
- Las alertas CodeQL #10 y #11 **siguen abiertas** hasta que Mauricio decida; esta medida no cambia que la cookie se emita en esas rutas.
- **Navegadores:** probado de punta a punta en Chromium real (vinculación, línea de tiempo y Campana firmadas; la misma cookie sin firma da 401). **Safari/WebKit sin probar** y sigue bloqueando dar el mecanismo por validado para el piloto; falta también Chrome en Android e iOS reales.
- **La firma no cubre el cuerpo.** Hoy las rutas del acompañante no reciben cuerpo. Quien añada una ruta con cuerpo debe firmar también una huella canónica del contenido antes de aceptarla.
- **Retención de nonces:** se purgan al llegar otra petición válida, no con un temporizador; sin tráfico las filas pueden quedarse más de 4 min. No reabre el replay (la hora se comprueba antes), pero hace falta una limpieza periódica antes de operar de verdad.
