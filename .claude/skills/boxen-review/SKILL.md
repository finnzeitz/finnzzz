---
name: boxen-review
description: "Prüft geänderten Code im Boxspiel auf Fehler, typische Three.js-Fallen und Lesbarkeit. Nutzen vor dem Zusammenführen."
argument-hint: "[Datei oder leer = aktuelle Änderungen]"
user-invocable: true
allowed-tools: Read, Glob, Grep, Bash(git diff *), Bash(git status *), Bash(git log *)
---

# Code-Prüfung (Boxen)

Antworte auf Deutsch, ohne Fachwortflut. Nur lesen.

1. Nimm `git diff` (oder die genannte Datei). Lies `.claude/docs/coding-standards-boxen.md`.
2. Prüfe: Fehler und Randfälle; Three.js: `dispose()` bei Geometrien/Materialien/Texturen, neue Objekte
   pro Frame im Update-Loop (Garbage), Zeitschritt `dt` statt fester Frames, Pixel-Look nicht kaputt machen;
   Gelenknamen der Figuren (root, pivot, body, chest, head, armL/R, elbowL/R, legs, legL/R, kneeL/R, ankleL/R)
   nicht umbenennen; Werte gehören in Config-Dateien, nicht in den Code verstreut.
3. Ausgabe: Liste "Muss ändern / Sollte ändern / Nur Hinweis", je mit Datei:Zeile und einem Satz Begründung.
4. Wenn alles gut ist, sag das klar. Ändere nichts ohne Ja.
