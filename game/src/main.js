// Emberfall Tactics — a complete turn-based tactics campaign.
// Five lantern heroes, three hand-built maps, terrain, abilities,
// counterattacks, XP levels and a scoring enemy AI. Mouse + keyboard,
// fully offline, no assets: every sprite is drawn in render.js.
import {
  W, H, COLS, ROWS, TILE, BOARD_X, BOARD_Y, TERRAIN, HEROES, FOES, MAPS, TIPS,
} from './config.js';
import { makeRng, clamp, dist, key } from './random.js';
import { ensureAudio, toggleMute, isMuted, sfx } from './audio.js';
import { rr, panel, wrapText, drawTile, drawUnit, drawHpBar, tileCX, tileCY } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261213;
const shot = params.get('shot');
let rng = makeRng(seed);

const PANEL_X = 848;
const PANEL_W = W - PANEL_X - 24;

const S = {
  screen: 'menu', // menu | play | mapclear | victory | defeat
  help: false,
  mapIdx: 0,
  units: [],
  round: 1,
  phase: 'player', // player | enemy | over
  busy: false,
  selected: null,
  mode: 'idle', // idle | action | ability | dash
  moveTiles: new Map(),
  hover: { x: -1, y: -1 },
  cursor: { x: 1, y: 1 },
  mouse: { x: 0, y: 0 },
  buttons: [],
  log: [],
  floaters: [],
  particles: [],
  projectiles: [],
  score: 0,
  kills: 0,
  totalRounds: 0,
  progress: {}, // heroId -> {level, xp, bonus:{hp,atk,def,spd}}
  snapshot: null,
  banner: null, // {text, sub, until}
  shake: 0,
  preMove: null,
  levelUps: [],
  startedAt: Date.now(),
};

for (const h of HEROES) S.progress[h.id] = { level: 1, xp: 0, bonus: { hp: 0, atk: 0, def: 0, spd: 0 } };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (u) => u && u.hp > 0;
const heroes = () => S.units.filter((u) => u.team === 'hero' && alive(u));
const foes = () => S.units.filter((u) => u.team === 'foe' && alive(u));
const unitAt = (x, y) => S.units.find((u) => alive(u) && u.x === x && u.y === y);
const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const terrainAt = (x, y) => TERRAIN[MAPS[S.mapIdx].rows[y][x]];
const terrainCode = (x, y) => MAPS[S.mapIdx].rows[y][x];

function announce(text) { statusEl.textContent = text; }
function log(msg) {
  S.log.unshift(msg);
  S.log = S.log.slice(0, 5);
}
function banner(text, sub = '', ms = 1500) {
  S.banner = { text, sub, until: performance.now() + ms };
}

// ---------- setup ----------
function spawnHero(def, x, y) {
  const p = S.progress[def.id];
  const maxHp = def.hp + p.bonus.hp;
  return {
    ...def, team: 'hero', x, y, px: tileCX(x), py: tileCY(y),
    maxHp, hp: maxHp, atk: def.atk + p.bonus.atk, def: def.def + p.bonus.def,
    spd: def.spd + p.bonus.spd, level: p.level, xp: p.xp,
    acted: false, cd: 0, stunned: false, flash: 0, seed: rng(),
  };
}

function spawnFoe(kind, x, y, idx) {
  const def = FOES[kind];
  const scale = S.mapIdx; // later maps hit harder
  const maxHp = def.hp + scale * 4;
  const names = {
    imp: 'Thorn Imp', brute: 'Rust Brute', acolyte: 'Hex Acolyte',
    darter: 'Dart Skitter', warden: 'Stone Warden', warlord: 'Gloom Warlord',
  };
  return {
    ...def, id: kind + '-' + idx, name: names[kind], kind, team: 'foe', x, y,
    px: tileCX(x), py: tileCY(y), maxHp, hp: maxHp,
    atk: def.atk + scale, level: 1 + scale,
    acted: false, cd: 0, stunned: false, flash: 0, seed: rng(),
  };
}

function startMap(idx, keepScore = true) {
  S.mapIdx = idx;
  S.round = 1;
  S.phase = 'player';
  S.busy = false;
  S.selected = null;
  S.mode = 'idle';
  S.moveTiles = new Map();
  S.floaters = []; S.particles = []; S.projectiles = [];
  S.levelUps = [];
  if (!keepScore) { S.score = 0; S.kills = 0; S.totalRounds = 0; }
  const map = MAPS[idx];
  S.units = [
    ...HEROES.map((h, i) => spawnHero(h, map.heroes[i][0], map.heroes[i][1])),
    ...map.foes.map((f, i) => spawnFoe(f[0], f[1], f[2], i)),
  ];
  S.snapshot = {
    progress: JSON.parse(JSON.stringify(S.progress)),
    score: S.score, kills: S.kills, totalRounds: S.totalRounds,
  };
  S.screen = 'play';
  S.help = false;
  log(map.name + ' — defeat every foe!');
  banner(map.name, map.intro, 2100);
  announce(map.name + '. ' + map.intro);
  const first = heroes()[0];
  if (first) selectUnit(first);
}

function startCampaign() {
  rng = makeRng(seed);
  for (const h of HEROES) S.progress[h.id] = { level: 1, xp: 0, bonus: { hp: 0, atk: 0, def: 0, spd: 0 } };
  S.startedAt = Date.now();
  startMap(0, false);
}

// ---------- movement & range ----------
function reachable(u, budget = u.mov) {
  // Dijkstra over terrain costs. Allies may be passed through, foes block.
  const best = new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, prev: null }]]);
  const queue = [{ x: u.x, y: u.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const t = terrainAt(nx, ny);
      if (!t.pass) continue;
      const occ = unitAt(nx, ny);
      if (occ && occ.team !== u.team) continue;
      const cost = cur.cost + t.move;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x: nx, y: ny, cost, prev: key(cur.x, cur.y) });
        queue.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot stop on an occupied tile (except own start).
  for (const [k, v] of [...best]) {
    const occ = unitAt(v.x, v.y);
    if (occ && occ !== u) best.delete(k);
  }
  return best;
}

function pathTo(tiles, x, y) {
  const path = [];
  let k = key(x, y);
  while (k && tiles.has(k)) {
    const node = tiles.get(k);
    path.unshift({ x: node.x, y: node.y });
    k = node.prev;
  }
  return path;
}

function rangeOf(u, x = u.x, y = u.y) {
  let maxR = u.maxR;
  if (terrainCode(x, y) === 'h' && u.maxR >= 2) maxR += 1; // hill stretches ranged attacks
  return { minR: u.minR, maxR };
}

function canHit(u, target, x = u.x, y = u.y) {
  const d = dist(x, y, target.x, target.y);
  const r = rangeOf(u, x, y);
  return d >= r.minR && d <= r.maxR;
}

function targetsFrom(u, x = u.x, y = u.y) {
  return foes().filter((f) => canHit(u, f, x, y));
}

function healTargets(u, range = 2) {
  if (!u.heal && range === 2) return [];
  return heroes().filter((h) => h.hp < h.maxHp && dist(u.x, u.y, h.x, h.y) <= range && dist(u.x, u.y, h.x, h.y) >= (range === 2 ? 1 : 0));
}

// ---------- combat math ----------
function forecast(att, def, mult = 1) {
  const t = terrainAt(def.x, def.y);
  const dmg = Math.max(1, Math.round((att.atk - (def.def + t.def)) * mult));
  const hit = clamp(92 - t.avoid + (att.spd - def.spd), 55, 98);
  return { dmg, hit, crit: att.crit };
}

function addFloater(x, y, text, color = '#fff', big = false) {
  S.floaters.push({ x, y, text, color, big, born: performance.now() });
}

function burst(cx, cy, color, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const v = speed * (0.35 + rng() * 0.85);
    S.particles.push({
      x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      life: 0.55 + rng() * 0.4, age: 0, color, size: 2 + rng() * 3.4,
    });
  }
}

async function animateMove(u, path) {
  for (const step of path.slice(1)) {
    const fromX = u.px, fromY = u.py;
    const toX = tileCX(step.x), toY = tileCY(step.y);
    const t0 = performance.now();
    while (performance.now() - t0 < 115) {
      const t = (performance.now() - t0) / 115;
      u.px = fromX + (toX - fromX) * t;
      u.py = fromY + (toY - fromY) * t - Math.sin(t * Math.PI) * 7;
      await sleep(16);
    }
    u.x = step.x; u.y = step.y; u.px = toX; u.py = toY;
  }
}

async function animateAttack(att, def) {
  const ranged = dist(att.x, att.y, def.x, def.y) > 1 || att.maxR > 1;
  if (ranged) {
    sfx[att.icon === 'bow' || att.icon === 'dart' ? 'bow' : 'magic']();
    const p = { x: att.px, y: att.py - 22, tx: def.px, ty: def.py - 16, t: 0, color: att.color, magic: att.icon === 'staff' || att.icon === 'hex' };
    S.projectiles.push(p);
    while (p.t < 1) { p.t = Math.min(1, p.t + 0.09); await sleep(16); }
    S.projectiles = S.projectiles.filter((q) => q !== p);
  } else {
    sfx.sword();
    const ox = att.px, oy = att.py;
    const dx = (def.px - ox) * 0.38, dy = (def.py - oy) * 0.38;
    for (let i = 0; i <= 5; i++) { att.px = ox + dx * (i / 5); att.py = oy + dy * (i / 5); await sleep(16); }
    for (let i = 5; i >= 0; i--) { att.px = ox + dx * (i / 5); att.py = oy + dy * (i / 5); await sleep(16); }
    att.px = ox; att.py = oy;
  }
}

function gainXp(u, amount) {
  if (u.team !== 'hero' || !alive(u)) return;
  const p = S.progress[u.id];
  p.xp += amount;
  u.xp = p.xp;
  while (p.xp >= 100) {
    p.xp -= 100;
    p.level += 1;
    p.bonus.hp += 3; p.bonus.atk += 1;
    if (p.level % 2 === 0) p.bonus.def += 1; else p.bonus.spd += 1;
    u.level = p.level; u.xp = p.xp;
    u.maxHp += 3; u.hp = Math.min(u.maxHp, u.hp + 8);
    u.atk += 1;
    if (p.level % 2 === 0) u.def += 1; else u.spd += 1;
    S.levelUps.push(u.name + ' reached Lv ' + p.level + '!');
    addFloater(u.px, u.py - 58, 'LEVEL UP!', '#ffd75e', true);
    burst(u.px, u.py - 20, '#ffd75e', 26, 160);
    sfx.level();
    log(u.name + ' reached level ' + p.level + '!');
  }
}

// One strike. Returns true if the defender died.
async function strike(att, def, mult = 1, opts = {}) {
  await animateAttack(att, def);
  const f = forecast(att, def, mult);
  if (rng() * 100 > f.hit && !opts.sure) {
    addFloater(def.px, def.py - 52, 'MISS', '#cfe3ff', true);
    sfx.miss();
    log(att.name + ' missed ' + def.name + '.');
    gainXp(att, 6);
    return false;
  }
  const crit = rng() * 100 < f.crit;
  const variance = Math.floor(rng() * 4) - 1; // -1..+2
  let dmg = Math.max(1, f.dmg + variance);
  if (crit) dmg = Math.round(dmg * 1.6);
  def.hp = Math.max(0, def.hp - dmg);
  def.flash = 1;
  S.shake = crit ? 7 : 3.5;
  addFloater(def.px, def.py - 54, (crit ? 'CRIT ' : '') + '-' + dmg, crit ? '#ffd75e' : '#ff8a7a', crit);
  burst(def.px, def.py - 18, crit ? '#ffd75e' : '#ff9a7a', crit ? 26 : 15);
  sfx[crit ? 'crit' : 'hit']();
  log(att.name + ' hits ' + def.name + ' for ' + dmg + (crit ? ' (crit!)' : '') + '.');
  if (att.team === 'hero') S.score += dmg * 2 + (crit ? 15 : 0);
  if (def.hp <= 0) {
    addFloater(def.px, def.py - 78, 'DEFEATED', '#fff', true);
    burst(def.px, def.py - 16, def.color, 34, 190);
    sfx.die();
    log(def.name + ' is defeated!');
    if (def.team === 'foe') { S.kills += 1; S.score += 60 + (def.xp || 30); }
    gainXp(att, def.xp || 30);
    await sleep(340);
    return true;
  }
  gainXp(att, 14);
  await sleep(260);
  return false;
}

async function counterIfAble(att, def) {
  if (!alive(def) || !alive(att) || def.stunned) return;
  if (!canHit(def, att)) return;
  log(def.name + ' counterattacks!');
  await strike(def, att, 0.7);
}

function checkEnd() {
  if (S.screen !== 'play') return true;
  if (foes().length === 0) {
    S.totalRounds += S.round;
    const parBonus = Math.max(0, (MAPS[S.mapIdx].par + 2 - S.round)) * 40;
    S.score += 200 + parBonus;
    sfx.win();
    if (S.mapIdx >= MAPS.length - 1) {
      S.screen = 'victory';
      announce('Victory! The Lantern Company saved Emberfall.');
    } else {
      S.screen = 'mapclear';
      announce('Map cleared!');
    }
    return true;
  }
  if (heroes().length === 0) {
    S.screen = 'defeat';
    sfx.lose();
    announce('Defeat. The lanterns go dark.');
    return true;
  }
  return false;
}

// ---------- player actions ----------
function selectUnit(u) {
  S.selected = u;
  S.mode = 'idle';
  S.preMove = null;
  S.moveTiles = u && u.team === 'hero' && !u.acted ? reachable(u) : new Map();
  if (u) { S.cursor = { x: u.x, y: u.y }; sfx.select(); }
}

function finishHero(u) {
  u.acted = true;
  S.selected = null;
  S.mode = 'idle';
  S.moveTiles = new Map();
  S.preMove = null;
  if (checkEnd()) return;
  const next = heroes().find((h) => !h.acted);
  if (next) selectUnit(next);
  else {
    log('All heroes acted — enemy phase!');
    setTimeout(() => { if (S.screen === 'play' && S.phase === 'player' && !S.busy) enemyPhase(); }, 450);
  }
}

async function heroAttack(u, target) {
  S.busy = true;
  const died = await strike(u, target, 1);
  if (!died) await counterIfAble(u, target);
  S.busy = false;
  finishHero(u);
}

async function heroHeal(u, target, amount) {
  S.busy = true;
  sfx.heal();
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  target.stunned = false;
  addFloater(target.px, target.py - 54, '+' + healed + ' HP', '#8affa1', true);
  burst(target.px, target.py - 24, '#8affa1', 22, 110);
  log(u.name + ' heals ' + target.name + ' for ' + healed + ' HP.');
  S.score += healed;
  gainXp(u, 18);
  await sleep(420);
  S.busy = false;
  finishHero(u);
}

async function heroAbility(u, target) {
  S.busy = true;
  u.cd = u.ability.cd;
  const id = u.id;
  if (id === 'bram') {
    const died = await strike(u, target, 0.7);
    if (!died && alive(target)) {
      target.stunned = true;
      addFloater(target.px, target.py - 80, 'STUNNED', '#ffe28a', true);
      log(target.name + ' is stunned and will skip a turn!');
      await sleep(320);
    }
    S.busy = false; finishHero(u);
  } else if (id === 'wren') {
    const splash = foes().filter((f) => f !== target && dist(f.x, f.y, target.x, target.y) === 1);
    await strike(u, target, 0.85);
    for (const f of splash) if (alive(f)) await strike(u, f, 0.65);
    S.busy = false; finishHero(u);
  } else if (id === 'mira') {
    const splash = foes().filter((f) => f !== target && dist(f.x, f.y, target.x, target.y) === 1);
    burst(target.px, target.py - 18, '#ff9a3f', 42, 230);
    S.shake = 8;
    await strike(u, target, 1.15, { sure: true });
    for (const f of splash) if (alive(f)) await strike(u, f, 0.55, { sure: true });
    S.busy = false; finishHero(u);
  } else if (id === 'sol') {
    S.busy = false;
    await heroHeal(u, target, 18);
  } else if (id === 'pip') {
    await strike(u, target, 0.9); // Slip Away: no counter, then dash
    S.busy = false;
    if (checkEnd()) return;
    if (!alive(u)) { finishHero(u); return; }
    S.selected = u;
    S.mode = 'dash';
    S.moveTiles = reachable(u, 3);
    log('Pip dashes away — click a tile (or Wait).');
    announce('Pip can dash up to 3 tiles.');
  }
}

async function moveSelectedTo(x, y) {
  const u = S.selected;
  const path = pathTo(S.moveTiles, x, y);
  if (!path.length) return;
  S.busy = true;
  sfx.move();
  if (S.mode === 'dash') {
    await animateMove(u, path);
    S.busy = false;
    finishHero(u);
    return;
  }
  S.preMove = { x: u.x, y: u.y };
  await animateMove(u, path);
  S.busy = false;
  S.mode = 'action';
  S.moveTiles = new Map();
  log(u.name + ' moves. Attack, heal, use ability, or Wait.');
}

function undoMove() {
  const u = S.selected;
  if (!u || !S.preMove || S.mode !== 'action') return;
  u.x = S.preMove.x; u.y = S.preMove.y;
  u.px = tileCX(u.x); u.py = tileCY(u.y);
  S.preMove = null;
  S.mode = 'idle';
  S.moveTiles = reachable(u);
  sfx.select();
}

// ---------- enemy AI ----------
function aiPlan(u) {
  const tiles = reachable(u);
  let best = null;
  for (const node of tiles.values()) {
    const t = terrainAt(node.x, node.y);
    for (const target of heroes()) {
      if (!canHit(u, target, node.x, node.y)) continue;
      const f = forecast(u, target);
      const expected = f.dmg * (f.hit / 100);
      let score = expected * 3 + t.def * 2 + t.avoid * 0.08 - node.cost * 0.4;
      if (f.dmg >= target.hp) score += 90; // secure the kill
      if (target.heal) score += 14; // hunt the cleric
      if (target.hp < target.maxHp * 0.4) score += 12;
      // Counterattack risk.
      if (canHit(target, u, target.x, target.y) && dist(node.x, node.y, target.x, target.y) >= target.minR
        && dist(node.x, node.y, target.x, target.y) <= rangeOf(target).maxR) {
        score -= forecast(target, u).dmg * 0.9;
        if (forecast(target, u).dmg >= u.hp) score -= 45;
      }
      if (!best || score > best.score) best = { score, node, target };
    }
  }
  if (best) return best;
  // No attack in reach: advance toward the nearest hero, favour cover.
  let bestMove = null;
  for (const node of tiles.values()) {
    const t = terrainAt(node.x, node.y);
    const nearest = Math.min(...heroes().map((h) => dist(node.x, node.y, h.x, h.y)));
    const score = -nearest * 10 + t.def * 2.4 + t.avoid * 0.1 - node.cost * 0.3 + rng() * 1.5;
    if (!bestMove || score > bestMove.score) bestMove = { score, node, target: null };
  }
  return bestMove;
}

async function enemyPhase() {
  if (S.phase !== 'player' || S.screen !== 'play') return;
  S.phase = 'enemy';
  S.selected = null;
  S.moveTiles = new Map();
  S.busy = true;
  banner('ENEMY PHASE', 'The gloom stirs…', 950);
  sfx.enemy();
  announce('Enemy phase.');
  await sleep(800);
  const order = foes().sort((a, b) => b.spd - a.spd);
  for (const u of order) {
    if (!alive(u) || S.screen !== 'play') continue;
    if (u.stunned) {
      u.stunned = false;
      addFloater(u.px, u.py - 56, 'STUNNED — SKIPS', '#ffe28a', true);
      log(u.name + ' is stunned and skips its turn.');
      await sleep(620);
      continue;
    }
    const plan = aiPlan(u);
    if (!plan) continue;
    const tiles = reachable(u);
    const path = pathTo(tiles, plan.node.x, plan.node.y);
    if (path.length > 1) { sfx.move(); await animateMove(u, path); }
    if (plan.target && alive(plan.target) && canHit(u, plan.target)) {
      const died = await strike(u, plan.target, 1);
      if (!died) await counterIfAble(u, plan.target);
    }
    u.acted = true;
    if (checkEnd()) { S.busy = false; return; }
    await sleep(190);
  }
  // New round.
  S.round += 1;
  S.phase = 'player';
  S.busy = false;
  for (const u of S.units) {
    u.acted = false;
    if (u.cd > 0) u.cd -= 1;
    if (alive(u) && terrainCode(u.x, u.y) === '+' && u.hp < u.maxHp) {
      const healed = Math.min(4, u.maxHp - u.hp);
      u.hp += healed;
      addFloater(u.px, u.py - 52, '+' + healed + ' fort', '#8affa1');
    }
  }
  banner('ROUND ' + S.round, 'Your move, Lantern Company!', 950);
  sfx.turn();
  log('— Round ' + S.round + ': player phase —');
  announce('Round ' + S.round + ', your phase.');
  const first = heroes()[0];
  if (first) selectUnit(first);
}

// ---------- input ----------
function tileFromMouse(mx, my) {
  const x = Math.floor((mx - BOARD_X) / TILE);
  const y = Math.floor((my - BOARD_Y) / TILE);
  return inBoard(x, y) ? { x, y } : { x: -1, y: -1 };
}

function abilityTargets(u) {
  if (!u || u.cd > 0) return [];
  if (u.id === 'bram' || u.id === 'pip') return foes().filter((f) => dist(u.x, u.y, f.x, f.y) === 1);
  if (u.id === 'wren') return targetsFrom(u);
  if (u.id === 'mira') return foes().filter((f) => dist(u.x, u.y, f.x, f.y) >= 1 && dist(u.x, u.y, f.x, f.y) <= 2);
  if (u.id === 'sol') return heroes().filter((h) => h.hp < h.maxHp && dist(u.x, u.y, h.x, h.y) <= 3);
  return [];
}

async function clickTile(x, y) {
  if (S.screen !== 'play' || S.busy || S.phase !== 'player' || S.help) return;
  S.cursor = { x, y };
  const clicked = unitAt(x, y);
  const u = S.selected;
  if (u && !u.acted) {
    if (S.mode === 'ability') {
      const target = abilityTargets(u).find((t) => t.x === x && t.y === y);
      if (target) { await heroAbility(u, target); return; }
      S.mode = S.preMove ? 'action' : 'idle';
      if (S.mode === 'idle') S.moveTiles = reachable(u);
      sfx.denied();
      return;
    }
    if (S.mode === 'dash') {
      if (S.moveTiles.has(key(x, y)) && !(x === u.x && y === u.y)) { await moveSelectedTo(x, y); return; }
      sfx.denied();
      return;
    }
    // Attack / heal straight from current tile (before or after moving).
    if (clicked && clicked.team === 'foe' && canHit(u, clicked)) { await heroAttack(u, clicked); return; }
    if (clicked && clicked.team === 'hero' && u.heal && clicked.hp < clicked.maxHp
      && dist(u.x, u.y, clicked.x, clicked.y) >= 1 && dist(u.x, u.y, clicked.x, clicked.y) <= 2) {
      await heroHeal(u, clicked, u.heal); return;
    }
    if (S.mode === 'idle' && S.moveTiles.has(key(x, y)) && !(x === u.x && y === u.y)) {
      await moveSelectedTo(x, y); return;
    }
  }
  if (clicked && clicked.team === 'hero' && !clicked.acted) { selectUnit(clicked); return; }
  if (clicked) { S.selected = clicked; S.mode = 'idle'; S.moveTiles = new Map(); sfx.select(); return; }
  if (u && u.team === 'hero' && !u.acted && S.mode === 'idle') {
    // Clicking empty unreachable ground keeps the selection (forgiving).
    sfx.denied();
  }
}

function addButton(x, y, w, h, label, action, opts = {}) {
  S.buttons.push({ x, y, w, h, label, action, disabled: !!opts.disabled });
  const hover = S.mouse.x >= x && S.mouse.x <= x + w && S.mouse.y >= y && S.mouse.y <= y + h;
  ctx.save();
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = opts.disabled ? 'rgba(70,64,88,0.75)'
    : hover ? (opts.primary ? '#ffc95e' : 'rgba(96,82,140,0.95)')
    : (opts.primary ? '#f2b64f' : 'rgba(62,52,96,0.92)');
  ctx.fill();
  ctx.strokeStyle = opts.primary ? '#ffe2a1' : 'rgba(200,180,255,0.5)';
  ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = opts.disabled ? '#9a92b5' : opts.primary ? '#3a2408' : '#f4efff';
  ctx.font = `800 ${opts.font || 16}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  S.mouse.x = (e.clientX - rect.left) * (W / rect.width);
  S.mouse.y = (e.clientY - rect.top) * (H / rect.height);
  S.hover = tileFromMouse(S.mouse.x, S.mouse.y);
});

canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (W / rect.width);
  const my = (e.clientY - rect.top) * (H / rect.height);
  S.mouse = { x: mx, y: my };
  for (let i = S.buttons.length - 1; i >= 0; i--) {
    const b = S.buttons[i];
    if (!b.disabled && mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
      b.action();
      return;
    }
  }
  const t = tileFromMouse(mx, my);
  if (t.x >= 0) clickTile(t.x, t.y);
});

window.addEventListener('keydown', (e) => {
  ensureAudio();
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'm') { toggleMute(); return; }
  if (k === 'h' || k === '?') { S.help = !S.help; return; }
  if (S.screen === 'menu') {
    if (k === 'enter' || k === ' ') startCampaign();
    return;
  }
  if (S.screen === 'mapclear' && (k === 'enter' || k === ' ')) { startMap(S.mapIdx + 1); return; }
  if ((S.screen === 'victory' || S.screen === 'defeat') && (k === 'enter' || k === 'r')) {
    if (S.screen === 'defeat') retryMap(); else startCampaign();
    return;
  }
  if (S.screen !== 'play' || S.busy || S.phase !== 'player' || S.help) return;
  const moveCursor = (dx, dy) => {
    S.cursor.x = clamp(S.cursor.x + dx, 0, COLS - 1);
    S.cursor.y = clamp(S.cursor.y + dy, 0, ROWS - 1);
    S.hover = { ...S.cursor };
  };
  if (k === 'arrowleft' || k === 'a') moveCursor(-1, 0);
  else if (k === 'arrowright' || k === 'd') moveCursor(1, 0);
  else if (k === 'arrowup' || k === 'w') moveCursor(0, -1);
  else if (k === 'arrowdown' || k === 's') moveCursor(0, 1);
  else if (k === 'enter') clickTile(S.cursor.x, S.cursor.y);
  else if (k === 'tab') {
    e.preventDefault();
    const ready = heroes().filter((h) => !h.acted);
    if (ready.length) {
      const i = ready.indexOf(S.selected);
      selectUnit(ready[(i + 1) % ready.length]);
    }
  } else if (k === 'q') toggleAbility();
  else if (k === 'u' || k === 'escape') {
    if (S.mode === 'ability') { S.mode = S.preMove ? 'action' : 'idle'; if (S.mode === 'idle' && S.selected) S.moveTiles = reachable(S.selected); }
    else undoMove();
  } else if (k === ' ') endTurn();
  else if (k === 'e') waitSelected();
});

function toggleAbility() {
  const u = S.selected;
  if (!u || u.team !== 'hero' || u.acted || S.busy || S.phase !== 'player') return;
  if (u.cd > 0) { sfx.denied(); log(u.ability.name + ' recharges in ' + u.cd + ' round(s).'); return; }
  if (S.mode === 'ability') {
    S.mode = S.preMove ? 'action' : 'idle';
    if (S.mode === 'idle') S.moveTiles = reachable(u);
  } else {
    if (!abilityTargets(u).length) { sfx.denied(); log('No target in range for ' + u.ability.name + '.'); return; }
    S.mode = 'ability';
    sfx.select();
    log(u.ability.name + ': choose a glowing target.');
  }
}

function waitSelected() {
  const u = S.selected;
  if (!u || u.team !== 'hero' || u.acted || S.busy || S.phase !== 'player') return;
  log(u.name + ' waits.');
  finishHero(u);
}

function endTurn() {
  if (S.screen !== 'play' || S.busy || S.phase !== 'player') return;
  for (const h of heroes()) h.acted = true;
  enemyPhase();
}

function retryMap() {
  if (S.snapshot) {
    S.progress = JSON.parse(JSON.stringify(S.snapshot.progress));
    S.score = S.snapshot.score; S.kills = S.snapshot.kills; S.totalRounds = S.snapshot.totalRounds;
  }
  startMap(S.mapIdx);
}

// ---------- drawing ----------
function drawBackground(time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#1b1633');
  grad.addColorStop(0.55, '#241c42');
  grad.addColorStop(1, '#17122a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // drifting ember motes
  for (let i = 0; i < 42; i++) {
    const x = (i * 173 + Math.sin(time / 2400 + i) * 26 + W) % W;
    const y = (i * 97 + time / (26 + (i % 5) * 7)) % H;
    ctx.fillStyle = `rgba(255,190,90,${0.12 + (i % 4) * 0.05})`;
    ctx.beginPath(); ctx.arc(x, H - y, 1.4 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }
}

function drawBoard(time) {
  // frame
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8;
  rr(ctx, BOARD_X - 10, BOARD_Y - 10, COLS * TILE + 20, ROWS * TILE + 20, 16);
  ctx.fillStyle = '#3a2a18'; ctx.fill();
  ctx.restore();
  rr(ctx, BOARD_X - 10, BOARD_Y - 10, COLS * TILE + 20, ROWS * TILE + 20, 16);
  ctx.strokeStyle = '#f2b64f'; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTile(ctx, terrainCode(x, y), x, y, time, S.mapIdx * 31 + 7);
  }
  const u = S.selected;
  const pulse = 0.5 + Math.sin(time / 260) * 0.22;
  // move highlights
  if (u && u.team === 'hero' && !u.acted && S.phase === 'player' && (S.mode === 'idle' || S.mode === 'dash')) {
    for (const node of S.moveTiles.values()) {
      if (node.x === u.x && node.y === u.y) continue;
      const x = BOARD_X + node.x * TILE, y = BOARD_Y + node.y * TILE;
      ctx.fillStyle = S.mode === 'dash' ? `rgba(90,220,255,${0.2 + pulse * 0.16})` : `rgba(80,160,255,${0.13 + pulse * 0.1})`;
      rr(ctx, x + 3, y + 3, TILE - 6, TILE - 6, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(180,220,255,0.75)'; ctx.lineWidth = 1.4;
      rr(ctx, x + 3, y + 3, TILE - 6, TILE - 6, 9); ctx.stroke();
      ctx.fillStyle = 'rgba(230,245,255,0.9)';
      ctx.beginPath(); ctx.arc(x + TILE / 2, y + TILE / 2, 3.4, 0, Math.PI * 2); ctx.fill();
    }
    // path preview to hovered tile
    if (S.hover.x >= 0 && S.moveTiles.has(key(S.hover.x, S.hover.y))) {
      const path = pathTo(S.moveTiles, S.hover.x, S.hover.y);
      ctx.strokeStyle = 'rgba(255,230,150,0.95)';
      ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.setLineDash([1, 10]);
      ctx.beginPath();
      path.forEach((p, i) => {
        if (i === 0) ctx.moveTo(tileCX(p.x), tileCY(p.y));
        else ctx.lineTo(tileCX(p.x), tileCY(p.y));
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  // attack / heal / ability target highlights
  if (u && u.team === 'hero' && !u.acted && S.phase === 'player' && S.mode !== 'dash') {
    const atkTargets = S.mode === 'ability' ? abilityTargets(u) : targetsFrom(u);
    for (const t of atkTargets) {
      const x = BOARD_X + t.x * TILE, y = BOARD_Y + t.y * TILE;
      const heal = t.team === 'hero';
      ctx.fillStyle = heal ? `rgba(90,255,150,${0.2 + pulse * 0.18})` : `rgba(255,70,70,${0.2 + pulse * 0.18})`;
      rr(ctx, x + 2, y + 2, TILE - 4, TILE - 4, 10); ctx.fill();
      ctx.strokeStyle = heal ? '#7dffab' : '#ff6b5e'; ctx.lineWidth = 2.6;
      rr(ctx, x + 2, y + 2, TILE - 4, TILE - 4, 10); ctx.stroke();
      // corner brackets
      ctx.lineWidth = 3.4;
      const c = 13;
      for (const [cx2, cy2, sx, sy] of [[x + 4, y + 4, 1, 1], [x + TILE - 4, y + 4, -1, 1], [x + 4, y + TILE - 4, 1, -1], [x + TILE - 4, y + TILE - 4, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx2 + sx * c, cy2); ctx.lineTo(cx2, cy2); ctx.lineTo(cx2, cy2 + sy * c);
        ctx.stroke();
      }
    }
    if (S.mode !== 'ability') {
      for (const t of healTargets(u)) {
        const x = BOARD_X + t.x * TILE, y = BOARD_Y + t.y * TILE;
        ctx.fillStyle = `rgba(90,255,150,${0.18 + pulse * 0.15})`;
        rr(ctx, x + 2, y + 2, TILE - 4, TILE - 4, 10); ctx.fill();
        ctx.strokeStyle = '#7dffab'; ctx.lineWidth = 2.6;
        rr(ctx, x + 2, y + 2, TILE - 4, TILE - 4, 10); ctx.stroke();
      }
    }
  }
  // hover / cursor
  const hov = S.hover.x >= 0 ? S.hover : S.cursor;
  ctx.strokeStyle = 'rgba(255,240,190,0.95)';
  ctx.lineWidth = 2.4;
  rr(ctx, BOARD_X + hov.x * TILE + 1.5, BOARD_Y + hov.y * TILE + 1.5, TILE - 3, TILE - 3, 9);
  ctx.stroke();
  // units sorted by row for overlap
  const sorted = [...S.units].filter(alive).sort((a, b) => a.py - b.py);
  for (const unit of sorted) {
    drawUnit(ctx, unit, unit.px, unit.py, time, {
      selected: unit === S.selected,
      acted: unit.acted && S.phase === 'player' && unit.team === 'hero',
      bob: !unit.acted || unit.team === 'foe',
      flash: unit.flash,
    });
    drawHpBar(ctx, unit, unit.px, unit.py + 34);
    if (unit.stunned) {
      ctx.font = '16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💫', unit.px + 20, unit.py - 38);
    }
    if (unit.team === 'hero' && !unit.acted && S.phase === 'player') {
      const bounce = Math.sin(time / 240 + unit.seed * 5) * 3;
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath();
      ctx.moveTo(unit.px - 7, unit.py - 52 + bounce);
      ctx.lineTo(unit.px + 7, unit.py - 52 + bounce);
      ctx.lineTo(unit.px, unit.py - 43 + bounce);
      ctx.closePath(); ctx.fill();
    }
  }
  // projectiles
  for (const p of S.projectiles) {
    const x = p.x + (p.tx - p.x) * p.t;
    const y = p.y + (p.ty - p.y) * p.t - Math.sin(p.t * Math.PI) * 46;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color; ctx.shadowBlur = p.magic ? 16 : 6;
    ctx.beginPath(); ctx.arc(x, y, p.magic ? 7 : 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
}

function drawTopBar(time) {
  panel(ctx, 24, 14, W - 48, 74, 'rgba(24,20,38,0.92)');
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd75e';
  ctx.font = '900 27px Georgia, serif';
  ctx.fillText('🏮 EMBERFALL TACTICS', 44, 42);
  ctx.fillStyle = '#cfc4ee';
  ctx.font = '600 13.5px system-ui, sans-serif';
  ctx.fillText(MAPS[S.mapIdx].name + '  ·  Round ' + S.round + ' (par ' + MAPS[S.mapIdx].par + ')', 46, 68);
  // phase pill
  const phaseText = S.screen !== 'play' ? '—' : S.phase === 'player' ? '▶ YOUR PHASE' : '☾ ENEMY PHASE';
  rr(ctx, 430, 28, 168, 46, 23);
  ctx.fillStyle = S.phase === 'player' ? '#2e7d4f' : '#8e2f45';
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(phaseText, 514, 52);
  // turn order strip: every living unit by speed
  ctx.fillStyle = '#a99ad6';
  ctx.font = '800 10.5px system-ui, sans-serif';
  ctx.fillText('TURN ORDER →', 668, 26);
  const order = [...S.units].filter(alive).sort((a, b) => b.spd - a.spd);
  order.forEach((u, i) => {
    const cx = 640 + i * 40;
    if (cx > 1060) return;
    ctx.save();
    if (u.acted && u.team === 'hero' && S.phase === 'player') ctx.globalAlpha = 0.35;
    ctx.beginPath(); ctx.arc(cx, 56, 16, 0, Math.PI * 2);
    ctx.fillStyle = u.dark; ctx.fill();
    ctx.strokeStyle = u.team === 'hero' ? '#ffd75e' : '#ff7a90';
    ctx.lineWidth = u === S.selected ? 3.4 : 1.8; ctx.stroke();
    ctx.fillStyle = u.color;
    ctx.beginPath(); ctx.arc(cx, 52, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = u.skin;
    ctx.beginPath(); ctx.arc(cx, 50, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '800 9px system-ui, sans-serif';
    ctx.fillText(String(u.spd), cx, 66);
    ctx.restore();
  });
  ctx.fillStyle = '#ffd75e';
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('★ ' + S.score, 1152, 40);
  ctx.fillStyle = '#cfc4ee';
  ctx.font = '700 12.5px system-ui, sans-serif';
  ctx.fillText('foes left ' + foes().length + ' · kills ' + S.kills, 1152, 64);
  addButton(1164, 26, 42, 42, isMuted() ? '🔇' : '🔊', () => toggleMute(), { font: 17 });
  addButton(1212, 26, 42, 42, '?', () => { S.help = !S.help; }, { font: 19 });
}

function statLine(label, value, x, y) {
  ctx.fillStyle = '#a99ad6';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y);
  ctx.fillStyle = '#fff';
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.fillText(String(value), x + 52, y);
}

function drawPanel(time) {
  panel(ctx, PANEL_X, BOARD_Y - 10, PANEL_W, ROWS * TILE + 20);
  const x = PANEL_X + 18;
  let y = BOARD_Y + 16;
  ctx.textBaseline = 'middle';
  const hov = S.hover.x >= 0 ? S.hover : S.cursor;
  const hovUnit = inBoard(hov.x, hov.y) ? unitAt(hov.x, hov.y) : null;
  const focus = hovUnit || S.selected;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd75e';
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.fillText('OBJECTIVE', x, y);
  ctx.fillStyle = '#efe9ff';
  ctx.font = '600 13.5px system-ui, sans-serif';
  y += 20;
  y += wrapText(ctx, 'Defeat all ' + foes().length + ' foes. Heroes with ▼ can still act.', x, y, PANEL_W - 36, 17) * 17 + 6;
  if (focus) {
    // unit card
    const cardH = 168;
    rr(ctx, x - 6, y - 8, PANEL_W - 24, cardH, 12);
    ctx.fillStyle = focus.team === 'hero' ? 'rgba(80,60,20,0.45)' : 'rgba(90,30,45,0.45)';
    ctx.fill();
    ctx.strokeStyle = focus.team === 'hero' ? 'rgba(255,205,90,0.6)' : 'rgba(255,122,144,0.6)';
    ctx.lineWidth = 1.4; ctx.stroke();
    drawUnit(ctx, focus, x + 34, y + 44, time, { scale: 1.05, bob: true });
    ctx.fillStyle = '#fff';
    ctx.font = '900 21px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(focus.name, x + 76, y + 18);
    ctx.fillStyle = focus.color;
    ctx.font = '800 13.5px system-ui, sans-serif';
    ctx.fillText(focus.cls + ' · Lv ' + focus.level + (focus.stunned ? ' · 💫 STUNNED' : ''), x + 76, y + 40);
    // hp bar wide
    const pct = clamp(focus.hp / focus.maxHp, 0, 1);
    rr(ctx, x + 76, y + 52, 210, 15, 7);
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
    rr(ctx, x + 76, y + 52, Math.max(10, 210 * pct), 15, 7);
    ctx.fillStyle = pct > 0.5 ? '#6fe07a' : pct > 0.25 ? '#f2c14f' : '#f2604f'; ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '900 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,10,16,0.8)';
    ctx.strokeText('HP ' + focus.hp + ' / ' + focus.maxHp, x + 181, y + 60);
    ctx.fillText('HP ' + focus.hp + ' / ' + focus.maxHp, x + 181, y + 60);
    ctx.textAlign = 'left';
    const r = rangeOf(focus);
    statLine('ATK', focus.atk, x + 6, y + 92);
    statLine('DEF', focus.def, x + 108, y + 92);
    statLine('SPD', focus.spd, x + 210, y + 92);
    statLine('MOVE', focus.mov, x + 6, y + 116);
    statLine('RANGE', r.minR === r.maxR ? r.minR : r.minR + '–' + r.maxR, x + 108, y + 116);
    statLine('CRIT', focus.crit + '%', x + 210, y + 116);
    ctx.fillStyle = '#cfc4ee';
    ctx.font = 'italic 600 12.5px Georgia, serif';
    if (focus.team === 'hero') {
      ctx.fillText('“' + focus.quote + '”  ·  XP ' + focus.xp + '/100', x + 6, y + 142);
    } else {
      ctx.fillText('Worth ' + (focus.xp || 30) + ' XP. Terrain: ' + terrainAt(focus.x, focus.y).name + '.', x + 6, y + 142);
    }
    y += cardH + 8;
  }
  // terrain / forecast box
  if (inBoard(hov.x, hov.y)) {
    const t = terrainAt(hov.x, hov.y);
    ctx.fillStyle = '#8fd0ff';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TERRAIN · ' + t.name, x, y);
    ctx.fillStyle = '#d8d0f2';
    ctx.font = '600 12.5px system-ui, sans-serif';
    y += 17;
    y += wrapText(ctx, t.blurb, x, y, PANEL_W - 36, 16) * 16 + 4;
  }
  const u = S.selected;
  const target = hovUnit && u && u.team === 'hero' && hovUnit.team === 'foe' && canHit(u, hovUnit) && !u.acted ? hovUnit : null;
  if (target) {
    const f = forecast(u, target);
    const counter = canHit(target, u) ? forecast(target, u, 0.7) : null;
    rr(ctx, x - 6, y - 6, PANEL_W - 24, 66, 10);
    ctx.fillStyle = 'rgba(120,30,30,0.5)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,100,0.7)'; ctx.stroke();
    ctx.fillStyle = '#ffe2da';
    ctx.font = '900 14.5px system-ui, sans-serif';
    ctx.fillText(`⚔ ${u.name} → ${target.name}: ${f.dmg} dmg · ${f.hit}% hit · ${f.crit}% crit`, x + 4, y + 12);
    ctx.font = '700 12.5px system-ui, sans-serif';
    ctx.fillStyle = '#ffc9bd';
    ctx.fillText(f.dmg >= target.hp ? '☠ This blow can finish them!' : counter
      ? `Counter: ${counter.dmg} dmg · ${counter.hit}% hit` : 'No counterattack from that range.', x + 4, y + 36);
    y += 76;
  }
  // action buttons
  if (S.screen === 'play' && S.phase === 'player') {
    const bw = (PANEL_W - 48) / 2;
    if (u && u.team === 'hero' && !u.acted) {
      const cdText = u.cd > 0 ? ` (${u.cd})` : '';
      addButton(x, y, bw, 44, '✦ ' + u.ability.name + cdText, toggleAbility,
        { primary: S.mode === 'ability', disabled: u.cd > 0 || S.busy, font: 14.5 });
      addButton(x + bw + 12, y, bw, 44, S.mode === 'dash' ? '✓ Stay here' : '⏳ Wait (E)', waitSelected,
        { disabled: S.busy, font: 15 });
      y += 54;
      addButton(x, y, bw, 40, '↩ Undo move (U)', undoMove,
        { disabled: S.busy || S.mode !== 'action', font: 14 });
      addButton(x + bw + 12, y, bw, 40, '☾ End Turn (Space)', endTurn,
        { disabled: S.busy, font: 14 });
      y += 50;
      ctx.fillStyle = '#a99ad6';
      ctx.font = '600 12px system-ui, sans-serif';
      y += wrapText(ctx, u.ability.desc, x, y, PANEL_W - 36, 15) * 15 + 4;
    } else {
      addButton(x, y, PANEL_W - 36, 44, '☾ End Turn (Space)', endTurn, { disabled: S.busy, font: 15 });
      y += 54;
    }
  }
  // log
  ctx.fillStyle = '#ffd75e';
  ctx.font = '900 12.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BATTLE LOG', x, y + 4);
  y += 22;
  ctx.font = '600 12.5px system-ui, sans-serif';
  for (const line of S.log.slice(0, 4)) {
    ctx.fillStyle = '#d8d0f2';
    y += wrapText(ctx, '· ' + line, x, y, PANEL_W - 36, 15) * 15;
  }
  // tip pinned to panel bottom
  const tip = TIPS[(S.round + S.mapIdx) % TIPS.length];
  ctx.fillStyle = 'rgba(255,215,94,0.9)';
  ctx.font = 'italic 600 12px Georgia, serif';
  wrapText(ctx, '💡 ' + tip, x, BOARD_Y + ROWS * TILE - 26, PANEL_W - 36, 15);
}

function drawBanner(time) {
  if (!S.banner || performance.now() > S.banner.until) return;
  const remain = S.banner.until - performance.now();
  const alpha = clamp(Math.min(remain / 300, 1), 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(16,12,30,0.72)';
  ctx.fillRect(0, 286, W, 128);
  ctx.fillStyle = '#ffd75e';
  ctx.fillRect(0, 286, W, 2.5);
  ctx.fillRect(0, 411.5, W, 2.5);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 46px Georgia, serif';
  ctx.fillStyle = '#fff3d6';
  ctx.shadowColor = 'rgba(255,170,40,0.8)'; ctx.shadowBlur = 24;
  ctx.fillText(S.banner.text, W / 2, 336);
  ctx.shadowBlur = 0;
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = '#e6ddff';
  if (S.banner.sub) wrapText(ctx, S.banner.sub, W / 2, 378, 900, 21, 'center');
  ctx.restore();
}

function drawHelp() {
  ctx.fillStyle = 'rgba(10,8,22,0.82)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 290, 84, 700, 552);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd75e';
  ctx.font = '900 34px Georgia, serif';
  ctx.fillText('How to Play', W / 2, 128);
  const lines = [
    ['Goal', 'Defeat every foe on all 3 maps. If your 5 heroes fall, the lanterns go dark.'],
    ['Your phase', 'Click a hero with ▼, click a blue tile to move, then click a red foe to attack.'],
    ['Heal', 'Sol: click a hurt ally in range 2 to heal instead of attacking.'],
    ['Ability (Q)', 'Each hero has a special move on cooldown — stun, volley, nova, mend, dash.'],
    ['Terrain', 'Forest/fort = +DEF & avoid. Hill = +1 bow/magic range. Rivers need bridges.'],
    ['Counters', 'A surviving foe counterattacks if you are inside its range. Check the forecast!'],
    ['Turn order', 'The top strip lists units by SPD. Foes act fastest-first in the enemy phase.'],
    ['Keys', 'Arrows/WASD cursor · Enter select · Tab next hero · E wait · U undo · Space end turn'],
    ['', 'H help · M mute · R retry after defeat'],
  ];
  let y = 172;
  for (const [head, body] of lines) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd75e';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.fillText(head, 340, y);
    ctx.fillStyle = '#efe9ff';
    ctx.font = '600 14.5px system-ui, sans-serif';
    y += Math.max(24, wrapText(ctx, body, 470, y, 470, 19) * 19 + 7);
  }
  addButton(W / 2 - 110, 566, 220, 48, 'Back to battle', () => { S.help = false; }, { primary: true });
}

function drawMenu(time) {
  // live board behind, dimmed
  drawBoard(time);
  ctx.fillStyle = 'rgba(14,10,30,0.68)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 170, 52, 940, 616, 'rgba(22,17,42,0.88)');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 84px Georgia, serif';
  ctx.shadowColor = 'rgba(255,170,40,0.9)'; ctx.shadowBlur = 34;
  ctx.fillStyle = '#fff3d6';
  ctx.fillText('EMBERFALL', W / 2, 128);
  ctx.fillStyle = '#ffd75e';
  ctx.fillText('TACTICS', W / 2, 208);
  ctx.shadowBlur = 0;
  ctx.font = 'italic 600 21px Georgia, serif';
  ctx.fillStyle = '#e6ddff';
  ctx.fillText('Five lantern heroes. Three haunted maps. One long night to end.', W / 2, 262);
  // hero lineup
  heroes().forEach((u, i) => {
    drawUnit(ctx, u, W / 2 - 264 + i * 132, 356, time, { scale: 1.55, bob: true });
    ctx.fillStyle = '#fff';
    ctx.font = '900 17px Georgia, serif';
    ctx.fillText(u.name, W / 2 - 264 + i * 132, 424);
    ctx.fillStyle = u.color;
    ctx.font = '800 12.5px system-ui, sans-serif';
    ctx.fillText(u.cls, W / 2 - 264 + i * 132, 446);
  });
  addButton(W / 2 - 170, 486, 340, 62, '▶  Begin the Campaign', () => { ensureAudio(); startCampaign(); },
    { primary: true, font: 22 });
  addButton(W / 2 - 170, 562, 164, 48, '?  How to Play', () => { S.help = true; }, { font: 16 });
  addButton(W / 2 + 6, 562, 164, 48, isMuted() ? '🔇 Sound Off' : '🔊 Sound On',
    () => { ensureAudio(); toggleMute(); }, { font: 16 });
  ctx.fillStyle = '#b7a9e0';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('Grid tactics · move & range highlights · terrain · abilities · counterattacks · enemy AI · XP levels', W / 2, 638);
  ctx.fillText('Mouse or keyboard (arrows + Enter, Tab, Q, Space). Plays fully offline.', W / 2, 660);
}

function stars() {
  const parTotal = MAPS.reduce((a, m) => a + m.par, 0);
  if (S.totalRounds <= parTotal + 3 && heroes().length >= 4) return 3;
  if (S.totalRounds <= parTotal + 9) return 2;
  return 1;
}

function drawEndScreen(time, victory) {
  drawBoard(time);
  ctx.fillStyle = victory ? 'rgba(20,26,12,0.72)' : 'rgba(26,10,18,0.78)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 340, 96, 600, 528);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '64px system-ui, sans-serif';
  ctx.fillText(victory ? '🏮' : '🌑', W / 2, 168);
  ctx.font = '900 52px Georgia, serif';
  ctx.fillStyle = victory ? '#ffd75e' : '#ff8a9a';
  ctx.fillText(victory ? 'DAWN BREAKS!' : 'THE LANTERNS FALL', W / 2, 238);
  ctx.font = 'italic 600 17px Georgia, serif';
  ctx.fillStyle = '#e6ddff';
  wrapText(ctx, victory
    ? 'The Gloom Warlord is defeated and Emberfall wakes to its first sunrise in years. The Lantern Company is legend now.'
    : 'The gloom closes over Emberfall… but lanterns can always be relit. Regroup and try the map again.',
  W / 2, 282, 520, 23, 'center');
  if (victory) {
    ctx.font = '44px system-ui, sans-serif';
    ctx.fillStyle = '#ffd75e';
    ctx.fillText('★'.repeat(stars()) + '☆'.repeat(3 - stars()), W / 2, 348);
  }
  const rows = [
    ['Final score', S.score],
    ['Foes defeated', S.kills],
    ['Total rounds', victory ? S.totalRounds : S.round],
    ['Heroes standing', heroes().length + ' / 5'],
    ['Campaign time', Math.max(1, Math.round((Date.now() - S.startedAt) / 1000)) + 's'],
  ];
  let y = victory ? 398 : 372;
  for (const [label, value] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#a99ad6';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(label, W / 2 - 190, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.fillText(String(value), W / 2 + 190, y);
    y += 30;
  }
  if (victory) {
    heroes().forEach((u, i) => drawUnit(ctx, u, W / 2 - 176 + i * 88, y + 22, time, { scale: 0.95, bob: true }));
    y += 58;
  }
  if (victory) {
    addButton(W / 2 - 150, y + 6, 300, 54, '▶  Play Again', () => startCampaign(), { primary: true, font: 19 });
  } else {
    addButton(W / 2 - 310, y + 6, 300, 54, '↻  Retry This Map', () => retryMap(), { primary: true, font: 18 });
    addButton(W / 2 + 10, y + 6, 300, 54, '▶  New Campaign', () => startCampaign(), { font: 18 });
  }
}

function drawMapClear(time) {
  drawBoard(time);
  ctx.fillStyle = 'rgba(14,20,12,0.66)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 360, 130, 560, 460);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '56px system-ui, sans-serif';
  ctx.fillText('🏮', W / 2, 196);
  ctx.font = '900 44px Georgia, serif';
  ctx.fillStyle = '#ffd75e';
  ctx.fillText('MAP CLEARED!', W / 2, 258);
  ctx.font = '600 16.5px system-ui, sans-serif';
  ctx.fillStyle = '#e6ddff';
  wrapText(ctx, MAPS[S.mapIdx].name + ' is safe in ' + S.round + ' rounds (par ' + MAPS[S.mapIdx].par + '). '
    + 'The company rests, heals, and marches on.', W / 2, 302, 480, 22, 'center');
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText('Score ' + S.score + '   ·   Kills ' + S.kills, W / 2, 356);
  let y = 392;
  if (S.levelUps.length) {
    ctx.fillStyle = '#ffd75e';
    ctx.font = '900 15px system-ui, sans-serif';
    for (const line of [...new Set(S.levelUps)].slice(0, 3)) { ctx.fillText('✦ ' + line, W / 2, y); y += 24; }
  }
  heroes().forEach((u, i) => drawUnit(ctx, u, W / 2 - 176 + i * 88, y + 34, time, { scale: 0.95, bob: true }));
  addButton(W / 2 - 170, 516, 340, 56, '▶  Next: ' + MAPS[S.mapIdx + 1].name.split('· ')[1],
    () => startMap(S.mapIdx + 1), { primary: true, font: 19 });
}

function drawFx(time, dt) {
  for (const p of S.particles) {
    p.age += dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 340 * dt;
    const a = clamp(1 - p.age / p.life, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a + 0.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  S.particles = S.particles.filter((p) => p.age < p.life);
  const now = performance.now();
  for (const f of S.floaters) {
    const age = (now - f.born) / 1000;
    const a = clamp(1 - age / 1.25, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = `900 ${f.big ? 23 : 16}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(16,10,24,0.85)';
    const yy = f.y - age * 44;
    ctx.strokeText(f.text, f.x, yy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, yy);
    ctx.restore();
  }
  S.floaters = S.floaters.filter((f) => now - f.born < 1300);
}

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  S.buttons = [];
  ctx.save();
  if (S.shake > 0.2) {
    ctx.translate((rng() - 0.5) * S.shake, (rng() - 0.5) * S.shake);
    S.shake *= 0.82;
  }
  drawBackground(now);
  if (S.screen === 'menu') drawMenu(now);
  else if (S.screen === 'victory') { drawTopBar(now); drawEndScreen(now, true); }
  else if (S.screen === 'defeat') { drawTopBar(now); drawEndScreen(now, false); }
  else if (S.screen === 'mapclear') { drawTopBar(now); drawMapClear(now); }
  else { drawTopBar(now); drawBoard(now); drawPanel(now); drawBanner(now); }
  drawFx(now, dt);
  if (S.help) drawHelp();
  ctx.restore();
  for (const u of S.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 3.2);
  requestAnimationFrame(frame);
}

// ---------- screenshot scenes (real renders of this same code) ----------
function stageShot() {
  if (!shot) { startMap(0, false); S.screen = 'menu'; return; }
  if (shot === 'menu') {
    startMap(0, false);
    S.screen = 'menu';
    S.banner = null;
  } else if (shot === 'play') {
    startMap(0, false);
    S.banner = null;
    S.round = 2; S.score = 340; S.kills = 1;
    const [bram, wren, mira, sol, pip] = heroes();
    const place = (u, x, y, hp) => { u.x = x; u.y = y; u.px = tileCX(x); u.py = tileCY(y); if (hp) u.hp = hp; };
    place(bram, 5, 3, 24); place(wren, 4, 2); place(mira, 3, 5); place(sol, 2, 4, 19); place(pip, 6, 5, 21);
    const fs = foes();
    place(fs[0], 7, 3, 11); place(fs[1], 8, 5); place(fs[2], 7, 1);
    fs[3].hp = 0; // one brute already down
    place(fs[4], 8, 3, 14); place(fs[5], 9, 6);
    bram.acted = true;
    selectUnit(wren);
    S.hover = { x: 7, y: 3 };
    S.cursor = { x: 7, y: 3 };
    log('Bram holds the bridge against the imps.');
    log('Wren takes aim from the hill…');
  } else if (shot === 'battle') {
    startMap(1, false);
    S.banner = null;
    S.round = 4; S.score = 1180; S.kills = 7;
    const [bram, wren, mira, sol, pip] = heroes();
    const place = (u, x, y, hp) => { u.x = x; u.y = y; u.px = tileCX(x); u.py = tileCY(y); if (hp) u.hp = hp; };
    place(bram, 5, 4, 19); place(wren, 3, 2, 16); place(mira, 4, 5); place(sol, 3, 6, 22); place(pip, 6, 2, 15);
    const fs = foes();
    place(fs[1], 6, 5, 12); place(fs[2], 7, 4, 24); place(fs[4], 6, 6, 9); place(fs[6], 8, 3, 38);
    fs[0].hp = 0; fs[5].hp = 0; fs[7].hp = 0;
    place(fs[3], 9, 5);
    bram.acted = true; pip.acted = true;
    selectUnit(mira);
    S.mode = 'ability';
    S.hover = { x: 6, y: 5 };
    S.cursor = { x: 6, y: 5 };
    burst(tileCX(6), tileCY(5) - 18, '#ff9a3f', 30, 200);
    addFloater(tileCX(7), tileCY(4) - 56, 'CRIT -14', '#ffd75e', true);
    addFloater(tileCX(5), tileCY(4) - 56, '-6', '#ff8a7a', true);
    log('Mira channels Ember Nova among the ruins!');
    log('Pip slipped behind the acolyte line.');
  } else if (shot === 'victory') {
    startMap(2, false);
    S.banner = null;
    S.startedAt = Date.now() - 14 * 60 * 1000;
    S.score = 2840; S.kills = 23; S.totalRounds = 21; S.round = 8;
    for (const f of foes()) f.hp = 0;
    heroes().forEach((u, i) => { u.level = 3 + (i % 2); });
    S.screen = 'victory';
  } else {
    startMap(0, false);
    S.screen = 'menu';
    S.banner = null;
  }
}

function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = Math.floor(W * scale) + 'px';
  canvas.style.height = Math.floor(H * scale) + 'px';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();
stageShot();
announce('Emberfall Tactics. Press Enter or click Begin the Campaign.');
requestAnimationFrame(frame);
