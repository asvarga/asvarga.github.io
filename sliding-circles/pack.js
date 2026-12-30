// Sliding Circles' pure part: pack.py from github.com/asvarga/SlidingCircles,
// ported. A circle is {x, y, r}; a wall is "N", "E", "S" or "W", the sides of
// a square cage [0, cage]² (y grows down, as on the canvas). An anchor is
// either. A region is the largest circle that fits in a gap, with the anchors
// it touches, clockwise: the holes.

export const WALLS = ["N", "E", "S", "W"];
const TOL = 1e-6;
const eq = (a, b) => Math.abs(a - b) < TOL;
const lt = (a, b) => a < b && !eq(a, b);
const gt = (a, b) => a > b && !eq(a, b);
const zero = (a) => eq(a, 0);
const sq = (a) => a * a;
const isC = (a) => typeof a === "object";
const d2 = (a, b) => sq(a.x - b.x) + sq(a.y - b.y);
const C = (x, y, r) => ({ x, y, r });

export const overlap = (a, b) => lt(d2(a, b), sq(a.r + b.r));
/** A circle's identity up to rounding, as pack.py hashed them. */
export const key = (c) => `${Math.round(c.x * 1e5)},${Math.round(c.y * 1e5)},${Math.round(c.r * 1e5)}`;
const ok = (c) => c && Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.r) && c.r > 0;

// ---- Circles of radius r touching two anchors ----

function touchCC(c1, c2, r) {
  const dd = d2(c1, c2);
  const reach = sq(c1.r + c2.r + 2 * r);
  if (lt(reach, dd)) return null; // can't reach both
  const d = Math.sqrt(dd);
  if (zero(d)) return null;
  const e1 = c1.r + r;
  const e2 = c2.r + r;
  const e = (sq(e1) - sq(e2) + dd) / (2 * d);
  const h2 = sq(e1) - sq(e);
  if (h2 < -1e-9) return null; // one sits inside the other's reach
  const h = Math.sqrt(Math.max(0, h2));
  const ux = (c2.x - c1.x) / d;
  const uy = (c2.y - c1.y) / d;
  const mx = c1.x + e * ux;
  const my = c1.y + e * uy;
  return C(mx - h * uy, my + h * ux, r);
}

function touchCW(c, w, r) {
  let q = 1;
  if (isC(w)) [c, w, q] = [w, c, -1];
  const side = (d) => {
    if (lt(c.r + 2 * r, d)) return -1; // can't reach the wall
    if (eq(c.r + 2 * r, d)) return 0; // exact fit
    return Math.sqrt(Math.max(0, sq(c.r + r) - sq(d - r)));
  };
  const k = cage_;
  const at = {
    N: [c.y, (s) => C(c.x + s * q, r, r)],
    E: [k - c.x, (s) => C(k - r, c.y + s * q, r)],
    S: [k - c.y, (s) => C(c.x - s * q, k - r, r)],
    W: [c.x, (s) => C(r, c.y - s * q, r)],
  }[w];
  if (!at) return null;
  const s = side(at[0]);
  return s > -1 ? at[1](s) : null;
}

function touchWW(w1, w2, r) {
  const s = [w1, w2].sort().join("");
  if (s === "NW") return C(r, r, r);
  if (s === "ES") return C(cage_ - r, cage_ - r, r);
  if (s === "EN") return C(cage_ - r, r, r);
  if (s === "SW") return C(r, cage_ - r, r);
  return null;
}

function touch2(a1, a2, r) {
  const n = isC(a1) + isC(a2);
  return n === 0 ? touchWW(a1, a2, r) : n === 1 ? touchCW(a1, a2, r) : touchCC(a1, a2, r);
}

// ---- The largest circle touching three anchors ----

function touchCCC(c1, c2, c3) {
  const Ka = -sq(c1.r) + sq(c2.r) + sq(c1.x) - sq(c2.x) + sq(c1.y) - sq(c2.y);
  const Kb = -sq(c1.r) + sq(c3.r) + sq(c1.x) - sq(c3.x) + sq(c1.y) - sq(c3.y);
  const D = c1.x * (c2.y - c3.y) + c2.x * (c3.y - c1.y) + c3.x * (c1.y - c2.y);
  if (zero(D)) return null;
  const A0 = (Ka * (c1.y - c3.y) + Kb * (c2.y - c1.y)) / (2 * D);
  const B0 = -(Ka * (c1.x - c3.x) + Kb * (c2.x - c1.x)) / (2 * D);
  const A1 = -(c1.r * (c2.y - c3.y) + c2.r * (c3.y - c1.y) + c3.r * (c1.y - c2.y)) / D;
  const B1 = (c1.r * (c2.x - c3.x) + c2.r * (c3.x - c1.x) + c3.r * (c1.x - c2.x)) / D;
  const C0 = sq(A0) - 2 * A0 * c1.x + sq(B0) - 2 * B0 * c1.y - sq(c1.r) + sq(c1.x) + sq(c1.y);
  const C1 = A0 * A1 - A1 * c1.x + B0 * B1 - B1 * c1.y - c1.r;
  const C2 = sq(A1) + sq(B1) - 1;
  if (sq(C1) - C0 * C2 < 0) return null;
  const r = zero(C2) ? -C0 / C1 / 2 : (-Math.sqrt(sq(C1) - C0 * C2) - C1) / C2;
  if (!(r >= 0)) return null;
  return C(A0 + A1 * r, B0 + B1 * r, r);
}

function touchCCW(c1, c2, w) {
  if (!isC(c1)) [c1, c2, w] = [c2, w, c1];
  else if (!isC(c2)) [c1, c2, w] = [w, c1, c2];
  // Against the wall y = 0 (N); the others are turned to it and back.
  const helper = (c1, c2) => {
    const dx = c1.x - c2.x;
    const ry1 = c1.r + c1.y;
    const ry2 = c2.r + c2.y;
    const A = 1 / ry2 - 1 / ry1;
    const B = (2 * dx) / ry1;
    const Cc = (sq(c2.y) - sq(c2.r)) / ry2 - (sq(dx) + sq(c1.y) - sq(c1.r)) / ry1;
    let x;
    if (A === 0) x = -Cc / B;
    else {
      const disc = sq(B) - 4 * A * Cc;
      if (disc < 0) return null;
      // pack.py's root, (-B + √disc) / 2A, written so it keeps its digits
      // when A is nearly 0 (two circles alike against the wall).
      const q = Math.sqrt(disc);
      x = B > 0 ? (2 * Cc) / (-B - q) : (-B + q) / (2 * A);
    }
    const r = (sq(dx - x) + sq(c1.y) - sq(c1.r)) / (2 * ry1);
    return C(c2.x + x, r, r);
  };
  const turn = (to, from) => {
    const c = helper(to(c1), to(c2));
    return c && from(c);
  };
  const k = cage_;
  if (w === "N") return helper(c1, c2);
  if (w === "S") return turn((c) => C(k - c.x, k - c.y, c.r), (c) => C(k - c.x, k - c.y, c.r));
  if (w === "W") return turn((c) => C(k - c.y, c.x, c.r), (c) => C(c.y, k - c.x, c.r));
  if (w === "E") return turn((c) => C(c.y, k - c.x, c.r), (c) => C(k - c.y, c.x, c.r));
  return null;
}

function touchCWW(c, w1, w2) {
  if (isC(w1)) [c, w1, w2] = [w1, w2, c];
  else if (isC(w2)) [c, w1, w2] = [w2, c, w1];
  // Against W and N; returns the radius.
  const helper = (c, inner) => {
    const B = -2 * (c.x + c.y + c.r);
    const Cc = sq(c.x) + sq(c.y) - sq(c.r);
    const disc = sq(B) - 4 * Cc;
    if (disc < 0) return null;
    return (-B + (inner ? -1 : 1) * Math.sqrt(disc)) / 2;
  };
  const k = cage_;
  const s = [w1, w2].sort().join("");
  let r;
  if (s === "NW") return (r = helper(c, w1 === "W")) == null ? null : C(r, r, r);
  if (s === "ES") return (r = helper(C(k - c.x, k - c.y, c.r), w1 === "E")) == null ? null : C(k - r, k - r, r);
  if (s === "EN") return (r = helper(C(c.y, k - c.x, c.r), w1 === "N")) == null ? null : C(k - r, r, r);
  if (s === "SW") return (r = helper(C(k - c.y, c.x, c.r), w1 === "S")) == null ? null : C(r, k - r, r);
  return null;
}

function touch3(a1, a2, a3) {
  const n = isC(a1) + isC(a2) + isC(a3);
  if (n === 0) return C(cage_ / 2, cage_ / 2, cage_ / 2);
  if (n === 1) return touchCWW(a1, a2, a3);
  if (n === 2) return touchCCW(a1, a2, a3);
  return touchCCC(a1, a2, a3);
}

// The geometry above reads the cage from here, as pack.py read its global.
let cage_ = 750;
function withCage(cage, f) {
  const was = cage_;
  cage_ = cage;
  try {
    return f();
  } finally {
    cage_ = was;
  }
}
export const touch = {
  two: (a1, a2, r, cage = 750) => withCage(cage, () => touch2(a1, a2, r)),
  three: (a1, a2, a3, cage = 750) => withCage(cage, () => touch3(a1, a2, a3)),
};

const gapW = (c, w, cage) => ({ N: c.y, E: cage - c.x, S: cage - c.y, W: c.x })[w] - c.r;

/** Two lists of anchors of (nearly) one region as one, clockwise around a's. */
function mergeAnchors(a, b) {
  const anchors = [...new Set([...a.anchors, ...b.anchors])];
  return anchors.sort((x, y) => angleTo(a.c, x) - angleTo(a.c, y));
}

const ANGLE = { N: -Math.PI / 2, E: 0, S: Math.PI / 2, W: Math.PI };
const angleTo = (c, a) => (isC(a) ? Math.atan2(a.y - c.y, a.x - c.x) : ANGLE[a]);

// ---- Which circles are near: a grid of buckets ----

let stamp = 0;

export class Grid {
  constructor(cage, cells = 32) {
    this.cage = cage;
    this.n = cells;
    this.size = cage / cells;
    this.cells = Array.from({ length: cells * cells }, () => []);
  }
  span(c, pad = 0) {
    const f = (v) => Math.min(this.n - 1, Math.max(0, Math.floor(v / this.size)));
    return [f(c.x - c.r - pad), f(c.x + c.r + pad), f(c.y - c.r - pad), f(c.y + c.r + pad)];
  }
  add(c) {
    const [x0, x1, y0, y1] = this.span(c);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.cells[y * this.n + x].push(c);
  }
  remove(c) {
    const [x0, x1, y0, y1] = this.span(c);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const b = this.cells[y * this.n + x];
        const i = b.indexOf(c);
        if (i >= 0) b.splice(i, 1);
      }
  }
  /** Whether c overlaps any circle here but skip. */
  hits(c, skip = null) {
    const [x0, x1, y0, y1] = this.span(c);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++)
        for (const o of this.cells[y * this.n + x]) if (o !== skip && overlap(c, o)) return true;
    return false;
  }
  /** Every circle whose box meets c's grown by pad, each once. */
  near(c, pad = 0) {
    const s = ++stamp;
    const out = [];
    const [x0, x1, y0, y1] = this.span(c, pad);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++)
        for (const o of this.cells[y * this.n + x])
          if (o._seen !== s) {
            o._seen = s;
            out.push(o);
          }
    return out;
  }
}

/** Whether c fits in the cage without overlapping any circle of grid but skip. */
export function fits(c, cage, grid, skip = null) {
  if (!ok(c)) return false;
  if (lt(c.x, c.r) || gt(c.x, cage - c.r) || lt(c.y, c.r) || gt(c.y, cage - c.r)) return false;
  return !grid.hits(c, skip);
}

// ---- The search: pack.py's build, one placement at a time ----

// ---- Arrangements already tried ----

// A circle's hash, as seen in each of the square's eight symmetries, in two
// 32-bit lanes. An arrangement's hash is the sum of its circles', so it doesn't
// care what order they went in, and is kept as circles come and go.
const Q = 1e3; // positions to a thousandth
function mix(h) {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
function hash3(a, b, c, seed) {
  let h = mix(seed ^ a);
  h = mix(h ^ Math.imul(b, 0x9e3779b1));
  return mix(h ^ Math.imul(c, 0x27d4eb2f));
}
function circleHashes(c, cage) {
  const [x, y, k] = [c.x, c.y, cage];
  const qr = Math.round(c.r * Q);
  const out = [];
  for (const [u, v] of [[x, y], [k - x, y], [x, k - y], [k - x, k - y], [y, x], [k - y, x], [y, k - x], [k - y, k - x]]) {
    const qu = Math.round(u * Q);
    const qv = Math.round(v * Q);
    out.push(hash3(qu, qv, qr, 0x1234567), hash3(qu, qv, qr, 0x7654321));
  }
  return out;
}

/**
 * Remembers which arrangements a search has been in. A depth-first search
 * that comes to an arrangement it was in before (the same circles, placed in
 * another order, or turned or mirrored) knows it leads nowhere: had it, the
 * search would have stopped there.
 */
export class Seen {
  constructor(cage, cap = 4_000_000) {
    this.cage = cage;
    this.cap = cap;
    this.lanes = new Uint32Array(16);
    this.set = new Set();
  }
  /** Adds (sign 1) or takes out (sign −1) a circle. */
  shift(c, sign) {
    const hs = circleHashes(c, this.cage);
    for (let i = 0; i < 16; i++) this.lanes[i] = (this.lanes[i] + sign * hs[i]) >>> 0;
  }
  /** The arrangement's hash, the same for all eight of its turns and mirrors. */
  get key() {
    let best = Infinity;
    for (let s = 0; s < 8; s++) best = Math.min(best, this.lanes[2 * s] * 2 ** 21 + (this.lanes[2 * s + 1] & 0x1fffff));
    return best;
  }
  /** Whether it was here before; marks it as seen if not. */
  visit() {
    const k = this.key;
    if (this.set.has(k)) return true;
    if (this.set.size >= this.cap) this.set.clear(); // forget, rather than run out of memory
    this.set.add(k);
    return false;
  }
}

/**
 * Places circles of the given radii, first first, each touching two anchors
 * of a region it fits in, backtracking when one has nowhere to go. step()
 * does one placement or one take-back; done is set when every circle is in
 * (solved) or every choice has been tried (solved stays false).
 * With a random source, each circle's choices are tried in random order.
 * With dedupe (the default), a choice that would make an arrangement already
 * tried, in another order or turned or mirrored, is skipped (counted in
 * skipped, not steps): pack.py tried them all again.
 */
export class Search {
  constructor(radii, cage = 750, random = null, { dedupe = true } = {}) {
    this.cage = cage;
    this.radii = [...radii].reverse(); // taken from the end, as pack.py did
    this.total = radii.length;
    this.random = random;
    this.circles = []; // placed, in order
    this.grid = new Grid(cage);
    this.regions = new Map(); // key(circle) → {c, anchors, seq}: the holes
    this.seq = 0; // when each region came: pack.py's dict kept them in that order
    this.log = null; // during a placement, each region it changed → what it was
    this.addReg({ c: C(cage / 2, cage / 2, cage / 2), anchors: WALLS });
    this.stack = []; // per placed circle: {r, options, next, undo}
    this.steps = 0;
    this.backtracks = 0;
    this.best = [];
    this.done = false;
    this.solved = false;
    this.pending = null; // the circle about to choose
    this.seen = dedupe ? new Seen(cage) : null;
    this.skipped = 0;
  }

  legal(c) {
    return fits(c, this.cage, this.grid);
  }

  // Regions change only through these two, which log what they replace, so a
  // take-back undoes just what its placement did (pack.py copied them all).
  setReg(k, reg) {
    const had = this.regions.get(k);
    if (this.log && !this.log.has(k)) this.log.set(k, had ?? null);
    this.regions.set(k, reg);
  }

  delReg(k) {
    const had = this.regions.get(k);
    if (!had) return;
    if (this.log && !this.log.has(k)) this.log.set(k, had);
    this.regions.delete(k);
  }

  undo(log) {
    for (const [k, was] of log) {
      if (was) this.regions.set(k, was);
      else this.regions.delete(k);
    }
  }

  addReg(reg) {
    const k = key(reg.c);
    const had = this.regions.get(k);
    if (had) this.setReg(k, { c: had.c, anchors: mergeAnchors(reg, had), seq: had.seq });
    else this.setReg(k, { c: reg.c, anchors: [...reg.anchors], seq: ++this.seq });
  }

  /** Where a circle of radius r may go now: [{c, anchors}]. */
  options(r) {
    return withCage(this.cage, () => {
      // Each region's choices, ranked as pack.py met them: oldest region first.
      const found = [];
      for (const reg of this.regions.values()) {
        if (eq(r, reg.c.r)) found.push({ rank: reg.seq * 64, c: reg.c, anchors: reg.anchors });
        else if (lt(r, reg.c.r)) {
          const L = reg.anchors.length;
          for (let i = 0; i < L; i++) {
            const a1 = reg.anchors[i];
            const a2 = reg.anchors[(i + 1) % L];
            const c = touch2(a1, a2, r);
            if (this.legal(c)) found.push({ rank: reg.seq * 64 + i, c, anchors: [a1, a2] });
          }
        }
      }
      found.sort((a, b) => a.rank - b.rank);
      const opts = new Map();
      for (const o of found) {
        const k = key(o.c);
        const had = opts.get(k);
        opts.set(k, had ? { c: had.c, anchors: mergeAnchors(o, had) } : { c: o.c, anchors: [...o.anchors] });
      }
      const list = [...opts.values()];
      if (this.random)
        for (let i = list.length - 1; i > 0; i--) {
          const j = Math.floor(this.random() * (i + 1));
          [list[i], list[j]] = [list[j], list[i]];
        }
      return list;
    });
  }

  place(opt) {
    withCage(this.cage, () => {
      const c = opt.c;
      // The regions c cuts into, oldest first, as they were before it came.
      const cut = [];
      for (const [k, reg] of this.regions) if (overlap(c, reg.c)) cut.push([k, reg]);
      cut.sort((a, b) => a[1].seq - b[1].seq);
      this.log = new Map();
      const L = opt.anchors.length;
      for (let i = 0; i < L; i++) {
        const a1 = opt.anchors[i];
        const a2 = opt.anchors[(i + 1) % L];
        const c2 = touch3(a1, a2, c);
        if (this.legal(c2)) this.addReg({ c: c2, anchors: [a1, a2, c] });
      }
      for (const [k, reg] of cut) {
        this.delReg(k);
        const M = reg.anchors.length;
        for (let i = 0; i < M; i++) {
          const a1 = reg.anchors[i];
          const a2 = reg.anchors[(i + 1) % M];
          const c2 = touch3(a1, a2, c);
          if (this.legal(c2)) this.addReg({ c: c2, anchors: [a1, a2, c] });
        }
      }
      this.circles.push(c);
      this.grid.add(c);
      this.top.undo = this.log;
      this.log = null;
    });
  }

  get top() {
    return this.stack[this.stack.length - 1];
  }

  /** One placement or one take-back. Returns what happened. */
  step() {
    if (this.done) return { type: "done" };
    this.steps++;
    if (!this.radii.length) {
      this.done = this.solved = true;
      return { type: "solved" };
    }
    // The circle on top of the stack chooses its next option, or gives up.
    if (!this.pending) {
      const r = this.radii.pop();
      this.stack.push({ r, options: this.options(r), next: 0, undo: null });
      this.pending = this.top;
    }
    const f = this.pending;
    // Choices that lead where the search has been already.
    if (this.seen)
      while (f.next < f.options.length) {
        const c = f.options[f.next].c;
        this.seen.shift(c, 1);
        const was = this.seen.visit();
        this.seen.shift(c, -1);
        if (!was) break;
        f.next++;
        this.skipped++;
      }
    if (f.next < f.options.length) {
      if (this.seen) this.seen.shift(f.options[f.next].c, 1);
      this.place(f.options[f.next++]);
      this.pending = null;
      if (this.circles.length > this.best.length) this.best = [...this.circles];
      if (!this.radii.length) {
        this.done = this.solved = true;
        return { type: "solved", c: this.top && this.circles.at(-1) };
      }
      return { type: "place", c: this.circles.at(-1) };
    }
    // Out of options: this circle goes back in the list, and the one before moves on.
    this.stack.pop();
    this.radii.push(f.r);
    this.backtracks++;
    if (!this.stack.length) {
      this.done = true;
      this.pending = null;
      return { type: "exhausted" };
    }
    const prev = this.top;
    const c = this.circles.pop();
    this.grid.remove(c);
    if (this.seen) this.seen.shift(c, -1);
    this.undo(prev.undo);
    this.pending = prev;
    return { type: "remove", c };
  }

  /** Steps until done or `max` steps or `ms` milliseconds pass. */
  run(max = Infinity, ms = Infinity) {
    const end = performance.now() + ms;
    let n = 0;
    while (!this.done && n < max) {
      this.step();
      n++;
      if ((n & 63) === 0 && performance.now() > end) break;
    }
    return n;
  }

  holes() {
    return [...this.regions.values()].map((r) => r.c);
  }
}

// ---- Holes of any arrangement, found afresh ----

/** Whether h really touches each anchor: guards against touch3's rounding. */
function touches(h, anchors, cage) {
  const tol = 1e-4 * Math.max(1, h.r);
  return anchors.every((a) =>
    isC(a) ? Math.abs(Math.sqrt(d2(h, a)) - h.r - a.r) < tol : Math.abs(gapW(h, a, cage)) < tol,
  );
}

/**
 * Every largest circle that fits a gap of the given circles: each legal
 * circle touching three anchors. Anchors whose gap is over `reach` aren't
 * tried together (by default: any, up to 60 circles; past that, a little over
 * the largest circle's diameter, so holes far bigger than any circle can be
 * missed). With `around` (discs {x, y, r}), only holes with an anchor in one
 * of them are looked for.
 */
export function holes(circles, cage = 750, { reach = null, around = null, grid = null } = {}) {
  return withCage(cage, () => {
    if (!grid) {
      grid = new Grid(cage);
      for (const c of circles) grid.add(c);
    }
    if (!circles.length) return [C(cage / 2, cage / 2, cage / 2)];
    const maxR = circles.reduce((m, c) => Math.max(m, c.r), 0);
    const G = reach ?? (circles.length <= 60 ? cage * 2 : 2.2 * maxR + 1);
    const found = new Map();
    const tryAll = (a, b, c) => {
      for (const [x, y, z] of orders(a, b, c)) {
        const h = touch3(x, y, z);
        if (ok(h) && h.r > 1e-3 && touches(h, [x, y, z], cage) && fits(h, cage, grid)) found.set(key(h), h);
      }
    };
    const gap = (a, b) => Math.sqrt(d2(a, b)) - a.r - b.r;
    const firsts = around
      ? [...new Set(around.flatMap((d) => grid.near(d).filter((c) => gap(c, d) < 0)))]
      : circles;
    const order = new Map(firsts.map((c, i) => [c, i]));
    // Each triple once: by its first anchor's place among firsts, else after them all.
    const rank = (c) => order.get(c) ?? Infinity;
    for (const a of firsts) {
      const ra = rank(a);
      const walls = WALLS.filter((w) => gapW(a, w, cage) < G);
      for (let u = 0; u < walls.length; u++)
        for (let v = u + 1; v < walls.length; v++) tryAll(a, walls[u], walls[v]);
      const near = grid.near(a, G).filter((b) => b !== a && (rank(b) > ra) && gap(a, b) < G);
      for (const [j, b] of near.entries()) {
        for (const w of walls) if (gapW(b, w, cage) < G) tryAll(a, b, w);
        for (const c of near.slice(j + 1)) if (gap(b, c) < G) tryAll(a, b, c);
      }
    }
    return [...found.values()];
  });
}

const NEAR = 1e-4;

/** What hole h touches: the circles of grid and the walls. */
export function anchorsOf(h, cage, grid) {
  const tol = NEAR * Math.max(1, h.r);
  const out = grid.near(h, tol).filter((o) => Math.abs(Math.sqrt(d2(h, o)) - h.r - o.r) < tol);
  for (const w of WALLS) if (Math.abs(gapW(h, w, cage)) < tol) out.push(w);
  return out;
}

/** The orders of three anchors worth trying: touch3 gives one circle per order. */
function orders(a, b, c) {
  const cs = [a, b, c].filter(isC);
  const ws = [a, b, c].filter((x) => !isC(x));
  if (cs.length === 3) return [[a, b, c]];
  if (cs.length === 2) return [[cs[0], cs[1], ws[0]], [cs[1], cs[0], ws[0]]];
  if (cs.length === 1) return [[cs[0], ws[0], ws[1]], [cs[0], ws[1], ws[0]]];
  return [[a, b, c]];
}

function holesAmong(anchors, cage, grid, { must = null, over = null } = {}) {
  const found = [];
  const L = anchors.length;
  const tri = (a, b, c) => {
    for (const [x, y, z] of orders(a, b, c)) {
      const h = touch3(x, y, z);
      if (ok(h) && h.r > 1e-3 && (!over || overlap(h, over)) && touches(h, [x, y, z], cage) && fits(h, cage, grid))
        found.push(h);
    }
  };
  for (let i = 0; i < L; i++)
    for (let j = i + 1; j < L; j++) {
      if (must) tri(must, anchors[i], anchors[j]);
      else for (let k = j + 1; k < L; k++) tri(anchors[i], anchors[j], anchors[k]);
    }
  return found;
}

const merge = (...lists) => [...new Map(lists.flat().map((h) => [key(h), h])).values()];

/**
 * Keeps a packing's holes as circles come and go, without looking for them
 * all again: a circle's going opens holes only among the anchors of the
 * holes it touched, and a circle's coming makes holes only with the anchors
 * of the holes it cuts into, and with what's close by.
 */
export class Holes {
  constructor(circles, cage = 750, holes0 = null) {
    this.cage = cage;
    this.circles = [...circles];
    this.grid = new Grid(cage);
    for (const c of this.circles) this.grid.add(c);
    this.list = holes0 ? [...holes0] : holes(this.circles, cage, { grid: this.grid });
  }
  remove(c) {
    withCage(this.cage, () => {
      const i = this.circles.indexOf(c);
      if (i < 0) return;
      const tol = NEAR * Math.max(1, c.r);
      const grownC = { x: c.x, y: c.y, r: c.r + tol };
      const dying = this.list.filter((h) => lt(Math.sqrt(d2(h, c)), h.r + c.r + tol));
      const nbrs = new Set();
      for (const h of dying) for (const a of anchorsOf(h, this.cage, this.grid)) if (a !== c) nbrs.add(a);
      this.circles.splice(i, 1);
      this.grid.remove(c);
      for (const o of this.grid.near(grownC)) if (Math.sqrt(d2(o, c)) - o.r - c.r < tol) nbrs.add(o);
      for (const w of WALLS) if (gapW(c, w, this.cage) < tol) nbrs.add(w);
      const kept = this.list.filter((h) => !dying.includes(h));
      if (!this.circles.length) this.list = [C(this.cage / 2, this.cage / 2, this.cage / 2)];
      else this.list = merge(kept, holesAmong([...nbrs], this.cage, this.grid, { over: grownC }));
    });
  }
  add(c) {
    withCage(this.cage, () => {
      const conflict = this.list.filter((h) => overlap(h, c));
      const nbrs = new Set();
      for (const h of conflict) for (const a of anchorsOf(h, this.cage, this.grid)) nbrs.add(a);
      // And what c comes close to without cutting into a hole (in a channel):
      // no nearer than the largest hole's width.
      const ring = Math.min(c.r, this.list.reduce((m, h) => Math.max(m, h.r), 0)) + NEAR;
      for (const o of this.grid.near(c, ring)) if (Math.sqrt(d2(o, c)) - o.r - c.r < ring) nbrs.add(o);
      for (const w of WALLS) if (gapW(c, w, this.cage) < ring) nbrs.add(w);
      this.circles.push(c);
      this.grid.add(c);
      const kept = this.list.filter((h) => !conflict.includes(h));
      this.list = merge(kept, holesAmong([...nbrs], this.cage, this.grid, { must: c }));
    });
  }
  /** c moves to (x, y): c itself is changed. */
  move(c, x, y) {
    this.remove(c);
    c.x = x;
    c.y = y;
    this.add(c);
  }
}

// ---- Sliding one circle ----

/**
 * Moves circle c (of circles) toward (tx, ty) as far as it can without
 * overlapping another circle or leaving the cage, sliding along whatever it
 * meets. Returns where it ends up, {x, y}; c itself isn't changed.
 */
export function slide(c, tx, ty, circles, cage = 750, grid = null) {
  if (!grid) {
    grid = new Grid(cage);
    for (const o of circles) if (o !== c) grid.add(o);
  }
  const at = { x: c.x, y: c.y, r: c.r };
  const clamp = (p) => {
    p.x = Math.min(cage - p.r, Math.max(p.r, p.x));
    p.y = Math.min(cage - p.r, Math.max(p.r, p.y));
  };
  const free = (p) => !grid.near(p).some((o) => o !== c && lt(d2(p, o), sq(p.r + o.r) - 1e-6));
  const pushOut = (p) => {
    for (let k = 0; k < 12; k++) {
      let moved = false;
      for (const o of grid.near(p)) {
        if (o === c) continue;
        const d = Math.sqrt(d2(p, o));
        const want = p.r + o.r;
        if (d < want - 1e-9) {
          const ux = d > 1e-9 ? (p.x - o.x) / d : 1;
          const uy = d > 1e-9 ? (p.y - o.y) / d : 0;
          p.x = o.x + ux * (want + 1e-7);
          p.y = o.y + uy * (want + 1e-7);
          moved = true;
        }
      }
      clamp(p);
      if (!moved) return;
    }
  };
  // Small steps toward the target, each pushed back out of whatever it
  // runs into: so it slides along it, until it's there or no nearer.
  const stride = Math.max(0.5, c.r * 0.2);
  for (let k = 0; k < 2000; k++) {
    const d = Math.hypot(tx - at.x, ty - at.y);
    if (d < 1e-9) break;
    const s = Math.min(stride, d);
    const p = { x: at.x + ((tx - at.x) / d) * s, y: at.y + ((ty - at.y) / d) * s, r: c.r };
    clamp(p);
    pushOut(p);
    if (!free(p)) break;
    if (Math.hypot(tx - p.x, ty - p.y) > d - 1e-6) break; // no nearer: stuck
    at.x = p.x;
    at.y = p.y;
  }
  return { x: at.x, y: at.y };
}

// ---- Radii, written out ----

const FUNCS = { sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, exp: Math.exp, log: Math.log };

/** Evaluates + − * / ^ ( ) √, sqrt cbrt abs sin cos exp log (…), pi, numbers, `cage` and `i`. */
export function evaluate(src, vars) {
  const toks = src.match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-z]+|√|\*\*|[-+*/^()×·]/gi) ?? [];
  const rest = src.replace(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-z]+|√|\*\*|[-+*/^()×·]|\s/gi, "");
  if (rest) throw new Error(`can't read “${rest}”`);
  let i = 0;
  const peek = () => toks[i];
  const take = (t) => {
    if (t !== undefined && toks[i] !== t) throw new Error(`expected “${t}”`);
    return toks[i++];
  };
  const expr = () => {
    let v = term();
    while (peek() === "+" || peek() === "-") v = take() === "+" ? v + term() : v - term();
    return v;
  };
  const term = () => {
    let v = unary();
    while (["*", "/", "×", "·"].includes(peek())) v = take() === "/" ? v / unary() : v * unary();
    return v;
  };
  const unary = () => {
    if (peek() === "-") return take(), -unary();
    if (peek() === "+") return take(), unary();
    if (peek() === "√") return take(), Math.sqrt(unary());
    return power();
  };
  const power = () => {
    const b = atom();
    if (peek() === "^" || peek() === "**") return take(), b ** unary();
    return b;
  };
  const atom = () => {
    const t = take();
    if (t === undefined) throw new Error("unfinished");
    if (t === "(") {
      const v = expr();
      take(")");
      return v;
    }
    if (/^[\d.]/.test(t)) return Number(t);
    const name = t.toLowerCase();
    if (name in FUNCS) {
      take("(");
      const v = expr();
      take(")");
      return FUNCS[name](v);
    }
    if (name === "pi") return Math.PI;
    if (name in vars) return vars[name];
    throw new Error(`unknown “${t}”`);
  };
  const v = expr();
  if (i < toks.length) throw new Error(`unexpected “${toks[i]}”`);
  return v;
}

/**
 * Reads a list of radii, one item per comma or line: an expression (`cage/8`,
 * `30`), a count of them (`13 × cage/8`), or a run over i
 * (`sqrt(i)*cage/18.59 for i in 13..3`, either way round). `#` starts a comment.
 */
export function parseRadii(src, cage = 750) {
  const out = [];
  const items = src
    .split("\n")
    .map((l) => l.replace(/#.*/, ""))
    .join(",")
    .split(/,(?![^(]*\))/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const item of items) {
    const ranged = item.match(/^(.+?)\s+for\s+i\s+in\s+(\d+)\s*\.\.\s*(\d+)$/i);
    if (ranged) {
      const [a, b] = [Number(ranged[2]), Number(ranged[3])];
      if (Math.abs(a - b) > 5000) throw new Error("that's too many");
      for (let i = a; ; i += Math.sign(b - a) || 1) {
        out.push(evaluate(ranged[1], { cage, i }));
        if (i === b) break;
      }
      continue;
    }
    const counted = item.match(/^(\d+)\s*[×x]\s+(.+)$/i) ?? item.match(/^(\d+)\s*×\s*(.+)$/);
    const [n, e] = counted ? [Number(counted[1]), counted[2]] : [1, item];
    if (n > 5000) throw new Error("that's too many");
    const r = evaluate(e, { cage });
    for (let k = 0; k < n; k++) out.push(r);
  }
  for (const r of out) if (!(r > 0) || r > cage / 2) throw new Error(`a radius of ${r} doesn't fit a cage of ${cage}`);
  if (out.length > 5000) throw new Error("that's too many");
  return out;
}

/** The packings pack.py was run on (and the pictures in its output/), and more. */
export const PRESETS = [
  { group: "pack.py's", name: "15 equal circles", radii: "15 × cage/(4+√2+√6)" },
  { group: "pack.py's", name: "8 equal circles", radii: "8 × cage/(2+√2+√6)" },
  { group: "pack.py's", name: "13 equal circles", radii: "13 × cage/8" },
  { group: "pack.py's", name: "25 equal circles", radii: "25 × cage/10" },
  { group: "pack.py's", name: "√13, √12 … √3, √1: 89 of 91", radii: "sqrt(i)*cage/18.5901 for i in 13..3, cage/18.5901" },
  { group: "pack.py's", name: "Two small, two big", radii: "2 × cage/18, 2 × cage/4" },
  { group: "pack.py's", name: "Three tiny, four big", radii: "3 × cage/26, 4 × cage/6" },
  { group: "pack.py's", name: "1000, shrinking", radii: "117*13/(13+i) for i in 1..1000" },
  { group: "Many sizes", name: "2000, shrinking", radii: "94*20/(20+i) for i in 1..2000" },
  { group: "Many sizes", name: "3000, by a power law", radii: "cage/3.9/i^0.6 for i in 1..3000" },
  { group: "Many sizes", name: "3000, down to dust", radii: "cage/3.5/i^0.65 for i in 1..3000" },
  { group: "Many sizes", name: "300, each 2% smaller", radii: "cage/9.7*0.98^i for i in 0..300" },
  { group: "Many sizes", name: "1, 4, 16, 64, 256, 300: halving", radii: "cage/3.6, 4 × cage/8.5, 16 × cage/18, 64 × cage/38, 256 × cage/80, 300 × cage/160" },
  { group: "Many sizes", name: "A moon and 1600 stars", radii: "cage/2.6, 1600 × cage/110" },
  { group: "Many sizes", name: "Pebbles and sand", radii: "30 × cage/16, 650 × cage/70" },
  { group: "Many sizes", name: "Waves: big, small, big…", radii: "cage/80*(2+sin(i/6)) for i in 0..340" },
  { group: "Many sizes", name: "Long waves (it backtracks)", radii: "cage/70*(2+sin(i/9)) for i in 0..250" },
  { group: "Many alike", name: "200 equal circles", radii: "200 × cage/31" },
  { group: "Many alike", name: "300 equal circles", radii: "300 × cage/38" },
  { group: "Puzzles", name: "10 equal circles, as tight as they go (out of its reach)", radii: "10 × cage/6.7471" },
  { group: "Puzzles", name: "24 equal circles (stuck, without skipping repeats)", radii: "24 × cage/(6+√2+√6)" },
  { group: "Puzzles", name: "√13 … √1, all 91 (out of its reach)", radii: "sqrt(i)*cage/18.5901 for i in 13..1" },
];
