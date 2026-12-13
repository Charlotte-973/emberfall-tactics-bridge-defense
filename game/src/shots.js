// Emberfall Tactics — deterministic screenshot staging (?shot=…&seed=1).
// Each scene is a real mid-game state the rules could have produced: units
// wounded, some heroes already acted, ranges and forecasts live.

function place(state, name, x, y, hp, flags = {}) {
  const u = state.units.find((unit) => unit.name === name);
  u.x = x; u.y = y; u.px = x; u.py = y;
  if (hp != null) u.hp = hp;
  Object.assign(u, flags);
  return u;
}

function floater(state, x, y, text, color, big = false) {
  state.floaters.push({ x, y, text, color, big, life: 0.88 });
}

/** Cover: Sola on the bridge, cinderburst range lit, forecast open, round 3. */
export function stageBattle(state, select, setForecast) {
  state.phase = 'player';
  state.round = 3;
  place(state, 'Bram', 4, 4, 24, { acted: true, moved: true });
  place(state, 'Wren', 3, 2, 17, { acted: true, moved: true });
  const sola = place(state, 'Sola', 5, 4, 21);
  place(state, 'Mira', 2, 5, 25);
  const ghor = place(state, 'Ghor', 7, 4, 22);
  place(state, 'Vex', 9, 4, 38);
  place(state, 'Ash', 7, 2, 9);
  place(state, 'Ember', 8, 6, 18);
  place(state, 'Nyx', 9, 6, 21);
  place(state, 'Rook', 8, 5, 19);
  state.stats = { kills: 0, damageDealt: 41, damageTaken: 26, healed: 13 };
  state.log = [
    'Wren shot Ash for 9 — the wolf is limping.',
    'Ghor mauled Bram for 7 through his armour.',
    'Mira mended Bram +13. Sola, burn them.',
  ];
  select(sola);
  state.cursor = { x: ghor.x, y: ghor.y };
  state.hoverUnit = ghor;
  setForecast(sola, ghor);
  floater(state, 7, 2, '-9', '#ffd94e');
  floater(state, 4, 4, '-7', '#ff8a7a');
  floater(state, 4, 4, '+13', '#7dffa8');
  state.floaters[2].y = 3.4;
}

/** Bram holding the bridge mouth, move range + a raider in sword reach. */
export function stagePlay(state, select, setForecast) {
  state.phase = 'player';
  state.round = 2;
  const bram = place(state, 'Bram', 5, 4, 31);
  place(state, 'Wren', 3, 3, 23, { acted: true, moved: true });
  place(state, 'Sola', 2, 5, 21);
  place(state, 'Mira', 1, 4, 25);
  const rook = place(state, 'Rook', 6, 4, 25);
  place(state, 'Vex', 9, 4, 40);
  place(state, 'Ghor', 8, 3, 34);
  place(state, 'Ash', 8, 1, 18);
  place(state, 'Ember', 8, 7, 18);
  place(state, 'Nyx', 10, 6, 21);
  state.stats = { kills: 0, damageDealt: 18, damageTaken: 5, healed: 0 };
  state.log = [
    'Wren picked Rook for 5 from the ruins.',
    'Rook rushed the bridge — Bram, hold him!',
  ];
  select(bram);
  state.cursor = { x: rook.x, y: rook.y };
  state.hoverUnit = rook;
  setForecast(bram, rook);
  floater(state, 6, 4, '-5', '#ffd94e');
}

/** Title screen over the untouched battlefield. */
export function stageStart(state) {
  state.phase = 'title';
  state.round = 1;
  state.log = ['The raiders are coming for the bridge.'];
}

/** Victory screen with the battle's tally behind it. */
export function stageEnd(state) {
  state.phase = 'won';
  state.round = 6;
  place(state, 'Bram', 7, 4, 18, { acted: true, moved: true });
  place(state, 'Wren', 6, 3, 12, { acted: true, moved: true });
  place(state, 'Sola', 6, 5, 9, { acted: true, moved: true });
  place(state, 'Mira', 5, 4, 21, { acted: true, moved: true });
  for (const foe of state.units.filter((u) => u.side === 'foe')) {
    foe.alive = false;
    foe.hp = 0;
  }
  state.stats = { kills: 6, damageDealt: 168, damageTaken: 74, healed: 39 };
  state.log = ['Sola\'s cinderburst fells Vex!', 'The bridge holds. Emberfall is safe.'];
  floater(state, 8, 4, 'VEX FALLS!', '#ffd94e', true);
}
