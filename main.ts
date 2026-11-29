// Fowl Protocol: Kitchen Zero — the hand-in program.
//
// The game is the plain static site in game/ (index.html and its ES modules, no library and
// no network call). This program copies game/ and screenshots/ into the output directory and
// writes dossier.json there with buildDossier from the vendored make.fun library, which is the
// summary the judge reads: the screenshots, the source outline and the file totals.
//
// Locally, MAKEFUN_OUTPUT_DIR stands in for the grader's /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// To play it while building: node serve.ts, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repo = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own limits for this competition: the dossier text, the screenshots and the game tree.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(repo, 'game'), join(out, 'game'), { recursive: true });

mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(repo, 'screenshots'))) {
  cpSync(join(repo, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`handed in Fowl Protocol: Kitchen Zero to ${out}`);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  // buildDossier stops at the first file that breaks a rule; say which one and why.
  console.error(`hand-in refused: ${error.message}`);
  process.exitCode = 1;
}
