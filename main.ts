// Emberfall Vale — submission entrypoint.
//
// The server runs this file directly with `node main.ts` and points it at an
// output directory through the MAKEFUN_OUTPUT_DIR environment variable. All
// this file does is gather the submission into that directory: it copies in
// the playable game and the four screenshots, then asks the vendored dossier
// builder to describe the game and writes that description out as
// dossier.json. Nothing already in the output directory is ever removed.

import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  GAME_PATH_MAX_BYTES,
} from "./vendor/makefun-game.ts";

// Where the finished submission goes. The server always sets this.
const outputDir = process.env.MAKEFUN_OUTPUT_DIR as string;

// Make sure the destination exists, creating any missing parents too.
mkdirSync(outputDir, { recursive: true });

// Bring in the whole game tree and the whole screenshots tree, as-is.
cpSync("game", join(outputDir, "game"), { recursive: true });
cpSync("screenshots", join(outputDir, "screenshots"), { recursive: true });

// Build the dossier from the assembled output and save it beside the game.
// The builder takes the output directory plus the size caps it must respect:
// the dossier-wide byte cap for the text and the game tree, the image cap
// (at most eight screenshots, each at most 256 KiB), and the path cap.
const dossier = buildDossier(outputDir, {
  text_max_bytes: DOSSIER_MAX_BYTES,
  screenshots: { max: DOSSIER_MAX_IMAGES, max_bytes: 262144 },
  game_max_files: 1000,
  game_max_bytes: DOSSIER_MAX_BYTES,
  game_path_max_bytes: GAME_PATH_MAX_BYTES,
});
writeFileSync(join(outputDir, "dossier.json"), dossier);
