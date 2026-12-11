// main.js — input and screens. Keyboard turns only: arrows, WASD and vi
// keys move (bump to attack); [t]/[v] arm a throw or shove and wait for a
// direction; the rest are single keys. Seed comes from ?seed= so a run
// can be shared and replayed exactly.
import { newGame, act, say } from './engine.js';
import { drawMap, renderPanel, renderLog, titleHtml, helpHtml, endHtml, TILE, VIEW_W, VIEW_H } from './render.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
let seed = params.get('seed') || String(Math.floor(Math.random() * 90000) + 10000);
let game = newGame(seed);
let screen = 'title'; // title | play | help | end
let pending = null;   // 'throw' | 'shove' awaiting a direction

const canvas = document.getElementById('map');
canvas.width = TILE * VIEW_W;
canvas.height = TILE * VIEW_H;
canvas.style.width = `${TILE * VIEW_W}px`;
canvas.style.height = `${TILE * VIEW_H}px`;
const panel = document.getElementById('panel');
const logEl = document.getElementById('log');
const overlay = document.getElementById('overlay');

const shot = params.get('shot');
if (shot) {
  const staged = applyShot(game, shot);
  if (staged) screen = staged;
}

function refresh() {
  drawMap(canvas, game);
  renderPanel(panel, game);
  renderLog(logEl, game);
  if (screen === 'title') { overlay.innerHTML = titleHtml(game); overlay.style.display = 'flex'; }
  else if (screen === 'help') { overlay.innerHTML = helpHtml(); overlay.style.display = 'flex'; }
  else if (screen === 'end' || game.over) { overlay.innerHTML = endHtml(game); overlay.style.display = 'flex'; }
  else overlay.style.display = 'none';
}

function restart(newSeed) {
  seed = newSeed;
  game = newGame(seed);
  screen = 'play';
  pending = null;
  say(game, `Seed ${seed}. ${game.world.quest.title}: ${game.world.quest.goal}`);
  say(game, 'The clue stone (!) is east of you. It tells the truth.');
  const url = new URL(location.href);
  url.searchParams.set('seed', seed);
  url.searchParams.delete('shot');
  history.replaceState(null, '', url);
  refresh();
}

const KEY_DIRS = {
  ArrowUp: 'n', ArrowDown: 's', ArrowLeft: 'w', ArrowRight: 'e',
  w: 'n', s: 's', a: 'w', d: 'e',
  k: 'n', j: 's', h: 'w', l: 'e', y: 'nw', u: 'ne', b: 'sw', n: 'se',
  W: 'n', S: 's', A: 'w', D: 'e',
};

document.addEventListener('keydown', (ev) => {
  const key = ev.key;
  if (key.startsWith('Arrow') || key === ' ') ev.preventDefault();

  if (screen === 'title') {
    if (key === 'Enter') {
      screen = 'play';
      say(game, `Seed ${seed}. ${game.world.quest.title}: ${game.world.quest.goal}`);
      say(game, 'The clue stone (!) is east of you. It tells the truth.');
      refresh();
    } else if (key === 'n' || key === 'N') {
      restart(String(Math.floor(Math.random() * 90000) + 10000));
      screen = 'title';
      refresh();
    }
    return;
  }
  if (screen === 'help') {
    if (key === '?' || key === 'Escape' || key === 'Enter') { screen = 'play'; refresh(); }
    return;
  }
  if (game.over) {
    if (key === 'r' || key === 'R') restart(seed);
    else if (key === 'n' || key === 'N') restart(String(Math.floor(Math.random() * 90000) + 10000));
    return;
  }

  if (key === 'R') { restart(seed); return; }
  if (key === 'N') { restart(String(Math.floor(Math.random() * 90000) + 10000)); return; }
  if (key === '?') { screen = 'help'; refresh(); return; }

  const dir = KEY_DIRS[key];
  if (pending) {
    if (dir) act(game, { type: pending, dir });
    else say(game, 'Cancelled.');
    pending = null;
    refresh();
    return;
  }
  if (dir && key !== 'b' && key !== 'n') { act(game, { type: 'move', dir }); refresh(); return; }
  switch (key) {
    case '.': case ' ': act(game, { type: 'wait' }); break;
    case 'b': act(game, { type: 'brace' }); break;
    case 'e': act(game, { type: 'eat' }); break;
    case 'F': act(game, { type: 'flare' }); break;
    case 'r': act(game, { type: 'ring' }); break;
    case 't': pending = 'throw'; say(game, 'Throw a stone which way? (direction key)'); break;
    case 'v': pending = 'shove'; say(game, 'Shove which way? (direction key, 3 stamina)'); break;
    default: return;
  }
  refresh();
});

refresh();

// Mouse as a courtesy: click a neighbouring tile to step (or bump) that
// way; click the title to start. The keyboard remains the real interface.
canvas.addEventListener('click', (ev) => {
  if (screen === 'title') { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); return; }
  if (screen !== 'play' || game.over) return;
  const rect = canvas.getBoundingClientRect();
  const camX = Math.max(0, Math.min(75 - VIEW_W, game.player.x - Math.floor(VIEW_W / 2)));
  const camY = Math.max(0, Math.min(48 - VIEW_H, game.player.y - Math.floor(VIEW_H / 2)));
  const tx = camX + Math.floor((ev.clientX - rect.left) / TILE);
  const ty = camY + Math.floor((ev.clientY - rect.top) / TILE);
  const dx = Math.sign(tx - game.player.x), dy = Math.sign(ty - game.player.y);
  if (!dx && !dy) { act(game, { type: 'wait' }); refresh(); return; }
  const dir = (dy < 0 ? 'n' : dy > 0 ? 's' : '') + (dx > 0 ? 'e' : dx < 0 ? 'w' : '');
  const named = { n: 'n', s: 's', e: 'e', w: 'w', ne: 'ne', nw: 'nw', se: 'se', sw: 'sw' }[dir];
  if (named) { act(game, { type: 'move', dir: named }); refresh(); }
});

refresh();
