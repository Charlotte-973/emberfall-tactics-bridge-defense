// Emberfall Tactics — rules engine: seeded dice, movement ranges, combat
// maths and the raider AI. No drawing here; main.js owns the turn flow.
import { CLASSES, COLS, MAP, ROWS, ROSTER, TERRAIN } from './data.js';

/** Deterministic RNG (mulberry32) so ?seed= and the screenshots repeat. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const terrainAt = (x, y) => TERRAIN[MAP[y][x]];
export const tileChar = (x, y) => MAP[y][x];
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function createUnits() {
  return ROSTER.map(([name, cls, side, x, y, cloak, accent], i) => {
    const c = CLASSES[cls];
    return {
      id: i, name, cls, side, x, y, cloak, accent,
      title: c.title, maxHp: c.hp, hp: c.hp, atk: c.atk, armor: c.armor,
      move: c.move, minRange: c.minRange, maxRange: c.maxRange, speed: c.speed,
      weapon: c.weapon, skill: c.skill, splash: !!c.splash, heal: c.heal || 0,
      boss: !!c.boss, moved: false, acted: false, alive: true,
      px: x, py: y, flash: 0, bob: i * 1.7,
    };
  });
}

export const unitAt = (units, x, y) => units.find((u) => u.alive && u.x === x && u.y === y) || null;

/**
 * Dijkstra over terrain costs. Enemies block passage entirely; allies can be
 * passed through but not stopped on. Returns Map key -> {x, y, cost, from}.
 */
export function movementRange(unit, units) {
  const open = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, from: null };
  open.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const step = terrainAt(x, y).cost;
      if (!Number.isFinite(step)) continue;
      const blocker = unitAt(units, x, y);
      if (blocker && blocker.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(x, y);
      if (open.has(k) && open.get(k).cost <= cost) continue;
      const node = { x, y, cost, from: cur };
      open.set(k, node);
      frontier.push(node);
    }
  }
  // Cannot end the move standing on somebody else.
  for (const [k, node] of open) {
    const other = unitAt(units, node.x, node.y);
    if (other && other !== unit) open.delete(k);
  }
  return open;
}

/** Tiles a unit could strike from (x, y): a Manhattan ring, clipped to the map. */
export function attackTilesFrom(unit, x, y) {
  const tiles = [];
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const d = Math.abs(tx - x) + Math.abs(ty - y);
      if (d >= unit.minRange && d <= unit.maxRange) tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

export const canStrike = (unit, target) => {
  const d = dist(unit, target);
  return d >= unit.minRange && d <= unit.maxRange;
};

/**
 * The forecast both sides see before committing: hit chance after cover,
 * damage after armour + terrain, and whether the defender can answer.
 */
export function forecast(attacker, defender) {
  const ground = terrainAt(defender.x, defender.y);
  const hit = Math.max(55, Math.min(95, 92 - ground.cover));
  let dmg = attacker.atk - defender.armor - ground.def;
  if (attacker.cls === 'archer' && tileChar(attacker.x, attacker.y) === 'h') dmg += 2;
  dmg = Math.max(1, dmg);
  const counter = defender.alive && !defender.heal && canStrike(defender, attacker);
  const counterDmg = counter
    ? Math.max(1, Math.round((defender.atk - attacker.armor - terrainAt(attacker.x, attacker.y).def) * 0.6))
    : 0;
  return { hit, dmg, cover: ground.cover, groundName: ground.name, counter, counterDmg };
}

/** Roll one strike. Returns {hit, dmg} — dmg 0 on a miss. */
export function rollStrike(attacker, defender, rng) {
  const f = forecast(attacker, defender);
  if (rng() * 100 >= f.hit) return { hit: false, dmg: 0, forecast: f };
  const variance = Math.floor(rng() * 3); // +0..2, never below the forecast
  return { hit: true, dmg: f.dmg + variance, forecast: f };
}

/**
 * Raider AI: pick the reachable tile + target pair with the best trade.
 * Kills are prized, soft targets (archer/mage/cleric) are preferred, cover
 * and high ground are worth a point or two, and nobody suicides into the
 * knight for chip damage if a softer meal is in reach.
 */
export function planRaiderTurn(unit, units) {
  const heroes = units.filter((u) => u.alive && u.side !== unit.side);
  const range = movementRange(unit, units);
  let best = null;
  for (const node of range.values()) {
    const ghost = { ...unit, x: node.x, y: node.y };
    const groundBonus = terrainAt(node.x, node.y).cover / 10 + terrainAt(node.x, node.y).def;
    for (const hero of heroes) {
      if (!canStrike(ghost, hero)) continue;
      const f = forecast(ghost, hero);
      let score = (f.hit / 100) * f.dmg * 2 + groundBonus;
      if (f.dmg >= hero.hp) score += 40;               // take the kill
      if (hero.heal || hero.cls === 'mage' || hero.cls === 'archer') score += 6;
      if (f.counter) score -= (f.counterDmg / Math.max(1, unit.hp)) * 14;
      if (score > (best?.score ?? -Infinity)) best = { score, moveTo: node, target: hero };
    }
  }
  if (best) return best;
  // Nobody in reach: advance on the nearest hero, favouring cover on the way.
  let bestAdvance = null;
  for (const node of range.values()) {
    const nearest = Math.min(...heroes.map((h) => Math.abs(h.x - node.x) + Math.abs(h.y - node.y)));
    const score = -nearest * 3 + terrainAt(node.x, node.y).cover / 8 - node.cost * 0.1;
    if (score > (bestAdvance?.score ?? -Infinity)) bestAdvance = { score, moveTo: node, target: null };
  }
  return bestAdvance;
}

/** Turn-order strip: fastest first, heroes win ties, the dead drop out. */
export function turnOrder(units) {
  return units.filter((u) => u.alive)
    .slice()
    .sort((a, b) => b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1));
}
