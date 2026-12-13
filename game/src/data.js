// Emberfall Tactics — the map, the terrain rules and the two warbands.
// Everything here is plain data: the engine reads it, the renderer paints it.

export const COLS = 12;
export const ROWS = 9;

// One character per tile. The river splits the field; the stone bridge at
// row 4 is the only dry crossing, which is where the fight happens.
export const MAP = [
  '..ff....hh..',
  '.ff..~~..h..',
  '....r~~..ff.',
  '.f..r~~.ff..',
  '.....==.....',
  '.ff..~~..rr.',
  '..f..~~.r...',
  '.hh..~~..ff.',
  '..hh....ff..',
];

// cover: hit-chance penalty for anyone shooting at a unit standing here.
// def: flat damage soaked. cost: movement points to enter (Infinity = never).
export const TERRAIN = {
  '.': { name: 'Embergrass', cost: 1, cover: 0, def: 0 },
  f: { name: 'Pinewood', cost: 2, cover: 20, def: 1 },
  h: { name: 'High ground', cost: 2, cover: 10, def: 1 },
  r: { name: 'Old ruins', cost: 1, cover: 15, def: 2 },
  '~': { name: 'River', cost: Infinity, cover: 0, def: 0 },
  '=': { name: 'Stone bridge', cost: 1, cover: 0, def: 0 },
};

// minRange/maxRange are Manhattan distance. splash: neighbours of the target
// also burn. heal: this class mends allies instead of attacking.
export const CLASSES = {
  knight:   { title: 'Knight',   hp: 38, atk: 12, armor: 3, move: 4, minRange: 1, maxRange: 1, speed: 5,
              weapon: 'Emberbrand sword', skill: 'Shieldwall: heavy armour soaks 3 of every hit.' },
  archer:   { title: 'Archer',   hp: 23, atk: 10, armor: 0, move: 4, minRange: 2, maxRange: 3, speed: 8,
              weapon: 'Yew longbow', skill: 'Deadeye: shoots 2–3 tiles; +2 damage from high ground.' },
  mage:     { title: 'Pyromancer', hp: 21, atk: 13, armor: 0, move: 3, minRange: 1, maxRange: 2, speed: 6, splash: true,
              weapon: 'Cinder staff', skill: 'Cinderburst: half damage splashes to enemies beside the target.' },
  cleric:   { title: 'Cleric',   hp: 25, atk: 0, armor: 1, move: 4, minRange: 1, maxRange: 2, speed: 7, heal: 13,
              weapon: 'Dawn mace', skill: 'Mend: restores 13 HP to an ally within 2 tiles.' },
  brute:    { title: 'Ash Brute', hp: 34, atk: 12, armor: 2, move: 3, minRange: 1, maxRange: 1, speed: 3,
              weapon: 'Rust maul', skill: 'Slow, armoured, hits like a falling gate.' },
  wolf:     { title: 'Ember Wolf', hp: 18, atk: 9, armor: 0, move: 6, minRange: 1, maxRange: 1, speed: 10,
              weapon: 'Fangs', skill: 'Fast flanker — it will come around the trees for your archer.' },
  cultist:  { title: 'Cinder Cultist', hp: 21, atk: 11, armor: 0, move: 3, minRange: 1, maxRange: 2, speed: 6,
              weapon: 'Ash wand', skill: 'Hurls cinders from two tiles away.' },
  skirmisher:{ title: 'Raider',  hp: 25, atk: 10, armor: 1, move: 5, minRange: 1, maxRange: 1, speed: 8,
              weapon: 'Hooked blade', skill: 'Quick feet, quicker knife.' },
  warlord:  { title: 'Warlord Vex', hp: 40, atk: 13, armor: 3, move: 3, minRange: 1, maxRange: 1, speed: 4, boss: true,
              weapon: 'Widowmaker axe', skill: 'The raiders follow Vex. Bring him down.' },
};

// name, class, side, start tile, cloak colour, accent colour
export const ROSTER = [
  ['Bram', 'knight', 'hero', 2, 4, '#3f6fb5', '#f2c14e'],
  ['Wren', 'archer', 'hero', 1, 3, '#3e8e5a', '#e8f2d8'],
  ['Sola', 'mage', 'hero', 1, 5, '#b5452e', '#ffb347'],
  ['Mira', 'cleric', 'hero', 0, 4, '#e8e0cc', '#d9a441'],
  ['Vex', 'warlord', 'foe', 10, 4, '#4a2b3a', '#e5484d'],
  ['Ghor', 'brute', 'foe', 9, 3, '#5c4a3a', '#c9c9c9'],
  ['Ash', 'wolf', 'foe', 8, 2, '#6b6f7a', '#ff7a3c'],
  ['Ember', 'wolf', 'foe', 8, 6, '#5a5e68', '#ff7a3c'],
  ['Nyx', 'cultist', 'foe', 10, 6, '#5b3a8e', '#c084fc'],
  ['Rook', 'skirmisher', 'foe', 9, 5, '#7a4a2b', '#f2c14e'],
];

export const OBJECTIVE = 'Rout the raiders — defeat all 6, Vex included.';
