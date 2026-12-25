// Full Tilt's rules, with nothing to draw: the tilt model of Balanza-Martinez,
// Caballero, Cantu, Garcia, Gomez, Luchsinger, Reyes, Schweller and Wylie,
// "Full Tilt: Universal Constructors for General Shapes with Uniform External
// Forces" (SODA 2019, arXiv:1907.06741), made into a puzzle, with the ways of
// sticking around it as kinds of tile.
//
// A board is a grid of open and blocked cells. Each tile sits on an open cell
// and has one label: a colour, red a, blue b or gold c, and a kind, or coal s.
// - Coal sticks to nothing (the paper's ε, a spacer).
// - Bowed tiles (A, B, C) stick on touching, as in the paper: two that come
//   to touch bond after every step, mid-slide.
// - Plain tiles (a, b, c) stick only when the player glues: then every two
//   touching colours bond at once, of either kind. A bowed tile touching a
//   plain one waits for glue too.
// Tiles stuck together are one rigid polyomino for good.
//
// A step moves every polyomino one cell the same way, except those that would
// run into a blocked cell or into a polyomino that isn't moving. A tilt is
// steps until nothing moves. A level may start with polyominoes (`pieces`).
//
// A goal is a shape in colours (* for any colour), of either kind. Built
// anywhere, by default: one polyomino exactly that. With `at`, it must be
// there instead, tile for tile.

export const DIRS = {
  up: [0, -1],
  right: [1, 0],
  down: [0, 1],
  left: [-1, 0],
};
// The paper's names for the tilts, and its order for them.
export const COMPASS = { up: "N", right: "E", down: "S", left: "W" };
export const MOVES = ["up", "right", "down", "left"];
export const GLUE = "glue";

export const STICKY = "abcABC";
export const BOWED = "ABC";
export const LABELS = "abcABCs";
// A tile's colour, whatever its kind: a, b or c (or s).
export const colourOf = (label) => label.toLowerCase();
const sticks = (p, q) => STICKY.includes(p) && STICKY.includes(q);
const bonds = (p, q) => BOWED.includes(p) && BOWED.includes(q);

// A level, ready to play, from its definition: `map` rows of # (blocked),
// . (open) and tile labels; `goal` rows of colours, * (any colour) and .
// (no tile); optionally `at` [x, y] for the goal's top left, and `pieces`,
// rows like the map's where tiles with the same letter start as one
// polyomino. Throws on a malformed one. `glue` says whether there's anything
// to glue: any plain tile.
export function makeLevel(def) {
  const rows = def.map;
  const h = rows.length;
  const w = rows[0].length;
  if (rows.some((r) => r.length !== w)) throw new Error(`${def.name}: map rows differ in length`);
  const open = new Uint8Array(w * h);
  const tiles = [];
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === "#") return;
      if (ch !== "." && !LABELS.includes(ch)) throw new Error(`${def.name}: what is '${ch}'?`);
      open[y * w + x] = 1;
      if (ch !== ".") tiles.push({ at: y * w + x, label: ch, piece: def.pieces?.[y]?.[x] ?? "." });
    }),
  );
  for (let x = 0; x < w; x++) if (open[x] || open[(h - 1) * w + x]) throw new Error(`${def.name}: the board must be walled`);
  for (let y = 0; y < h; y++) if (open[y * w] || open[y * w + w - 1]) throw new Error(`${def.name}: the board must be walled`);
  // Tiles given the same piece letter start as one polyomino.
  const groups = new Map();
  const polys = [];
  for (const t of tiles) {
    if (t.piece === "." || t.piece === " ") polys.push({ cells: [t.at], labels: t.label });
    else {
      if (!groups.has(t.piece)) polys.push(groups.set(t.piece, { cells: [], labels: "" }).get(t.piece));
      const g = groups.get(t.piece);
      g.cells.push(t.at);
      g.labels += t.label;
    }
  }
  const goal = makeGoal(def.goal);
  if (def.at) {
    const [x0, y0] = def.at;
    for (const { dx, dy } of goal.cells) if (!open[(y0 + dy) * w + x0 + dx]) throw new Error(`${def.name}: the goal's place isn't open`);
  }
  const glue = tiles.some((t) => "abc".includes(t.label));
  const level = { def, w, h, open, goal, glue, at: def.at ?? null };
  level.start = settle(level, { w, polys }, bonds);
  return level;
}

// The goal's cells relative to its first one in reading order, with what each
// wants, and where that first one is in its bounding box (for `at`).
export function makeGoal(rows) {
  const cells = [];
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      if (ch !== "*" && !"abc".includes(ch)) throw new Error(`goal: what is '${ch}'?`);
      cells.push({ x, y, want: ch });
    }),
  );
  if (!cells.length) throw new Error("goal: empty");
  return { rows, cells: cells.map((c) => ({ dx: c.x, dy: c.y, want: c.want })) };
}

// A state is { w, polys }, each polyomino its cells (indices y*w+x, sorted)
// and their labels, in the same order, polyominoes in order of first cell.
// States are never changed in place.

// The state in order, and every pair of touching tiles that `bond` says
// stick, stuck (bonds: bowed to bowed; sticks: any colours, glue's).
function settle(level, state, bond = null) {
  const { w } = state;
  const polys = state.polys;
  const parent = polys.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  if (bond) {
    const owner = new Map();
    polys.forEach((p, i) => p.cells.forEach((c, k) => owner.set(c, [i, k])));
    for (const [c, [i, k]] of owner) {
      for (const d of [1, w]) {
        const n = owner.get(c + d);
        if (n && bond(polys[i].labels[k], polys[n[0]].labels[n[1]])) parent[find(i)] = find(n[0]);
      }
    }
  }
  const groups = new Map();
  polys.forEach((p, i) => {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    for (let k = 0; k < p.cells.length; k++) groups.get(r).push([p.cells[k], p.labels[k]]);
  });
  const out = [...groups.values()].map((g) => {
    g.sort((a, b) => a[0] - b[0]);
    return { cells: g.map((e) => e[0]), labels: g.map((e) => e[1]).join("") };
  });
  out.sort((a, b) => a.cells[0] - b.cells[0]);
  return { w, polys: out };
}

// The moves there are: the four tilts, and "glue" when gluing would stick anything.
export function actions(level, state) {
  return gluable(state) ? [...MOVES, GLUE] : MOVES;
}

// Whether two colours of different polyominoes touch.
function gluable(state) {
  const { w } = state;
  const owner = new Map();
  state.polys.forEach((p, i) => p.cells.forEach((c, k) => owner.set(c, [i, p.labels[k]])));
  for (const [c, [i, l]] of owner)
    for (const d of [1, w]) {
      const n = owner.get(c + d);
      if (n && n[0] !== i && sticks(l, n[1])) return true;
    }
  return false;
}

// What an action is: { dir } or { glue: true }.
export const parseAction = (action) => (action === GLUE ? { glue: true } : { dir: action });

// One step `dir`: what can go, gone, and what's bowed and touching, bonded.
// `moved` has the cells the moving tiles left. Null if nothing moves.
export function step(level, state, dir) {
  const [dx, dy] = DIRS[dir];
  const { w, open } = level;
  const d = dy * w + dx;
  const owner = new Map();
  state.polys.forEach((p, i) => p.cells.forEach((c) => owner.set(c, i)));
  const moving = new Set(state.polys.keys());
  // Drop whatever is blocked, by a wall or by something staying, until all that's left can go.
  for (let changed = true; changed; ) {
    changed = false;
    for (const i of moving) {
      const blocked = state.polys[i].cells.some((c) => {
        if (!open[c + d]) return true;
        const o = owner.get(c + d);
        return o !== undefined && !moving.has(o);
      });
      if (blocked) {
        moving.delete(i);
        changed = true;
      }
    }
  }
  if (!moving.size) return null;
  const polys = state.polys.map((p, i) => (moving.has(i) ? { cells: p.cells.map((c) => c + d), labels: p.labels } : p));
  const next = settle(level, { w, polys }, bonds);
  next.moved = new Set([...moving].flatMap((i) => state.polys[i].cells));
  return next;
}

// What an action does, frame by frame: each step's state for a tilt (the
// last is where it ends), or the glued state; empty if nothing changes.
export function play(level, state, action) {
  const a = parseAction(action);
  if (a.glue) return gluable(state) ? [{ ...settle(level, state, sticks), glued: true }] : [];
  const frames = [];
  for (let s = step(level, state, a.dir); s; s = step(level, s, a.dir)) {
    frames.push(s);
    if (frames.length > level.w * level.h) throw new Error("a tilt that never ends");
  }
  return frames;
}

// The paper's tilt: everything slides `move`.
export const tilt = (level, state, move) => play(level, state, move);

export function after(level, state, action) {
  const frames = play(level, state, action);
  return frames.length ? frames[frames.length - 1] : state;
}

// The same state, as a string: equal strings, equal states.
export const keyOf = (state) => state.polys.map((p) => `${p.cells.join(",")}:${p.labels}`).join("|");

// The polyomino that is the goal, if one is (or, for a goal `at` a place, the
// tiles there, if they're right).
export function built(level, state) {
  const g = level.goal.cells;
  const { w } = level;
  if (level.at) {
    const [x0, y0] = level.at;
    const label = new Map();
    for (const p of state.polys) p.cells.forEach((c, k) => label.set(c, p.labels[k]));
    const cells = g.map(({ dx, dy }) => (y0 + dy) * w + x0 + dx);
    const ok = g.every(({ want }, i) => {
      const l = label.get(cells[i]);
      return l !== undefined && STICKY.includes(l) && (want === "*" || colourOf(l) === want);
    });
    return ok ? { cells, labels: cells.map((c) => label.get(c)).join("") } : undefined;
  }
  const [o] = g;
  return state.polys.find((p) => {
    if (p.cells.length !== g.length) return false;
    const ox = (p.cells[0] % w) - o.dx;
    const oy = Math.floor(p.cells[0] / w) - o.dy;
    return g.every(({ dx, dy, want }) => {
      const k = p.cells.indexOf((oy + dy) * w + ox + dx);
      return k >= 0 && (want === "*" || colourOf(p.labels[k]) === want);
    });
  });
}

export const won = (level, state) => Boolean(built(level, state));

// The fewest moves from `state` to a win, by breadth-first search: { moves,
// states, exhausted }, moves null if there is no way (or none in `limit`
// states); exhausted says whether every reachable state was seen.
// With `maxGlue`, gluing at most that many times: a level that can't be won
// with one glue must be built in stages.
export function solve(level, state = level.start, limit = 200000, { maxGlue = Infinity } = {}) {
  if (won(level, state)) return { moves: [], states: 1, exhausted: false };
  const glues = new Map();
  const keyed = (s, g) => (maxGlue === Infinity ? keyOf(s) : `${keyOf(s)}#${g}`);
  const seen = new Map([[keyed(state, 0), null]]);
  glues.set(state, 0);
  let frontier = [state];
  while (frontier.length) {
    const next = [];
    for (const s of frontier) {
      const g = glues.get(s);
      const k = keyed(s, g);
      for (const action of actions(level, s)) {
        const tg = g + (action === GLUE ? 1 : 0);
        if (tg > maxGlue) continue;
        const t = after(level, s, action);
        const tk = keyed(t, tg);
        if (seen.has(tk)) continue;
        seen.set(tk, [k, action]);
        if (won(level, t)) return { moves: pathTo(seen, tk), states: seen.size, exhausted: false };
        if (seen.size >= limit) return { moves: null, states: seen.size, exhausted: false };
        glues.set(t, tg);
        next.push(t);
      }
    }
    frontier = next;
  }
  return { moves: null, states: seen.size, exhausted: true };
}

function pathTo(seen, key) {
  const moves = [];
  for (let e = seen.get(key); e; e = seen.get(e[0])) moves.unshift(e[1]);
  return moves;
}

// Stars for a solution: three at par, two within half again, one otherwise.
export function starsFor(moves, par) {
  if (moves <= par) return 3;
  if (moves <= Math.ceil(par * 1.5)) return 2;
  return 1;
}

// Moves in the paper's letters, ⟨S, E, N⟩, glue as +.
export const word = (moves) => `⟨${moves.map((m) => (m === GLUE ? "+" : COMPASS[m])).join(", ")}⟩`;
