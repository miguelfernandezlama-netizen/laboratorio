# Experimento Lólico y Oceánico

Un juguete de arte generativo: dibuja una vista aérea de **Cuevas del Pino**, una finca rural en la Sierra Morena, línea a línea y árbol a árbol. Se pueden cambiar colores y ajustes, subir una foto propia para convertirla en paisaje y guardar el resultado.

Un experimento personal, hecho para unas pequeñas artistas de entre 5 y 12 años.

**En línea:** https://miguelfernandezlama-netizen.github.io/laboratorio/

## Cómo jugar

1. Abre la página y mira cómo crece el paisaje.
2. Pulsa **Nueva** para otra composición, o **Final** para saltar al resultado.
3. Abre **Ajustes** para cambiar la paleta, la velocidad, las líneas, los árboles y las capas.
4. Sube una foto (o arrástrala al lienzo) para componer un paisaje a partir de ella.
5. Pulsa **Guardar** para descargar la imagen en PNG.

Al terminar cada composición aparece un mensaje con algo de guasa.

## Qué hace

| Función | Detalle |
|---------|---------|
| Dibujo generativo | Homenaje a *Substrate* (2003) de Jared Tarbell: las grietas crecen como lindes y los pintores de arena colorean la tierra. |
| Paisaje a pantalla completa | La finca queda en el centro y el campo de alrededor se genera para llenar cualquier pantalla. |
| Tu propia foto | Se analiza en el navegador y se redibuja con el mismo proceso, ampliada hasta llenar la pantalla. |
| Repetible | Misma semilla y mismos ajustes, mismo dibujo. Los ajustes viajan en la dirección, así que un enlace recupera la imagen. |
| Sonido ambiente | Viento y pájaros de la Sierra Morena, sintetizados en directo. Se para al salir de la página. |
| Escritorio y mobile | En pantallas pequeñas los ajustes se abren como una hoja desde abajo. |

**Privacidad:** todo funciona en el navegador. Las fotos nunca se suben a ningún sitio.

## Tecnología

- HTML, CSS y JavaScript (módulos ES). Sin frameworks, sin compilación y sin dependencias.
- Canvas 2D para el dibujo y Web Audio API para el sonido.
- Tipografías Fredoka y Poppins (Google Fonts).
- Publicado en GitHub Pages.

## Probarlo en local

Los módulos ES necesitan un servidor web; abrir el archivo directamente no funciona:

```bash
python3 -m http.server
# y abre http://localhost:8000
```

## Archivos

| Archivo | Función |
|---------|---------|
| `index.html` | La aplicación: interfaz, ajustes y mensajes finales. |
| `cuevas-del-pino.js` | Motor de dibujo: `createCuevasDelPino(canvas, options)`. |
| `analizar-imagen.js` | Convierte una foto en una escena que el motor puede dibujar. |
| `ambiente-sonoro.js` | Sonido ambiente sintetizado. |
| `CuevasDelPino.jsx` | Envoltorio opcional del motor para React/Next.js. |

## Créditos

- Proceso inspirado en [*Substrate*](http://www.complexification.net/gallery/machines/substrate/) de Jared Tarbell.
- Logotipo y finca: Cuevas del Pino, turismo rural y emocional.
- Hecho por [Miguel Lama](https://miguellama.framer.website/).
