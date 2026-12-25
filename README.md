# Analizador de batida

Sube un vídeo de un remate, un saque en salto o un bloqueo y la app te dice qué falla en la batida y cómo corregirlo. Para voleibol y vóley playa.

**Úsala aquí: https://jesusi4z.github.io/analizador-batida/**

Se puede instalar en el móvil desde el navegador y funciona sin conexión después del primer análisis. El vídeo se analiza en tu dispositivo y no se sube a ningún sitio.

## Cómo grabar

- Cámara quieta y de lado, a la altura de la cadera.
- Cuerpo entero, desde dos pasos antes de la batida hasta la caída.
- 60 fotogramas por segundo o más, o cámara lenta.

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `index.html` | Pantalla, lectura del vídeo y resultados |
| `analisis.js` | Medidas, límites de cada fallo, correcciones y ejercicios |
| `figura.js` | Salto simulado para la portada, el ejemplo y las pruebas |
| `exportar.js` | Vídeo MP4 con el resultado para compartir |
| `historial.js` | «Mis saltos»: récord, evolución, fallos repetidos y tarjeta. Se guarda en el navegador |
| `sw.js` | Uso sin conexión |
| `pruebas/sim.mjs` | Comprueba el análisis con saltos de medidas conocidas: `node pruebas/sim.mjs` |
| `detector/` | MediaPipe Pose (Google) |

Para probarla en local hace falta un servidor, por ejemplo `python3 -m http.server`.

## Limitaciones

Los ángulos pueden variar unos 5 a 10 grados. Los límites marcados como «estudio» parten de medidas publicadas en jugadores de voleibol; los marcados como «orientativo» son criterios de entrenamiento. No sustituye a un entrenador ni a un fisioterapeuta.

## Software de terceros

- [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) 1.3.0 y su modelo Pose Landmarker, de Google, con licencia Apache 2.0 (`detector/LICENSE`).
- [mp4-muxer](https://www.npmjs.com/package/mp4-muxer) 5.2.2, con licencia MIT (`librerias/mp4-muxer.LICENSE`).
- Fuentes Barlow y Barlow Condensed, con licencia SIL Open Font (`fuentes/LICENSE.txt`).
