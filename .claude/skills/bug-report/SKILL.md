---
name: bug-report
description: "Schreibt aus einer Fehlerbeschreibung einen sauberen Bericht und sucht die wahrscheinliche Ursache im Code."
argument-hint: "[kurze Beschreibung des Fehlers]"
user-invocable: true
allowed-tools: Read, Glob, Grep, Write, AskUserQuestion
---

# Bug-Report

Antworte auf Deutsch.

1. Frag nach, was fehlt (höchstens 3 Fragen): Was passiert, was sollte passieren, wann (Charakter, Runde,
   Handy oder PC), Fehlermeldung in der Konsole (F12 im Browser)?
2. Suche mit Grep/Read die wahrscheinlichste Stelle im Code (`src/fighters/Fighter.js`, `src/game/Match.js`, ...).
   Sage klar, was Vermutung und was geprüft ist.
3. Schreib den Bericht: Titel, Schritte zum Nachstellen, Erwartet, Tatsächlich, Verdacht (Datei:Zeile), Schwere.
4. Frage "Soll ich ihn nach docs/bugs/BUG-<datum>-<name>.md schreiben?" und schreibe nur nach Ja.
5. Biete an, den Fehler zu beheben, aber tu es nicht ungefragt.
