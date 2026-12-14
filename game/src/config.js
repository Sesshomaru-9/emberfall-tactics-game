// Emberfall Tactics — data: classes, terrain, and the three campaign maps.
// Everything is original: names, numbers, maps and art direction live here
// and in render.js; no external asset is ever loaded.

export const W = 1280;
export const H = 720;
export const COLS = 11;
export const ROWS = 8;
export const TILE = 72;
export const BOARD_X = 36;
export const BOARD_Y = 104;

// Terrain codes used by the map strings below.
//   . plain   f forest   h hill   w water   r ruin/wall   + fort   b bridge
export const TERRAIN = {
  '.': { name: 'Meadow', move: 1, def: 0, avoid: 0, pass: true, blurb: 'Open ground. No bonus.' },
  f: { name: 'Pine Forest', move: 2, def: 2, avoid: 15, pass: true, blurb: '+2 DEF, +15 avoid. Costs 2 to enter.' },
  h: { name: 'High Hill', move: 2, def: 1, avoid: 10, pass: true, blurb: '+1 DEF, +10 avoid, +1 range for bows & magic.' },
  w: { name: 'River', move: 99, def: 0, avoid: 0, pass: false, blurb: 'Impassable water. Use a bridge.' },
  r: { name: 'Old Ruin', move: 99, def: 0, avoid: 0, pass: false, blurb: 'Broken walls. Impassable, blocks nobody\'s arrows.' },
  '+': { name: 'Lantern Fort', move: 1, def: 3, avoid: 20, pass: true, heal: 4, blurb: '+3 DEF, +20 avoid, heals 4 HP each round.' },
  b: { name: 'Plank Bridge', move: 1, def: 0, avoid: 0, pass: true, blurb: 'A creaking bridge over the river.' },
};

// Hero classes. minR/maxR = attack range in Manhattan tiles.
export const HEROES = [
  { id: 'bram', name: 'Bram', cls: 'Lantern Knight', icon: 'sword', hp: 30, atk: 11, def: 5, spd: 5, mov: 4, minR: 1, maxR: 1, crit: 8,
    color: '#f2b64f', dark: '#8a5a1d', skin: '#f4c99b', hair: '#5b3a1e',
    ability: { name: 'Shield Bash', cd: 3, desc: 'Strike for 70% damage and STUN: the foe skips its next turn.' },
    quote: 'Hold the lantern line!' },
  { id: 'wren', name: 'Wren', cls: 'Thorn Archer', icon: 'bow', hp: 22, atk: 10, def: 2, spd: 9, mov: 5, minR: 2, maxR: 3, crit: 18,
    color: '#57c785', dark: '#256b45', skin: '#e8b08a', hair: '#2e4a2f',
    ability: { name: 'Volley', cd: 3, desc: 'Rain arrows on a foe and every enemy beside it for 65% damage.' },
    quote: 'One breath, one arrow.' },
  { id: 'mira', name: 'Mira', cls: 'Ember Mage', icon: 'staff', hp: 20, atk: 13, def: 1, spd: 6, mov: 4, minR: 1, maxR: 2, crit: 12,
    color: '#e2603f', dark: '#7e2c18', skin: '#f7d3ae', hair: '#a8321f',
    ability: { name: 'Ember Nova', cd: 4, desc: 'Blast a tile: full damage to the foe there, half to its neighbours.' },
    quote: 'The dark hates a spark.' },
  { id: 'sol', name: 'Sol', cls: 'Dawn Cleric', icon: 'mace', hp: 24, atk: 7, def: 3, spd: 7, mov: 4, minR: 1, maxR: 2, crit: 5, heal: 12,
    color: '#f6e3a1', dark: '#a8842c', skin: '#c98a5e', hair: '#f2ead8',
    ability: { name: 'Dawn Mend', cd: 3, desc: 'Heal an ally in range 3 for 18 HP and cleanse stun.' },
    quote: 'Dawn always answers.' },
  { id: 'pip', name: 'Pip', cls: 'River Scout', icon: 'dagger', hp: 24, atk: 9, def: 3, spd: 11, mov: 6, minR: 1, maxR: 1, crit: 22,
    color: '#4fb3c9', dark: '#1f5f73', skin: '#f0bd93', hair: '#173f52',
    ability: { name: 'Slip Away', cd: 3, desc: 'Strike, then dash up to 3 extra tiles to safety.' },
    quote: 'Catch me if the river lets you.' },
];

export const FOES = {
  imp:    { cls: 'Thorn Imp', icon: 'claw', hp: 18, atk: 8, def: 1, spd: 8, mov: 5, minR: 1, maxR: 1, crit: 10, color: '#8fd14f', dark: '#3f6b1e', skin: '#b7e28a', hair: '#2c4a14', xp: 34 },
  brute:  { cls: 'Rust Brute', icon: 'axe', hp: 36, atk: 12, def: 4, spd: 3, mov: 3, minR: 1, maxR: 1, crit: 6, color: '#c97b4a', dark: '#6e3a1c', skin: '#d99a6c', hair: '#40240f', xp: 52 },
  acolyte:{ cls: 'Hex Acolyte', icon: 'hex', hp: 19, atk: 11, def: 1, spd: 6, mov: 4, minR: 1, maxR: 2, crit: 10, color: '#9a6ee0', dark: '#4a2a7e', skin: '#d9c6f5', hair: '#2a1748', xp: 46 },
  darter: { cls: 'Dart Skitter', icon: 'dart', hp: 20, atk: 9, def: 2, spd: 10, mov: 5, minR: 2, maxR: 2, crit: 15, color: '#e0c34f', dark: '#7e6414', skin: '#f2df9a', hair: '#57430c', xp: 42 },
  warden: { cls: 'Stone Warden', icon: 'hammer', hp: 46, atk: 13, def: 7, spd: 2, mov: 3, minR: 1, maxR: 1, crit: 5, color: '#8d99ae', dark: '#3d4657', skin: '#c3cad6', hair: '#232a36', xp: 90 },
  warlord:{ cls: 'Gloom Warlord', icon: 'blade', hp: 52, atk: 15, def: 6, spd: 7, mov: 4, minR: 1, maxR: 1, crit: 14, color: '#e04f6e', dark: '#6e1730', skin: '#f2b8c6', hair: '#1c0a12', xp: 140 },
};

// Three hand-built maps. Heroes start on the left, foes hold the right.
// Objective on every map: defeat every foe before your company falls.
export const MAPS = [
  {
    name: 'Map 1 · Ember Ford',
    intro: 'Thorn imps have seized the ford. Cross the river and drive them off!',
    par: 6,
    rows: [
      '..f...w..f.',
      '.f....w....',
      '....h.b..f.',
      '..f...w....',
      '.+....w..h.',
      '....f.b....',
      '..h...w.f..',
      '.f....w....',
    ],
    heroes: [[1, 1], [0, 3], [1, 5], [0, 6], [2, 3]],
    foes: [
      ['imp', 8, 1], ['imp', 9, 4], ['darter', 10, 2],
      ['brute', 8, 6], ['imp', 7, 3], ['acolyte', 10, 6],
    ],
  },
  {
    name: 'Map 2 · Ruins of the Bell',
    intro: 'Hex acolytes ring the old bell. Break their circle among the ruins!',
    par: 8,
    rows: [
      '.f..r...f..',
      '....r..h...',
      '..h....r.f.',
      '.f..++....r',
      '....++..f..',
      '..r....h...',
      '.f..r....f.',
      '....f..r...',
    ],
    heroes: [[1, 1], [0, 3], [1, 6], [0, 5], [2, 4]],
    foes: [
      ['imp', 8, 0], ['acolyte', 9, 2], ['brute', 8, 4], ['darter', 10, 5],
      ['acolyte', 7, 6], ['imp', 9, 7], ['warden', 10, 3], ['imp', 6, 2],
    ],
  },
  {
    name: 'Map 3 · Gloomkeep Gate',
    intro: 'The Gloom Warlord waits at the gate. End the long night, Lantern Company!',
    par: 9,
    rows: [
      '..f.w...r..',
      '.h..w.f....',
      '....b...h.f',
      '.f..w..++..',
      '....w..++r.',
      '..h.b......',
      '.f..w..f.h.',
      '....w...f..',
    ],
    heroes: [[1, 1], [0, 3], [1, 6], [0, 5], [2, 4]],
    foes: [
      ['darter', 8, 1], ['brute', 7, 3], ['acolyte', 9, 2], ['imp', 7, 5],
      ['warden', 8, 6], ['acolyte', 10, 6], ['imp', 9, 0], ['warlord', 9, 4],
      ['brute', 10, 3],
    ],
  },
];

export const TIPS = [
  'Forest and forts blunt enemy blades: +DEF and +avoid.',
  'A hill stretches bow and magic range by one tile.',
  'Foes counterattack when you strike inside their range.',
  'Sol heals instead of attacking an ally — click a hurt friend.',
  'Abilities recharge over rounds. Save Ember Nova for a crowd.',
  'Stunned foes skip a turn. Bram\'s Shield Bash buys breathing room.',
  'Pip moves far and crits often. Scout the flank, then Slip Away.',
];
