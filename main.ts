// main.ts — Senja GP entry builder (Node 22, stdlib only).
// Copies the static game/ and screenshots/ into the output directory and
// writes dossier.json with the kit's buildDossier helper. Fully
// deterministic: fixed file order, no clock, no randomness anywhere.

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");

function sortedCopy(fromDir: string, toDir: string): void {
  mkdirSync(toDir, { recursive: true });
  cpSync(fromDir, toDir, { recursive: true });
}

function main(): void {
  const gameDir = join(here, "game");
  const shotsDir = join(here, "screenshots");
  if (!existsSync(join(gameDir, "index.html"))) {
    throw new Error("game/index.html is missing next to main.ts");
  }
  if (!existsSync(shotsDir)) {
    throw new Error("screenshots/ is missing next to main.ts");
  }
  // Start from a clean output directory so stale files can never leak in.
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  sortedCopy(gameDir, join(outDir, "game"));
  sortedCopy(shotsDir, join(outDir, "screenshots"));
  // The dossier is built from the copied tree, so it always describes
  // exactly what ships. buildDossier returns the dossier bytes.
  const dossierBytes = buildDossier(outDir, { text_max_bytes: 160 * 1024 });
  writeFileSync(join(outDir, "dossier.json"), dossierBytes);
  const dossierText = readFileSync(join(outDir, "dossier.json"), "utf8");
  console.log(`Senja GP packaged: dossier ${dossierText.length} bytes -> ${outDir}`);
}

main();
