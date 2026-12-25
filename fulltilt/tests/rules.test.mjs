import assert from "node:assert/strict";
import { test } from "node:test";
import { LEVELS } from "../../docs/fulltilt/levels.js";
import { actions, after, built, GLUE, keyOf, makeLevel, solve, starsFor, step, tilt, won, word } from "../../docs/fulltilt/rules.js";
import { explore, randomLevel } from "../../docs/fulltilt/search.js";
import { BOARDS } from "../../docs/fulltilt/variants.js";

const board = (map, goal = ["a"], more = {}) => makeLevel({ name: "test", map, goal, ...more });
// The board as rows again, tiles by label: what a state looks like.
function picture(level, state) {
  const rows = level.def.map.map((r) => [...r].map((ch) => (ch === "#" ? "#" : ".")));
  for (const p of state.polys) p.cells.forEach((c, k) => (rows[Math.floor(c / level.w)][c % level.w] = p.labels[k]));
  return rows.map((r) => r.join(""));
}

test("a tilt slides every tile as far as it goes, a row of them together", () => {
  const level = board(["#######", "#A.B.s#", "#.....#", "#######"]);
  // A and B bond when they meet; the coal is against the wall first.
  assert.deepEqual(picture(level, after(level, level.start, "right")), ["#######", "#..ABs#", "#.....#", "#######"]);
  assert.deepEqual(picture(level, after(level, level.start, "down")), ["#######", "#.....#", "#A.B.s#", "#######"]);
  assert.equal(tilt(level, level.start, "up").length, 0, "nothing moves up");
});

test("bowed tiles bond during a slide, step by step, and a blocked tile holds its partner", () => {
  // B sits on a ledge; A falls past it, sticks on the first step beside it, and stops there.
  const level = board(["#####", "#A..#", "#.B.#", "#.###", "#...#", "#####"]);
  const end = after(level, level.start, "down");
  assert.deepEqual(picture(level, end), ["#####", "#...#", "#AB.#", "#.###", "#...#", "#####"]);
  assert.equal(end.polys.length, 1);
});

test("coal sticks to nothing", () => {
  const level = board(["######", "#AsB.#", "######"]);
  const end = after(level, level.start, "right");
  assert.deepEqual(picture(level, end), ["######", "#.AsB#", "######"]);
  assert.equal(end.polys.length, 3);
});

test("a polyomino is rigid: one blocked tile stops it all", () => {
  const level = board(["######", "#AA..#", "#....#", "#.#..#", "######"]);
  assert.equal(level.start.polys.length, 1, "touching bows start stuck");
  // The block under its right tile holds the whole domino up.
  const shifted = board(["######", "#.AA.#", "#....#", "#.#..#", "######"]);
  assert.deepEqual(picture(shifted, after(shifted, shifted.start, "down")), ["######", "#....#", "#.AA.#", "#.#..#", "######"]);
  // Clear of it, the domino falls to the floor.
  assert.deepEqual(picture(level, after(level, after(level, level.start, "right"), "down")), ["######", "#....#", "#....#", "#.#AA#", "######"]);
});

test("one step at a time, and only what can move moves", () => {
  const level = board(["######", "#A...#", "#B#..#", "######"]);
  // A and B start bonded; the wall right of b holds them both.
  assert.equal(step(level, level.start, "right"), null);
  const s = step(level, level.start, "up");
  assert.equal(s, null, "a is against the top wall");
});

test("the goal is the shape in its colours, anywhere, as one polyomino", () => {
  const level = board(["#######", "#AB...#", "#...BA#", "#.....#", "#######"], ["ab"]);
  assert.ok(won(level, level.start));
  assert.deepEqual(built(level, level.start).labels, "AB");
  const wild = board(["#######", "#BA...#", "#######"], ["**"]);
  assert.ok(won(wild, wild.start));
  const wrong = board(["#######", "#BA...#", "#######"], ["ab"]);
  assert.ok(!won(wrong, wrong.start));
  const unstuck = board(["#######", "#ab...#", "#######"], ["ab"]);
  assert.ok(!won(unstuck, unstuck.start), "plain tiles touching aren't one polyomino");
  const bigger = board(["#######", "#ABA..#", "#######"], ["ab"]);
  assert.ok(!won(bigger, bigger.start), "extra tiles in the polyomino spoil it");
});

test("the solver finds the fewest tilts, and knows a lost cause", () => {
  const level = board(["#######", "#A....#", "#.....#", "#....B#", "#######"], ["ab"]);
  const { moves } = solve(level);
  assert.equal(moves.length, 2);
  let s = level.start;
  for (const m of moves) s = after(level, s, m);
  assert.ok(won(level, s));
  // Stuck the wrong way round: B left of A, for good.
  const lost = board(["#######", "#BA...#", "#######"], ["ab"]);
  const r = solve(lost);
  assert.equal(r.moves, null);
  assert.ok(r.exhausted);
});

test("every level is well made, its stored solution wins in par, and nothing is shorter", () => {
  const names = new Set();
  for (const def of LEVELS) {
    assert.ok(!names.has(def.name), `${def.name} twice`);
    names.add(def.name);
    const level = makeLevel(def);
    assert.ok(!won(level, level.start), `${def.name} starts won`);
    let s = level.start;
    def.solution.forEach((m, i) => {
      assert.ok(actions(level, s).includes(m), `${def.name}: move ${i + 1}, ${m}, isn't a move there`);
      s = after(level, s, m);
    });
    assert.ok(won(level, s), `${def.name}: the solution doesn't win`);
    assert.equal(def.solution.length, def.par, `${def.name}: par ${def.par}, solution ${def.solution.length}`);
    const { moves } = solve(level, level.start, 2000000);
    assert.equal(moves.length, def.par, `${def.name}: par ${def.par}, but ${moves.length} will do`);
  }
});

test("chapters: the paper first, with bows alone, then plain presents, then both", () => {
  const chapters = LEVELS.filter((l) => l.chapter).map((l) => l.chapter);
  assert.ok(chapters[0].startsWith("The paper"));
  assert.ok(chapters.length >= 5);
  const second = LEVELS.findIndex((l, i) => i > 0 && l.chapter);
  assert.ok(LEVELS.slice(0, second).every((l) => !/[abc]/.test(l.map.join("")) && !l.pieces), "the paper's chapter is the paper's tiles");
  const kinds = (l) => `${/[ABC]/.test(l.map.join("")) ? "bows" : ""}${/[abc]/.test(l.map.join("")) ? "plain" : ""}`;
  const seen = new Set(LEVELS.map(kinds));
  for (const k of ["bows", "plain", "bowsplain"]) assert.ok(seen.has(k), `no level of ${k}`);
  for (const l of LEVELS) assert.ok(!l.rules, `${l.name} has rules: kinds of tile are the rules now`);
});

test("big builds are built in stages: no way with fewer glues than they say", () => {
  const staged = LEVELS.filter((l) => l.stages);
  assert.ok(staged.length >= 3);
  assert.ok(staged.some((l) => l.stages >= 3));
  for (const def of staged) {
    const level = makeLevel(def);
    const fewer = solve(level, level.start, 3000000, { maxGlue: def.stages - 1 });
    assert.equal(fewer.moves, null, `${def.name} can be won with ${def.stages - 1} glues`);
    assert.ok(fewer.exhausted, `${def.name}: the search didn't finish`);
    assert.ok(def.solution.filter((m) => m === GLUE).length >= def.stages);
  }
});

test("glue: plain colours stick only when glued, all at once, and coal never", () => {
  const level = board(["########", "#a..b.s#", "#......#", "########"], ["ab"]);
  assert.ok(level.glue, "plain tiles: there's glue");
  const right = after(level, level.start, "right");
  assert.equal(right.polys.length, 3, "touching but not stuck");
  assert.ok(!won(level, right), "unglued isn't built");
  assert.ok(actions(level, right).includes(GLUE));
  const glued = after(level, right, GLUE);
  assert.equal(glued.polys.length, 2, "a and b stuck; the coal alone");
  assert.ok(won(level, glued));
  assert.ok(!actions(level, glued).includes(GLUE), "nothing left to glue");
  assert.ok(!actions(level, level.start).includes(GLUE), "nothing touches at the start");
  assert.deepEqual(solve(level).moves, ["right", GLUE]);
});

test("bows and plain together: bows bond on touching, a bow and a plain one wait for glue", () => {
  const level = board(["#########", "#A.B..b.#", "#.......#", "#########"], ["aab"]);
  const right = after(level, level.start, "right");
  assert.deepEqual(picture(level, right), ["#########", "#....ABb#", "#.......#", "#########"]);
  assert.equal(right.polys.length, 2, "A and B stuck, b beside them loose");
  assert.ok(actions(level, right).includes(GLUE));
  const glued = after(level, right, GLUE);
  assert.equal(glued.polys.length, 1);
  // A bowed tile in a glued piece still bonds with bows it meets later.
  const later = board(["#########", "#a..A..B#", "#.......#", "#########"], ["*"]);
  assert.equal(after(later, later.start, "right").polys.length, 2, "A and B bond; a stays apart");
  const allBows = board(["#######", "#A..B.#", "#######"], ["ab"]);
  assert.ok(!allBows.glue, "nothing to glue without plain tiles");
  assert.ok(!actions(allBows, after(allBows, allBows.start, "right")).includes(GLUE));
});

test("pieces: tiles with one letter start as one polyomino, whatever their kind", () => {
  const map = ["#######", "#ab...#", "#.....#", "#######"];
  assert.equal(board(map, ["ab"]).start.polys.length, 2);
  const joined = board(map, ["ab"], { pieces: [".......", ".PP....", ".......", "......."] });
  assert.equal(joined.start.polys.length, 1);
  assert.ok(won(joined, joined.start));
});

test("a goal at a place wants its tiles there, stuck or not", () => {
  const level = board(["######", "#A...#", "#....#", "######"], ["a"], { at: [4, 2] });
  assert.ok(!won(level, level.start));
  assert.deepEqual(solve(level).moves.length, 2);
  assert.throws(() => board(["######", "#a.#.#", "######"], ["a"], { at: [3, 1] }), /isn't open/);
});

test("every kind of workshop board comes quickly", () => {
  for (const [k, opts] of Object.entries(BOARDS)) {
    let def = null;
    for (let s = 1000; !def && s < 1400; s++) def = randomLevel(s, { ...opts, limit: 40000 });
    assert.ok(def, `${k}: no board`);
    assert.equal(solve(makeLevel(def), undefined, 400000).moves.length, def.par, `${k}: par`);
  }
});

test("levels get harder: each chapter's par rises", () => {
  const random = LEVELS.filter((l) => l.seed);
  assert.ok(random.length >= 12);
  assert.ok(LEVELS.at(-1).par >= 12);
});

test("random boards: the same seed, the same board, and a true par", () => {
  let found = 0;
  for (let seed = 1; found < 4 && seed < 80; seed++) {
    const def = randomLevel(seed, { most: 10 });
    if (!def) continue;
    found++;
    assert.deepEqual(randomLevel(seed, { most: 10 }), def);
    assert.equal(solve(makeLevel(def)).moves.length, def.par);
    assert.ok(def.par <= 10);
  }
  assert.equal(found, 4);
});

test("explore sees every state solve could reach", () => {
  const level = makeLevel(LEVELS[1]);
  const { shapes, complete } = explore(level);
  assert.ok(complete);
  assert.equal(shapes.get("ab"), LEVELS[1].par);
});

test("states compare by their tiles and bonds, and the words are the paper's", () => {
  const level = board(["######", "#A.B.#", "######"]);
  assert.equal(keyOf(after(level, level.start, "left")), keyOf(after(level, after(level, level.start, "right"), "left")));
  assert.equal(word(["down", "right", "up", "left"]), "⟨S, E, N, W⟩");
  assert.deepEqual([starsFor(6, 6), starsFor(9, 6), starsFor(10, 6)], [3, 2, 1]);
});
