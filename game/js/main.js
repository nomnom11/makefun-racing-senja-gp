// main.js — bootstrap Senja GP: kanvas 1280x720, instance Game, loop.
// Satu-satunya modul yang di-load index.html; sisanya di-import relatif.

import { Game } from "./game.js";

const canvas = document.getElementById("game");
const game = new Game(canvas);
game.run();
