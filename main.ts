// Emberfall Vale — Arka's Dusk Siege: hand-in entrypoint.
//
// Copies game/ and screenshots/ from this repository into the hand-in
// directory and writes dossier.json there with buildDossier from the
// vendored kit helper. Every path is resolved from this file's own
// location, never from the working directory: the grader runs with an
// unrelated working directory, so a bare relative path would fail.
// The hand-in directory is only created, never wiped.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here);
const gameDir = join(repoRoot, 'game');
const shotsDir = join(repoRoot, 'screenshots');

const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
mkdirSync(outDir, { recursive: true });

cpSync(gameDir, join(outDir, 'game'), { recursive: true });
cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`dossier written: ${dossier.length} bytes -> ${join(outDir, 'dossier.json')}`);
