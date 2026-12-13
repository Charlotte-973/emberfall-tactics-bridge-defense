// Emberfall Tactics — boot, turn flow, input (mouse + keyboard), combat
// resolution with projectiles/floaters, and the raider phase.
// ?seed=N fixes the dice. ?shot=battle|play|start|end stages a screenshot.
import { COLS, ROWS } from './data.js';
import {
  canStrike, createRandom, createUnits, forecast, key, movementRange,
  planRaiderTurn, rollStrike, unitAt,
} from './engine.js';
import { BOARD_X, BOARD_Y, TILE, createRenderer } from './render.js';
import { stageBattle, stageEnd, stagePlay, stageStart } from './shots.js';
import { setMuted, sfx } from './audio.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const rng = createRandom(seed);

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = createRenderer(canvas);

const BUTTONS = {
  endTurn: { x: 812, y: BOARD_Y + 404, w: 176, h: 46 },
  wait: { x: 996, y: BOARD_Y + 404, w: 120, h: 46 },
  restart: { x: 1124, y: BOARD_Y + 404, w: 120, h: 46 },
  mute: { x: 1214, y: 23, w: 40, h: 40 },
};

let state;
function freshState() {
  return {
    units: createUnits(),
    phase: 'title',
    round: 1,
    selected: null,
    moveRange: new Map(),
    cursor: { x: 2, y: 4 },
    mouse: { x: 0, y: 0 },
    hoverUnit: null,
    hoverPath: null,
    forecast: null,
    healForecast: null,
    log: ['The raiders are coming for the bridge.'],
    floaters: [],
    projectiles: [],
    banner: null,
    shake: 0,
    muted: false,
    busy: false,
    stats: { kills: 0, damageDealt: 0, damageTaken: 0, healed: 0 },
    buttons: BUTTONS,
  };
}
state = freshState();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const heroes = () => state.units.filter((u) => u.alive && u.side === 'hero');
const foes = () => state.units.filter((u) => u.alive && u.side === 'foe');

function log(line) {
  state.log.push(line);
  if (state.log.length > 30) state.log.shift();
  statusEl.textContent = line;
}

function showBanner(title, sub, color) {
  state.banner = { title, sub, color, life: 1.6 };
}

function addFloater(x, y, text, color, big = false) {
  state.floaters.push({ x, y, text, color, big, life: 1 });
}

function select(unit) {
  state.selected = unit;
  state.moveRange = unit && !unit.moved ? movementRange(unit, state.units) : new Map();
  state.forecast = null;
  state.healForecast = null;
  state.hoverPath = null;
  if (unit) state.cursor = { x: unit.x, y: unit.y };
}

function setForecast(attacker, defender) {
  if (attacker.heal) {
    state.healForecast = { attacker, defender, amount: attacker.heal };
    state.forecast = null;
  } else {
    state.forecast = { attacker, defender, ...forecast(attacker, defender) };
    state.healForecast = null;
  }
}

function pathTo(node) {
  const path = [];
  let cur = node;
  while (cur) { path.unshift(cur); cur = cur.from; }
  return path;
}

/** Glide a unit along its path tile by tile; resolves when it arrives. */
function animateMove(unit, path) {
  return new Promise((resolve) => {
    const steps = path.slice(1);
    if (!steps.length) { resolve(); return; }
    let i = 0;
    const tick = () => {
      const target = steps[i];
      const dx = target.x - unit.px, dy = target.y - unit.py;
      const d = Math.hypot(dx, dy);
      if (d < 0.14) {
        unit.px = target.x; unit.py = target.y;
        sfx.step();
        i += 1;
        if (i >= steps.length) { resolve(); return; }
      } else {
        unit.px += (dx / d) * 0.16;
        unit.py += (dy / d) * 0.16;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function moveUnit(unit, node) {
  const path = pathTo(node);
  unit.x = node.x;
  unit.y = node.y;
  unit.moved = true;
  await animateMove(unit, path);
  unit.px = unit.x;
  unit.py = unit.y;
}

function checkEnd() {
  if (foes().length === 0 && state.phase !== 'won') {
    state.phase = 'won';
    sfx.victory();
    log('Victory — the bridge holds!');
    return true;
  }
  if (heroes().length === 0 && state.phase !== 'lost') {
    state.phase = 'lost';
    sfx.defeat();
    log('Defeat — the embers fade.');
    return true;
  }
  return false;
}

function applyDamage(target, dmg, source) {
  target.hp = Math.max(0, target.hp - dmg);
  target.flash = 0.22;
  if (source.side === 'hero') state.stats.damageDealt += dmg;
  else state.stats.damageTaken += dmg;
  if (target.hp <= 0 && target.alive) {
    target.alive = false;
    if (target.side === 'foe') state.stats.kills += 1;
    addFloater(target.x, target.y, '☠', '#ffffff', true);
    log(`${target.name} has fallen!`);
    sfx.death();
  }
}

/** One strike, with projectile/lunge, floater, splash and counterattack. */
async function strike(attacker, defender, isCounter = false) {
  const ranged = attacker.maxRange > 1;
  if (ranged) {
    state.projectiles.push({
      fromX: attacker.x, fromY: attacker.y, toX: defender.x, toY: defender.y,
      kind: attacker.cls === 'archer' ? 'arrow' : attacker.cls === 'cultist' ? 'ash' : 'fire',
      arc: attacker.cls === 'archer' ? 34 : 16, life: 1,
    });
    if (attacker.cls === 'archer') sfx.bow();
    else sfx.fire();
    await sleep(360);
  } else {
    // melee lunge toward the target and back
    const dx = Math.sign(defender.x - attacker.x) * 0.34;
    const dy = Math.sign(defender.y - attacker.y) * 0.34;
    attacker.px += dx; attacker.py += dy;
    sfx.slash();
    await sleep(150);
    attacker.px = attacker.x; attacker.py = attacker.y;
  }

  let result;
  if (isCounter) {
    const f = forecast(attacker, defender);
    const hit = rng() * 100 < f.hit;
    result = { hit, dmg: hit ? Math.max(1, Math.round(f.dmg * 0.6)) : 0, forecast: f };
  } else {
    result = rollStrike(attacker, defender, rng);
  }

  if (!result.hit) {
    addFloater(defender.x, defender.y, 'MISS', '#cfd8e3');
    const why = result.forecast.cover > 0 ? ` — ${result.forecast.groundName.toLowerCase()} cover!` : '!';
    log(`${attacker.name} missed ${defender.name}${why}`);
    sfx.miss();
    await sleep(320);
    return;
  }

  addFloater(defender.x, defender.y, `-${result.dmg}`, attacker.side === 'hero' ? '#ffd94e' : '#ff8a7a', result.dmg >= 12);
  state.shake = Math.min(7, 2 + result.dmg * 0.35);
  sfx.hurt();
  log(`${attacker.name} hit ${defender.name} for ${result.dmg}${isCounter ? ' (counter)' : ''}.`);
  applyDamage(defender, result.dmg, attacker);

  if (attacker.splash && !isCounter) {
    const neighbours = state.units.filter((u) => u.alive && u.side !== attacker.side && u !== defender &&
      Math.abs(u.x - defender.x) + Math.abs(u.y - defender.y) === 1);
    for (const n of neighbours) {
      const splashDmg = Math.max(1, Math.floor(result.dmg / 2));
      addFloater(n.x, n.y, `-${splashDmg} 🔥`, '#ffb347');
      log(`Cinderburst splashes ${n.name} for ${splashDmg}.`);
      applyDamage(n, splashDmg, attacker);
    }
  }
  await sleep(420);

  if (!isCounter && defender.alive && !defender.heal && canStrike(defender, attacker) && !checkEnd()) {
    await strike(defender, attacker, true);
  }
}

async function heroAttack(attacker, defender) {
  state.busy = true;
  state.forecast = null;
  await strike(attacker, defender);
  attacker.acted = true;
  attacker.moved = true;
  state.busy = false;
  if (!checkEnd()) advanceSelection();
}

async function heroHeal(cleric, ally) {
  state.busy = true;
  state.healForecast = null;
  const amount = Math.min(cleric.heal, ally.maxHp - ally.hp);
  ally.hp += amount;
  state.stats.healed += amount;
  addFloater(ally.x, ally.y, `+${amount}`, '#7dffa8', true);
  log(`Mira mends ${ally.name} +${amount} HP.`);
  sfx.heal();
  await sleep(480);
  cleric.acted = true;
  cleric.moved = true;
  state.busy = false;
  advanceSelection();
}

function advanceSelection() {
  const next = heroes().find((u) => !u.acted);
  select(next || null);
  if (!next && state.phase === 'player') log('All heroes acted — end the turn (E).');
}

async function raiderPhase() {
  state.phase = 'enemy';
  select(null);
  showBanner('RAIDER TURN', 'The wolves are hunting your soft targets…', '#ff8a7a');
  sfx.turn();
  await sleep(950);
  const order = foes().slice().sort((a, b) => b.speed - a.speed);
  for (const raider of order) {
    if (!raider.alive || checkEnd()) break;
    const plan = planRaiderTurn(raider, state.units);
    if (!plan) continue;
    state.cursor = { x: raider.x, y: raider.y };
    await sleep(260);
    if (plan.moveTo && (plan.moveTo.x !== raider.x || plan.moveTo.y !== raider.y)) {
      await moveUnit(raider, plan.moveTo);
    }
    if (plan.target && plan.target.alive && canStrike(raider, plan.target)) {
      await strike(raider, plan.target);
    }
    if (checkEnd()) return;
    await sleep(240);
  }
  if (checkEnd()) return;
  state.round += 1;
  for (const hero of heroes()) { hero.moved = false; hero.acted = false; }
  state.phase = 'player';
  showBanner(`ROUND ${state.round} — YOUR TURN`, 'Rout the raiders. The bridge is yours to hold.', '#7dd3fc');
  sfx.turn();
  select(heroes()[0] || null);
}

function endTurn() {
  if (state.phase !== 'player' || state.busy) return;
  state.busy = true;
  raiderPhase().finally(() => { state.busy = false; });
}

function waitSelected() {
  const u = state.selected;
  if (!u || state.phase !== 'player' || state.busy || u.acted) return;
  u.acted = true;
  u.moved = true;
  log(`${u.name} waits, watching the river.`);
  advanceSelection();
}

function startBattle() {
  state.phase = 'player';
  showBanner('ROUND 1 — YOUR TURN', 'Click a hero: blue moves, red strikes. Hold the bridge!', '#7dd3fc');
  sfx.turn();
  select(heroes()[0]);
}

function restart() {
  const muted = state.muted;
  state = freshState();
  state.muted = muted;
  setMuted(muted);
  startBattle();
  log('A new stand at the bridge begins.');
}

// ---------- input ----------
function tileFromLogical(p) {
  const x = Math.floor((p.x - BOARD_X) / TILE);
  const y = Math.floor((p.y - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

function inButton(p, btn) {
  return p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h;
}

async function handleTile(tile) {
  if (state.phase !== 'player' || state.busy || !tile) return;
  state.cursor = tile;
  const occupant = unitAt(state.units, tile.x, tile.y);
  const sel = state.selected;

  if (sel && !sel.acted && occupant && occupant.side === 'foe' && !sel.heal && canStrike(sel, occupant)) {
    await heroAttack(sel, occupant);
    return;
  }
  if (sel && !sel.acted && sel.heal && occupant && occupant.side === 'hero' &&
      occupant.hp < occupant.maxHp && canStrike(sel, occupant)) {
    await heroHeal(sel, occupant);
    return;
  }
  if (occupant && occupant.side === 'hero') {
    if (occupant === sel) {
      if (sel.moved && !sel.acted) waitSelected();
      else select(null);
    } else if (!occupant.acted) {
      select(occupant);
      sfx.select();
    }
    return;
  }
  if (sel && !sel.moved && !sel.acted) {
    const node = state.moveRange.get(key(tile.x, tile.y));
    if (node && (node.x !== sel.x || node.y !== sel.y)) {
      state.busy = true;
      state.hoverPath = null;
      await moveUnit(sel, node);
      state.busy = false;
      state.moveRange = new Map();
      state.cursor = { x: sel.x, y: sel.y };
      log(`${sel.name} moves — now strike, mend, or Wait (W).`);
      // If nothing is in reach after moving, finish automatically.
      const targets = state.units.filter((u) => u.alive && canStrike(sel, u) &&
        (sel.heal ? u.side === 'hero' && u.hp < u.maxHp : u.side === 'foe'));
      if (!targets.length) {
        sel.acted = true;
        advanceSelection();
      }
    }
  }
}

function updateHover(tile) {
  state.hoverUnit = tile ? unitAt(state.units, tile.x, tile.y) : null;
  state.hoverPath = null;
  state.forecast = null;
  state.healForecast = null;
  const sel = state.selected;
  if (!tile || !sel || sel.acted || state.phase !== 'player') return;
  const occupant = state.hoverUnit;
  if (occupant && canStrike(sel, occupant) &&
      (sel.heal ? occupant.side === 'hero' && occupant.hp < occupant.maxHp : occupant.side === 'foe')) {
    setForecast(sel, occupant);
  } else if (!sel.moved) {
    const node = state.moveRange.get(key(tile.x, tile.y));
    if (node) state.hoverPath = pathTo(node);
  }
}

canvas.addEventListener('pointermove', (event) => {
  const p = renderer.toLogical(event.clientX, event.clientY);
  state.mouse = p;
  const tile = tileFromLogical(p);
  if (tile && state.phase === 'player' && !state.busy) {
    state.cursor = tile;
    updateHover(tile);
  }
});

canvas.addEventListener('pointerdown', (event) => {
  const p = renderer.toLogical(event.clientX, event.clientY);
  state.mouse = p;
  if (inButton(p, BUTTONS.mute)) {
    state.muted = !state.muted;
    setMuted(state.muted);
    return;
  }
  if (state.phase === 'title') { startBattle(); return; }
  if (state.phase === 'won' || state.phase === 'lost') { restart(); return; }
  if (inButton(p, BUTTONS.endTurn)) { endTurn(); return; }
  if (inButton(p, BUTTONS.wait)) { waitSelected(); return; }
  if (inButton(p, BUTTONS.restart)) { restart(); return; }
  handleTile(tileFromLogical(p));
});

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (state.phase === 'title' && (k === 'enter' || k === ' ')) { startBattle(); return; }
  if ((state.phase === 'won' || state.phase === 'lost') && (k === 'r' || k === 'enter')) { restart(); return; }
  if (k === 'm') { state.muted = !state.muted; setMuted(state.muted); return; }
  if (k === 'r') { restart(); return; }
  if (state.phase !== 'player' || state.busy) return;
  const moves = { arrowup: [0, -1], w: null, arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (k === 'w' && state.selected) { waitSelected(); return; }
  if (k === 'e') { endTurn(); return; }
  if (k === 'escape') { select(null); return; }
  if (k === 'tab') {
    event.preventDefault();
    const ready = heroes().filter((u) => !u.acted);
    if (ready.length) {
      const idx = ready.indexOf(state.selected);
      select(ready[(idx + 1) % ready.length]);
      sfx.select();
    }
    return;
  }
  if (k === 'enter' || k === ' ') {
    event.preventDefault();
    handleTile({ ...state.cursor });
    return;
  }
  const delta = moves[k];
  if (delta) {
    event.preventDefault();
    state.cursor = {
      x: Math.max(0, Math.min(COLS - 1, state.cursor.x + delta[0])),
      y: Math.max(0, Math.min(ROWS - 1, state.cursor.y + delta[1])),
    };
    updateHover(state.cursor);
  }
});

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    for (const f of state.floaters) f.life -= dt * 0.75;
    state.floaters = state.floaters.filter((f) => f.life > 0);
    for (const p of state.projectiles) p.life -= dt * 2.6;
    state.projectiles = state.projectiles.filter((p) => p.life > 0);
    for (const u of state.units) if (u.flash > 0) u.flash -= dt;
    if (state.banner) {
      state.banner.life -= dt;
      if (state.banner.life <= 0) state.banner = null;
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
  }
  renderer.draw(state, shot ? 1400 : now);
  requestAnimationFrame(frame);
}

// ---------- screenshot staging ----------
if (shot) {
  if (shot === 'battle') stageBattle(state, select, setForecast);
  else if (shot === 'play') stagePlay(state, select, setForecast);
  else if (shot === 'end') stageEnd(state);
  else stageStart(state);
  let painted = 0;
  const paint = () => {
    renderer.draw(state, 1400);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  requestAnimationFrame(frame);
}
