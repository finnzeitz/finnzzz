# Lord of the Ringe – 3D-Retro-Boxspiel (Three.js + Vite)

## Starten
```bash
npm install
npm run host      # = vite --host  (im WLAN erreichbar)
```
Am Handy (gleiches WLAN) die angezeigte **Network**-Adresse öffnen, z. B. `http://192.168.178.42:5173`.

## Steuerung am PC
W/A/S/D oder Pfeiltasten frei bewegen · J Jab · K Haken · L/Shift Block (halten) · Leertaste Ausweichen (+ Richtung: Seitschritt / Rückschritt / neutral = Ducken) · I Spezial · Esc Pause

Am Handy: Joystick links (hoch = auf den Gegner zu), Aktionsknöpfe rechts.

## Struktur
```
src/
  main.js               Einstieg
  game/Game.js          Render-Loop, Hitstop, Pause, Match-Verwaltung
  game/Match.js         Runden, Timer, K.o., Punktwertung, Treffer-Feedback
  game/Finisher.js      Finisher-Sequenzen (Kinokamera, Zeitlupe) je Charakter
  fighters/characters.js  ← Charaktere (Farben, Statur, Werte, Spezialschlag, Spruch)
  fighters/attacks.js   Schlag-Timing, Schaden, Reichweite
  fighters/art/specs.js   ← Vermessung der Figuren im Artwork (Silhouetten, Gelenke, Umhang)
  fighters/art/ArtModel.js  3D-Modell aus dem Artwork (Textur aus Vorder-/Seiten-/Rückansicht)
  fighters/art/Cloth.js   Stoffsimulation (Umhang des Königs)
  fighters/art/sheet.js   lädt art/charakter-sheet.png, Gesichtsausdrücke, Porträts
  fighters/BoxerModel.js  Block-Modell für Figuren ohne Artwork (Platzhalter)
  fighters/charTextures.js  Gesichter (mit Ausdrücken) und Kleidungs-Texturen
  fighters/ratings.js   Werte-Balken für die Charakterauswahl
  fighters/Fighter.js   Zustandsmaschine, Bewegung, federnde Animation, Bein-IK mit Schritten
  ai/AIController.js    KI mit 3 Stufen
  input/PlayerInput.js  Touch-Buttons + Tastatur
  core/PixelRenderer.js Low-Res-Rendering (Pixel-Look)
  core/CameraRig.js     Kamera hinter dem Spieler + Wackeln
  scene/Arena.js        Halle + Ring + Publikum + Licht
  scene/Ring.js, Warehouse.js, Crowd.js, textures.js
  fx/Particles.js       Pixel-Partikel
  audio/Sfx.js          Synth-Soundeffekte (Web Audio)
  ui/Hud.js, ui/Menus.js
```
