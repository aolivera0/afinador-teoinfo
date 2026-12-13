# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Dos públicos por igual:

- **Músicos** que abren la app para afinar su instrumento antes de tocar o ensayar, con el celular en la mano o apoyado en el atril, a medio metro del instrumento y a veces con poca luz.
- **El jurado del curso** (profesora y compañeros de «Teoría de la Información y Sistemas de Comunicación», UNAL 2026-2) durante la sustentación: la app se proyecta en clase y se ve desde lejos, mientras alguien toca un instrumento real frente al micrófono.

## Product Purpose

Afinador de instrumentos que corre entero en el navegador: captura el micrófono, estima la frecuencia fundamental en tiempo real y dice qué nota suena y a cuántos cents está de la afinada. Éxito: un músico afina una cuerda sin pensar, y el jurado entiende de un vistazo qué está midiendo la app.

## Positioning

Es el proyecto final «Afinador de instrumentos» (Proyecto 8): el procesamiento (filtro, compuerta por RMS y entropía espectral, estimadores FFT, HPS y YIN) está implementado por el grupo, sigue un contrato escrito (`docs/contratos.md`) y está validado tramo a tramo contra la implementación en Python y contra NSynth y grabaciones propias. La app puede mostrar sus propias tripas en vivo; un afinador comercial no.

## Operating Context

- Afinar: el instrumento suena, la nota y la aguja deben leerse a medio metro en un celular, sin tocar la pantalla más que para elegir modo o instrumento.
- Sustentación: pantalla proyectada, lectura a varios metros; alguien puede abrir los detalles técnicos para explicar el procesamiento.
- Se publica como sitio estático en GitHub Pages; no hay servidor ni cuentas.

## Capabilities and Constraints

- Dos modos: **Cromático** (cualquier nota) e **Instrumento** (cuerdas de `compartido/afinaciones.json`: guitarra con 5 afinaciones, bajo de 4 y 5 cuerdas, ukelele, violín, chelo). Ambos se conservan.
- Escala del medidor de −50 a +50 cents y zona de afinado de ±5 cents (contrato 4.6). Se conservan.
- Lectura = mediana de los últimos 5 tramos activos; se actualiza unas 94 veces por segundo a 48 kHz.
- Estados reales: micrófono apagado, pidiendo permiso, permiso negado o sin micrófono, silencio o ruido (compuerta cerrada), nota detectada, afinado, avisos si el navegador deja activo el procesado de voz.
- Detalles técnicos **secundarios, a un toque**: método (YIN, HPS, FFT), tamaño de tramo N, frecuencia de muestreo, RMS, entropía, estado de la compuerta y la f0 de los tres métodos.
- Referencia La4 = 440 Hz.
- Stack existente: Vite + TypeScript sin framework, en `app/`.

## Brand Commitments

- Todo el texto en español. Nombres de nota en solfeo con sostenidos (Do, Do♯, Re… con octava: «Mi2»). Mensajes de estado como «Afinado», «Bajo: sube la afinación», «Alto: baja la afinación».
- Nombre visible: «Afinador».

## Evidence on Hand

- Resultados de evaluación en `analisis/resultados/` y el notebook `analisis/evaluacion/evaluacion.ipynb` (precisión por método, NSynth y grabaciones propias).
- No hay logo, fotografías ni testimonios; no inventarlos.

## Product Principles

1. La nota y la dirección de corrección se leen antes que cualquier otra cosa, a distancia.
2. La app nunca muestra una lectura que no tiene: en silencio o ruido lo dice, en vez de inventar una nota.
3. Lo técnico es honesto y verificable, pero no estorba al que solo quiere afinar.
4. Funciona igual en un celular en el atril y en un proyector.

## Accessibility & Inclusion

- El estado afinado/bajo/alto no puede depender solo del color: va también en texto y en la posición de la aguja.
- Respetar `prefers-reduced-motion`.
- Contraste legible a distancia y con poca luz.
