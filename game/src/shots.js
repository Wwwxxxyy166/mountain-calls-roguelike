// shots.js — the four screenshot scenes (?shot=cover|quest|return|end).
// Each one takes the real seeded world and plays/stages a true moment of
// the game with its own rules: an ordinary pack encounter with a tactical
// choice, the clue-and-gear plan, the storm-changed return, and the run's
// outcome. Same seed, same frame, every time.
import { act, say, visible } from './engine.js';
import { regionCentre, raiseStorm } from './world.js';
import { Rng } from './rng.js';

/** Move an existing enemy of `kind` (or make room) to a tile near (x,y). */
function placeFoe(game, kind, x, y, hp) {
  let e = game.world.enemies.find((f) => f.alive && f.kind === kind && !f.placed);
  if (!e) {
    e = game.world.enemies.find((f) => f.alive && !f.placed);
    if (!e) return null;
    e.kind = kind;
  }
  e.placed = true;
  e.x = x; e.y = y; e.hidden = false;
  if (hp) { e.hp = hp; e.maxHp = Math.max(e.maxHp, hp); }
  return e;
}

function clearNear(game, x, y, r) {
  for (const e of game.world.enemies) {
    if (!e.placed && Math.max(Math.abs(e.x - x), Math.abs(e.y - y)) <= r) {
      e.x = 2; e.y = 2; // park far away, out of the frame
    }
  }
}

/** Cover: a wolf pack and a wraith in the Pinewood — flank, cover, or stone? */
export function shotCover(game) {
  const c = regionCentre(2);
  const p = game.player;
  p.x = c.x; p.y = c.y;
  p.gear.add('lantern');
  p.stones = 3; p.flares = 2; p.rations = 2;
  game.visited = new Set([1, 2]);
  game.seenClue = true;
  game.turn = 41;
  // A pine and a rock at the player's back: the tactical furniture.
  game.world.tiles[(c.y - 1) * 75 + (c.x - 1)] = 'T';
  game.world.tiles[(c.y + 1) * 75 + (c.x - 1)] = '#';
  game.world.tiles[c.y * 75 + (c.x - 1)] = 'T';
  clearNear(game, c.x, c.y, 9);
  placeFoe(game, 'wolf', c.x + 2, c.y - 1);
  placeFoe(game, 'wolf', c.x + 2, c.y + 1, 4);
  placeFoe(game, 'wolf', c.x + 3, c.y);
  // The wraith needs a clear sight-line (its whole lesson), the lynx a
  // visible tile: search offsets until the game's own visibility agrees.
  const spot = (offsets) => offsets
    .map(([dx, dy]) => ({ x: c.x + dx, y: c.y + dy }))
    .find((s) => visible(game, s.x, s.y)) || { x: c.x + 4, y: c.y - 3 };
  const wSpot = spot([[4, -3], [5, -2], [4, -4], [6, -3], [5, 3], [6, 2]]);
  placeFoe(game, 'wraith', wSpot.x, wSpot.y);
  const lSpot = spot([[-4, 3], [-5, 2], [-3, 4], [2, 4], [-4, -3]]);
  placeFoe(game, 'lynx', lSpot.x, lSpot.y);
  say(game, 'Region 2 of 9 — Pinewood. Pines break sight-lines. Things nest in them.', 'region');
  say(game, 'Three wolves circle to flank you. Pack bonus: +2 damage per wolf beside you.', 'warn');
  say(game, 'Choice: back against the pine so one wolf can reach you, throw a stone [t] to break the pack, or step behind cover from the wraith (W).');
  return 'play';
}

/** Quest: the start, clue read, gear checklist and nine-region plan. */
export function shotQuest(game) {
  const p = game.player;
  game.seenClue = true;
  game.turn = 6;
  // Walk east to the clue stone through the real rules.
  for (let i = 0; i < 8 && p.x < game.world.clueStone.x; i++) act(game, { type: 'move', dir: 'e' });
  say(game, 'Nine regions, one quest, gear that answers named dangers. The plan is on the panel — the mountain will test it.', 'clue');
  return 'play';
}

/** Return: quest taken, storm up, cracked lake and hunters on the way home. */
export function shotReturn(game) {
  const p = game.player;
  for (const g of ['lantern', 'crampons', 'cloak', 'rope', 'bell', 'axe']) p.gear.add(g);
  game.world.quest.done = true;
  game.world.quest.taken = true;
  const changes = raiseStorm(game.world, new Rng(`${game.seed}:storm`));
  const c = regionCentre(4); // Frozen Lake, on the way back
  p.x = c.x; p.y = c.y;
  p.hp = 15; p.warmth = 38; p.stones = 2; p.flares = 1; p.rations = 1;
  game.visited = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  game.seenClue = true;
  game.turn = 212;
  clearNear(game, c.x, c.y, 10);
  placeFoe(game, 'wraith', c.x + 4, c.y - 2);
  placeFoe(game, 'wolf', c.x - 3, c.y + 2);
  placeFoe(game, 'wolf', c.x - 4, c.y + 1, 5);
  placeFoe(game, 'imp', c.x + 3, c.y + 3);
  say(game, 'Quest taken. THE STORM ARRIVES — the pass you return through is not the pass you crossed.', 'warn');
  for (const ch of changes) say(game, `  — ${ch}`, 'warn');
  say(game, 'Cracked ice, fresh hunters, warmth falling. Campfire west, home beyond it. Choose: flare the wraith, or slide the wolves into a crevasse?');
  return 'play';
}

/** End: a won run's outcome summary. */
export function shotEnd(game) {
  const p = game.player;
  for (const g of ['lantern', 'crampons', 'cloak', 'rope', 'bell']) p.gear.add(g);
  game.world.quest.done = true;
  game.visited = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  game.turn = 286;
  game.kills = 11;
  game.over = 'won';
  say(game, 'You come down out of the pass, alive, with the story. You win.', 'good');
  return 'end';
}

export function applyShot(game, name) {
  if (name === 'cover') return shotCover(game);
  if (name === 'quest') return shotQuest(game);
  if (name === 'return') return shotReturn(game);
  if (name === 'end') return shotEnd(game);
  return null;
}
