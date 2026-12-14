// Emberfall Tactics hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ from beside this file into the output
// directory (/output in the grader, $MAKEFUN_OUTPUT_DIR elsewhere) and
// writes dossier.json there with the vendored make.fun library.
// It never writes into the repository itself, and any failure is reported
// with a non-zero exit code instead of an uncaught crash.
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Refuse early, with a readable reason, if the entry is incomplete. */
function validateEntry(): string | null {
  if (!existsSync(join(here, 'game', 'index.html'))) return 'game/index.html is missing';
  if (!existsSync(join(here, 'vendor', 'makefun-game.ts'))) return 'vendor/makefun-game.ts is missing';
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(shotsDir)) return 'screenshots/ is missing';
  const shots = readdirSync(shotsDir).filter((n) => /\.(png|jpe?g)$/i.test(n));
  if (shots.length < 3 || shots.length > 4) return 'screenshots/ must hold 3 or 4 images, found ' + shots.length;
  return null;
}

try {
  const problem = validateEntry();
  if (problem) throw new Error(problem);
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  const dossier = buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log('dossier.json written to ' + out);
} catch (err) {
  console.error('main.ts: hand-in failed: ' + (err instanceof Error ? err.message : String(err)));
  process.exitCode = 1;
}
