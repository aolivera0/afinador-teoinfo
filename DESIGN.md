---
name: Afinador
description: Afinador web como espectrógrafo; el sonido son líneas de emisión sobre un continuo carbón, leídas contra un carril calibrado.
colors:
  carbon: "#1b1c1e"
  carbon-2: "#212225"
  ceniza: "#26272a"
  filo: "#3b3c40"
  hueso: "#e8e2d3"
  hueso-2: "#a9a497"
  sodio: "#ffd200"
  verde: "#3cff5a"
  naranja: "#ff7a00"
  cian: "#00b7ff"
typography:
  display:
    fontFamily: "Sofia Sans Condensed, Roboto Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(7.5rem, 38vw, 11rem)"
    fontWeight: 400
    lineHeight: 0.86
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Sofia Sans Condensed, Roboto Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(1.5rem, 6.5vw, 2.25rem)"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "0em"
  title:
    fontFamily: "Sofia Sans Condensed, Roboto Condensed, Arial Narrow, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 500
    lineHeight: 1.45
    letterSpacing: "0.1em"
  body:
    fontFamily: "Sofia Sans Condensed, Roboto Condensed, Arial Narrow, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
    fontFeature: "tnum"
  label:
    fontFamily: "Sofia Sans Condensed, Roboto Condensed, Arial Narrow, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0.2em"
rounded:
  none: "0"
spacing:
  xs: "0.25rem"
  sm: "0.5rem"
  md: "0.75rem"
  base: "1rem"
  lg: "1.5rem"
  xl: "2.5rem"
components:
  boton-microfono:
    backgroundColor: "{colors.hueso}"
    textColor: "{colors.carbon}"
    rounded: "{rounded.none}"
    height: "3.25rem"
    width: "100%"
  boton-microfono-activo:
    backgroundColor: "{colors.carbon}"
    textColor: "{colors.hueso}"
  modo-opcion:
    backgroundColor: "transparent"
    textColor: "{colors.hueso-2}"
    rounded: "{rounded.none}"
    padding: "0.7rem 0.5rem"
  modo-opcion-elegida:
    backgroundColor: "{colors.hueso}"
    textColor: "{colors.carbon}"
  selector:
    backgroundColor: "{colors.carbon-2}"
    textColor: "{colors.hueso}"
    rounded: "{rounded.none}"
    padding: "0.55rem 2rem 0.55rem 0.7rem"
    height: "2.75rem"
  placa:
    backgroundColor: "{colors.ceniza}"
    textColor: "{colors.hueso}"
    rounded: "{rounded.none}"
    padding: "0.25rem 1rem 0"
  modulo:
    backgroundColor: "transparent"
    textColor: "{colors.hueso}"
    rounded: "{rounded.none}"
    padding: "0.7rem 0.8rem 0.8rem"
---

# Design System: Afinador

## Overview

**Creative North Star: "La placa del espectrógrafo"**

El afinador es un espectrógrafo de laboratorio, no un dial. El sonido aparece como líneas de emisión finas sobre un continuo carbón en bandas, y la lectura se registra contra un carril calibrado con tics, cero doble y zona de tolerancia. Todo lo que no es luz es hueso sobre carbón: leyendas, filos de un píxel, rótulos con tracking amplio. El color existe solo como longitud de onda, y cada color tiene un significado físico fijo.

La pantalla se lee igual en un celular sobre el atril que en un proyector: una nota gigante en la placa, una línea que aterriza con un rebote sobre el carril de cents, y un estado que dice en palabras hacia dónde girar la clavija. Lo técnico (compuerta, tramo N, tres estimadores) vive plegado debajo, en módulos de cuadrícula con la misma gramática.

Rechaza el dial con aguja verde sobre fondo negro de los afinadores comerciales, los degradados de neón, las tarjetas redondeadas con sombra y cualquier color decorativo que no corresponda a una línea espectral.

**Key Characteristics:**
- Continuo carbón con bandas verticales procedimentales, en el fondo y en el canvas del espectro.
- Una sola grotesca condensada, ordenada por tracking y peso, no por familias.
- Color solo como líneas finas de siete longitudes de onda (405–656 nm).
- El estado se codifica por forma de línea: sólida viva, discontinua sin señal, doble afinado.
- Filos de 1px, cero radios; el único círculo son los terminales del riel.

## Colors

Un neutro cálido de hueso sobre carbón casi neutro, y un espectro de líneas de emisión que nunca rellena superficies.

### Primary
- **Sodio** (#ffd200): la fundamental f₀, siempre como línea doble (D1/D2 del sodio, 589 nm). También marca el estimador elegido en la tabla de métodos, el fondo de selección de texto y los avisos del navegador.

### Secondary
- **Verde afinado** (#3cff5a, 546 nm): afinado (±5 cents). Línea de lectura doble, cuerda afinada con dos marcas, borde de la placa al 55 %, contorno de la zona de tolerancia al 70 %.
- **Naranja bajo** (#ff7a00, 615 nm): la nota está baja, lado rojo del espectro. Línea, filo y texto del estado; también los avisos de error.
- **Cian alto** (#00b7ff, 486 nm): la nota está alta, lado violeta.

### Tertiary
- **Armónicos 2f₀…7f₀** (solo en canvas): 656 nm #ff2a2a, 615 nm #ff7a00, 546 nm #3cff5a, 486 nm #00b7ff, 436 nm #4d5cff, 405 nm #9a4dff. A mayor armónico, menor longitud de onda. Línea de 1,5px con opacidad según su nivel.

### Neutral
- **Carbón** (#1b1c1e): fondo de página, de la barra fija del micrófono, del eje del espectro y texto sobre botones hueso.
- **Carbón 2** (#212225): fondo de los selectores.
- **Ceniza** (#26272a): fondo de la placa de la nota, la única superficie elevada tonalmente.
- **Filo** (#3b3c40): todos los bordes y divisiones de 1px.
- **Hueso** (#e8e2d3): texto principal, botón primario, modo elegido, tics mayores, cero del carril, línea superior de las cuerdas.
- **Hueso 2** (#a9a497): rótulos, texto secundario, tics menores, octava, línea discontinua sin señal.

### Named Rules
**The Longitud de Onda Rule.** Un color de acento solo aparece como línea fina, borde o texto de estado, y cada uno significa una sola cosa física: sodio = f₀, naranja = bajo, cian = alto, verde = afinado. Ningún color de acento rellena una superficie.

**The Forma de Línea Rule.** El estado nunca depende solo del color: sólida y con halo = lectura viva; discontinua en hueso 2 = sin señal; doble = afinado (y la f₀ siempre es doble). Esto se repite en el carril, en las cuerdas, en la leyenda, en la compuerta de los detalles y en el reposo del espectro.

## Typography

**Display / Body / Label Font:** Sofia Sans Condensed (variable, 100–900, autoalojada en `app/src/assets/fuentes/`), con Roboto Condensed y Arial Narrow de respaldo. Una sola familia: la jerarquía sale del tamaño, el peso (400/500/600) y sobre todo del tracking. Cifras tabulares en todo el cuerpo (`font-variant-numeric: tabular-nums`).

### Hierarchy
- **Display** (400, clamp(7.5rem, 38vw, 11rem) en celular y clamp(9rem, 14vw, 15rem) desde 60rem, interlínea 0.86, tracking −0.03em): solo el nombre de la nota en la placa. La octava va en hueso 2 a ~⅓ del tamaño (clamp(2.75rem, 13vw, 4rem); 3.5–5.5rem en pantalla ancha) con tracking 0. El sostenido es un SVG propio de trazo recto, no el glifo ♯.
- **Headline / Valor** (400, clamp(1.5rem, 6.5vw, 2.25rem); clamp(2rem, 3vw, 3rem) en pantalla ancha, interlínea 1.15): cifras de frecuencia, objetivo y cents.
- **Title / Estado** (500, 1.0625rem; 1.375rem en pantalla ancha, tracking 0.1em, mayúsculas): la frase de estado. Las etiquetas de control suben el tracking: marca 0.32em, botón del micrófono 0.22em (600), resumen de detalles 0.24em, modo 0.18em.
- **Body** (400, 1.0625rem/1.45): texto corrido y leyenda (0.9375rem).
- **Label / Rótulo** (400, 0.75rem, tracking 0.2em, mayúsculas, hueso 2): rótulos de cifras, de selectores y de módulos. Las etiquetas de tics van a 0.8125rem; las del eje y las líneas del espectro, a 11px en celular y 15px desde 60rem (proyector), sin mayúsculas.

### Named Rules
**The Tracking Ranks Rule.** Más importancia de control = más tracking, no otra familia: rótulo 0.2em, botón 0.22em, marca 0.32em; las lecturas (nota, cifras) van sin tracking o negativo. Los símbolos científicos (f₀) salen de las mayúsculas con `.minus`.

## Layout

Celular primero, una columna con 1rem de margen lateral: marca, modo, selectores, banda de espectro a sangre (6.5rem de alto), placa, cuerdas, carril, cifras en dos columnas con filo central, detalles plegados y la barra del micrófono fija abajo (`position: sticky`, con `safe-area-inset-bottom`).

Desde 60rem la página se vuelve un instrumento de dos columnas: un riel izquierdo fijo de minmax(16rem, 20rem) con marca, modo, selectores, leyenda y el micrófono al pie, separado por un filo con dos terminales circulares de 9px; a la derecha la lectura con 1.5rem/2.5rem de margen, el espectro enmarcado a clamp(8rem, 24vh, 15rem) y la nota hasta 15rem. Las cuerdas van junto al carril, no en el riel.

Ritmo de espacio en rem: 0.25, 0.5, 0.625, 0.75, 0.875, 1, 1.5, 2.5. Los grupos se separan con filos de 1px, no con aire extra ni con cajas.

## Elevation & Depth

Plano. No hay sombras estructurales: la profundidad es tonal (carbón → carbón 2 → ceniza) y por filos. La única luz es la de emisión.

**Shadow Vocabulary**
- **Halo de emisión** (`box-shadow: 0 0 0.7rem var(--tono)`): solo la línea de lectura viva del carril; se apaga cuando la línea pasa a discontinua.
- **Halo de f₀** (canvas, `shadowBlur` 10px en sodio): solo la fundamental en el espectro.

**The Solo Brilla la Luz Rule.** Un halo solo pertenece a una línea de emisión; ningún botón, panel ni texto proyecta sombra.

## Shapes

Cero radios en todo (`border-radius: 0` incluso en los selectores). Bordes de 1px en filo; hueso para lo calibrado (línea superior del carril y de las cuerdas, cero doble de 5px con dos filos, terminales del riel). Las líneas de emisión miden 1.5–2px; la doble se separa 4–5px. Lo discontinuo usa guiones de 3–5px con 2–4px de hueco. Flechas y chevrons son SVG o bordes de 1–1.8px de trazo recto. El único círculo del sistema son los dos terminales del riel en pantalla ancha.

## Components

### Riel (pantalla ancha)
Columna de controles fija y calibrada. Filo derecho de 1px con terminales circulares de 9px (borde hueso, relleno carbón) arriba y abajo; leyenda visible solo aquí, con títulos de rótulo precedidos por un trazo hueso de 0.6rem.

### Modo
Interruptor segmentado de dos opciones dentro de un borde filo, separadas por un filo vertical. Opción: hueso 2 sobre transparente, 500, 0.9375rem, tracking 0.18em; hover sube a hueso; la elegida (`aria-checked="true"`) se invierte a carbón sobre hueso.

### Selectores
Etiqueta de rótulo encima del `select`. Fondo carbón 2, borde filo, cero radio, 2.75rem de alto mínimo, chevron SVG de 1.2px en hueso a la derecha. Hover: borde hueso 2.

### Botón de micrófono
El único botón relleno. Hueso con texto carbón, 600, mayúsculas 0.22em, 3.25rem de alto, ancho completo, ícono de micrófono en trazo de 1.6. Activo se invierte a carbón con borde hueso. Deshabilitado: opacidad 0.6 y cursor de progreso.

### Banda de espectro (componente firma)
Canvas con eje logarítmico 25 Hz – 2 kHz. Continuo gris por columna (subida rápida 0.6, caída lenta 0.12) sobre bandas procedimentales fijas; f₀ como línea doble sodio con halo y etiqueta «f₀ … Hz»; armónicos 2f₀…7f₀ en sus longitudes de onda, etiquetados hasta 4f₀. Eje de 20px en carbón con filo hueso, marcas 30 … 2 kHz y un triángulo hueso en la frecuencia objetivo. En reposo: armónicos discontinuos de La2 (110 Hz) que respiran. Pie con rótulo en hueso 2.

### Placa
Superficie ceniza con borde filo: nota gigante a la izquierda, cents y objetivo a la derecha, estado a todo el ancho abajo. Sin señal la nota pasa a hueso 2; en reposo muestra La4 fantasma al 16 % de opacidad (oculto a lectores, con «Sin nota» para ellos). Afinado: borde verde al 55 %.

### Cuerdas
Lista horizontal colgada de un filo hueso, una columna por cuerda: número, nombre (500, 1.1875rem) y Hz. Cada cuerda es una marca vertical de 1px; la actual crece a 0.75rem y 2px en hueso; la afinada se desdobla en dos marcas verdes.

### Carril de cents
Escala de ±50 cents con tics de tres alturas (0.4, 0.7, 1.05rem; los mayores en hueso con etiqueta), zona de ±5 cents contorneada en verde, cero doble en hueso y la línea de lectura de 2px y 3.2rem en el color del tono. Estados: viva sólida con halo; afinada doble; sin señal discontinua, más corta y al 45 %.

### Cifras y estado
Dos celdas rótulo + valor separadas por un filo vertical. El estado lleva un filo superior en su tono, texto en el mismo tono, flecha SVG (arriba = bajo, girada = alto) y un encendido de fondo al cambiar.

### Detalles con módulos
`details` con resumen en mayúsculas 0.24em y chevron de bordes 1px que gira. Dentro: ajustes (método, tramo N) y una cuadrícula de módulos con filos compartidos (auto-fill minmax(9.5rem, 1fr)). Cada módulo: título de rótulo, dato a 1.5rem, nota en hueso 2. Medidores de 2px con marca de umbral de 1px; la compuerta repite la forma de línea (discontinua cerrada, sólida abierta); la tabla de estimadores marca el elegido con un cuadro sodio de 0.4rem.

### Movimiento
Gramática compartida por todos los componentes (los tokens viven en `.impeccable/design.json`).

- **Resorte de un rebote:** la línea de lectura se mueve con un resorte subamortiguado (k = 220 s⁻², ζ ≈ 0,5), un solo rebote visible, por `requestAnimationFrame` sobre `--pos`.
- **Reposo que respira:** sin micrófono, los armónicos de referencia del espectro oscilan en alto y opacidad con un periodo de ~12 s.
- **Encendido de estado:** al cambiar de tono, el fondo del estado parte del 26 % del tono y se apaga en 1.4s.
- **Transiciones:** 0.2–0.3s con `cubic-bezier(0.16, 1, 0.3, 1)` (`--ease`) en color, borde, alto de marcas y opacidad.
- **Reduced motion:** sin transiciones ni animaciones; el resorte salta directo y el reposo queda quieto.

## Do's and Don'ts

### Do:
- **Do** usar color de acento solo como línea, borde o texto de estado: sodio para f₀, naranja para bajo, cian para alto, verde para afinado.
- **Do** codificar el estado también por forma: sólida viva, discontinua sin señal, doble afinado.
- **Do** dibujar la f₀ siempre como línea doble en sodio (#ffd200).
- **Do** separar grupos con filos de 1px (#3b3c40) y mantener cero radios.
- **Do** jerarquizar con tracking y peso de Sofia Sans Condensed: rótulos a 0.75rem y 0.2em en hueso 2.
- **Do** respetar `prefers-reduced-motion`: el resorte salta y el espectro en reposo queda quieto.

### Don't:
- **Don't** dibujar un dial con aguja verde sobre fondo negro.
- **Don't** rellenar superficies con colores de acento ni usar degradados de color fuera del continuo gris.
- **Don't** usar radios, tarjetas con sombra ni sombras estructurales; el halo es solo de las líneas de emisión.
- **Don't** introducir una segunda familia tipográfica para la interfaz (el monoespaciado solo vale para rutas de archivo en `code`).
- **Don't** asignar a una longitud de onda un significado distinto del suyo ni usar el verde para algo que no sea «afinado».
