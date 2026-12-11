// world.js — builds the seeded pass: nine connected regions, one quest,
// one true clue, gear placed before the danger it answers, and a storm
// transformation for the walk home. Pure data in, pure data out, so the
// whole mountain can be generated and checked headlessly under Node.
import { MAP_W, MAP_H, REGION_W, REGION_H, REGIONS, TERRAIN, GEAR, ENEMIES, QUESTS } from './data.js';
import { Rng } from './rng.js';

export const idx = (x, y) => y * MAP_W + x;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;

/** Which region (1..9) a tile belongs to. */
export function regionAt(world, x, y) {
  return world.regionOf[idx(x, y)];
}

/** Centre tile of a region, where the carved path passes through. */
export function regionCentre(n) {
  const r = REGIONS[n - 1];
  return {
    x: r.cell[0] * REGION_W + Math.floor(REGION_W / 2),
    y: r.cell[1] * REGION_H + Math.floor(REGION_H / 2),
  };
}

function blankWorld(seedText) {
  const tiles = new Array(MAP_W * MAP_H).fill('.');
  const regionOf = new Array(MAP_W * MAP_H).fill(1);
  for (const r of REGIONS) {
    for (let y = 0; y < REGION_H; y++) {
      for (let x = 0; x < REGION_W; x++) {
        const gx = r.cell[0] * REGION_W + x;
        const gy = r.cell[1] * REGION_H + y;
        regionOf[idx(gx, gy)] = r.n;
        tiles[idx(gx, gy)] = r.floor;
      }
    }
  }
  return {
    seed: String(seedText), tiles, regionOf,
    items: [], enemies: [], fires: [], shrines: [],
    start: null, exit: null, objective: null, clueStone: null,
    quest: null, clue: '', storm: false,
  };
}

function scatter(world, rng) {
  for (const r of REGIONS) {
    const x0 = r.cell[0] * REGION_W, y0 = r.cell[1] * REGION_H;
    for (let y = 1; y < REGION_H - 1; y++) {
      for (let x = 1; x < REGION_W - 1; x++) {
        if (rng.chance(r.density)) {
          world.tiles[idx(x0 + x, y0 + y)] = rng.pick(r.scatter);
        }
      }
    }
    // A rock rim on the outer edge of the whole map keeps @ on the pass.
    for (let x = 0; x < REGION_W; x++) {
      if (r.cell[1] === 0) world.tiles[idx(x0 + x, 0)] = '#';
      if (r.cell[1] === 2) world.tiles[idx(x0 + x, MAP_H - 1)] = '#';
    }
    for (let y = 0; y < REGION_H; y++) {
      if (r.cell[0] === 0) world.tiles[idx(0, y0 + y)] = '#';
      if (r.cell[0] === 2) world.tiles[idx(MAP_W - 1, y0 + y)] = '#';
    }
  }
}

/** Carve an L-shaped path between two points, two tiles wide. */
function carve(world, a, b, glyph) {
  let { x, y } = a;
  const step = () => {
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]]) {
      const nx = x + dx, ny = y + dy;
      if (inBounds(nx, ny) && nx > 0 && ny > 0 && nx < MAP_W - 1 && ny < MAP_H - 1) {
        const dark = REGIONS[regionAt(world, nx, ny) - 1].dark;
        world.tiles[idx(nx, ny)] = dark ? ':' : glyph;
      }
    }
  };
  step();
  while (x !== b.x) { x += Math.sign(b.x - x); step(); }
  while (y !== b.y) { y += Math.sign(b.y - y); step(); }
}

/** A random walkable tile inside a region, away from its centre path. */
function freeTile(world, rng, regionN, keepOffPath = true) {
  const r = REGIONS[regionN - 1];
  const x0 = r.cell[0] * REGION_W, y0 = r.cell[1] * REGION_H;
  for (let tries = 0; tries < 300; tries++) {
    const x = x0 + rng.int(2, REGION_W - 3);
    const y = y0 + rng.int(2, REGION_H - 3);
    const t = world.tiles[idx(x, y)];
    if (TERRAIN[t]?.block || TERRAIN[t]?.hazard) continue;
    if (keepOffPath && t === '=') continue;
    if (world.items.some((i) => i.x === x && i.y === y)) continue;
    if (world.enemies.some((e) => e.x === x && e.y === y)) continue;
    return { x, y };
  }
  return regionCentre(regionN);
}

function placeGearAndSupplies(world, rng) {
  for (const [key, g] of Object.entries(GEAR)) {
    const p = freeTile(world, rng, g.region);
    world.items.push({ kind: 'gear', gear: key, glyph: g.glyph, name: g.name, x: p.x, y: p.y });
  }
  // Consumables: the small choices. Stones break packs and stun healers,
  // flares reveal lynxes and blind wraiths, rations are warmth and health.
  const supplies = [
    ['stone', 9], ['stone', 9], ['stone', 9],
    ['flare', 6], ['flare', 6],
    ['ration', 8], ['ration', 8], ['ration', 8],
  ];
  for (const [kind, upto] of supplies) {
    const region = rng.int(1, upto);
    const p = freeTile(world, rng, region);
    world.items.push({
      kind, x: p.x, y: p.y,
      glyph: kind === 'stone' ? '•' : kind === 'flare' ? 'F' : '%',
      name: kind === 'stone' ? 'throwing stones (+2)' : kind === 'flare' ? 'flare' : 'ration',
      amount: kind === 'stone' ? 2 : 1,
    });
  }
  // Campfires: warmth anchors, one in most regions, always on the path so
  // the return journey can be planned around them.
  for (const n of [1, 2, 4, 6, 7, 8]) {
    const c = regionCentre(n);
    const p = { x: c.x + rng.int(-3, 3), y: c.y + rng.int(-2, 2) };
    world.tiles[idx(p.x, p.y)] = 'f';
    world.fires.push(p);
  }
  const shrine = regionCentre(7);
  world.tiles[idx(shrine.x - 2, shrine.y)] = 'S';
  world.shrines.push({ x: shrine.x - 2, y: shrine.y, used: false });
}

/** The ridge cliff: a wall of '^' across the carved path in region 6.
 *  With the rope it is a two-step crossing; without it, a long detour
 *  around the north end, through the yeti's ground. */
function ridgeCliff(world, rng) {
  const r = REGIONS[5]; // region 6, cell [0,1]
  const x0 = r.cell[0] * REGION_W, y0 = r.cell[1] * REGION_H;
  const wallX = x0 + 8 + rng.int(0, 4);
  for (let y = y0 + 3; y < y0 + REGION_H - 1; y++) {
    world.tiles[idx(wallX, y)] = '^';
    if (rng.chance(0.5)) world.tiles[idx(wallX + 1, y)] = '#';
  }
  // The detour gap at the north end: rough but walkable without a rope.
  world.tiles[idx(wallX, y0 + 2)] = '%';
  world.tiles[idx(wallX + 1, y0 + 2)] = '%';
  world.cliffX = wallX;
}

function placeEnemies(world, rng) {
  for (const r of REGIONS) {
    if (r.n === 1) continue; // the Foothills are for learning, not dying
    const count = 2 + Math.floor(r.n / 3) + rng.int(0, 1);
    for (let i = 0; i < count; i++) {
      const kind = rng.pick(r.foes);
      const p = freeTile(world, rng, r.n);
      // Wolves arrive as a pack of two or three, never alone: the pack
      // is the lesson, so the generator teaches it on purpose.
      const pack = kind === 'wolf' ? rng.int(2, 3) : 1;
      for (let k = 0; k < pack; k++) {
        const q = k === 0 ? p : freeTile(world, rng, r.n);
        world.enemies.push(makeEnemy(kind, q.x, q.y));
      }
    }
  }
}

export function makeEnemy(kind, x, y) {
  const d = ENEMIES[kind];
  return {
    kind, x, y, hp: d.hp, maxHp: d.hp, dmg: d.dmg,
    hidden: kind === 'lynx', stunned: 0, blind: 0, slowTurn: false,
    homeRegion: null, alive: true,
  };
}

function setQuest(world, rng) {
  const kind = rng.pick(['relic', 'curse', 'beast']);
  const far = regionCentre(9);
  const spot = { x: far.x + rng.int(-4, 4), y: far.y + rng.int(-3, 3) };
  world.quest = { kind, ...QUESTS[kind], done: false, taken: false };
  world.objective = spot;
  if (kind === 'beast') {
    world.enemies.push(makeEnemy('beast', spot.x, spot.y));
  } else {
    world.tiles[idx(spot.x, spot.y)] = '*';
  }
  // The true clue, carved where every run begins. It names the quest,
  // the place, and the gear — a player who reads it has a plan.
  const c1 = regionCentre(1);
  world.clueStone = { x: c1.x + 2, y: c1.y };
  world.tiles[idx(world.clueStone.x, world.clueStone.y)] = '!';
  const where = 'the Far Slope, past the Summit (region 9 of 9)';
  world.clue =
    kind === 'relic'
      ? `“The Sun Relic sleeps on ${where}. Crampons for the lake, a lantern for the cave — then come back the way you came. The pass will not be the same.”`
      : kind === 'curse'
        ? `“A curse is knotted at the altar on ${where}. Only the silver bell of the Old Shrine (region 7) unties it. Ring it there, then run home through the storm.”`
        : `“The Hollow Bear holds ${where}. Steel will not move it; the silver bell of the Old Shrine (region 7) will. Ring, wound, ring again — then come home.”`;
}

/** Breadth-first reachability over walkable tiles (rope tiles optional). */
export function reachable(world, from, withRope) {
  const seen = new Set([idx(from.x, from.y)]);
  const queue = [from];
  while (queue.length) {
    const { x, y } = queue.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny) || seen.has(idx(nx, ny))) continue;
      const t = world.tiles[idx(nx, ny)];
      if (TERRAIN[t]?.block && !(withRope && TERRAIN[t]?.rope)) continue;
      seen.add(idx(nx, ny));
      queue.push({ x: nx, y: ny });
    }
  }
  return seen;
}

/** Build the whole pass for a seed. Deterministic: same seed, same mountain. */
export function generateWorld(seedText) {
  const rng = new Rng(seedText);
  const world = blankWorld(seedText);
  scatter(world, rng);
  // Carve the walking order 1→2→…→9 so the nine regions are one pass.
  for (let n = 1; n < 9; n++) {
    carve(world, regionCentre(n), regionCentre(n + 1), '=');
  }
  ridgeCliff(world, rng);
  const home = regionCentre(1);
  world.start = { x: home.x - 6, y: home.y };
  world.exit = { x: home.x - 7, y: home.y };
  world.tiles[idx(world.exit.x, world.exit.y)] = '>';
  world.tiles[idx(world.start.x, world.start.y)] = '=';
  placeGearAndSupplies(world, rng);
  placeEnemies(world, rng);
  setQuest(world, rng);
  // Safety net: if scatter ever sealed the objective away from home
  // (it should not — the path is carved), carve a straight rescue path.
  const seen = reachable(world, world.start, false);
  if (!seen.has(idx(world.objective.x, world.objective.y))) {
    carve(world, world.start, world.objective, '=');
  }
  for (const e of world.enemies) e.homeRegion = regionAt(world, e.x, e.y);
  return world;
}

/** The return journey: once the quest is taken, the storm arrives.
 *  Avalanche rubble closes shortcuts, lake ice cracks into crevasses,
 *  fresh wolves and wraiths hunt the path, and the cold deepens.
 *  Connectivity home is re-checked after every blockage: the pass gets
 *  meaner, never impossible. */
export function raiseStorm(world, rng) {
  if (world.storm) return [];
  world.storm = true;
  const changes = [];
  // Crack the lake: some ice becomes crevasse.
  let cracked = 0;
  for (let i = 0; i < world.tiles.length; i++) {
    if (world.tiles[i] === '~' && rng.chance(0.10)) {
      world.tiles[i] = 'v';
      cracked++;
    }
  }
  if (cracked) changes.push(`the lake ice cracks (${cracked} new crevasses)`);
  // Avalanche rubble on path tiles, kept only while home stays reachable.
  let rubble = 0;
  for (let tries = 0; tries < 60 && rubble < 7; tries++) {
    const x = rng.int(2, MAP_W - 3), y = rng.int(2, MAP_H - 3);
    if (world.tiles[idx(x, y)] !== '=') continue;
    if (Math.abs(x - world.exit.x) + Math.abs(y - world.exit.y) < 6) continue;
    world.tiles[idx(x, y)] = 'X';
    if (!reachable(world, world.objective, true).has(idx(world.exit.x, world.exit.y))) {
      world.tiles[idx(x, y)] = '='; // too cruel: undo
    } else {
      rubble++;
    }
  }
  if (rubble) changes.push(`avalanches block the path (${rubble} rubble falls)`);
  // Fresh hunters on the way home.
  let spawned = 0;
  for (const n of [2, 3, 4, 6, 8]) {
    const kind = rng.pick(['wolf', 'wolf', 'wraith']);
    const p = freeTile(world, rng, n, false);
    world.enemies.push(makeEnemy(kind, p.x, p.y));
    spawned++;
  }
  changes.push(`${spawned} storm-hungry shapes now hunt the path home`);
  changes.push('warmth drains twice as fast; the dark comes early');
  return changes;
}
