---
version: 1
slug: "app-index-html"
primary_target: "app/index.html"
related_targets: []
---

# Afinador — pantalla principal

Scope: app/index.html (única pantalla). Mode: Operate. Audience: músicos afinando en celular (atril, poca luz) y jurado del curso viendo el proyector. Job: leer nota, dirección y cents de un vistazo; abrir lo técnico a un toque. Constraints: PRODUCT.md (español, solfeo, dos modos, ±50 cents, ±5 afinado). Scene: celular en un cuarto de ensayo con poca luz y aula con luces bajas para proyectar → fondo oscuro.

## Direction contract

THESIS: El afinador es un espectrógrafo: el sonido aparece como líneas de emisión sobre un continuo carbón y la lectura se registra contra un carril calibrado. Rechaza el dial con aguja verde sobre fondo negro de todos los afinadores.

OWN-WORLD: Continuo carbón en bandas procedimentales; leyendas en hueso (#e8e2d3); color solo como líneas finas de siete longitudes de onda (405, 436, 486, 546, 589, 615, 656 nm), la fundamental doble en amarillo sodio. Una sola grotesca condensada (Sofia Sans Condensed) ordenada por tracking y peso. Bordes de un píxel, sin radios. Estado por forma de línea: sólida viva, discontinua sin señal, doble afinado.

STORY: El músico ve la nota enorme y hacia dónde girar la clavija; el jurado ve el espectro real del tramo con sus armónicos y, al abrir detalles, la compuerta, N y los tres estimadores.

FIRST VIEWPORT: Celular: cabecera y modo arriba; banda de espectro de 104px a todo el ancho (se bajó de 140px para que nota, estado, cents y carril quepan sobre el botón fijo en modo instrumento: principio 1 de PRODUCT.md); placa con la nota gigante; carril de ±50 cents con la línea que aterriza con un rebote; cifras y estado; botón del micrófono abajo. Proyector: riel izquierdo calibrado (terminales circulares) con controles y leyenda; a la derecha espectro, placa con nota, cents y estado, cuerdas como marcas sobre el carril de cents y cifras. Las cuerdas van junto al carril y no en el riel para que la cuerda detectada y su desviación se lean de un solo vistazo. Movimiento firma: la línea de lectura aterriza con un resorte de un solo rebote.

FORM: emission-line rail (operate-c-emission-line-rail), challenger ganador de la ronda 2 en registro bolder; seed:8281a1838ce4590b

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
