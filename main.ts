// main.ts — hand-in for When the Mountain Calls (Node 22, stdlib only).
//
// The game is the static files under game/ (index.html plus ES modules in
// game/src/, no libraries, no network). This program copies game/ and
// screenshots/ beside it to /output and writes /output/dossier.json with
// make.fun's vendored game library, unchanged, under the scorer's caps.
//
// What the dossier describes: an original ASCII roguelike where one @
// crosses a seeded pass of nine connected regions on keyboard turns. Each
// seed sets one quest (recover a relic, break a curse, or drive out a
// beast), a true clue stone points the way, and gear found in the pass
// answers named dangers (lantern vs cave dark, crampons vs lake ice, rope
// vs the ridge cliff, cloak vs the cold, silver bell vs curse and beast).
// Ordinary encounters are the tactical core: wolves flank for pack damage,
// lynxes ambush from hiding, wraiths shoot down sight-lines broken by
// pines and rock, yetis knock you back on a slow clock, acolytes heal and
// must be reached first, and terrain (sliding ice, slowing snow,
// crevasses, cover) is a weapon for both sides via thrown stones, shoves,
// flares, bracing and rations. Taking the quest raises a storm that
// changes the pass for the walk home; death ends the run with a summary.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: only text_max_bytes shapes the dossier bytes; the
// others refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// The gate wants 3 or 4 screenshots; warn loudly here rather than there.
const shotCount = existsSync(join(here, 'screenshots'))
  ? readdirSync(join(here, 'screenshots')).filter((n) => !n.startsWith('.')).length
  : 0;
if (shotCount < 3 || shotCount > 4) {
  console.error(`main.ts: screenshots/ holds ${shotCount} image(s); the entry needs 3 or 4 (see shots.json).`);
  process.exitCode = 1;
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'));
  console.log(`handed in: game/ + ${shots.length} screenshot(s) (${shots.sort().join(', ')}) + dossier.json (${dossier.length} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error('Check screenshots/ holds 3-4 PNG/JPEG images, each at most 256 KiB.');
  process.exitCode = 1;
}
