---
name: brainstorm
description: "Ideen für das Boxspiel sammeln: neue Charaktere, Specials, Modi, Arenen. Nutzen bei 'Ich brauche eine Idee für ...'."
argument-hint: "[Thema, z. B. neuer Boxer, Arena, Spielmodus]"
user-invocable: true
allowed-tools: Read, Glob, Grep, Write, AskUserQuestion
---

# Brainstorm

Antworte auf Deutsch, einfach und ohne Fachwörter. Der Nutzer ist Anfänger.

1. Lies `CLAUDE.md` und bei Charakter-Ideen `src/fighters/characters.js` und `src/fighters/attacks.js`,
   damit die Ideen zum bestehenden Spiel passen (Werte, Spezialschläge, Finisher).
2. Stelle höchstens 3 Fragen (AskUserQuestion), z. B. Stimmung, Schwierigkeit, wie viel Aufwand.
3. Gib 3 bis 5 Ideen. Je Idee: ein Satz Beschreibung, was im Code dafür geändert werden müsste
   (Dateinamen), und Aufwand klein / mittel / groß.
4. Empfiehl eine Idee und sag warum.
5. Frage: "Soll ich das nach docs/ideen/<name>.md schreiben?" und schreibe nur nach Ja.
Baue nichts, ohne dass der Nutzer eine Idee gewählt hat.
