# App web (frente A)

Afinador que corre en el navegador: captura el micrófono, aplica la cadena de `docs/contratos.md` (pasa altas, tramos, compuerta y estimador) y muestra la nota, los cents y, en el modo por instrumento, la cuerda detectada.

- **TypeScript + Vite**, sin framework de interfaz.
- **Parámetros y afinaciones:** se leen de `compartido/parametros.json` y `compartido/afinaciones.json`. No hay ningún valor de la cadena escrito a mano.
- **Captura:** `getUserMedia` con cancelación de eco, supresión de ruido y control de ganancia desactivados. Si el navegador no lo respeta, la app lo avisa.

## Uso

Requiere Node ≥ 22.18, que ejecuta TypeScript directamente. Desde `app/`:

```bash
npm install
npm run dev        # servidor de desarrollo en http://localhost:5173
npm test           # pruebas (Vitest)
npm run build      # compila en app/dist/
```

El micrófono solo funciona en `localhost` o con HTTPS. En el celular, lo más simple es la versión publicada en GitHub Pages.

## Estructura

| Archivo | Contenido | Contrato |
|---|---|---|
| `src/dsp/parametros.ts` | Lectura de `compartido/` y tipos | 2, 3 |
| `src/dsp/preprocesar.ts` | Pasa altas Butterworth de orden 2 (biquad, mismos coeficientes que `scipy.signal.butter`), tramos y tiempos | 4.1, 4.2 |
| `src/dsp/fft.ts` | FFT radix-2 en doble precisión | — |
| `src/dsp/estimadores.ts` | Compuerta (RMS y entropía), `fft`, `hps`, `yin` | 4.3, 4.4 |
| `src/dsp/nota.ts` | `aNota`, `detectarCuerda` con histéresis, suavizado por mediana | 4.5, 4.6 |
| `src/audio/analizador.ts` | Cadena en vivo: filtra la señal continua y analiza un tramo por cada bloque de `salto` muestras | 4.1, 4.2 |
| `src/audio/microfono.ts`, `public/captura-worklet.js` | Captura con `AudioWorklet` | — |
| `src/main.ts`, `index.html`, `src/estilos.css` | Interfaz | 4.6 |
| `src/ui/espectro.ts` | Banda de espectro del tramo: continuo gris y líneas de emisión de f0 y sus armónicos | — |
| `src/ui/carril.ts` | Línea de lectura del carril de cents, con resorte amortiguado | — |
| `scripts/procesar_wav.ts`, `scripts/wav.ts` | Procesa un conjunto de WAV con el mismo código y escribe el CSV por tramo | 5.5 |

**Función de diferencia de YIN.** Se calcula con FFT, no con la suma directa: $d(\tau) = E_0 + E(\tau) - 2r(\tau)$, con las energías por sumas acumuladas y la correlación cruzada $r(\tau)$ por FFT. Es la misma suma del contrato, en $O(N\log N)$ en vez de $O(N\,\tau_\text{max})$, y es lo que permite correr YIN en vivo a 94 tramos por segundo. Hay una prueba que la compara con la suma directa.

**Cadena en vivo y archivo completo.** El AudioWorklet manda bloques de `salto` muestras. Por cada bloque, la app analiza el tramo de N muestras que termina en la última muestra. Así obtiene los mismos tramos que el script de Node sobre el archivo completo, y `test/en_vivo.test.ts` lo comprueba.

## Interfaz

El diseño trata el afinador como un espectrógrafo: el sonido se ve como líneas de emisión sobre un continuo gris, y la lectura se registra contra un carril calibrado. El sistema visual está en [`DESIGN.md`](../DESIGN.md) y el producto en [`PRODUCT.md`](../PRODUCT.md).

- **Espectro:** el |X(f)| del último tramo, de 25 Hz a 2 kHz en escala logarítmica. La fundamental es la línea doble amarilla (sodio, 589 nm) y los armónicos 2f0 … 7f0 van del rojo al violeta, como la luz: a mayor frecuencia, menor longitud de onda. Sin micrófono, el espectro muestra en discontinuo los armónicos de La2 como referencia.
- **Placa:** la nota en grande, los cents y, en modo instrumento, la cuerda y la nota que se oye. Debajo, el estado en texto con flecha: «Bajo: sube la afinación» (naranja, 615 nm), «Alto: baja la afinación» (cian, 486 nm) o «Afinado» (verde, 546 nm).
- **Carril de cents:** de −50 a +50, con la zona de ±5 cents. La línea de lectura llega a su sitio con un resorte de un solo rebote, y se duplica al afinar. Con `prefers-reduced-motion` no hay animaciones.
- **Cromático:** la nota más cercana y los cents respecto a ella.
- **Instrumento:** el instrumento y la afinación salen de `afinaciones.json`. La cuerda se detecta con histéresis, y los cents se miden respecto a la nota de la cuerda. Las cuerdas que ya llegaron a ±5 cents quedan marcadas con una línea doble verde.
- **Detalles técnicos:** se puede elegir el método (YIN por defecto) y N (2048, 4096 u 8192). Muestran la frecuencia de muestreo, el RMS y la entropía H frente a sus umbrales, el estado de la compuerta, la f0 de los tres métodos a la vez, y la f0 del último tramo junto a la lectura suavizada por la mediana. Sirven para la sustentación.
- **Proyector:** en pantallas anchas, a la izquierda hay un riel con los controles y una leyenda que explica el espectro y los colores.

## Validación cruzada con Python (contrato 6)

Desde la raíz del repositorio:

```bash
node app/scripts/procesar_wav.ts --conjunto grabaciones \
    --indice datos/indice_grabaciones.csv --audio datos/grabaciones --N 2048 4096 8192
analisis/.venv/bin/python analisis/evaluacion/validacion_cruzada.py grabaciones
```

El script de Node escribe `analisis/resultados/tramos/ts_<conjunto>.csv`. `validacion_cruzada.py` lo compara tramo a tramo con `python_<conjunto>.csv`.

## Publicación

`.github/workflows/app-pages.yml` corre las pruebas y compila en cada PR que toca `app/` o `compartido/`. En cada push a `main`, además, publica `app/dist/` en GitHub Pages. Para eso hay que elegir una vez, en el repositorio, *Settings → Pages → Source: GitHub Actions*.
