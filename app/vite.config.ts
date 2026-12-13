import { defineConfig } from "vite";

export default defineConfig({
  // Rutas relativas: la misma compilación sirve en GitHub Pages (/afinador-teoinfo/) y en local.
  base: "./",
  server: {
    // compartido/ está fuera de app/: se permite leerlo en desarrollo.
    fs: { allow: [".."] },
  },
});
