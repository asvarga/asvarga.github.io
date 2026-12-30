// Sliding Circles' page: the search (pack.js's Search) animated, and the
// packing to play with once you touch it (pack.js's Holes and slide).

import { Holes, PRESETS, Search, parseRadii, slide, touch, WALLS, fits } from "./pack.js";

const CAGE = 750;
const SPEEDS = [
  { label: "2 a second", perSec: 2 },
  { label: "10 a second", perSec: 10 },
  { label: "60 a second", perSec: 60 },
  { label: "600 a second", perSec: 600 },
  { label: "6,000 a second", perSec: 6000 },
  { label: "60,000 a second", perSec: 60000 },
  { label: "as fast as it goes", perSec: Infinity },
];
const COLORS = {
  ground: "rgb(234 210 172)",
  circle: "rgb(66 129 164)",
  circleHover: "rgb(88 155 190)",
  last: "#f6c85f",
  hole: "rgb(125 130 184 / 85%)",
  holeDim: "rgb(125 130 184 / 30%)",
  selected: "#f6c85f",
};
// Colour by size, biggest first: navy, the circles' blue, sea green, gold, coral.
const SIZE_STOPS = [
  [36, 62, 112],
  [66, 129, 164],
  [78, 172, 160],
  [222, 172, 84],
  [228, 106, 88],
];

const $ = (id) => document.getElementById(id);
const canvas = $("cage");
const ctx = canvas.getContext("2d");

const state = {
  text: "",
  radii: [],
  search: null, // while the search owns the circles
  running: false,
  holes: null, // once you've touched them: a Holes
  last: null, // the circle the search just placed
  selected: null,
  hover: null,
  showHoles: true,
  bySize: true,
  shades: new Map(), // radius → its colour, by size
  speed: 3,
  owed: 0, // steps due but not yet taken, at slow speeds
  banner: null,
};

// ---- Which circles ----

function readHash() {
  const m = location.hash.match(/r=([^&]*)/);
  return m ? decodeURIComponent(m[1]) : null;
}

function setRadii(text, { push = true } = {}) {
  let radii;
  try {
    radii = parseRadii(text, CAGE);
    if (!radii.length) throw new Error("no circles");
  } catch (e) {
    $("radii-error").textContent = `Can't use that: ${e.message}.`;
    $("radii-error").hidden = false;
    return false;
  }
  $("radii-error").hidden = true;
  state.text = text;
  state.radii = radii;
  state.shades = new Map();
  $("radii").value = text;
  const preset = PRESETS.findIndex((p) => p.radii === text);
  $("preset").value = preset >= 0 ? String(preset) : "custom";
  if (push) history.replaceState(null, "", `#r=${encodeURIComponent(text)}`);
  restart();
  return true;
}

function restart({ play = state.running } = {}) {
  state.search = new Search(state.radii, CAGE, $("shuffle").checked ? Math.random : null, {
    dedupe: $("dedupe").checked,
  });
  state.holes = null;
  state.last = null;
  state.selected = null;
  state.owed = 0;
  state.banner = null;
  state.running = play;
  render();
}

// ---- What's on the board ----

const circles = () => (state.holes ? state.holes.circles : state.search.circles);
const holeList = () => (state.holes ? state.holes.list : state.search.holes());

/** The radius the next circle you drop in gets: the first in the list not yet placed. */
function nextRadius() {
  const left = [...state.radii];
  for (const c of circles()) {
    const i = left.findIndex((r) => Math.abs(r - c.r) < 1e-6);
    if (i >= 0) left.splice(i, 1);
  }
  return left.length ? left[0] : null;
}

/** Hands the circles over from the search to you: copies, so the search's own stay put. */
function takeOver() {
  if (state.holes) return;
  const s = state.search;
  state.running = false;
  state.holes = new Holes(
    s.circles.map((c) => ({ x: c.x, y: c.y, r: c.r })),
    CAGE,
    s.holes(),
  );
  state.last = null;
}

function showBest() {
  const s = state.search;
  if (!s) return;
  const best = s.best.map((c) => ({ x: c.x, y: c.y, r: c.r }));
  state.running = false;
  state.holes = new Holes(best, CAGE);
  state.last = null;
  state.selected = null;
  render();
}

function clearCage() {
  state.running = false;
  state.holes = new Holes([], CAGE);
  state.last = null;
  state.selected = null;
  render();
}

// ---- Drawing ----

let scale = 1;
function fit() {
  const css = canvas.getBoundingClientRect().width;
  const dpr = window.devicePixelRatio || 1;
  const px = Math.round(css * dpr);
  if (canvas.width !== px) {
    canvas.width = canvas.height = px;
  }
  scale = px / CAGE;
}

function disc(c, fill) {
  ctx.beginPath();
  ctx.arc(c.x, c.y, Math.max(c.r, 0.4 / scale), 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** A circle's colour: by its size among the radii (on a log scale), or the one blue. */
function shade(r) {
  if (!state.bySize) return COLORS.circle;
  let got = state.shades.get(r);
  if (got) return got;
  let [lo, hi] = [Infinity, 0];
  for (const x of state.radii) [lo, hi] = [Math.min(lo, x), Math.max(hi, x)];
  if (hi / lo < 1.001) got = COLORS.circle;
  else {
    // 0 for the biggest, 1 for the smallest; a circle you add can be off the ends.
    const t = Math.min(1, Math.max(0, Math.log(hi / r) / Math.log(hi / lo)));
    const f = t * (SIZE_STOPS.length - 1);
    const i = Math.min(SIZE_STOPS.length - 2, Math.floor(f));
    const [a, b] = [SIZE_STOPS[i], SIZE_STOPS[i + 1]];
    const mix = (k) => Math.round(a[k] + (b[k] - a[k]) * (f - i));
    got = `rgb(${mix(0)} ${mix(1)} ${mix(2)})`;
  }
  state.shades.set(r, got);
  return got;
}

function render() {
  fit();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = COLORS.ground;
  ctx.fillRect(0, 0, CAGE, CAGE);
  const next = nextRadius();
  if (state.showHoles) {
    // Each kind of hole as one shape, so where they overlap isn't darker.
    const [fit, rest] = [new Path2D(), new Path2D()];
    for (const h of holeList()) {
      const p = next != null && h.r >= next - 1e-6 ? fit : rest;
      p.moveTo(h.x + h.r, h.y);
      p.arc(h.x, h.y, h.r, 0, Math.PI * 2);
    }
    ctx.fillStyle = COLORS.holeDim;
    ctx.fill(rest);
    ctx.fillStyle = COLORS.hole;
    ctx.fill(fit);
  }
  for (const c of circles()) disc(c, c === state.hover ? COLORS.circleHover : shade(c.r));
  const ring = (c, color, w) => {
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(c.r - w / 2 / scale, 0.5), 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = w / scale;
    ctx.stroke();
  };
  if (state.last && !state.holes) ring(state.last, COLORS.last, 3);
  if (state.selected) ring(state.selected, COLORS.selected, 3);
  stats(next);
}

function stats(next) {
  const s = state.search;
  const cs = circles();
  const hs = holeList();
  const big = hs.reduce((m, h) => Math.max(m, h.r), 0);
  $("placed").textContent = `${cs.length} of ${state.radii.length}`;
  $("next").textContent = next == null ? "—" : `r = ${next.toFixed(2)}`;
  $("biggest").textContent = hs.length ? `r = ${big.toFixed(2)}` : "—";
  $("steps").textContent = s ? s.steps.toLocaleString() : "—";
  $("backtracks").textContent = s ? s.backtracks.toLocaleString() : "—";
  $("skipped").textContent = s?.seen ? s.skipped.toLocaleString() : "—";
  $("play-label").textContent = state.running ? "Pause" : s && s.steps && !s.done ? "Go on" : "Search";
  $("play").disabled = !!s?.done && !state.holes;
  $("step").disabled = !!s?.done || !!state.holes;
  $("best").disabled = !s || !s.best.length;
  let status;
  if (state.holes) {
    const all = next == null && cs.length === state.radii.length;
    status = all
      ? "Every circle is in. Slide them around, or press Restart to search again."
      : next != null && big < next - 1e-6
        ? `Yours now. The next circle (r = ${next.toFixed(2)}) fits no hole: slide some circles to make room.`
        : "Yours now: drag circles, click to add, double-click to take out. Restart hands it back to the search.";
  } else if (s.solved) status = `Packed, in ${s.steps.toLocaleString()} steps. Drag a circle to take over.`;
  else if (s.done)
    status = `Every choice tried: these circles don't pack this way. The most in at once was ${s.best.length}.`;
  else if (state.running) status = "Searching…";
  else if (s.steps) status = "Paused. Drag a circle to take over from here.";
  else status = "Press Search to watch it pack, or click the cage to place circles yourself.";
  $("status").textContent = status;
  const b = $("banner");
  b.hidden = !state.banner;
  b.textContent = state.banner ?? "";
}

// ---- Running the search ----

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  const s = state.search;
  if (state.running && s && !s.done && !state.holes) {
    const per = SPEEDS[state.speed].perSec;
    if (per === Infinity) s.run(Infinity, 14);
    else {
      state.owed += per * dt;
      const n = Math.floor(state.owed);
      state.owed -= n;
      if (n > 0) {
        s.run(n, 14);
        state.last = s.circles.at(-1) ?? null;
      }
    }
    if (per === Infinity) state.last = s.circles.at(-1) ?? null;
    if (s.done) {
      state.running = false;
      if (s.solved) flash("Packed!");
    }
    render();
  }
  requestAnimationFrame(frame);
}

let flashTimer = 0;
function flash(text) {
  state.banner = text;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    state.banner = null;
    render();
  }, 1600);
  render();
}

function togglePlay() {
  if (state.holes) restart({ play: true });
  else if (state.search.done) return;
  else state.running = !state.running;
  render();
}

function stepOnce() {
  if (state.holes || state.search.done) return;
  state.running = false;
  state.search.step();
  state.last = state.search.circles.at(-1) ?? null;
  if (state.search.solved) flash("Packed!");
  render();
}

// ---- Playing with it ----

function toCage(e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * CAGE, y: ((e.clientY - r.top) / r.height) * CAGE };
}

function circleAt(p) {
  const cs = circles();
  for (let i = cs.length - 1; i >= 0; i--) {
    const c = cs[i];
    if ((p.x - c.x) ** 2 + (p.y - c.y) ** 2 <= c.r * c.r) return c;
  }
  return null;
}

/** Where a circle of radius r goes for a click at p: there, inside a hole, or snug nearby. */
function placeFor(p, r) {
  const H = state.holes;
  const at = { x: p.x, y: p.y, r };
  if (fits(at, CAGE, H.grid)) return at;
  // Inside a hole big enough: as near p as the hole allows.
  let best = null;
  const consider = (c) => {
    if (!c || !fits(c, CAGE, H.grid)) return;
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (!best || d < best.d) best = { c, d };
  };
  for (const h of H.list) {
    if (h.r < r - 1e-9) continue;
    const dx = p.x - h.x;
    const dy = p.y - h.y;
    const d = Math.hypot(dx, dy);
    const room = h.r - r;
    const k = d > room ? room / d : 1;
    consider({ x: h.x + dx * k, y: h.y + dy * k, r });
  }
  // Snug against two things near p.
  const near = H.grid.near({ x: p.x, y: p.y, r: 0 }, 3 * r).concat(WALLS);
  for (let i = 0; i < near.length; i++)
    for (let j = 0; j < near.length; j++) if (i !== j) consider(touch.two(near[i], near[j], r, CAGE));
  return best && best.d < Math.max(4 * r, 60) ? best.c : null;
}

const drag = { c: null, dx: 0, dy: 0, moved: false, pending: null, raf: 0 };
// A double-click on an empty spot adds a circle with its first click: its
// second mustn't take that circle straight back out.
let justAdded = null;

canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  canvas.focus();
  const p = toCage(e);
  const c = circleAt(p);
  if (c) {
    takeOver();
    // The search's circle and your copy are different objects: find yours.
    const mine = circleAt(p);
    state.selected = mine;
    drag.c = mine;
    drag.dx = mine.x - p.x;
    drag.dy = mine.y - p.y;
    drag.moved = false;
    canvas.setPointerCapture(e.pointerId);
    render();
    return;
  }
  takeOver();
  state.selected = null;
  const r = nextRadius();
  if (r == null) flash("Every circle is in");
  else {
    const at = placeFor(p, r);
    if (at) {
      state.holes.add(at);
      state.selected = at;
      justAdded = { c: at, t: performance.now() };
      if (nextRadius() == null) flash("Packed!");
    } else flash("It doesn't fit there");
  }
  render();
});

canvas.addEventListener("pointermove", (e) => {
  const p = toCage(e);
  if (drag.c) {
    drag.pending = { x: p.x + drag.dx, y: p.y + drag.dy };
    drag.moved = true;
    if (!drag.raf) drag.raf = requestAnimationFrame(applyDrag);
    return;
  }
  const h = circleAt(p);
  if (h !== state.hover) {
    state.hover = h;
    canvas.style.cursor = h ? "grab" : "crosshair";
    render();
  }
});

function applyDrag() {
  drag.raf = 0;
  const c = drag.c;
  if (!c || !drag.pending) return;
  const to = slide(c, drag.pending.x, drag.pending.y, null, CAGE, state.holes.grid);
  drag.pending = null;
  if (Math.hypot(to.x - c.x, to.y - c.y) > 1e-9) state.holes.move(c, to.x, to.y);
  render();
}

const endDrag = () => {
  if (drag.pending) applyDrag();
  drag.c = null;
};
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);
canvas.addEventListener("pointerleave", () => {
  if (state.hover) {
    state.hover = null;
    render();
  }
});

canvas.addEventListener("dblclick", (e) => {
  const c = circleAt(toCage(e));
  if (!c) return;
  if (justAdded && justAdded.c === c && performance.now() - justAdded.t < 800) return;
  takeOver();
  const mine = circleAt(toCage(e));
  if (mine) removeCircle(mine);
});

function removeCircle(c) {
  state.holes.remove(c);
  if (state.selected === c) state.selected = null;
  if (state.hover === c) state.hover = null;
  render();
}

function nudge(dx, dy) {
  const c = state.selected;
  if (!c || !state.holes) return;
  const to = slide(c, c.x + dx, c.y + dy, null, CAGE, state.holes.grid);
  state.holes.move(c, to.x, to.y);
  render();
}

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const far = e.shiftKey ? 15 : 3;
  const arrows = { ArrowLeft: [-far, 0], ArrowRight: [far, 0], ArrowUp: [0, -far], ArrowDown: [0, far] };
  if (arrows[e.key] && state.selected) {
    e.preventDefault();
    nudge(...arrows[e.key]);
  } else if (e.key === " ") {
    e.preventDefault();
    togglePlay();
  } else if (e.key === "s" || e.key === "S") stepOnce();
  else if (e.key === "r" || e.key === "R") restart({ play: false });
  else if (e.key === "c" || e.key === "C") {
    state.bySize = $("by-size").checked = !state.bySize;
    render();
  }
  else if (e.key === "h" || e.key === "H") {
    state.showHoles = !state.showHoles;
    $("show-holes").checked = state.showHoles;
    render();
  } else if ((e.key === "Delete" || e.key === "Backspace") && state.selected && state.holes) {
    e.preventDefault();
    removeCircle(state.selected);
  } else if (e.key === "Escape") {
    state.selected = null;
    render();
  }
});

// ---- Setup ----

const groups = new Map();
for (const [i, p] of PRESETS.entries()) {
  if (!groups.has(p.group)) {
    const g = document.createElement("optgroup");
    g.label = p.group;
    $("preset").append(g);
    groups.set(p.group, g);
  }
  groups.get(p.group).append(new Option(p.name, String(i)));
}
$("preset").append(new Option("Your own…", "custom"));
$("preset").addEventListener("change", () => {
  const v = $("preset").value;
  if (v === "custom") $("radii").focus();
  else setRadii(PRESETS[Number(v)].radii);
});
$("radii").addEventListener("change", () => setRadii($("radii").value));
$("radii").addEventListener("keydown", (e) => {
  if (e.key === "Enter") setRadii($("radii").value);
});
$("play").addEventListener("click", togglePlay);
$("step").addEventListener("click", stepOnce);
$("restart").addEventListener("click", () => restart({ play: false }));
$("best").addEventListener("click", showBest);
$("clear").addEventListener("click", clearCage);
$("shuffle").addEventListener("change", () => restart({ play: false }));
$("dedupe").addEventListener("change", () => restart({ play: false }));
$("by-size").addEventListener("change", () => {
  state.bySize = $("by-size").checked;
  render();
});
$("show-holes").addEventListener("change", () => {
  state.showHoles = $("show-holes").checked;
  render();
});
const speedOut = () => ($("speed-out").textContent = SPEEDS[state.speed].label);
$("speed").addEventListener("input", () => {
  state.speed = Number($("speed").value);
  speedOut();
});
speedOut();
canvas.tabIndex = 0;
canvas.style.cursor = "crosshair";
new ResizeObserver(render).observe(canvas);
window.addEventListener("hashchange", () => {
  const t = readHash();
  if (t != null && t !== state.text) setRadii(t, { push: false });
});

// It opens on the owner's favourite: a thousand circles, each a little smaller.
const FIRST = PRESETS.find((p) => p.name === "1000, shrinking").radii;
if (!setRadii(readHash() ?? FIRST, { push: false })) setRadii(FIRST, { push: false });
requestAnimationFrame(frame);
