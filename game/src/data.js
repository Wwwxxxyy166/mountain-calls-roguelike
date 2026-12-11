// data.js — the pass in tables: nine regions, terrain, gear, enemies, quests.
// The design rule of the game lives here: every ordinary enemy is a different
// tactical problem (pack flanking, hidden ambush, ranged line-of-sight, a
// slow tank you kite, a healer you must reach first), and every piece of
// gear answers one named danger of the mountain.

export const MAP_W = 75;
export const MAP_H = 48;
export const REGION_W = 25;
export const REGION_H = 16;

// The nine regions in walking order. They sit in a 3x3 snake: you climb
// east along the bottom, west through the middle, east across the top, and
// the far slope (9) is as far from home as the map allows. `cell` is the
// [column, row] of the region on that 3x3 grid (row 0 is the top).
export const REGIONS = [
  { n: 1, name: 'Foothills', cell: [0, 2], cold: 0, dark: false,
    blurb: 'Grass, standing stones, the way home.',
    floor: '.', scatter: [',', ',', 'T', '#'], density: 0.10,
    foes: ['wolf'] },
  { n: 2, name: 'Pinewood', cell: [1, 2], cold: 1, dark: false,
    blurb: 'Pines break sight-lines. Things nest in them.',
    floor: '.', scatter: ['T', 'T', 'T', '#', ','], density: 0.22,
    foes: ['wolf', 'wolf', 'lynx'] },
  { n: 3, name: 'The Scree', cell: [2, 2], cold: 1, dark: false,
    blurb: 'Loose rock, deep drifts, a long view for wraiths.',
    floor: '.', scatter: ['#', '#', '%', '%', 'T'], density: 0.16,
    foes: ['wraith', 'wolf', 'yeti'] },
  { n: 4, name: 'Frozen Lake', cell: [2, 1], cold: 2, dark: false,
    blurb: 'Bare ice. Without crampons you slide — so do they.',
    floor: '~', scatter: ['~', '~', '%', '#'], density: 0.12,
    foes: ['imp', 'wraith', 'wolf'] },
  { n: 5, name: 'Ice Cave', cell: [1, 1], cold: 2, dark: true,
    blurb: 'Dark past arm\u2019s reach unless your lantern is lit.',
    floor: ':', scatter: ['#', '#', '#', '~'], density: 0.24,
    foes: ['lynx', 'imp', 'wraith'] },
  { n: 6, name: 'The Ridge', cell: [0, 1], cold: 3, dark: false,
    blurb: 'Wind that eats warmth, and a cliff only a rope crosses.',
    floor: '%', scatter: ['#', '%', '%', 'T'], density: 0.15,
    foes: ['yeti', 'wraith', 'wolf'] },
  { n: 7, name: 'Old Shrine', cell: [0, 0], cold: 2, dark: false,
    blurb: 'Bells, acolytes, and a fire that still remembers you.',
    floor: '.', scatter: ['T', '#', ',', '%'], density: 0.13,
    foes: ['acolyte', 'wolf', 'lynx'] },
  { n: 8, name: 'The Summit', cell: [1, 0], cold: 3, dark: false,
    blurb: 'Crevasses and thin air. Everything here is patient.',
    floor: '%', scatter: ['#', '%', 'v', 'v'], density: 0.16,
    foes: ['yeti', 'wraith', 'imp'] },
  { n: 9, name: 'Far Slope', cell: [2, 0], cold: 3, dark: false,
    blurb: 'Where the quest waits, whatever the seed chose.',
    floor: '%', scatter: ['#', 'T', '%', 'v'], density: 0.15,
    foes: ['wolf', 'acolyte', 'yeti', 'wraith'] },
];

// Terrain glyphs. `block` stops movement, `cover` blocks sight (so a pine
// or a rock is a wall you can hide from a wraith behind), `cost` is stamina.
export const TERRAIN = {
  '.': { name: 'ground', color: '#8a94a6' },
  ',': { name: 'grass', color: '#7fae6d' },
  '=': { name: 'the pass path', color: '#c9b18c' },
  ':': { name: 'cave floor', color: '#6d7b8f' },
  'T': { name: 'pine (cover)', color: '#3f9e5f', block: true, cover: true },
  '#': { name: 'rock (cover)', color: '#aab4c4', block: true, cover: true },
  '~': { name: 'ice — you slide', color: '#9fdcff' },
  '%': { name: 'deep snow — slow', color: '#e8f2ff', cost: 2 },
  '^': { name: 'cliff — needs rope', color: '#ffb35c', block: true, rope: true },
  'v': { name: 'crevasse — falling hurts', color: '#5cc8ff', hazard: 4 },
  'f': { name: 'campfire — warmth', color: '#ff9a3c' },
  'S': { name: 'shrine — heal once', color: '#ffd76a' },
  '!': { name: 'clue stone', color: '#ffe9a8' },
  '>': { name: 'the way home', color: '#8dff9a' },
  '*': { name: 'quest mark', color: '#ff5ce1' },
  'X': { name: 'avalanche rubble', color: '#d8c9a3', block: true, cover: true },
};

// Gear: each piece is found before the danger it answers, and the checklist
// in the side panel names the danger, so skipping a piece is a choice with
// a known price rather than a surprise.
export const GEAR = {
  lantern:  { glyph: '(', name: 'lantern', region: 2,
              answers: 'vs cave dark (5)' },
  axe:      { glyph: '/', name: 'ice axe', region: 3,
              answers: '+2 dmg, grip on ice' },
  crampons: { glyph: ']', name: 'crampons', region: 3,
              answers: 'no sliding on ice (4)' },
  cloak:    { glyph: '[', name: 'warm cloak', region: 5,
              answers: 'halves warmth loss' },
  rope:     { glyph: '&', name: 'rope', region: 5,
              answers: 'crosses ridge cliff (6)' },
  bell:     { glyph: 'o', name: 'silver bell', region: 7,
              answers: 'curse & beast [r]ing' },
};

// Enemies are behaviours first, hit points second. `hint` is shown in the
// panel when one is near: the game teaches its tactics out loud.
export const ENEMIES = {
  wolf: { glyph: 'w', name: 'wolf', hp: 6, dmg: 2, color: '#d7dde8',
          behaviour: 'pack',
          hint: 'Wolves flank (+2 dmg per packmate beside you). Back to rock/pine, or stone [t] the pack apart.' },
  lynx: { glyph: 'l', name: 'lynx', hp: 5, dmg: 3, color: '#ffb35c',
          behaviour: 'ambusher',
          hint: 'Lynxes hide, then ambush for double. Flare [F] reveals them.' },
  wraith: { glyph: 'W', name: 'snow wraith', hp: 5, dmg: 2, color: '#bfe9ff',
            behaviour: 'ranged', range: 4,
            hint: 'Wraiths shoot down sight-lines. Break cover behind T/#, or close diagonally.' },
  imp: { glyph: 'i', name: 'ice imp', hp: 4, dmg: 2, color: '#7ce7ff',
         behaviour: 'skater',
         hint: 'Imps slide and strike from ice. Lure onto snow; shove [v] into crevasses.' },
  yeti: { glyph: 'Y', name: 'yeti', hp: 15, dmg: 4, color: '#ffffff',
          behaviour: 'tank',
          hint: 'Yeti: slow, heavy, knockback. Kite it — strike, step away.' },
  acolyte: { glyph: 'a', name: 'acolyte', hp: 6, dmg: 1, color: '#ffd76a',
             behaviour: 'healer',
             hint: 'Acolytes heal allies. Reach/stun [t] the healer first.' },
  beast: { glyph: 'B', name: 'the Hollow Bear', hp: 26, dmg: 4, color: '#ff7a5c',
           behaviour: 'beast',
           hint: 'Ring the bell [r]: wounds it; at half strength, ring again to rout it.' },
};

// Exactly one quest per seed. The clue stone in the Foothills always tells
// the truth about which one, where, and what gear it wants.
export const QUESTS = {
  relic: {
    title: 'Recover the relic',
    goal: 'Take the Sun Relic (*) on the Far Slope, then come home.',
    gearWanted: 'crampons + lantern.',
  },
  curse: {
    title: 'Break the curse',
    goal: 'Ring the silver bell at the cursed altar (*) on the Far Slope, then come home.',
    gearWanted: 'silver bell (region 7), or the altar stays silent.',
  },
  beast: {
    title: 'Drive out the beast',
    goal: 'Drive the Hollow Bear (B) from the Far Slope, then come home.',
    gearWanted: 'silver bell (region 7): ring [r] to rout it.',
  },
};
