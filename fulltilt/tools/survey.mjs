// The variant survey: random boards of every kind of present (bowed, which
// stick on touching; plain, which stick when glued; or the first half bowed
// and the rest plain), single tiles or some polyominoes to start, each
// searched through, measuring what makes a puzzle that builds something
// big: can every colour on the board end up one structure, how many moves the
// hardest such structure takes, how many different ones there are, how much
// of the board's states are dead ends for it, and how many shortest
// solutions it has (fewer is a sharper puzzle).
//   node tools/survey.mjs [seeds per cell, default 24] [tiles, default "aaabbs"]
import { actions, after, keyOf } from "../../docs/fulltilt/rules.js";
import { deadShare, explore, randomBoard, rowsOf } from "../../docs/fulltilt/search.js";

const SEEDS = Number(process.argv[2] ?? 24);
const TILES = process.argv[3] ?? "aaabbs";
// Board and search size, and which starts to try, from the environment.
const env = (k, d) => (process.env[k] === undefined ? d : process.env[k]);
const [W, H, BLOCKS] = [Number(env("W", 8)), Number(env("H", 8)), Number(env("BLOCKS", 9))];
const LIMIT = Number(env("LIMIT", 120000));
const STARTS = env("POLYS", "0,2").split(",").map(Number);

const median = (xs) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

// The number of shortest move sequences from the start to any state that has
// `key`, by counting paths through the breadth-first layers.
function shortestWays(level, explored, key, par) {
  const { seen, edges } = explored.graph;
  let layer = new Map([[keyOf(level.start), 1]]);
  for (let d = 0; d < par; d++) {
    const next = new Map();
    for (const [k, n] of layer) for (const t of edges.get(k) ?? []) next.set(t, (next.get(t) ?? 0) + n);
    layer = next;
  }
  let ways = 0;
  for (const [k, n] of layer) if (seen.get(k).polys.some((g) => rowsOf(level, g).join("/") === key)) ways += n;
  return ways;
}

const rows = [];
// The tiles as each kind: upper case is bowed, lower plain.
const KINDS = {
  bows: (t) => t.toUpperCase().replace(/S/g, "s"),
  plain: (t) => t.toLowerCase(),
  mixed: (t) => [...t.toLowerCase()].map((c, i) => (i % 2 ? c : c.toUpperCase())).join("").replace(/S/g, "s"),
};
for (const [kind, as] of Object.entries(KINDS))
  for (const polys of STARTS) {
    const tiles = as(polys ? TILES.slice(0, Math.max(2, TILES.length - 3)) : TILES);
    const m = { boards: 0, complete: 0, full: 0, par: [], quick: [], kinds: [], dead: [], ways: [], states: [], branch: [] };
    for (let seed = 1; m.boards < SEEDS && seed < SEEDS * 20; seed++) {
      const board = randomBoard(seed * 7919, { w: W, h: H, blocks: BLOCKS, tiles, polys, bows: kind !== "plain" });
      if (!board) continue;
      m.boards++;
      const { def, level } = board;
      const explored = explore(level, LIMIT);
      m.states.push(explored.states);
      if (!explored.complete) continue;
      m.complete++;
      m.branch.push(actions(level, level.start).filter((a) => keyOf(after(level, level.start, a)) !== keyOf(level.start)).length);
      const colours = def.map.join("").replace(/[^abcABC]/g, "").length;
      const full = [...explored.shapes].filter(([k]) => k.replace(/[./]/g, "").length === colours);
      if (!full.length) continue;
      m.full++;
      const [key, par] = full.reduce((a, b) => (b[1] > a[1] ? b : a));
      m.par.push(par);
      m.quick.push(Math.min(...full.map((f) => f[1])));
      m.kinds.push(full.length);
      m.dead.push(deadShare(level, explored, key));
      m.ways.push(shortestWays(level, explored, key, par));
    }
    rows.push({
      variant: `${kind}/${polys ? "polys" : "singles"}`,
      tiles,
      boards: m.boards,
      "searched": `${m.complete}/${m.boards}`,
      "all-in-one": `${m.full}/${m.complete}`,
      "quickest med": median(m.quick),
      "par med": median(m.par),
      "par max": m.par.length ? Math.max(...m.par) : NaN,
      "shapes med": median(m.kinds),
      "dead med": Number(median(m.dead).toFixed(2)),
      "ways med": median(m.ways),
      "states med": median(m.states),
      "moves at start": median(m.branch),
    });
    console.error(rows.at(-1).variant, "done");
  }
console.table(rows);
