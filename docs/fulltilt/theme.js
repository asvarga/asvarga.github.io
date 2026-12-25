// Full Tilt at Christmas: the pieces are presents (red, blue and gold, each
// with its own paper and ribbon), the sand is coal, the floor is snow, the
// walls are gingerbread, and it snows. Drawing and sounds only; the rules
// don't know.
import { tone } from "./art/arcade.js";

// Each colour's wrapping: paper, a darker fold, ribbon, and a pattern, so the
// pattern tells them apart as well as the colour does (dots, stars, stripes).
export const PRESENTS = {
  a: { paper: "#e23a4c", fold: "#a91d31", ribbon: "#2f9e5b", knot: "#1f7a43", pattern: "dots", name: "red" },
  b: { paper: "#3a83d6", fold: "#22579b", ribbon: "#eef3fb", knot: "#c9d6ea", pattern: "stars", name: "blue" },
  c: { paper: "#f4b531", fold: "#c0851a", ribbon: "#d7263d", knot: "#9e1328", pattern: "stripes", name: "gold" },
  "*": { paper: "#fbf7ee", fold: "#d9d0bd", ribbon: "#b8b0a0", knot: "#8f8777", pattern: "ask", name: "any" },
};
export const NAMES = {
  a: "plain red present",
  b: "plain blue present",
  c: "plain gold present",
  A: "red present with a bow",
  B: "blue present with a bow",
  C: "gold present with a bow",
  s: "lump of coal",
};
// What a goal's outline and the HUD call each colour.
export const INK = { a: "#e23a4c", b: "#3a83d6", c: "#e0a021", "*": "#6b6459" };

export const SNOW = "#eef4f8";
export const SNOW_LINE = "rgb(120 150 180 / 22%)";
const GINGER = "#a8653a";
const GINGER_DARK = "#7d4524";
const ICING = "#fffaf2";
const GUMDROPS = ["#e23a4c", "#2f9e5b", "#f4b531", "#3a83d6", "#c45ad6"];

// A present seen from above: box, fold shadow, pattern, ribbon cross, and a
// bow only if it's bowed (upper case: it sticks on touching). A plain one
// (lower case, sticks when glued) has its ribbon tied flat. The goal's are
// plain, since either kind will do.
export function drawPresent(c, cell, x, y, label, glow = false, wobble = 0) {
  if (label === "s") return drawCoal(c, cell, x, y);
  const bowed = "ABC".includes(label);
  const p = PRESENTS[label.toLowerCase()] ?? PRESENTS["*"];
  const pad = Math.max(1, cell * 0.07);
  const s = cell - 2 * pad;
  const r = cell * 0.1;
  c.save();
  c.translate(x + cell / 2, y + cell / 2);
  if (wobble) c.rotate(wobble);
  c.translate(-s / 2, -s / 2);
  if (glow) {
    c.shadowColor = "#ffe27a";
    c.shadowBlur = cell * 0.45;
  }
  // The box, with a darker lower edge.
  c.fillStyle = p.fold;
  c.beginPath();
  c.roundRect(0, 0, s, s, r);
  c.fill();
  c.shadowBlur = 0;
  c.fillStyle = p.paper;
  c.beginPath();
  c.roundRect(0, 0, s, s * 0.9, r);
  c.fill();

  // The paper's pattern, clipped to the box.
  c.save();
  c.beginPath();
  c.roundRect(0, 0, s, s * 0.9, r);
  c.clip();
  pattern(c, s, p);
  c.restore();

  // Ribbon: a band each way, then where they cross a bow, or a flat knot.
  const band = s * 0.17;
  c.fillStyle = p.ribbon;
  c.fillRect(s / 2 - band / 2, 0, band, s);
  c.fillRect(0, s * 0.45 - band / 2, s, band);
  if (bowed) bow(c, s / 2, s * 0.45, s, p);
  else knot(c, s / 2, s * 0.45, s, p);
  if (p.pattern === "ask") ask(c, s / 2, s);
  if (glow) {
    c.strokeStyle = "#ffe27a";
    c.lineWidth = Math.max(1.5, cell * 0.06);
    c.beginPath();
    c.roundRect(0, 0, s, s, r);
    c.stroke();
  }
  c.restore();
}

function pattern(c, s, p) {
  if (p.pattern === "dots") {
    c.fillStyle = "rgb(255 255 255 / 55%)";
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        c.beginPath();
        c.arc((i + (j % 2) * 0.5 + 0.25) * (s / 4), (j + 0.4) * (s / 4), s * 0.035, 0, Math.PI * 2);
        c.fill();
      }
  } else if (p.pattern === "stars") {
    c.strokeStyle = "rgb(255 255 255 / 55%)";
    c.lineWidth = Math.max(0.8, s * 0.018);
    for (const [u, v] of [[0.2, 0.18], [0.8, 0.2], [0.18, 0.75], [0.82, 0.74]]) flake(c, u * s, v * s, s * 0.08);
  } else if (p.pattern === "stripes") {
    c.fillStyle = "rgb(255 255 255 / 30%)";
    for (let k = -s; k < s * 2; k += s * 0.22) {
      c.beginPath();
      c.moveTo(k, 0);
      c.lineTo(k + s * 0.09, 0);
      c.lineTo(k + s * 0.09 - s, s);
      c.lineTo(k - s, s);
      c.fill();
    }
  }
}

// A snowflake: three crossed strokes.
export function flake(c, x, y, r) {
  c.beginPath();
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3;
    c.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r);
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.stroke();
}

// A big bow, so a present that sticks on touching shows it at a glance.
function bow(c, x, y, s, p) {
  const l = s * 0.28;
  c.fillStyle = p.ribbon;
  c.strokeStyle = p.knot;
  c.lineWidth = Math.max(0.8, s * 0.025);
  for (const side of [-1, 1]) {
    c.beginPath();
    c.ellipse(x + side * l * 0.62, y - l * 0.18, l * 0.62, l * 0.4, side * -0.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  // Tails.
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x - l * 0.7, y + l * 0.9);
  c.lineTo(x - l * 0.35, y + l * 0.95);
  c.closePath();
  c.moveTo(x, y);
  c.lineTo(x + l * 0.7, y + l * 0.9);
  c.lineTo(x + l * 0.35, y + l * 0.95);
  c.closePath();
  c.fill();
  c.fillStyle = p.knot;
  c.beginPath();
  c.arc(x, y, l * 0.24, 0, Math.PI * 2);
  c.fill();
}

// A plain present's ribbon, tied flat where the bands cross: no bow.
function knot(c, x, y, s, p) {
  const k = s * 0.09;
  c.fillStyle = p.knot;
  c.beginPath();
  c.roundRect(x - k, y - k, 2 * k, 2 * k, k * 0.35);
  c.fill();
}

// The goal's "any colour": a question mark on the box.
function ask(c, x, s) {
  c.fillStyle = "#6b6459";
  c.font = `800 ${s * 0.36}px ui-rounded, system-ui, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("?", x, s * 0.76);
}

// A lump of coal: knobbly, sooty, faintly grumpy about it.
const LUMP = [1.08, 0.86, 1.12, 0.9, 1.04, 0.8, 1.1, 0.88, 1.06, 0.84];
export function drawCoal(c, cell, x, y) {
  const cx = x + cell / 2;
  const cy = y + cell / 2 + cell * 0.03;
  const R = cell * 0.36;
  c.save();
  c.fillStyle = "rgb(40 50 70 / 18%)";
  c.beginPath();
  c.ellipse(cx, cy + R * 0.8, R * 0.95, R * 0.3, 0, 0, Math.PI * 2);
  c.fill();
  // Knobbly: a curve through the midpoints, bending at each knob.
  const pts = LUMP.map((k, i) => {
    const a = (i / LUMP.length) * Math.PI * 2;
    return [cx + Math.cos(a) * R * k, cy + Math.sin(a) * R * k * 0.9];
  });
  const mid = (i) => {
    const [p, q] = [pts[i % pts.length], pts[(i + 1) % pts.length]];
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  };
  c.beginPath();
  c.moveTo(...mid(0));
  for (let i = 1; i <= pts.length; i++) c.quadraticCurveTo(...pts[i % pts.length], ...mid(i));
  c.closePath();
  const g = c.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R * 1.1);
  g.addColorStop(0, "#5a5a66");
  g.addColorStop(0.45, "#26262e");
  g.addColorStop(1, "#0d0d12");
  c.fillStyle = g;
  c.fill();
  // Glints.
  c.fillStyle = "rgb(200 215 255 / 70%)";
  for (const [u, v, r] of [[-0.4, -0.45, 0.07], [0.3, -0.2, 0.045], [-0.1, 0.4, 0.04]]) {
    c.beginPath();
    c.arc(cx + u * R, cy + v * R, r * R * 1.6, 0, Math.PI * 2);
    c.fill();
  }
  // The face.
  c.fillStyle = "rgb(235 235 245 / 80%)";
  for (const side of [-1, 1]) {
    c.beginPath();
    c.arc(cx + side * R * 0.3, cy - R * 0.02, R * 0.08, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = "rgb(235 235 245 / 70%)";
  c.lineWidth = Math.max(1, R * 0.07);
  c.beginPath();
  c.arc(cx, cy + R * 0.42, R * 0.2, Math.PI * 1.15, Math.PI * 1.85);
  c.stroke();
  c.restore();
}

// Two presents stuck together: a candy-cane strip across the seam.
export function drawBond(c, cell, x, y, dx, dy, alpha = 1) {
  const t = cell * 0.2;
  const len = cell * 0.5;
  c.save();
  c.globalAlpha = alpha;
  c.translate(x + cell / 2 + (dx * cell) / 2, y + cell / 2 + (dy * cell) / 2);
  if (dy) c.rotate(Math.PI / 2);
  c.beginPath();
  c.roundRect(-len / 2, -t / 2, len, t, t / 2);
  c.fillStyle = "#fffaf2";
  c.fill();
  c.clip();
  c.fillStyle = "#d7263d";
  for (let k = -len; k < len; k += t * 0.9) {
    c.beginPath();
    c.moveTo(k, -t / 2);
    c.lineTo(k + t * 0.4, -t / 2);
    c.lineTo(k + t * 0.4 + t, t / 2);
    c.lineTo(k + t, t / 2);
    c.fill();
  }
  c.restore();
  c.save();
  c.globalAlpha = alpha * 0.5;
  c.strokeStyle = "#7a0f1e";
  c.lineWidth = 1;
  c.translate(x + cell / 2 + (dx * cell) / 2, y + cell / 2 + (dy * cell) / 2);
  if (dy) c.rotate(Math.PI / 2);
  c.beginPath();
  c.roundRect(-len / 2, -t / 2, len, t, t / 2);
  c.stroke();
  c.restore();
}

// The board: snow where pieces go, gingerbread where they can't, iced where
// the two meet, with a gumdrop here and there.
export function drawBoard(c, cell, w, h, open) {
  const isOpen = (x, y) => x >= 0 && y >= 0 && x < w && y < h && open[y * w + x];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (isOpen(x, y)) {
        c.fillStyle = SNOW;
        c.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
        // A soft blue shadow under the wall above.
        if (!isOpen(x, y - 1)) {
          const g = c.createLinearGradient(0, y * cell, 0, y * cell + cell * 0.3);
          g.addColorStop(0, "rgb(110 140 175 / 35%)");
          g.addColorStop(1, "rgb(110 140 175 / 0%)");
          c.fillStyle = g;
          c.fillRect(x * cell, y * cell, cell + 0.5, cell * 0.3);
        }
      } else {
        c.fillStyle = (x + y) % 2 ? GINGER : "#b06d40";
        c.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
      }
    }
  c.strokeStyle = SNOW_LINE;
  c.lineWidth = 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (isOpen(x, y)) c.strokeRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1);

  // Icing: a wavy line along each wall's edge where it meets the snow.
  c.strokeStyle = ICING;
  c.lineWidth = Math.max(1.5, cell * 0.07);
  c.lineCap = "round";
  const wave = (x0, y0, x1, y1) => {
    const n = 4;
    c.beginPath();
    c.moveTo(x0, y0);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const mx = x0 + (x1 - x0) * (t - 0.5 / n);
      const my = y0 + (y1 - y0) * (t - 0.5 / n);
      const off = (i % 2 ? 1 : -1) * cell * 0.06;
      c.quadraticCurveTo(mx + (y1 !== y0 ? off : 0), my + (x1 !== x0 ? off : 0), x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    }
    c.stroke();
  };
  const inset = cell * 0.1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (isOpen(x, y)) continue;
      const X = x * cell;
      const Y = y * cell;
      if (isOpen(x, y + 1)) wave(X, Y + cell - inset, X + cell, Y + cell - inset);
      if (isOpen(x, y - 1)) wave(X, Y + inset, X + cell, Y + inset);
      if (isOpen(x + 1, y)) wave(X + cell - inset, Y, X + cell - inset, Y + cell);
      if (isOpen(x - 1, y)) wave(X + inset, Y, X + inset, Y + cell);
      // A gumdrop on some walls, the same ones every time.
      const k = (x * 73856093) ^ (y * 19349663);
      if ((k >>> 0) % 5 === 0) {
        c.fillStyle = GUMDROPS[(k >>> 3) % GUMDROPS.length];
        c.beginPath();
        c.arc(X + cell / 2, Y + cell / 2 + cell * 0.04, cell * 0.13, Math.PI, 0);
        c.lineTo(X + cell / 2 + cell * 0.13, Y + cell / 2 + cell * 0.1);
        c.lineTo(X + cell / 2 - cell * 0.13, Y + cell / 2 + cell * 0.1);
        c.fill();
        c.fillStyle = "rgb(255 255 255 / 45%)";
        c.beginPath();
        c.arc(X + cell / 2 - cell * 0.04, Y + cell / 2 - cell * 0.02, cell * 0.03, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = GINGER_DARK;
        for (const [u, v] of [[0.3, 0.35], [0.68, 0.62]]) {
          c.beginPath();
          c.arc(X + u * cell, Y + v * cell, cell * 0.03, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
  c.lineCap = "butt";
}

// The night sky behind it all: a gradient, twinkling stars and falling snow.
const flakes = Array.from({ length: 140 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: 0.6 + Math.random() * 2.2,
  v: 0.012 + Math.random() * 0.03,
  sway: Math.random() * Math.PI * 2,
}));
const twinkles = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random() * 0.6, p: Math.random() * 6 }));
let lastSky = 0;
export function drawSky(c, W, H, now, wind = 0) {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0a1630");
  g.addColorStop(0.6, "#1a2d52");
  g.addColorStop(1, "#2b3f63");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  for (const t of twinkles) {
    c.fillStyle = `rgb(255 248 220 / ${0.25 + 0.35 * (0.5 + 0.5 * Math.sin(now / 700 + t.p))})`;
    c.fillRect(t.x * W, t.y * H, 1.6, 1.6);
  }
  const dt = Math.min(0.05, Math.max(0, (now - lastSky) / 1000));
  lastSky = now;
  c.fillStyle = "rgb(255 255 255 / 80%)";
  for (const f of flakes) {
    f.y += f.v * dt * (f.r / 1.5);
    f.x += (Math.sin(now / 1500 + f.sway) * 0.004 + wind * 0.25) * dt;
    if (f.y > 1.02) {
      f.y = -0.02;
      f.x = Math.random();
    }
    f.x = ((f.x % 1) + 1) % 1;
    c.beginPath();
    c.arc(f.x * W, f.y * H, f.r, 0, Math.PI * 2);
    c.fill();
  }
}

// Bursts: sparkles where presents stick, confetti and tinsel when one's built.
const bits = [];
const CONFETTI = ["#e23a4c", "#2f9e5b", "#f4b531", "#3a83d6", "#ffffff", "#ffd1dc"];
export function sparkle(x, y, n = 10, spread = 1) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (40 + Math.random() * 120) * spread;
    bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + Math.random() * 0.4, age: 0, kind: "star", color: "#ffe27a", spin: 0, a: 0 });
  }
}
export function confetti(W, H, n = 160) {
  for (let i = 0; i < n; i++) {
    bits.push({
      x: Math.random() * W,
      y: -20 - Math.random() * H * 0.4,
      vx: (Math.random() - 0.5) * 80,
      vy: 80 + Math.random() * 160,
      life: 4 + Math.random() * 2,
      age: 0,
      kind: Math.random() < 0.2 ? "flake" : "paper",
      color: CONFETTI[i % CONFETTI.length],
      spin: (Math.random() - 0.5) * 12,
      a: Math.random() * 6,
    });
  }
}
let lastBits = 0;
export function drawBits(c, now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastBits) / 1000));
  lastBits = now;
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i];
    b.age += dt;
    if (b.age > b.life) {
      bits.splice(i, 1);
      continue;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.a += b.spin * dt;
    if (b.kind === "star") {
      b.vx *= 0.92;
      b.vy = b.vy * 0.92 + 30 * dt;
    } else b.vx += Math.sin(now / 300 + i) * 4 * dt;
    const fade = Math.min(1, (b.life - b.age) * 2);
    c.save();
    c.globalAlpha = fade;
    c.translate(b.x, b.y);
    c.rotate(b.a);
    if (b.kind === "star") {
      c.fillStyle = b.color;
      star(c, 0, 0, 4 * (1 - b.age / b.life) + 1.5);
    } else if (b.kind === "flake") {
      c.strokeStyle = "#ffffff";
      c.lineWidth = 1.4;
      flake(c, 0, 0, 5);
    } else {
      c.fillStyle = b.color;
      c.fillRect(-4, -2.5 * Math.abs(Math.cos(b.a * 1.3)), 8, 5 * Math.abs(Math.cos(b.a * 1.3)) + 0.5);
    }
    c.restore();
  }
}

export function star(c, x, y, r) {
  c.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
  c.fill();
}

// Sounds: sleigh bells for a tilt, a soft thump as things land, a bell when
// presents stick, and the start of Jingle Bells for a win.
export const JINGLE = {
  tilt(pitch = 0) {
    for (let i = 0; i < 4; i++) tone(1500 + 220 * ((i * 7 + pitch) % 4), 0.06, "triangle", i * 0.025, 1900 + 90 * pitch);
  },
  land: () => tone(150, 0.07, "sine", 0, 90),
  stick() {
    tone(1318, 0.25, "sine");
    tone(1976, 0.2, "sine", 0.02);
  },
  bump: () => tone(110, 0.08, "square", 0, 80),
  glue() {
    tone(784, 0.12, "triangle");
    tone(1047, 0.18, "triangle", 0.08);
    tone(1568, 0.22, "sine", 0.16);
  },
  pick: () => tone(1568, 0.05, "sine"),
  star: (k) => tone([1047, 1319, 1568][k] ?? 1568, 0.3, "sine"),
  won() {
    // E E E, E E E, E G C D E.
    const E = 659,
      G = 784,
      C = 523,
      D = 587;
    const notes = [[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 3]];
    let t = 0;
    for (const [f, d] of notes) {
      tone(f, Math.min(0.5, d * 0.16), "triangle", t);
      t += d * 0.14;
    }
    for (let i = 0; i < 6; i++) tone(2400 + (i % 3) * 300, 0.05, "triangle", t + i * 0.04);
  },
  open() {
    for (let i = 0; i < 5; i++) tone(1800 + i * 220, 0.06, "triangle", i * 0.03);
  },
};
