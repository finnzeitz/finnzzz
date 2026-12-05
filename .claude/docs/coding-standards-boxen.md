# Code-Regeln für Boxen (kurz)

- JavaScript-Module (ES2020), Three.js 0.187, Vite. Kein neues Framework ohne Absprache.
- Spielwerte (Schaden, Zeiten, Farben, Größen) stehen in `src/config/*`, `src/fighters/attacks.js` und
  `src/fighters/characters.js`, nicht im Logik-Code.
- Bewegung und Timer immer mit `dt` (Sekunden) rechnen.
- Im Update-Loop keine neuen Objekte anlegen (kein `new Vector3` pro Frame), wiederverwenden.
- Alles, was man nicht mehr braucht, mit `dispose()` freigeben.
- Figuren werden über benannte Gruppen animiert (Gelenknamen siehe CLAUDE.md), nicht umbenennen.
- Große Binärdateien (GLB, PNG) nur in `src/assets/` bzw. `art/`; vorher Größe prüfen.
