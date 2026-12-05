import './style.css';
import { Game } from './game/Game.js';
import { loadArt } from './fighters/art/sheet.js';
import { loadGlbModels } from './fighters/glbModel.js';

// Einstiegspunkt: erst das Charakter-Artwork laden (Texturen + Porträts), dann starten
Promise.all([loadArt(), loadGlbModels()])
  .catch((e) => console.warn('Artwork konnte nicht geladen werden – nutze Ersatzmodelle', e))
  .finally(() => { window.game = new Game(); });
