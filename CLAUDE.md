# Boxen – „Lord of the Ringe“

3D-Retro-Boxspiel im Browser. **Three.js 0.187 + Vite**, reines JavaScript, läuft am PC und am Handy.
Der Nutzer ist Anfänger und spricht Deutsch: Antworte auf Deutsch, erkläre Schritte konkret und kurz,
und frage vor größeren Änderungen nach.

## Starten und Bauen
- `npm install` (einmal), dann `npm run dev` (Spiel unter http://localhost:5173) oder `npm run host` fürs Handy im WLAN
- `npm run build` prüft, ob alles baut (Ergebnis in `dist/`, wird nicht eingecheckt)

## Aufbau (Details in README.md)
- `src/game/` Spielschleife, Runden (Match), Finisher
- `src/fighters/` Charaktere (`characters.js`), Schläge (`attacks.js`), Zustandsmaschine (`Fighter.js`), GLB-Modelle (`glbModel.js`)
- `src/scene/` Halle, Ring, Publikum · `src/ui/` Menüs und HUD · `src/audio/` Synth-Sounds · `src/config/` Einstellungen
- `src/assets/` Figuren als GLB · `art/` Konzept-Bögen

## Figuren-Gelenke (nicht umbenennen)
root → pivot → body → chest → head, armL/R → elbowL/R; legs → legL/R → kneeL/R → ankleL/R.
Vorwärts = +z, linke Hand = +x, Einheit Meter. Animation läuft prozedural über diese Gruppen.

## Arbeitsweise (aus Claude Code Game Studios, schlank)
Immer: **Frage → Optionen → Entscheidung → Entwurf → Freigabe.** Nichts schreiben oder committen, ohne dass
der Nutzer zugestimmt hat. Nichts direkt auf `main` pushen, nur über Pull Requests.
Code-Regeln: `.claude/docs/coding-standards-boxen.md`.

## Befehle (Slash-Befehle)
`/brainstorm` Ideen · `/balance-check` Kampfwerte prüfen · `/bug-report` Fehler beschreiben und eingrenzen ·
`/perf-profile` Ruckeln suchen · `/playtest-report` Testrunde auswerten · `/boxen-review` Code prüfen.
Helfer (Agenten, Claude nutzt sie bei Bedarf): game-designer, gameplay-programmer, technical-artist,
qa-tester, performance-analyst, ui-programmer, sound-designer.

## Herkunft
Agenten und Arbeitsweise stammen aus „Claude Code Game Studios“ von Donchitos (MIT-Lizenz,
siehe `.claude/LICENSE-ClaudeCodeGameStudios.txt`). Bewusst nicht übernommen: Hooks, Studio-Modus,
Engine-Spezialisten für Godot/Unity/Unreal und die vielen Planungsdokumente.
