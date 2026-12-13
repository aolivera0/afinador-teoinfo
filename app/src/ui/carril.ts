// Carril de cents: la línea de lectura aterriza en su posición con un resorte amortiguado
// (un solo rebote visible). Con prefers-reduced-motion salta directo, sin animación.

export class LineaConResorte {
  private readonly el: HTMLElement;
  private readonly limite: number;
  private x = 0;
  private v = 0;
  private meta = 0;
  private ultimo = 0;
  private animando = false;
  private readonly quieto = window.matchMedia("(prefers-reduced-motion: reduce)");

  constructor(el: HTMLElement, limite: number) {
    this.el = el;
    this.limite = limite;
    this.poner(0);
  }

  /** Lleva la línea a `cents` (recortado un poco más allá del límite de la escala). */
  ir(cents: number): void {
    const tope = this.limite * 1.04;
    this.meta = Math.max(-tope, Math.min(tope, cents));
    if (this.quieto.matches) {
      this.x = this.meta;
      this.v = 0;
      this.poner(this.x);
      return;
    }
    if (!this.animando) {
      this.animando = true;
      this.ultimo = performance.now();
      requestAnimationFrame((t) => this.paso(t));
    }
  }

  private paso(t: number): void {
    const dt = Math.min(0.033, (t - this.ultimo) / 1000);
    this.ultimo = t;
    // Resorte subamortiguado: k = 220 s⁻², ζ ≈ 0,5.
    const k = 220;
    const c = 2 * 0.5 * Math.sqrt(k);
    const a = k * (this.meta - this.x) - c * this.v;
    this.v += a * dt;
    this.x += this.v * dt;
    if (Math.abs(this.meta - this.x) < 0.02 && Math.abs(this.v) < 0.05) {
      this.x = this.meta;
      this.v = 0;
      this.animando = false;
    }
    this.poner(this.x);
    if (this.animando) requestAnimationFrame((s) => this.paso(s));
  }

  private poner(c: number): void {
    this.el.style.setProperty("--pos", `${50 + (50 * c) / this.limite}%`);
  }
}
