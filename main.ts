// Emberfall Vale — entrypoint.
//
// Copies the game tree and the screenshots that sit beside this file into
// the output directory, then builds the dossier from that output directory.
//
// Every path is resolved from this file's own location, never from the
// process working directory: the grader runs `node main.ts` from `/`
// with the repo at `/bot`, so a relative path would point at nothing.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  GAME_PATH_MAX_BYTES,
} from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));

const outDir = process.env.MAKEFUN_OUTPUT_DIR
  ? process.env.MAKEFUN_OUTPUT_DIR
  : join(here, 'output');

mkdirSync(outDir, { recursive: true });

for (const name of ['game', 'screenshots']) {
  cpSync(join(here, name), join(outDir, name), { recursive: true });
}

const dossier = buildDossier(outDir, {
  text_max_bytes: DOSSIER_MAX_BYTES,
  screenshots: { max: DOSSIER_MAX_IMAGES, max_bytes: 262144 },
  game_max_files: 1000,
  game_max_bytes: DOSSIER_MAX_BYTES,
  game_path_max_bytes: GAME_PATH_MAX_BYTES,
});

writeFileSync(join(outDir, 'dossier.json'), dossier);
