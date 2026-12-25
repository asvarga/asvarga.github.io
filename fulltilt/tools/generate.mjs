// Writes docs/fulltilt/levels.js: the hand-made levels that teach the model, then
// random boards from search.js, chapter by chapter, each the first seed whose
// goal's par falls in the chapter's next band. Every par is worked out by
// breadth-first search over every move, so it is the fewest there are.
// Upper case tiles are bowed (stick on touching), lower case plain (stick
// when glued), s coal.
//   node tools/generate.mjs
import { writeFileSync } from "node:fs";
import { makeLevel, solve } from "../../docs/fulltilt/rules.js";
import { randomLevel } from "../../docs/fulltilt/search.js";

// Hand-made: a few tiles and a wall or two, each to show one thing.
const TAUGHT = [
  {
    name: "Tilt",
    note: "Arrows tilt the board, and every present slides as far as it can. Presents with bows stick together as soon as they touch. Build the goal: red left of blue.",
    map: ["#######", "#A....#", "#.....#", "#....B#", "#######"],
    goal: ["ab"],
  },
  {
    name: "Coal",
    note: "Coal sticks to nothing (it's what the naughty list gets). The paper puts spacers like it between fuel tiles so they don't clump. Here it's in the way.",
    map: ["########", "#A.s.B.#", "#......#", "#..#...#", "########"],
    goal: ["ab"],
  },
  {
    name: "Stuck for good",
    note: "Once presents stick they move as one, and never come apart. Undo (Z) if they stick wrong.",
    map: ["#########", "#A.....B#", "#...#...#", "#.#...#.#", "#B.....A#", "#########"],
    goal: ["ab", "ba"],
  },
  {
    name: "Rigid",
    note: "A polyomino slides whole, and stops as soon as any one of its tiles is blocked.",
    map: ["########", "#...B.##", "#....#.#", "###..AA#", "#....#.#", "########"],
    goal: ["aab"],
  },
];

// Chapters of random boards: the bands of par, one level a band, named in
// order (the names fit the goals these seeds give; rename if they change).
const CHAPTERS = [
  { tiles: "AAB", w: 7, h: 7, blocks: 6, bands: [[4, 5], [5, 6], [6, 7]], names: ["Elbow", "Heel", "Sandwich"] },
  { tiles: "AABB", w: 8, h: 7, blocks: 8, bands: [[6, 7], [7, 8], [8, 9], [9, 10]], names: ["Stairs", "Hook", "Corner", "Crook"] },
  {
    tiles: "AABBs",
    w: 8,
    h: 8,
    blocks: 9,
    bands: [[7, 8], [9, 10], [10, 11], [11, 12]],
    names: ["Soot", "Square", "Zigzag", "Kink"],
    note: "Coal again: a lump that slides but never sticks, to stop the presents where you want them.",
  },
  {
    tiles: "ABCs",
    w: 8,
    h: 8,
    blocks: 9,
    bands: [[8, 9], [10, 11], [11, 12]],
    names: ["Primaries", "Three corners", "Totem"],
    note: "Gold sticks too. The paper's patterns take any number of colours; a pattern's colours must land just so.",
  },
  {
    tiles: "AABBss",
    w: 9,
    h: 8,
    blocks: 11,
    size: 4,
    bands: [[10, 12], [12, 14], [13, 16]],
    names: ["Coal scuttle", "Long hook", "Tee time"],
    note: "The workshop floor: four presents to put together, two lumps of coal, and the most tilts yet.",
  },
];

const levels = [];
for (const def of TAUGHT) {
  const level = makeLevel(def);
  const { moves } = solve(level);
  if (!moves) throw new Error(`${def.name} can't be won`);
  levels.push({ ...def, par: moves.length, solution: moves });
}

// Chapters of the family: other ways of sticking, each level the first seed from the
// chapter's `from` whose goal's par falls in the level's band. `all` asks for
// a goal that uses every colour on the board: the big builds.
const FAMILY = [
  {
    chapter: "Glue: plain presents stick when you choose",
    from: 5000,
    board: { w: 7, h: 7, blocks: 6 },
    levels: [
      {
        name: "Glue",
        tiles: "aab",
        band: [3, 5],
        note: "Presents without bows don't stick until you glue (G), and then everything that touches sticks at once.",
      },
      { name: "Not yet", tiles: "aabs", band: [6, 9] },
      { name: "All four", tiles: "aabb", all: true, band: [8, 12] },
      { name: "Row by row", tiles: "aabbs", all: true, band: [10, 14], note: "Glue a part, and it slides as one piece: build a row, then bring it to the rest." },
      { name: "Five", tiles: "aaabb", all: true, band: [12, 16], limit: 300000 },
      { name: "Six", tiles: "aaabbb", all: true, band: [14, 18], limit: 400000 },
    ],
  },
  {
    chapter: "Bows and plain together",
    from: 6000,
    board: { w: 7, h: 7, blocks: 6 },
    levels: [
      {
        name: "Bows first",
        tiles: "AAb",
        band: [4, 7],
        note: "Both kinds at once: presents with bows stick as soon as they touch, plain ones wait for glue (G). A bow touching a plain present waits too.",
      },
      { name: "Odd one out", tiles: "AAbb", all: true, band: [8, 12] },
      { name: "Garland", tiles: "ABab", all: true, band: [9, 13] },
      { name: "Mixed bag", tiles: "AAbbs", all: true, band: [10, 14], limit: 200000 },
      { name: "Stocking", tiles: "AABbc", all: true, band: [11, 15], limit: 300000 },
    ],
  },
  {
    chapter: "Starting with polyominoes",
    from: 7000,
    board: { w: 8, h: 8, blocks: 9 },
    levels: [
      { name: "Parts", tiles: "AB", polys: 2, bows: true, size: 4, band: [6, 10], note: "Some pieces start as polyominoes, rigid from the first tilt." },
      { name: "Kit", tiles: "ABs", polys: 2, bows: true, all: true, band: [8, 12] },
      { name: "Glued kit", tiles: "ab", polys: 2, all: true, band: [10, 14], w: 7, h: 7, blocks: 6 },
      { name: "Flat pack", tiles: "abs", polys: 2, all: true, band: [12, 16], w: 7, h: 7, blocks: 6, limit: 300000 },
    ],
  },
  {
    chapter: "Big builds",
    from: 9000,
    board: { w: 7, h: 7, blocks: 5 },
    levels: [
      {
        name: "Factory",
        from: 9500,
        tiles: "aaabbs",
        all: true,
        band: [16, 22],
        stages: 2,
        limit: 500000,
        note: "Of every way of sticking tried, tilting with glue builds the biggest things. Six presents, one structure, and no win with fewer than three glues: build a part, glue it, and bring it to the rest.",
      },
      { name: "Assembly line", from: 9000, tiles: "aaabbb", all: true, band: [17, 22], stages: 2, limit: 500000 },
      {
        name: "Three stages",
        tiles: "aaabbb",
        all: true,
        band: [19, 22],
        stages: 3,
        limit: 500000,
        note: "Three glues again, and every present in the structure.",
      },
    ],
  },
];

let seed = 1;
for (const { names, note, ...ch } of CHAPTERS) {
  ch.bands.forEach(([least, most], i) => {
    for (;; seed++) {
      const def = randomLevel(seed, { ...ch, most, name: "" });
      if (!def || def.par < least) continue;
      const { moves } = solve(makeLevel(def));
      levels.push({ name: names[i], ...(i === 0 && note ? { note } : {}), seed, map: def.map, goal: def.goal, par: def.par, solution: moves });
      seed++;
      break;
    }
  });
}
levels[0].chapter = "The paper: tilt, and bows stick on touching";

for (const { chapter, from, board, levels: specs } of FAMILY) {
  let s = from;
  specs.forEach((spec, i) => {
    const { name, note, band, stages = 1, from: own, ...opts } = spec;
    if (own !== undefined && own > s) s = own;
    const merged = { ...board, ...opts };
    const t0 = Date.now();
    for (;; s++) {
      if (s > (own ?? from) + 3000) throw new Error(`${name}: no seed from ${from} gives par ${band}`);
      const def = randomLevel(s, { ...merged, least: band[0], most: band[1], name: "" });
      if (!def) continue;
      // Built in stages: no way with fewer glues than `stages`.
      if (stages > 1) {
        const fewer = solve(makeLevel(def), undefined, 3000000, { maxGlue: stages - 1 });
        if (fewer.moves || !fewer.exhausted) continue;
      }
      // The fewest glues any win takes, exactly, shown with the rules when more than one.
      let need = 1;
      if (makeLevel(def).glue)
        for (; need < 6; need++) {
          const r = solve(makeLevel(def), undefined, 3000000, { maxGlue: need });
          if (r.moves || !r.exhausted) break;
        }
      const level = { name, ...(i === 0 ? { chapter } : {}), ...(note ? { note } : {}), seed: s, map: def.map, ...(need > 1 ? { stages: need } : {}) };
      if (def.pieces) level.pieces = def.pieces;
      const { moves } = solve(makeLevel({ ...level, goal: def.goal }), undefined, 2000000);
      if (moves?.length !== def.par) throw new Error(`${name}: solve disagrees with explore`);
      levels.push({ ...level, goal: def.goal, par: def.par, solution: moves });
      console.error(`${name}: seed ${s}, par ${def.par}, ${Date.now() - t0} ms`);
      s++;
      break;
    }
  });
}

const out = [
  "// Full Tilt's levels, written by tools/generate.mjs: the hand-made ones that",
  "// teach the model, then random boards in chapters of rising par, then the",
  "// ways of sticking around it. A map is # (blocked), . (open) and tiles: red,",
  "// blue and gold presents, A B C with bows (stick on touching) and a b c plain",
  "// (stick when glued), and s (coal); pieces, if given, says which tiles start",
  "// as one polyomino; a goal is the colours to build, anywhere, as one",
  "// polyomino. par is the fewest moves, by search.",
  "export const LEVELS = [",
  ...levels.map((l) => `  ${JSON.stringify(l)},`),
  "];",
  "",
].join("\n");
writeFileSync(new URL("../../docs/fulltilt/levels.js", import.meta.url), out);
for (const l of levels) console.log(`${String(l.par).padStart(3)}  ${l.name}  ${l.goal.join("/")}`);
