// Coral Bay Kart Rush — make.fun hand-in entrypoint.
// Copies the finished game and its staged screenshots into the output
// directory, then builds dossier.json through the vendored helper.

import { chmodSync, cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Caps for this competition's dossier, in bytes unless noted otherwise.
const caps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
};

function refreshCopy(name: string): void {
  const destination = join(outputDir, name);
  rmSync(destination, { recursive: true, force: true });
  cpSync(join(repoRoot, name), destination, { recursive: true });
}

async function main(): Promise<void> {
  // The scorer may hand us a path that does not exist yet.
  mkdirSync(outputDir, { recursive: true });
  refreshCopy("game");
  refreshCopy("screenshots");

  let dossier: Uint8Array;
  try {
    dossier = await buildDossier(outputDir, caps);
  } catch (error) {
    if (error instanceof DossierError) {
      console.error(`dossier build failed: ${error.message}`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }

  const dossierPath = join(outputDir, "dossier.json");
  writeFileSync(dossierPath, dossier);
  // Keep the dossier world-readable regardless of the process umask,
  // so a non-privileged scorer account can always read it back.
  chmodSync(dossierPath, 0o644);
}

await main();
