// engine.js — one keyboard turn at a time. The player acts, then every
// enemy within earshot answers according to its behaviour: wolves flank
// for pack damage, lynxes strike from hiding, wraiths keep range and
// shoot down sight-lines, imps slide, yetis lumber and knock you back,
// acolytes heal. Terrain is a weapon for both sides: ice slides, deep
// snow slows, crevasses swallow the shoved, pines and rock break sight.
// No DOM here — the engine is testable headlessly.
import { MAP_W, MAP_H, REGIONS, TERRAIN, GEAR, ENEMIES } from './data.js';
import { generateWorld, raiseStorm, idx, inBounds, regionAt } from './world.js';
import { Rng } from './rng.js';

export const DIRS = {
  n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0],
  ne: [1, -1], nw: [-1, -1], se: [1, 1], sw: [-1, 1],
};

export function newGame(seedText) {
  const world = generateWorld(seedText);
  return {
    seed: String(seedText),
    world,
    rng: new Rng(`${seedText}:play`),
    player: {
      x: world.start.x, y: world.start.y,
      hp: 24, maxHp: 24, warmth: 100, stamina: 10, maxStamina: 10,
      gear: new Set(), stones: 2, flares: 1, rations: 1, braced: false,
    },
    turn: 0, kills: 0, visited: new Set([1]),
    log: [], over: null, // null | 'won' | 'dead' | 'quit'
    deathCause: '', seenClue: false, shrineUsed: false,
  };
}

export function say(game, text, tone = '') {
  game.log.push({ text, tone });
  if (game.log.length > 60) game.log.splice(0, game.log.length - 60);
}

export const tileAt = (game, x, y) => game.world.tiles[idx(x, y)];
export const enemyAt = (game, x, y) =>
  game.world.enemies.find((e) => e.alive && e.x === x && e.y === y);
export const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** Line of sight: pines, rock and rubble block it. This is the wraith rule. */
export function lineOfSight(game, a, b) {
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - x), dy = Math.abs(b.y - y);
  const sx = Math.sign(b.x - x), sy = Math.sign(b.y - y);
  let err = dx - dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x === b.x && y === b.y) return true;
    if (!(x === a.x && y === a.y) && TERRAIN[tileAt(game, x, y)]?.cover) return false;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return true;
}

/** How far the player can see here: cave dark and storm shrink it,
 *  the lantern restores it. Hidden lynxes ignore this until revealed. */
export function sightRadius(game) {
  const region = REGIONS[regionAt(game.world, game.player.x, game.player.y) - 1];
  let r = 9;
  if (region.dark) r = game.player.gear.has('lantern') ? 8 : 2;
  if (game.world.storm) r = Math.min(r, game.player.gear.has('lantern') ? 7 : 5);
  return r;
}

export function visible(game, x, y) {
  const p = game.player;
  if (Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) > sightRadius(game)) return false;
  return lineOfSight(game, p, { x, y });
}

function passable(game, x, y, who) {
  if (!inBounds(x, y)) return false;
  const t = tileAt(game, x, y);
  if (TERRAIN[t]?.block) {
    if (TERRAIN[t].rope && who === 'player' && game.player.gear.has('rope')) return true;
    return false;
  }
  return true;
}

/** Slide on ice until the ice ends or something stops you. Crampons (and
 *  an ice axe dug in) cancel the player's slide; enemies always slide,
 *  which is why shoving a wolf onto the lake is a plan. */
function slide(game, body, dx, dy, isPlayer) {
  if (isPlayer && (game.player.gear.has('crampons') || game.player.gear.has('axe'))) return;
  let slid = 0;
  while (tileAt(game, body.x, body.y) === '~') {
    const nx = body.x + dx, ny = body.y + dy;
    if (!passable(game, nx, ny, isPlayer ? 'player' : 'enemy')) {
      if (slid > 0) {
        if (isPlayer) hurtPlayer(game, 1, 'You slam into the shore ice.');
        else hurtEnemy(game, body, 1, 'slams into the shore');
      }
      break;
    }
    if (!isPlayer && nx === game.player.x && ny === game.player.y) break;
    if (isPlayer && enemyAt(game, nx, ny)) break;
    body.x = nx; body.y = ny; slid++;
    if (slid > 12) break;
  }
  if (slid > 1 && isPlayer) say(game, `You slide ${slid} tiles across the ice!`, 'warn');
}

function hurtPlayer(game, amount, why) {
  const p = game.player;
  if (p.braced) amount = Math.max(0, Math.ceil(amount / 2));
  p.hp -= amount;
  if (why) say(game, why, 'bad');
  if (p.hp <= 0 && !game.over) {
    game.over = 'dead';
    game.deathCause = why || 'The mountain kept you.';
    say(game, 'You fall. The pass closes over you.', 'bad');
  }
  return amount;
}

function hurtEnemy(game, enemy, amount, verb = 'is hit') {
  enemy.hp -= amount;
  enemy.hidden = false;
  if (enemy.hp <= 0 && enemy.alive) {
    enemy.alive = false;
    game.kills++;
    say(game, `The ${ENEMIES[enemy.kind].name} ${enemy.kind === 'beast' ? 'falls still' : 'dies'}.`, 'good');
    if (enemy.kind === 'beast') completeQuest(game, 'The Hollow Bear is dead. The Far Slope is quiet.');
    // A kill sometimes leaves supper or stones: fighting is a supply choice.
    if (game.rng.chance(0.35)) {
      const kind = game.rng.chance(0.5) ? 'ration' : 'stone';
      game.world.items.push({
        kind, x: enemy.x, y: enemy.y,
        glyph: kind === 'ration' ? '%' : '•',
        name: kind === 'ration' ? 'ration' : 'throwing stones (+2)',
        amount: kind === 'stone' ? 2 : 1,
      });
    }
  } else if (verb) {
    say(game, `The ${ENEMIES[enemy.kind].name} ${verb} (${enemy.hp} hp left).`);
  }
}

function completeQuest(game, message) {
  const q = game.world.quest;
  if (q.done) return;
  q.done = true;
  q.taken = true;
  say(game, message, 'good');
  const changes = raiseStorm(game.world, game.rng);
  say(game, 'THE STORM ARRIVES. The pass you crossed is not the pass you return through:', 'warn');
  for (const c of changes) say(game, `  — ${c}`, 'warn');
  say(game, 'Reach the way home (>) in the Foothills.', 'good');
}

function pickup(game) {
  const p = game.player;
  const i = game.world.items.findIndex((it) => it.x === p.x && it.y === p.y);
  if (i === -1) return;
  const [item] = game.world.items.splice(i, 1);
  if (item.kind === 'gear') {
    p.gear.add(item.gear);
    say(game, `You take the ${item.name}. It answers: ${GEAR[item.gear].answers}.`, 'good');
  } else if (item.kind === 'stone') {
    p.stones += item.amount;
    say(game, `Picked up throwing stones (now ${p.stones}). [t] + direction throws.`, 'good');
  } else if (item.kind === 'flare') {
    p.flares += 1;
    say(game, `Picked up a flare (now ${p.flares}). [F] reveals lynxes, blinds wraiths.`, 'good');
  } else if (item.kind === 'ration') {
    p.rations += 1;
    say(game, `Picked up a ration (now ${p.rations}). [e] eats: +6 hp, +25 warmth.`, 'good');
  }
}

function onEnterTile(game) {
  const p = game.player;
  const t = tileAt(game, p.x, p.y);
  const region = regionAt(game.world, p.x, p.y);
  if (!game.visited.has(region)) {
    game.visited.add(region);
    const r = REGIONS[region - 1];
    say(game, `Region ${r.n} of 9 — ${r.name}. ${r.blurb}`, 'region');
    // Name the gear waiting here: the checklist is a plan, not a secret.
    for (const item of game.world.items) {
      if (item.kind === 'gear' && regionAt(game.world, item.x, item.y) === region) {
        say(game, `Somewhere in ${r.name}: the ${item.name} (${item.glyph}) — ${GEAR[item.gear].answers}.`, 'clue');
      }
    }
  }
  pickup(game);
  if (t === '!' && !game.seenClue) {
    game.seenClue = true;
    say(game, `The clue stone reads: ${game.world.clue}`, 'clue');
  } else if (t === '!') {
    say(game, `Clue: ${game.world.clue}`, 'clue');
  }
  if (t === 'f') {
    p.warmth = Math.min(100, p.warmth + 30);
    say(game, 'The campfire warms you (+30 warmth).', 'good');
  }
  if (t === 'S' && !game.shrineUsed) {
    game.shrineUsed = true;
    p.hp = p.maxHp;
    p.warmth = 100;
    say(game, 'The shrine restores you fully — once.', 'good');
  }
  if (t === 'v') hurtPlayer(game, TERRAIN.v.hazard, 'You drop into a crevasse and claw out, bleeding.');
  if (t === '^') say(game, 'You cross the cliff on your rope, hand over hand.');
  // The quest itself.
  const q = game.world.quest;
  const o = game.world.objective;
  if (!q.done && p.x === o.x && p.y === o.y) {
    if (q.kind === 'relic') {
      game.world.tiles[idx(o.x, o.y)] = '%';
      completeQuest(game, 'You lift the Sun Relic. It is warm as a held hand.');
    } else if (q.kind === 'curse') {
      if (p.gear.has('bell')) {
        game.world.tiles[idx(o.x, o.y)] = '.';
        completeQuest(game, 'You ring the silver bell at the altar. The curse unknots like frost off a rope.');
      } else {
        say(game, 'The cursed altar will not answer without the silver bell (Old Shrine, region 7). The clue told true.', 'warn');
      }
    }
  }
  if (t === '>' && q.done) {
    game.over = 'won';
    say(game, 'You come down out of the pass, alive, with the story. You win.', 'good');
  } else if (t === '>') {
    say(game, 'The way home. Not yet — the quest is unfinished. The mountain is watching.', 'warn');
  }
}

/** Player bump attack. The axe matters; so does where the enemy stands. */
function attack(game, enemy) {
  const p = game.player;
  let dmg = game.rng.int(3, 5) + (p.gear.has('axe') ? 2 : 0);
  const t = tileAt(game, enemy.x, enemy.y);
  if (t === 'v') dmg += 3;
  say(game, `You strike the ${ENEMIES[enemy.kind].name} for ${dmg}.`);
  hurtEnemy(game, enemy, dmg, 'reels');
}

/** One player action. Returns true if a turn was spent. */
export function act(game, action) {
  if (game.over) return false;
  const p = game.player;
  p.braced = false;
  let spent = true;

  if (action.type === 'move') {
    const [dx, dy] = DIRS[action.dir];
    const nx = p.x + dx, ny = p.y + dy;
    const foe = enemyAt(game, nx, ny);
    if (foe) {
      attack(game, foe);
    } else if (passable(game, nx, ny, 'player')) {
      const cost = TERRAIN[tileAt(game, nx, ny)]?.cost || 1;
      if (cost > 1 && p.stamina < 2) {
        say(game, 'Deep snow, and your legs are done. Brace [b] or eat [e] first.', 'warn');
        return false;
      }
      p.stamina = Math.max(0, p.stamina - (cost - 1));
      p.x = nx; p.y = ny;
      slide(game, p, dx, dy, true);
      onEnterTile(game);
    } else {
      const t = tileAt(game, nx, ny);
      if (t === '^') say(game, 'A cliff. With a rope (Ice Cave, region 5) this is a crossing; without one, the long way north.', 'warn');
      else if (t === 'T') say(game, 'Pine. Solid cover — wraiths cannot shoot through it.');
      else say(game, 'Rock. The mountain says no.');
      return false;
    }
  } else if (action.type === 'wait') {
    say(game, 'You wait, breathing slow.');
    p.stamina = Math.min(p.maxStamina, p.stamina + 2);
  } else if (action.type === 'brace') {
    p.braced = true;
    p.stamina = Math.min(p.maxStamina, p.stamina + 4);
    p.warmth = Math.min(100, p.warmth + 4);
    say(game, 'You brace: half damage this turn, stamina and warmth return.');
  } else if (action.type === 'eat') {
    if (p.rations <= 0) { say(game, 'No rations left.', 'warn'); return false; }
    p.rations--;
    p.hp = Math.min(p.maxHp, p.hp + 6);
    p.warmth = Math.min(100, p.warmth + 25);
    say(game, `You eat. (+6 hp, +25 warmth; ${p.rations} rations left)`, 'good');
  } else if (action.type === 'flare') {
    if (p.flares <= 0) { say(game, 'No flares left.', 'warn'); return false; }
    p.flares--;
    let revealed = 0, blinded = 0;
    for (const e of game.world.enemies) {
      if (!e.alive || dist(e, p) > 7) continue;
      if (e.hidden) { e.hidden = false; revealed++; }
      if (e.kind === 'wraith' || e.kind === 'acolyte') { e.blind = 2; blinded++; }
    }
    say(game, `Flare! ${revealed} hidden thing(s) revealed, ${blinded} shooter(s) blinded for 2 turns.`, 'good');
  } else if (action.type === 'ring') {
    if (!p.gear.has('bell')) { say(game, 'You have no bell to ring. The Old Shrine (region 7) keeps one.', 'warn'); return false; }
    const beast = game.world.enemies.find((e) => e.alive && e.kind === 'beast');
    let rung = 0;
    for (const e of game.world.enemies) {
      if (e.alive && dist(e, p) <= 5 && (e.kind === 'wolf' || e.kind === 'lynx')) {
        e.stunned = Math.max(e.stunned, 1);
        rung++;
      }
    }
    say(game, `The silver bell rings clear over the snow.${rung ? ` ${rung} beast(s) flinch, stunned.` : ''}`, 'good');
    if (beast && dist(beast, p) <= 4) {
      if (beast.hp <= beast.maxHp / 2) {
        beast.alive = false;
        say(game, 'The Hollow Bear turns and goes, bell-shy, over the far ridge. Driven out.', 'good');
        completeQuest(game, 'The beast is driven from the pass.');
      } else {
        say(game, 'The bell wounds the Hollow Bear like a thrown stone of sound (6).');
        hurtEnemy(game, beast, 6, 'shudders');
      }
    }
  } else if (action.type === 'throw' || action.type === 'shove') {
    spent = throwOrShove(game, action);
    if (!spent) return false;
  } else {
    return false;
  }

  if (spent && !game.over) {
    game.turn++;
    environmentTurn(game);
    if (!game.over) enemyTurn(game);
  }
  return spent;
}

function throwOrShove(game, action) {
  const p = game.player;
  const [dx, dy] = DIRS[action.dir];
  if (action.type === 'shove') {
    if (p.stamina < 3) { say(game, 'Too winded to shove (needs 3 stamina). Brace [b].', 'warn'); return false; }
    const foe = enemyAt(game, p.x + dx, p.y + dy);
    if (!foe) { say(game, 'Nothing there to shove.', 'warn'); return false; }
    p.stamina -= 3;
    const nx = foe.x + dx, ny = foe.y + dy;
    if (passable(game, nx, ny, 'enemy') && !enemyAt(game, nx, ny)) {
      foe.x = nx; foe.y = ny;
      const t = tileAt(game, nx, ny);
      say(game, `You shove the ${ENEMIES[foe.kind].name} ${t === 'v' ? 'into the crevasse!' : t === '~' ? 'onto the ice!' : 'back!'}`);
      if (t === 'v') hurtEnemy(game, foe, 6, 'falls');
      else slide(game, foe, dx, dy, false);
    } else {
      say(game, `You slam the ${ENEMIES[foe.kind].name} against the rock.`);
      hurtEnemy(game, foe, 3, 'crunches');
      foe.stunned = Math.max(foe.stunned, 1);
    }
    return true;
  }
  // Throw a stone in a straight line, up to 5 tiles, until cover stops it.
  if (p.stones <= 0) { say(game, 'No stones left.', 'warn'); return false; }
  p.stones--;
  let x = p.x, y = p.y;
  for (let step = 0; step < 5; step++) {
    x += dx; y += dy;
    if (!inBounds(x, y) || TERRAIN[tileAt(game, x, y)]?.cover) {
      say(game, 'The stone cracks off cover. Sight-lines matter for you too.');
      return true;
    }
    const foe = enemyAt(game, x, y);
    if (foe) {
      const dmg = game.rng.int(2, 4);
      say(game, `Stone hits the ${ENEMIES[foe.kind].name} for ${dmg} and knocks it back.`);
      const nx = foe.x + dx, ny = foe.y + dy;
      hurtEnemy(game, foe, dmg, 'staggers');
      if (foe.alive) {
        foe.stunned = Math.max(foe.stunned, 1);
        if (passable(game, nx, ny, 'enemy') && !enemyAt(game, nx, ny)) {
          foe.x = nx; foe.y = ny;
          if (tileAt(game, nx, ny) === 'v') hurtEnemy(game, foe, 6, 'falls');
          else slide(game, foe, dx, dy, false);
        }
      }
      return true;
    }
  }
  say(game, 'The stone sails past into the snow.');
  return true;
}

/** Cold is a clock. Warmth drains by region, doubles in the storm,
 *  halves under the cloak; at zero, the cold starts on your health. */
function environmentTurn(game) {
  const p = game.player;
  const region = REGIONS[regionAt(game.world, p.x, p.y) - 1];
  let drain = region.cold;
  if (game.world.storm) drain = drain * 2 + 1;
  if (p.gear.has('cloak')) drain = Math.ceil(drain / 2);
  if (tileAt(game, p.x, p.y) === 'f') drain = 0;
  p.warmth = Math.max(0, p.warmth - drain);
  if (p.warmth === 0) {
    hurtPlayer(game, 1, 'The cold is in your bones now (-1 hp). Find fire, eat, or move.');
  } else if (p.warmth <= 25 && game.turn % 5 === 0) {
    say(game, `Warmth low (${p.warmth}). Campfires (f), rations [e] and the cloak answer the cold.`, 'warn');
  }
  p.stamina = Math.min(p.maxStamina, p.stamina + 1);
}

/** Distance field from the player over walkable tiles: how hunters think. */
function distanceField(game) {
  const field = new Array(MAP_W * MAP_H).fill(Infinity);
  const queue = [{ x: game.player.x, y: game.player.y }];
  field[idx(game.player.x, game.player.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    for (const [dx, dy] of Object.values(DIRS)) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny) || field[idx(nx, ny)] !== Infinity) continue;
      if (!passable(game, nx, ny, 'enemy')) continue;
      field[idx(nx, ny)] = field[idx(x, y)] + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return field;
}

function stepToward(game, enemy, field, want) {
  // want: 'close' hunts the player, 'keep' holds range, 'flank' prefers
  // tiles beside the player that a packmate does not already cover.
  const p = game.player;
  let best = null, bestScore = Infinity;
  for (const [dx, dy] of Object.values(DIRS)) {
    const nx = enemy.x + dx, ny = enemy.y + dy;
    if (!passable(game, nx, ny, 'enemy')) continue;
    if (enemyAt(game, nx, ny) || (nx === p.x && ny === p.y)) continue;
    const d = field[idx(nx, ny)];
    if (!isFinite(d)) continue;
    let score;
    if (want === 'keep') score = Math.abs(d - 4);
    else if (want === 'flank') {
      score = d;
      if (d === 1) {
        const packNear = game.world.enemies.some(
          (e) => e !== enemy && e.alive && e.kind === 'wolf' && dist(e, p) <= 1);
        if (!packNear) score -= 0.5; // first wolf takes the far side
      }
    } else score = d;
    if (tileAt(game, nx, ny) === '%') score += 0.6; // snow is slow for them too
    if (tileAt(game, nx, ny) === 'v') score += 5;   // they fear crevasses
    if (score < bestScore) { bestScore = score; best = { x: nx, y: ny, dx, dy }; }
  }
  if (best) {
    enemy.x = best.x; enemy.y = best.y;
    slide(game, enemy, best.dx, best.dy, false);
  }
}

function enemyAttack(game, enemy, ranged = false) {
  const p = game.player;
  const d = ENEMIES[enemy.kind];
  let dmg = enemy.dmg + game.rng.int(0, 1);
  let note = '';
  if (enemy.kind === 'wolf') {
    const pack = game.world.enemies.filter(
      (e) => e !== enemy && e.alive && e.kind === 'wolf' && dist(e, p) <= 1).length;
    if (pack > 0) { dmg += pack * 2; note = ` Pack bonus +${pack * 2} — you are flanked!`; }
  }
  if (enemy.kind === 'lynx' && enemy.hidden) {
    dmg *= 2;
    note = ' Ambush! It was hidden.';
  }
  enemy.hidden = false;
  const dealt = hurtPlayer(game, dmg,
    ranged
      ? `The ${d.name} shoots you for ${dmg}.${note}`
      : `The ${d.name} hits you for ${dmg}.${note}`);
  if (enemy.kind === 'yeti' && !game.over) {
    // Knockback: positioning is defence, and the yeti edits your position.
    const dx = Math.sign(p.x - enemy.x), dy = Math.sign(p.y - enemy.y);
    const nx = p.x + dx, ny = p.y + dy;
    if (passable(game, nx, ny, 'player') && !enemyAt(game, nx, ny)) {
      p.x = nx; p.y = ny;
      say(game, 'The yeti knocks you back a tile.', 'warn');
      slide(game, p, dx, dy, true);
      onEnterTile(game);
    }
  }
  return dealt;
}

function enemyTurn(game) {
  const p = game.player;
  const field = distanceField(game);
  for (const e of game.world.enemies) {
    if (game.over) return;
    if (!e.alive) continue;
    const d = dist(e, p);
    if (d > 11) continue; // too far to care; the pass is big, turns stay fair
    if (e.stunned > 0) { e.stunned--; continue; }
    if (e.blind > 0) e.blind--;
    const kind = e.kind;

    if (kind === 'lynx' && e.hidden) {
      if (d <= 2) { enemyAttack(game, e); continue; }
      if (d <= 6) stepToward(game, e, field, 'close'); // stalk, still unseen
      continue;
    }
    if (kind === 'yeti' || kind === 'beast') {
      e.slowTurn = !e.slowTurn;
      if (d <= 1) { enemyAttack(game, e); continue; }
      if (e.slowTurn) stepToward(game, e, field, 'close');
      continue;
    }
    if (kind === 'wraith') {
      const canShoot = d <= ENEMIES.wraith.range && d >= 2 && e.blind === 0 &&
        lineOfSight(game, e, p);
      if (canShoot) { enemyAttack(game, e, true); continue; }
      if (d <= 1) { enemyAttack(game, e); continue; }
      stepToward(game, e, field, 'keep');
      continue;
    }
    if (kind === 'acolyte') {
      const wounded = game.world.enemies
        .filter((a) => a.alive && a !== e && a.hp < a.maxHp && dist(a, e) <= 4 && lineOfSight(game, e, a))
        .sort((a, b) => a.hp - b.hp)[0];
      if (wounded && e.blind === 0) {
        wounded.hp = Math.min(wounded.maxHp, wounded.hp + 3);
        say(game, `The acolyte mends the ${ENEMIES[wounded.kind].name} (+3 hp). Reach the healer first.`, 'warn');
        continue;
      }
      if (d <= 1) { enemyAttack(game, e); continue; }
      stepToward(game, e, field, 'keep');
      continue;
    }
    // wolf, imp: close and bite. Imps get a second step on ice.
    if (d <= 1) { enemyAttack(game, e); continue; }
    stepToward(game, e, field, kind === 'wolf' ? 'flank' : 'close');
    if (kind === 'imp' && tileAt(game, e.x, e.y) === '~' && dist(e, p) > 1) {
      stepToward(game, e, field, 'close');
    }
    if (dist(e, p) <= 1 && kind === 'imp' && tileAt(game, e.x, e.y) === '~') {
      enemyAttack(game, e);
    }
  }
}

/** The nearest visible enemy, for the panel's tactical hint. */
export function nearestThreat(game) {
  const p = game.player;
  let best = null, bestD = Infinity;
  for (const e of game.world.enemies) {
    if (!e.alive || e.hidden) continue;
    const d = dist(e, p);
    if (d < bestD && d <= 8 && visible(game, e.x, e.y)) { best = e; bestD = d; }
  }
  return best;
}

/** End-of-run summary: death and victory both report the outcome. */
export function runSummary(game) {
  const q = game.world.quest;
  return {
    outcome: game.over === 'won' ? 'Came home' : game.over === 'dead' ? 'Died on the pass' : 'Still climbing',
    seed: game.seed,
    quest: q.title,
    questDone: q.done,
    turns: game.turn,
    kills: game.kills,
    regions: game.visited.size,
    gear: [...game.player.gear].map((g) => GEAR[g].name),
    cause: game.deathCause,
  };
}
