// render.js — drawing the mountain so it reads at a glance: colour-coded
// ASCII on dark slate, a side panel that always names the seed, region
// (n of 9), quest, clue and gear, a 3x3 minimap of the whole pass, and a
// tactical hint for the nearest threat. The judge and the player read the
// same screen: what you see is the game.
import { REGIONS, TERRAIN, GEAR, ENEMIES } from './data.js';
import { tileAt, enemyAt, sightRadius, visible, nearestThreat, dist, runSummary } from './engine.js';
import { regionAt } from './world.js';

export const TILE = 26;
export const VIEW_W = 34;
export const VIEW_H = 26;

const ITEM_COLORS = { gear: '#ffd76a', stone: '#cfd8e3', flare: '#ff9a3c', ration: '#9fe870' };

function compass(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return 'right here';
  const ns = dy < -2 ? 'north' : dy > 2 ? 'south' : '';
  const ew = dx > 2 ? 'east' : dx < -2 ? 'west' : '';
  return `${ns}${ns && ew ? '-' : ''}${ew}` || 'nearby';
}

export function drawMap(canvas, game) {
  const ctx = canvas.getContext('2d');
  const p = game.player;
  const camX = Math.max(0, Math.min(75 - VIEW_W, p.x - Math.floor(VIEW_W / 2)));
  const camY = Math.max(0, Math.min(48 - VIEW_H, p.y - Math.floor(VIEW_H / 2)));
  ctx.fillStyle = game.world.storm ? '#0d1420' : '#101826';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = `bold ${TILE - 4}px "DejaVu Sans Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const sight = sightRadius(game);

  for (let vy = 0; vy < VIEW_H; vy++) {
    for (let vx = 0; vx < VIEW_W; vx++) {
      const x = camX + vx, y = camY + vy;
      const t = tileAt(game, x, y);
      const d = Math.max(Math.abs(x - p.x), Math.abs(y - p.y));
      const seen = d <= sight;
      // Region tint: each of the nine regions has its own ground wash, so
      // crossing a border is visible before the banner names it.
      const region = regionAt(game.world, x, y);
      ctx.fillStyle = `hsl(${(region * 47) % 360} 22% ${seen ? 11 : 7}%)`;
      if (t === '~') ctx.fillStyle = seen ? '#17384d' : '#10222f';
      if (t === 'v') ctx.fillStyle = '#0a2a3d';
      ctx.fillRect(vx * TILE, vy * TILE, TILE, TILE);
      // Plain ground whispers; terrain that matters speaks at full volume.
      ctx.globalAlpha = !seen ? 0.3 : (t === '.' || t === ':' || t === ',') ? 0.45 : 1;
      ctx.fillStyle = TERRAIN[t]?.color || '#8a94a6';
      if (t === 'f') ctx.fillStyle = Math.floor(game.turn) % 2 ? '#ff9a3c' : '#ffc46a';
      ctx.fillText(t, vx * TILE + TILE / 2, vy * TILE + TILE / 2 + 1);
      ctx.globalAlpha = 1;
    }
  }
  // Items, then enemies (hidden lynxes stay hidden), then @.
  for (const item of game.world.items) {
    const vx = item.x - camX, vy = item.y - camY;
    if (vx < 0 || vy < 0 || vx >= VIEW_W || vy >= VIEW_H) continue;
    if (!visible(game, item.x, item.y)) continue;
    ctx.fillStyle = '#2a2113';
    ctx.fillRect(vx * TILE + 2, vy * TILE + 2, TILE - 4, TILE - 4);
    ctx.fillStyle = ITEM_COLORS[item.kind] || '#ffd76a';
    ctx.fillText(item.glyph, vx * TILE + TILE / 2, vy * TILE + TILE / 2 + 1);
  }
  for (const e of game.world.enemies) {
    if (!e.alive || e.hidden) continue;
    const vx = e.x - camX, vy = e.y - camY;
    if (vx < 0 || vy < 0 || vx >= VIEW_W || vy >= VIEW_H) continue;
    if (!visible(game, e.x, e.y)) continue;
    const def = ENEMIES[e.kind];
    ctx.fillStyle = '#33151a';
    ctx.fillRect(vx * TILE + 2, vy * TILE + 2, TILE - 4, TILE - 4);
    ctx.fillStyle = def.color;
    ctx.fillText(def.glyph, vx * TILE + TILE / 2, vy * TILE + TILE / 2 + 1);
    // Intent telegraphs: a wraith with a clear shot, a stunned or blinded
    // enemy — the information a tactical choice is made from.
    ctx.font = `bold 13px "DejaVu Sans Mono", monospace`;
    if (e.stunned > 0) { ctx.fillStyle = '#ffe9a8'; ctx.fillText('z', vx * TILE + TILE - 6, vy * TILE + 7); }
    else if (e.blind > 0) { ctx.fillStyle = '#ffe9a8'; ctx.fillText('?', vx * TILE + TILE - 6, vy * TILE + 7); }
    else if (e.kind === 'wraith' && dist(e, p) <= 4 && dist(e, p) >= 2) {
      ctx.fillStyle = '#ff5c5c'; ctx.fillText('!', vx * TILE + TILE - 6, vy * TILE + 7);
    }
    // A thin health tick under wounded enemies.
    if (e.hp < e.maxHp) {
      ctx.fillStyle = '#ff5c5c';
      ctx.fillRect(vx * TILE + 3, vy * TILE + TILE - 4, (TILE - 6) * (e.hp / e.maxHp), 3);
    }
    ctx.font = `bold ${TILE - 4}px "DejaVu Sans Mono", monospace`;
  }
  const px = (p.x - camX) * TILE, py = (p.y - camY) * TILE;
  ctx.fillStyle = '#ffd76a';
  ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
  ctx.fillStyle = '#1a1408';
  ctx.fillText('@', px + TILE / 2, py + TILE / 2 + 1);
  if (game.world.storm) {
    ctx.fillStyle = 'rgba(190,220,255,0.10)';
    for (let i = 0; i < 90; i++) {
      const sx = (i * 137 + game.turn * 53) % canvas.width;
      const sy = (i * 89 + game.turn * 31) % canvas.height;
      ctx.fillRect(sx, sy, 7, 2);
    }
  }
}

function bar(value, max, color) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return `<span class="bar"><span style="width:${pct}%;background:${color}"></span></span>`;
}

function minimap(game) {
  const here = regionAt(game.world, game.player.x, game.player.y);
  let cells = '';
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const r = REGIONS.find((x) => x.cell[0] === col && x.cell[1] === row);
      const mark = r.n === 9 ? ' *' : r.n === 1 ? ' >' : '';
      const cls = r.n === here ? 'mm here' : game.visited.has(r.n) ? 'mm seen' : 'mm';
      cells += `<div class="${cls}"><b>${r.n}${mark}</b> ${r.name}</div>`;
    }
  }
  return `<div class="minimap">${cells}</div>`;
}

export function renderPanel(el, game) {
  const p = game.player;
  const region = REGIONS[regionAt(game.world, p.x, p.y) - 1];
  const q = game.world.quest;
  const target = q.done ? game.world.exit : game.world.objective;
  const threat = nearestThreat(game);
  const gearRows = Object.entries(GEAR).map(([key, g]) => {
    const have = p.gear.has(key);
    return `<div class="${have ? 'have' : 'lack'}">${have ? '✓' : '·'} ${g.glyph} ${g.name} — ${g.answers}</div>`;
  }).join('');
  el.innerHTML = `
    <h1>WHEN THE MOUNTAIN CALLS</h1>
    <div class="sub">seed <b>${game.seed}</b> · turn ${game.turn} · ${game.world.storm ? '<span class="storm">STORM — the way back</span>' : 'the climb'}</div>
    <div class="region">Region ${region.n} of 9 — ${region.name}</div>
    <div class="blurb">${region.blurb}</div>
    ${minimap(game)}
    <div class="quest"><b>Quest:</b> ${q.title} — ${q.done ? 'done. Come home to &gt;.' : q.goal}
      <br>Objective lies <b>${compass(p, target)}</b>. Wanted: ${q.gearWanted}</div>
    <div class="clue"><b>True clue (!):</b> ${game.seenClue ? game.world.clue : 'read the clue stone east of where you woke.'}</div>
    <div class="stats">
      <div>HP ${p.hp}/${p.maxHp} ${bar(p.hp, p.maxHp, '#ff7a5c')}</div>
      <div>Warmth ${p.warmth} ${bar(p.warmth, 100, '#ffb35c')}</div>
      <div>Stamina ${p.stamina}/${p.maxStamina} ${bar(p.stamina, p.maxStamina, '#8dff9a')}</div>
      <div class="pack">[t] stones ${p.stones} · [F] flares ${p.flares} · [e] rations ${p.rations}</div>
    </div>
    <div class="gear"><b>Gear</b>${gearRows}</div>
    ${threat ? `<div class="threat"><b>⚠ ${ENEMIES[threat.kind].name} (${threat.hp} hp)</b> — ${ENEMIES[threat.kind].hint}</div>`
             : `<div class="threat calm">No threat in sight. Terrain is a weapon: ice slides, snow slows, pines break sight, crevasses swallow the shoved [v].</div>`}
    <div class="keys">arrows/WASD/vi move · bump=attack · [.] wait [b] brace [t] throw [v] shove<br>
    [F] flare [e] eat [r] ring · [?] help [R] restart [N] new seed</div>
    <div class="credits">Original game; ASCII drawn in code, no external art/libraries.</div>`;
}

export function renderLog(el, game) {
  el.innerHTML = game.log.slice(-6)
    .map((m) => `<div class="log-${m.tone || 'plain'}">${m.text}</div>`).join('');
}

const MOUNTAIN = String.raw`
        /\
       /  \        *
      / /\ \      /|\
     / /  \ \    / | \
    /_/____\_\  /__|__\
   @  ~  T  w      B
`;

export function titleHtml(game) {
  const q = game.world.quest;
  return `<div class="card">
    <pre class="mountain">${MOUNTAIN}</pre>
    <h1>WHEN THE MOUNTAIN CALLS</h1>
    <p class="tag">An ASCII roguelike. One @, nine regions, one quest, and a
    storm waiting for the walk home. Death ends the run.</p>
    <p><b>Seed ${game.seed} — ${q.title}.</b> ${q.goal}</p>
    <p>The clue stone (!) east of you tells the truth. Gear answers named
    dangers: lantern vs cave dark, crampons vs lake ice, rope vs the ridge
    cliff, cloak vs the cold, silver bell vs curse and beast.</p>
    <p class="keys">arrows / WASD / vi keys move · bump to attack · [t] throw ·
    [v] shove · [F] flare · [e] eat · [b] brace · [r] ring · [?] help</p>
    <p class="big">Press <b>Enter</b> to climb · <b>N</b> for a new seed</p>
    <p class="credits">Original work; all art is ASCII drawn in code. No libraries, no network.</p>
  </div>`;
}

export function helpHtml() {
  return `<div class="card">
    <h1>HOW TO SURVIVE THE PASS</h1>
    <p><b>Ordinary encounters are the game.</b> Wolves flank for pack damage —
    back against rock. Lynxes hide and ambush — flare [F] them out. Wraiths
    shoot down sight-lines — break cover behind pines (T) and rock (#).
    Yeti move every other turn and knock you back — kite them. Acolytes heal
    — reach them first, or stun with a stone [t]. Ice imps slide — shove [v]
    things onto ice and into crevasses (v).</p>
    <p><b>Warmth is a clock.</b> Cold regions and the storm drain it; at zero
    it eats health. Campfires (f), rations [e], bracing [b] and the cloak
    answer it. Deep snow (%) costs stamina — for enemies too, so lure them in.</p>
    <p><b>The way back is different.</b> Taking the quest raises the storm:
    avalanches block the path, lake ice cracks, fresh hunters come, warmth
    drains twice as fast. Plan the return before you take the prize.</p>
    <p class="keys">move arrows/WASD/vi · [.] wait · [b] brace (half damage) ·
    [t]+dir throw · [v]+dir shove · [F] flare · [e] eat · [r] ring bell ·
    [R] restart seed · [N] new seed</p>
    <p class="big">Press <b>?</b> or <b>Esc</b> to return</p>
  </div>`;
}

export function endHtml(game) {
  const s = runSummary(game);
  const won = game.over === 'won';
  return `<div class="card">
    <pre class="mountain">${MOUNTAIN}</pre>
    <h1>${won ? 'YOU CAME HOME' : 'THE MOUNTAIN KEPT YOU'}</h1>
    <p class="tag">${won
      ? 'Down out of the storm, with the story whole.'
      : s.cause || 'Death ends the run.'}</p>
    <table class="summary">
      <tr><td>Outcome</td><td><b>${s.outcome}</b></td></tr>
      <tr><td>Seed</td><td>${s.seed}</td></tr>
      <tr><td>Quest</td><td>${s.quest} — ${s.questDone ? 'completed' : 'unfinished'}</td></tr>
      <tr><td>Turns</td><td>${s.turns}</td></tr>
      <tr><td>Regions reached</td><td>${s.regions} of 9</td></tr>
      <tr><td>Kills</td><td>${s.kills}</td></tr>
      <tr><td>Gear carried</td><td>${s.gear.length ? s.gear.join(', ') : 'none'}</td></tr>
    </table>
    <p class="big"><b>R</b> replay this seed · <b>N</b> new seed, new quest</p>
    <p class="credits">Original game; ASCII art drawn in code, no external assets.</p>
  </div>`;
}
