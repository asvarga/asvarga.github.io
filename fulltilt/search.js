// What a board can build: every state its moves reach, and every polyomino
// in them, each at the fewest moves that make it. For the
// level generator, the variant survey and the tests; the page uses it for
// random boards.
import { actions, after, colourOf, keyOf, makeLevel } from "./rules.js";

// A polyomino as goal rows: its bounding box, colours where it has tiles.
export function rowsOf(level, group) {
  const xs = group.cells.map((c) => c % level.w);
  const ys = group.cells.map((c) => Math.floor(c / level.w));
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const rows = Array.from({ length: Math.max(...ys) - y0 + 1 }, () => Array(Math.max(...xs) - x0 + 1).fill("."));
  group.cells.forEach((c, k) => (rows[ys[k] - y0][xs[k] - x0] = colourOf(group.labels[k])));
  return rows.map((r) => r.join(""));
}

// Every reachable state, breadth first, up to `limit`: { shapes: Map(rows
// joined by "/" → fewest moves), states, complete, depth (the farthest
// state's), graph (when complete, for deadShare) }.
export function explore(level, limit = 100000) {
  const shapes = new Map();
  const note = (s, depth) => {
    for (const g of s.polys) {
      if (g.cells.length < 2) continue;
      const k = rowsOf(level, g).join("/");
      if (!shapes.has(k)) shapes.set(k, depth);
    }
  };
  const seen = new Map([[keyOf(level.start), level.start]]);
  const edges = new Map();
  note(level.start, 0);
  let frontier = [level.start];
  let depth = 0;
  for (; frontier.length; depth++) {
    const next = [];
    for (const s of frontier) {
      const out = [];
      for (const a of actions(level, s)) {
        const t = after(level, s, a);
        const tk = keyOf(t);
        out.push(tk);
        if (seen.has(tk)) continue;
        seen.set(tk, t);
        note(t, depth + 1);
        next.push(t);
        if (seen.size >= limit) return { shapes, states: seen.size, complete: false, depth: depth + 1 };
      }
      edges.set(keyOf(s), out);
    }
    frontier = next;
  }
  return { shapes, states: seen.size, complete: true, depth: depth - 1, graph: { seen, edges } };
}

// Of a complete exploration, the share of states from which shape `key` can
// never be built: how easy it is to ruin the board for good.
export function deadShare(level, explored, key) {
  const { seen, edges } = explored.graph;
  const has = (s) => s.polys.some((g) => g.cells.length > 1 && rowsOf(level, g).join("/") === key);
  const back = new Map();
  for (const [k, out] of edges) for (const t of out) (back.get(t) ?? back.set(t, []).get(t)).push(k);
  const alive = new Set();
  const todo = [];
  for (const [k, s] of seen)
    if (has(s)) {
      alive.add(k);
      todo.push(k);
    }
  while (todo.length)
    for (const p of back.get(todo.pop()) ?? [])
      if (!alive.has(p)) {
        alive.add(p);
        todo.push(p);
      }
  return 1 - alive.size / seen.size;
}

// A small seeded generator (mulberry32).
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The shapes a random board may start with as pieces, besides single tiles
// (plain, or with `bows` bowed).
const PIECES = [["aa"], ["a", "a"], ["ab"], ["b", "a"], ["aa", "a."], ["bb"], ["b", "b"], [".b", "bb"]];

// A random board from a seed: a walled w×h board with some blocks and tiles
// (and `polys` polyominoes to start with). Null if it won't do.
export function randomBoard(seed, { w = 8, h = 8, blocks = 9, tiles = "AABBs", polys = 0, bows = false, name = `Random #${seed}` } = {}) {
  const r = rng(seed);
  const grid = Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => (x === 0 || y === 0 || x === w - 1 || y === h - 1 ? "#" : ".")),
  );
  const pieces = Array.from({ length: h }, () => Array(w).fill("."));
  const empty = () => {
    for (let tries = 0; tries < 500; tries++) {
      const x = 1 + Math.floor(r() * (w - 2));
      const y = 1 + Math.floor(r() * (h - 2));
      if (grid[y][x] === ".") return [x, y];
    }
    return null;
  };
  for (let i = 0; i < blocks; i++) {
    const at = empty();
    if (!at) return null;
    grid[at[1]][at[0]] = "#";
  }
  for (let i = 0; i < polys; i++) {
    const shape = PIECES[Math.floor(r() * PIECES.length)];
    const at = empty();
    if (!at) return null;
    for (let dy = 0; dy < shape.length; dy++)
      for (let dx = 0; dx < shape[dy].length; dx++) {
        const ch = bows ? shape[dy][dx].toUpperCase() : shape[dy][dx];
        if (ch === ".") continue;
        const [x, y] = [at[0] + dx, at[1] + dy];
        if (grid[y]?.[x] !== ".") return null;
        grid[y][x] = ch;
        pieces[y][x] = "PQRSTUVWXYZ"[i];
      }
  }
  for (const t of tiles) {
    const at = empty();
    if (!at) return null;
    grid[at[1]][at[0]] = t;
  }
  const def = { name, map: grid.map((row) => row.join("")), goal: ["a"] };
  if (polys) def.pieces = pieces.map((row) => row.join(""));
  let level;
  try {
    level = makeLevel(def);
  } catch {
    return null;
  }
  // Tiles that start stuck together by chance make the level shorter, not harder.
  if (level.start.polys.length !== tiles.length + polys) return null;
  return { def, level };
}

// A random level from a seed: a random board, and as its goal the polyomino (of
// `size` tiles at least, or with `all` every colour on the board) that takes
// the most moves to build, within `most`. Null if the seed makes nothing
// worth playing. `withStats` adds what the survey measures.
export function randomLevel(seed, opts = {}) {
  const { size = 3, most = 16, least = 0, all = false, limit = 60000, want = null } = opts;
  const board = randomBoard(seed, opts);
  if (!board) return null;
  const { def, level } = board;
  const explored = explore(level, limit);
  if (!explored.complete) return null;
  const colours = def.map.join("").replace(/[^abcABC]/g, "").length;
  let best = null;
  for (const [k, depth] of explored.shapes) {
    const n = k.replace(/[./]/g, "").length;
    if (n < (all ? colours : size) || depth > most || depth < least || (want && k !== want)) continue;
    if (!best || depth > best.depth || (depth === best.depth && n > best.n)) best = { k, depth, n };
  }
  if (!best) return null;
  const out = { ...def, goal: best.k.split("/"), par: best.depth };
  if (opts.withStats) out.stats = { states: explored.states, dead: deadShare(level, explored, best.k), shapes: explored.shapes.size, size: best.n };
  return out;
}
