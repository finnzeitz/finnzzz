---
name: playtest-report
description: "Hilft, nach einer Testrunde Eindrücke (zu schwer, unklar, langweilig) zu sammeln und in Aufgaben zu verwandeln."
argument-hint: "[wer hat getestet / welche Version]"
user-invocable: true
allowed-tools: Read, Glob, Grep, Write, AskUserQuestion
---

# Playtest-Bericht

Antworte auf Deutsch.

1. Frag locker: Was hat Spaß gemacht? Wo wurde jemand frustriert oder verwirrt? Was wurde nie benutzt
   (z. B. Ausweichen, Block, Special)? Wie lange war eine Runde? Gewonnen/verloren?
2. Ordne die Antworten in: Spielgefühl, Balance, Steuerung (Handy/PC), Optik, Fehler.
3. Mach daraus höchstens 5 Aufgaben, jede mit Datei-Hinweis und Aufwand klein/mittel/groß.
   Bei Balance-Fragen verweise auf /balance-check.
4. Frage "Soll ich es nach docs/playtests/<datum>.md schreiben?" und schreibe nur nach Ja.
