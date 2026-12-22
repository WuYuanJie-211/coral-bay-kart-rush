// Coral Bay Kart Rush hand-in entrypoint (Node 22+ standard library only).
// Copies game/ and screenshots/ into MAKEFUN_OUTPUT_DIR (or /output in the grader)
// and generates canonical dossier.json via vendor/makefun-game.ts.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const GATE_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryAssets(srcRoot: string, dstRoot: string): void {
  mkdirSync(dstRoot, { recursive: true });

  const dstGame = join(dstRoot, 'game');
  if (existsSync(dstGame)) rmSync(dstGame, { recursive: true, force: true });
  cpSync(join(srcRoot, 'game'), dstGame, { recursive: true });

  const dstShots = join(dstRoot, 'screenshots');
  if (existsSync(dstShots)) rmSync(dstShots, { recursive: true, force: true });
  mkdirSync(dstShots, { recursive: true });
  const srcShots = join(srcRoot, 'screenshots');
  if (existsSync(srcShots)) {
    cpSync(srcShots, dstShots, { recursive: true });
  }
}

function runHandIn(): void {
  copyEntryAssets(repoRoot, outputDir);
  try {
    const dossierBytes = buildDossier(outputDir, GATE_CAPS);
    writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: buildDossier rejected output (${err.limit ?? 'rule'}): ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

runHandIn();
