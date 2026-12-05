---
name: balance-check
description: "Prüft die Kampfwerte auf Ungleichgewicht (zu starker Boxer, kaputter Schlag, Ausdauer). Nutzen bei 'Ist X zu stark?'."
argument-hint: "[Charakter-ID, z. B. koenig, oder leer für alle]"
user-invocable: true
allowed-tools: Read, Glob, Grep
---

# Balance-Check

Antworte auf Deutsch. Nur lesen, nichts ändern.

1. Lies `src/fighters/attacks.js` (Schaden, Ausdauer, Zeiten, DODGE, SPECIALS), `src/fighters/characters.js`
   (stats, traits, special, build) und `src/fighters/ratings.js`.
2. Rechne je Charakter und Schlag nach: Schaden pro Sekunde (damage × power / (windup+active+recovery) × speed),
   Schläge bis K.o. (maxHealth, defense), wie lange die Ausdauer für Jabs/Haken reicht.
3. Zeig eine kleine Tabelle und markiere Ausreißer (mehr als etwa 25 % vom Durchschnitt).
4. Nenne bis zu 3 konkrete Änderungsvorschläge mit Datei, Wert alt → neu und Folge fürs Spielgefühl.
5. Wenn Zahlen fehlen, schreib "nicht prüfbar" statt zu raten. Ändere nichts ohne Ja.
