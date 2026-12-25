// Full Tilt's page: drawing, input, undo, hints, progress, and the
// workshop's random boards. The rules are rules.js; the Christmas look and sounds, theme.js;
// the menus, menu.js.
import { $, blurButtons, onKey, progress, report, say, setSound, sound, tellTown } from "./art/arcade.js";
import { playWithPad } from "./art/gamepad.js";
import { LEVELS } from "./levels.js";
import { COMPASS, DIRS, GLUE, actions, built, makeLevel, parseAction, play as playAction, solve, starsFor, word } from "./rules.js";
import { randomLevel } from "./search.js";
import { BOARDS } from "./variants.js";
import { Menu } from "./menu.js";
import { QUEST, thumbstickTilts } from "./quest.js";
import { INK, JINGLE, NAMES, confetti, drawBits, drawBoard, drawBond, drawPresent, drawSky, sparkle } from "./theme.js";

const STEP_MS = 42;
const GLUE_MS = 320;
const ARROW = { up: "↑", right: "→", down: "↓", left: "←" };
// What a board's presents are, for the line under the title and the town.
const KINDS = { bows: "bows stick on touch", plain: "plain ones stick when glued", mixed: "bows stick on touch, plain ones when glued" };
const kindsOf = (def) => {
  const tiles = def.map.join("");
  const bows = /[ABC]/.test(tiles);
  const plain = /[abc]/.test(tiles);
  return bows && plain ? "mixed" : plain ? "plain" : "bows";
};
const VARIANT = {
  bows: "Presents with bows: they stick as soon as they touch.",
  plain: "Plain presents: they stick only when you glue (G).",
  mixed: "Some presents have bows and stick on touching; the plain ones wait for glue (G).",
};

const canvas = $("view");
const ctx = canvas.getContext("2d");
const goalCanvas = $("goal");
const gctx = goalCanvas.getContext("2d");
const saved = await progress("fulltilt");

let index = 0; // the level, or -1 for a random one
let level = null;
let state = null;
let moves = [];
let history = [];
let queued = null;
let anim = null; // { frames, from, action, t0 }
let hinted = null; // the action a hint points at
let usedHint = false;
let bump = null; // the board's nudge when a tilt goes nowhere or lands

const menu = new Menu({
  levels: LEVELS,
  saved,
  load: (i) => (i < 0 ? restart() : load(i)),
  current: () => index,
  random: (variant) => loadRandom(Math.floor(Math.random() * 1e6), variant),
});

function load(i, def = LEVELS[i]) {
  index = i;
  level = makeLevel(def);
  state = level.start;
  moves = [];
  history = [];
  queued = null;
  anim = null;
  usedHint = false;
  setHint(null);
  menu.hide();
  $("title").textContent = i >= 0 ? `🎁 ${i + 1}. ${def.name}` : `🎲 ${def.name}`;
  location.hash = i >= 0 ? `level=${i + 1}` : randomHash(def);
  $("rules").textContent = `${KINDS[kindsOf(def)]}${def.stages ? ` · ${def.stages} glues at least` : ""}`;
  $("glue").hidden = !level.glue;
  resize();
  drawGoal();
  say(def.note ?? "");
  hud();
}

// Random boards of any presents: the workshop's choices, kept in the URL.
const randomHash = (def) => `seed=${def.seed}&presents=${def.variant.presents}&start=${def.variant.start}`;
function loadRandom(seed, variant) {
  const opts = BOARDS[`${variant.presents}/${variant.start}`];
  menu.hide();
  say("The elves are hammering out a board… 🔨");
  setTimeout(() => {
    for (let s = seed; s < seed + 400; s++) {
      const def = randomLevel(s, { ...opts, name: `Workshop board #${s}`, limit: 40000 });
      if (def) return load(-1, { ...def, seed: s, variant, note: VARIANT[variant.presents] });
    }
    say("No good board near that seed. Try another.");
  }, 20);
}

// The best way found to build a level so far, as its moves, if it's been built.
const bestOf = () => (index >= 0 ? saved.data[index]?.best : null);

function hud() {
  const n = moves.length;
  const best = bestOf();
  $("stats").textContent = `moves ${n} · par ${level.def.par}${best ? ` · best ${best.length}` : ""}`;
  $("word").textContent = n ? word(moves) : best ? `your best: ${word(best)}` : "⟨⟩";
  const done = built(level, state);
  $("goal-box").classList.toggle("done", Boolean(done));
  const pieces = state.polys.map((p) => (p.cells.length > 1 ? `${p.cells.length} presents stuck together` : `a ${NAMES[p.labels]}`));
  tellTown(
    `Full Tilt, ${$("title").textContent}: ${n} moves (par ${level.def.par}). Every present slides at once; ${KINDS[kindsOf(level.def)]}, coal never. ` +
      `Build ${level.goal.rows.join(" / ")}${level.at ? ` at column ${level.at[0]}, row ${level.at[1]}` : ""} as one piece (a red, b blue, c gold, * any, with or without bows). ` +
      `On the board: ${pieces.join(", ")}.`,
  );
}

function act(action) {
  if (!state || menu.paused) return;
  if (anim) {
    queued = action;
    return;
  }
  const frames = playAction(level, state, action);
  const a = parseAction(action);
  if (!frames.length) {
    if (a.dir) {
      bump = { dir: a.dir, t0: performance.now(), small: true };
      JINGLE.bump();
    }
    return;
  }
  history.push({ state, moves });
  anim = { frames, from: state, action, t0: performance.now() };
  state = frames[frames.length - 1];
  moves = [...moves, action];
  setHint(null);
  if (a.glue) JINGLE.glue();
  else JINGLE.tilt(PITCH[a.dir]);
  hud();
}
const PITCH = { up: 3, right: 2, down: 0, left: 1 };

// A direction from the keys, pad or a swipe: a tilt.
const go = (dir) => act(dir);

function glue() {
  if (!level?.glue) return;
  if (!actions(level, state).includes(GLUE)) return say("No colours of different pieces touch: nothing to glue.");
  act(GLUE);
}

function finish() {
  const { from, action } = anim;
  anim = null;
  const a = parseAction(action);
  if (a.dir) {
    bump = { dir: a.dir, t0: performance.now() };
    // A thump as the presents land, and a bell and sparkles where any stuck together.
    if (state.polys.length < from.polys.length) {
      JINGLE.stick();
      sparkleNewBonds(from, state);
    } else JINGLE.land();
  }
  if (a.glue) sparkleNewBonds(from, state);
  if (built(level, state)) return win();
  if (moves.length) say("");
  if (queued) {
    const next = queued;
    queued = null;
    act(next);
  }
}

// Once tiles stick wrong there may be no way back. Hint says so (nothing
// else does): how many undos get back to a board the goal can still be
// built from.
function stuck() {
  const gone = "Stuck: nothing can build the goal from here.";
  for (let k = 1; k <= history.length; k++) {
    const { moves: way, exhausted } = solve(level, history[history.length - k].state, 40000);
    if (way) return `${gone} Undo ${k === 1 ? "once" : `${k} times`} (Z) to get back on track.`;
    if (!exhausted) break;
  }
  return `${gone} Undo (Z) or restart (R).`;
}

// Sparkles on the bonds of every piece that's new since `before` (one made by
// sticking: no piece before had its shape and labels).
const shapeOf = (p) => p.cells.map((c, k) => `${c - p.cells[0]}${p.labels[k]}`).join();
function sparkleNewBonds(before, after) {
  const { cell, ox, oy } = size;
  const w = level.w;
  const old = new Set(before.polys.map(shapeOf));
  for (const p of after.polys) {
    if (p.cells.length < 2 || old.has(shapeOf(p))) continue;
    for (const c of p.cells)
      for (const d of [1, w]) {
        if (!p.cells.includes(c + d)) continue;
        const x = c % w;
        const y = (c - x) / w;
        sparkle(ox + (x + 0.5 + (d === 1 ? 0.5 : 0)) * cell, oy + (y + 0.5 + (d === w ? 0.5 : 0)) * cell, 6, cell / 60);
      }
  }
}

function win() {
  JINGLE.won();
  confetti(innerWidth, innerHeight);
  const n = moves.length;
  const earned = starsFor(n, level.def.par);
  const before = index >= 0 ? (saved.data[index]?.stars ?? 0) : 0;
  // The best way found so far is kept, to beat next time.
  let best = "";
  if (index >= 0) {
    const entry = (saved.data[index] ??= { stars: 0 });
    entry.stars = Math.max(entry.stars, earned);
    const was = entry.best;
    if (!was || n < was.length) entry.best = [...moves];
    if (was && n < was.length) best = `A new best! It was ${was.length}: ${word(was)}.`;
    else if (was) best = `Your best is ${was.length}: ${word(was)}.`;
    saved.save();
    report(`fulltilt-${index}`, n);
  }
  const extra = usedHint ? " (with a hint)" : "";
  const said = `: ${word(moves)}`;
  setTimeout(() => menu.won(earned, `${n} moves${extra}${said}. Par is ${level.def.par}.`, { before, random: index < 0, best }), 650);
}

function undo() {
  if (anim || !history.length) return;
  ({ state, moves } = history.pop());
  setHint(null);
  say("");
  hud();
}

function restart() {
  if (index >= 0) load(index);
  else load(-1, level.def);
}

function hint() {
  if (anim || !state || built(level, state)) return;
  // On the stored solution's path, its next move; off it, a search.
  const known = level.def.solution;
  const onPath = known && moves.length < known.length && moves.every((m, i) => m === known[i]);
  const { moves: way, exhausted } = onPath ? { moves: known.slice(moves.length) } : solve(level, state, 300000);
  if (!way?.length) return say(exhausted ? stuck() : "Too far to see from here.");
  usedHint = true;
  const a = parseAction(way[0]);
  const left = `${way.length} move${way.length > 1 ? "s" : ""} to go from here.`;
  if (a.glue) say(`Glue now (G): ${left}`);
  else say(`Tilt ${ARROW[a.dir]} (${COMPASS[a.dir]}): ${left}`);
  setHint(way[0]);
}

function setHint(action) {
  hinted = action;
  const dir = action && parseAction(action).dir;
  document.querySelectorAll("#pad [data-move]").forEach((b) => b.classList.toggle("hinted", b.dataset.move === dir));
  $("glue").classList.toggle("hinted", action === GLUE);
}

// Drawing.
let size = { cell: 0, ox: 0, oy: 0 };
let boardCache = null; // the board drawn once per level and size
function resize() {
  const dpr = devicePixelRatio || 1;
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!level) return;
  // The board fits between what's up top and the message's slot, which sits
  // above the pad when the pad shows: no text ever covers it.
  const narrow = innerWidth < 520;
  const pad = $("pad");
  const floor = getComputedStyle(pad).display === "none" ? innerHeight - 10 : pad.getBoundingClientRect().top - 8;
  const slot = (narrow ? 4 : 3) * 19 + 16; // a few lines of message
  const message = $("message");
  message.style.bottom = `${innerHeight - floor}px`;
  message.style.maxHeight = `${slot}px`;
  const bottom = floor - slot - 8;
  const side = narrow ? 12 : 40;
  const fit = (top) => {
    const cell = Math.max(8, Math.floor(Math.min((innerWidth - 2 * side) / level.w, (bottom - top) / level.h)));
    return { cell, ox: (innerWidth - cell * level.w) / 2, oy: top + Math.max(0, bottom - top - cell * level.h) / 2 };
  };
  const above = [...$("top").children].filter((el) => el.id !== "goal-box");
  const top = Math.max(...above.map((el) => el.getBoundingClientRect().bottom)) + 10;
  size = fit(top);
  // Below the wish list too, if the board would reach under it.
  const goal = $("goal-box").getBoundingClientRect();
  if (goal.height && goal.left < size.ox + size.cell * level.w + 8 && goal.bottom + 8 > size.oy) size = fit(Math.max(top, goal.bottom + 10));
}

function drawGoal() {
  const rows = level.goal.rows;
  const g = Math.min(28, Math.floor(96 / Math.max(rows.length, rows[0].length)));
  const dpr = devicePixelRatio || 1;
  goalCanvas.width = rows[0].length * g * dpr;
  goalCanvas.height = rows.length * g * dpr;
  goalCanvas.style.width = `${rows[0].length * g}px`;
  goalCanvas.style.height = `${rows.length * g}px`;
  gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cells = new Map();
  rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== "." && cells.set(`${x},${y}`, ch)));
  for (const [k, ch] of cells) {
    const [x, y] = k.split(",").map(Number);
    drawPresent(gctx, g, x * g, y * g, ch);
  }
  // Bonds in the goal: it's one piece.
  for (const k of cells.keys()) {
    const [x, y] = k.split(",").map(Number);
    for (const [dx, dy] of [[1, 0], [0, 1]]) if (cells.has(`${x + dx},${y + dy}`)) drawBond(gctx, g, x * g, y * g, dx, dy);
  }
  $("goal-where").textContent = level.at ? "at the marked cells" : "anywhere";
}


// What's on the board at `now`: the state shown, which of its tiles are
// sliding and how far (u, 0 to 1, in direction dir), the glue's flash, and
// the board's lean in cells. It moves the animation on, so whichever view is
// drawing (the page, or vr.js in a headset, where the page's frames stop)
// calls it every frame.
function frameAt(now) {
  // Which state is drawn, and how far through its step the moving tiles are.
  let shown = state;
  let moved = null;
  let u = 0;
  let dir = null;
  let glueFlash = 0;
  if (anim) {
    const a = parseAction(anim.action);
    if (a.glue) {
      const t = Math.max(0, now - anim.t0) / GLUE_MS;
      if (t >= 1) finish();
      else glueFlash = 1 - t;
    } else {
      const k = Math.max(0, now - anim.t0) / STEP_MS;
      const j = Math.floor(k);
      if (j >= anim.frames.length) finish();
      else {
        shown = j === 0 ? anim.from : anim.frames[j - 1];
        moved = anim.frames[j].moved;
        u = k - j;
        dir = a.dir;
      }
    }
  }

  // The board leans the way it's tilted, and settles back when the tiles land.
  let lean = [0, 0];
  if (dir) lean = DIRS[dir].map((v) => v * 0.08);
  else if (bump) {
    const t = (now - bump.t0) / 260;
    if (t >= 1) bump = null;
    else lean = DIRS[bump.dir].map((v) => v * (bump.small ? 0.06 : 0.1) * Math.sin(Math.PI * t) * (1 - t));
  }
  return { shown, moved, u, dir, glueFlash, lean };
}

function draw(now) {
  requestAnimationFrame(draw);
  if (!level) return;
  if (canvas.width !== Math.round(innerWidth * (devicePixelRatio || 1))) resize();
  const { cell, ox, oy } = size;
  const { w, h, open } = level;
  const f = frameAt(now);
  const { shown, moved, u, dir, glueFlash } = f;
  const lean = f.lean.map((v) => v * cell);

  // The sky, its snow blown the way the board leans.
  drawSky(ctx, innerWidth, innerHeight, now, dir ? DIRS[dir][0] : 0);

  ctx.save();
  ctx.translate(ox + lean[0], oy + lean[1]);
  // The board's shadow on the night, then the board.
  ctx.fillStyle = "rgb(0 0 0 / 28%)";
  ctx.beginPath();
  ctx.roundRect(-cell * 0.1, cell * 0.12, w * cell + cell * 0.3, h * cell + cell * 0.2, cell * 0.25);
  ctx.fill();
  if (boardCache?.cell !== cell || boardCache.level !== level) {
    const dpr = devicePixelRatio || 1;
    const off = document.createElement("canvas");
    off.width = Math.ceil(w * cell * dpr);
    off.height = Math.ceil(h * cell * dpr);
    const oc = off.getContext("2d");
    oc.scale(dpr, dpr);
    drawBoard(oc, cell, w, h, open);
    boardCache = { cell, level, off };
  }
  ctx.drawImage(boardCache.off, 0, 0, w * cell, h * cell);

  // A goal at a place: its cells, outlined in the colours they want.
  if (level.at) {
    const [x0, y0] = level.at;
    ctx.lineWidth = Math.max(1.5, cell * 0.05);
    ctx.setLineDash([cell * 0.12, cell * 0.1]);
    for (const { dx, dy, want } of level.goal.cells) {
      ctx.strokeStyle = INK[want] ?? INK["*"];
      ctx.strokeRect((x0 + dx) * cell + cell * 0.1, (y0 + dy) * cell + cell * 0.1, cell * 0.8, cell * 0.8);
    }
    ctx.setLineDash([]);
  }

  const [dx, dy] = dir ? DIRS[dir] : [0, 0];
  const at = (c) => {
    const x = c % w;
    const y = (c - x) / w;
    const m = moved?.has(c) ? u : 0;
    return [(x + dx * m) * cell, (y + dy * m) * cell];
  };
  const goal = !anim && built(level, state);
  const goalCells = goal ? new Set(goal.cells) : null;
  // Moving presents rock a little as they slide.
  const rock = moved ? Math.sin(u * Math.PI) * 0.08 * (dx || dy) : 0;
  for (const p of shown.polys) {
    const sliding = moved && p.cells.length === 1 && moved.has(p.cells[0]);
    p.cells.forEach((c, k) => {
      const [x, y] = at(c);
      drawPresent(ctx, cell, x, y, p.labels[k], goalCells?.has(c), sliding ? rock : 0);
    });
  }
  for (const p of shown.polys) {
    const set = new Set(p.cells);
    for (const c of p.cells) {
      const [x, y] = at(c);
      if (set.has(c + 1)) drawBond(ctx, cell, x, y, 1, 0);
      if (set.has(c + w)) drawBond(ctx, cell, x, y, 0, 1);
    }
  }
  // Glue just set: the new bonds flash.
  if (glueFlash) {
    ctx.save();
    ctx.shadowColor = "#fff6cf";
    ctx.shadowBlur = cell * 0.4 * glueFlash;
    for (const p of state.polys) {
      const set = new Set(p.cells);
      for (const c of p.cells) {
        const [x, y] = at(c);
        if (set.has(c + 1)) drawBond(ctx, cell, x, y, 1, 0, glueFlash);
        if (set.has(c + w)) drawBond(ctx, cell, x, y, 0, 1, glueFlash);
      }
    }
    ctx.restore();
  }
  // A hint's arrow, on the wall at the board's edge (every board is walled
  // round), so it's never under the text around the board.
  if (hinted && hinted !== GLUE && !anim) {
    const [hx, hy] = DIRS[hinted];
    const pulse = 0.55 + 0.45 * Math.sin(now / 180);
    ctx.fillStyle = `rgb(246 200 95 / ${pulse})`;
    ctx.strokeStyle = `rgb(122 15 30 / ${pulse})`;
    ctx.lineWidth = Math.max(2, cell * 0.06);
    ctx.font = `800 ${cell * 0.9}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const [x, y] = [(w / 2 + hx * (w / 2 - 0.5)) * cell, (h / 2 + hy * (h / 2 - 0.5)) * cell];
    ctx.strokeText(ARROW[hinted], x, y);
    ctx.fillText(ARROW[hinted], x, y);
  }
  ctx.restore();
  drawBits(ctx, now);
}

// Input: arrows tilt, as in every game here.
const KEYS = { ArrowUp: "up", ArrowRight: "right", ArrowDown: "down", ArrowLeft: "left" };
onKey((key, event) => {
  if (menu.key(key)) return event.preventDefault();
  if (menu.paused) return;
  if (KEYS[key]) {
    event.preventDefault();
    if (!event.repeat) go(KEYS[key]);
  } else if (key === "g") glue();
  else if (key === "z") undo();
  else if (key === "r") restart();
  else if (key === "h") hint();
  else if (key === "m") setSound(!sound.on);
});
// A swipe tilts.
let from = null;
canvas.addEventListener("pointerdown", (e) => (from = { x: e.clientX, y: e.clientY }));
canvas.addEventListener("pointerup", (e) => {
  if (!from || e.button === 2) return (from = null);
  const ddx = e.clientX - from.x;
  const ddy = e.clientY - from.y;
  from = null;
  if (Math.max(Math.abs(ddx), Math.abs(ddy)) < 24) return;
  go(Math.abs(ddx) > Math.abs(ddy) ? (ddx > 0 ? "right" : "left") : ddy > 0 ? "down" : "up");
});
document.querySelectorAll("#pad [data-move]").forEach((b) => b.addEventListener("click", () => go(b.dataset.move)));
$("glue").addEventListener("click", glue);
$("undo").addEventListener("click", undo);
$("restart").addEventListener("click", restart);
$("hint").addEventListener("click", hint);
$("sound").addEventListener("click", () => setSound(!sound.on));
blurButtons();
// No zooming by accident (on iPhones, people zoomed in and then couldn't reach
// Undo): Safari ignores the viewport's user-scalable=no, so stop pinches
// here, and double taps off the buttons (style.css stops them on buttons).
for (const type of ["gesturestart", "gesturechange"]) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
document.addEventListener("touchmove", (e) => e.touches.length > 1 && e.preventDefault(), { passive: false });
let lastTap = 0;
document.addEventListener(
  "touchend",
  (e) => {
    if (e.timeStamp - lastTap < 350 && !e.target.closest("button, select, a, input, summary, label")) e.preventDefault();
    lastTap = e.timeStamp;
  },
  { passive: false },
);
document.fonts?.ready.then(() => level && resize());
playWithPad({ connected: () => say("Controller ready: the D-pad tilts. 🎮") });
// On a Quest: the tilt pad, and a thumbstick push tilts.
if (QUEST) {
  document.documentElement.classList.add("quest");
  thumbstickTilts(go, () => !menu.paused && !!level);
}
// VR (vr.js): where the browser has a headset (a Quest's), a button plays this
// same game in 3D, on a tray you can hold; `?3d` shows that scene in the page
// instead, to try it without one.
const game = {
  get level() {
    return level;
  },
  get state() {
    return state;
  },
  get hinted() {
    return hinted;
  },
  get animating() {
    return Boolean(anim);
  },
  get glues() {
    return Boolean(level?.glue);
  },
  get playing() {
    return Boolean(level) && !menu.paused;
  },
  get won() {
    return !$("won").hidden;
  },
  built: () => (level && !anim ? built(level, state) : null),
  frameAt,
  do(what) {
    if (what in DIRS) go(what);
    else if (what === "glue") glue();
    else if (what === "undo") undo();
    else if (what === "restart") restart();
    else if (what === "hint") hint();
    else if (what === "again") $("again").click();
    else if (what === "next") ($("next").hidden ? $("again") : $("next")).click();
    else if (what === "play" && menu.paused && $("won").hidden) $("play").click();
  },
};
const want3d = new URLSearchParams(location.search).has("3d");
if (want3d) import("./vr.js").then((vr) => vr.preview(game));
else
  navigator.xr
    ?.isSessionSupported("immersive-vr")
    .then(async (ok) => {
      if (!ok) return;
      const vr = await import("./vr.js");
      for (const id of ["vr", "home-vr"]) {
        $(id).hidden = false;
        $(id).addEventListener("click", () => vr.enter(game).catch((e) => say(`VR didn't start: ${e.message}`)));
      }
    })
    .catch(() => {});
// Installable, and plays offline once installed (sw.js).
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
addEventListener("resize", () => {
  resize();
  if (level) drawGoal();
});

const asked = new URLSearchParams(location.hash.slice(1));
if (asked.has("seed")) {
  const variant = { presents: asked.get("presents") ?? "bows", start: asked.get("start") ?? "singles" };
  if (!BOARDS[`${variant.presents}/${variant.start}`]) Object.assign(variant, { presents: "bows", start: "singles" });
  for (const k of ["presents", "start"]) $(`v-${k}`).value = variant[k];
  loadRandom(Number(asked.get("seed")) || 1, variant);
} else if (Number(asked.get("level")) >= 1 && Number(asked.get("level")) <= LEVELS.length) load(Number(asked.get("level")) - 1);
else menu.start();
requestAnimationFrame(draw);
