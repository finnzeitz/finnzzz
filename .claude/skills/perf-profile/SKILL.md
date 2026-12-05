---
name: perf-profile
description: "Sucht Ursachen für Ruckeln im Three.js-Spiel (Draw Calls, Texturen, Modelle, Schatten, Pixel-Renderer)."
argument-hint: "[Szene oder Gerät, z. B. 'Handy im Ring']"
user-invocable: true
allowed-tools: Read, Glob, Grep, Bash(npm run build), Bash(ls *), Bash(du *)
---

# Performance-Check

Antworte auf Deutsch. Nur analysieren, nichts ändern ohne Ja.

1. Prüfe per Code-Lesen: `src/core/PixelRenderer.js` (Renderauflösung), `src/scene/Crowd.js` und `Batch.js`
   (Instancing?), Schatten und Lichter in `src/scene/*`, Zahl der Materialien in `src/fighters/glbModel.js`,
   Partikel in `src/fx/Particles.js`, Cloth-Simulation in `src/fighters/art/Cloth.js` und `glbCape.js`.
2. Prüfe Dateigrößen in `src/assets/` (GLB-Modelle) und ob Texturen unnötig groß sind.
3. Optional `npm run build` und Größe von `dist/` melden.
4. Liste die 3 größten vermuteten Bremsen, sortiert nach Wirkung/Aufwand. Kennzeichne Vermutungen als Vermutung:
   echte Messwerte gibt es nur im Browser (Chrome-DevTools → Performance, oder renderer.info).
