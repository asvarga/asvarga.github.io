// Full Tilt's menus: the front page (with a tree that lights a bulb for every
// light won), the advent calendar of levels in chapters, the elves' workshop (the
// rules sandbox), and the won card. game.js plays; this only shows and asks.
import { $, say } from "./art/arcade.js";
import { JINGLE, PRESENTS, star } from "./theme.js";

// Each chapter of levels.js, dressed for the season, with what its rules are.
const CHAPTERS = {
  "The paper: tilt, and bows stick on touching": { icon: "🛷", title: "The sleigh ride", sub: "The paper's rules: tilt, and presents with bows stick when they touch" },
  "Glue: plain presents stick when you choose": { icon: "🖌️", title: "Paste and paper", sub: "Plain presents stick only when you glue (G)" },
  "Bows and plain together": { icon: "🎀", title: "Ribbons and bows", sub: "Bows stick on touching; plain presents wait for glue" },
  "Starting with polyominoes": { icon: "📦", title: "Some assembly required", sub: "Some presents start out stuck together" },
  "Big builds": { icon: "🌟", title: "The night before Christmas", sub: "Big builds, glued in three stages at least" },
};
const DOOR_COLOURS = ["a", "b", "c"];

// Up to three Christmas lights a level, for how near par it was built (the
// rules call them stars): a wire of bulbs, red, gold and green, lit or dark.
// `ring` has them come on one by one, as on the won card.
const BULBS = ["a", "c", "g"];
export function lights(n, { ring = false } = {}) {
  const wire = document.createElement("span");
  wire.className = "lights";
  wire.dataset.lit = n;
  wire.setAttribute("role", "img");
  wire.setAttribute("aria-label", `${n} of 3 lights`);
  for (let k = 0; k < 3; k++) {
    const b = document.createElement("span");
    b.className = `bulb${k < n ? " on" : ""}`;
    b.dataset.colour = BULBS[k];
    if (ring && k < n) b.style.animationDelay = `${0.25 + k * 0.28}s`;
    wire.append(b);
  }
  return wire;
}
// One lit bulb, for counts.
const bulb = () => {
  const b = document.createElement("span");
  b.className = "bulb on";
  b.dataset.colour = "c";
  return b;
};

// What the won card shouts, by lights.
const CHEERS = {
  3: ["Ho ho ho!", "Sleigh-tacular!", "Elf-ficient!", "Tree-mendous!", "Yule be proud!", "Jingle all the way!", "Snow way, perfect!", "Rudolph-level!"],
  2: ["Wrapped up!", "Nicely done!", "Merry and bright!", "Fa la la la la!", "Cracker of a build!"],
  1: ["Built! (just)", "The elves approve… mostly", "Better than coal!", "Off the naughty list!"],
  0: ["Built!", "There it is!"],
};
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export class Menu {
  // levels, saved (progress), load(i), current() (-1 for a random board), random(variant).
  constructor({ levels, saved, load, current, random }) {
    Object.assign(this, { levels, saved, load, current, random });
    this.hadLevel = false;
    $("menu").addEventListener("click", () => this.show());
    $("play").addEventListener("click", () => this.load(this.nextUp()));
    $("to-levels").addEventListener("click", () => this.show());
    $("to-workshop").addEventListener("click", () => this.workshop());
    $("levels-home").addEventListener("click", () => this.home());
    $("levels-close").addEventListener("click", () => this.close());
    $("levels-workshop").addEventListener("click", () => this.workshop());
    $("workshop-back").addEventListener("click", () => this.back());
    $("won-menu").addEventListener("click", () => this.show());
    $("again").addEventListener("click", () => this.load(this.current()));
    $("next").addEventListener("click", () => this.load(this.current() + 1));
    $("random").addEventListener("click", () => this.random(this.variant()));
    $("surprise").addEventListener("click", () => {
      for (const id of ["v-presents", "v-start"]) {
        const sel = $(id);
        sel.selectedIndex = Math.floor(Math.random() * sel.options.length);
      }
      JINGLE.open();
      this.random(this.variant());
    });
    $("chapters").addEventListener("keydown", (e) => this.walk(e));
    this.treeLoop = this.treeLoop.bind(this);
  }

  variant() {
    return { presents: $("v-presents").value, start: $("v-start").value };
  }

  starsOf(i) {
    return this.saved.data[i]?.stars ?? 0;
  }
  get total() {
    return this.levels.reduce((n, _, i) => n + this.starsOf(i), 0);
  }
  // The first level without three stars, or the first at all.
  nextUp() {
    const firstUnplayed = this.levels.findIndex((_, i) => this.starsOf(i) === 0);
    if (firstUnplayed >= 0) return firstUnplayed;
    return Math.max(0, this.levels.findIndex((_, i) => this.starsOf(i) < 3));
  }

  get paused() {
    return ["home", "levels", "workshop", "won"].some((id) => !$(id).hidden);
  }
  open(id) {
    for (const other of ["home", "levels", "workshop", "won"]) $(other).hidden = other !== id;
    if (id === "home" || id === "levels") requestAnimationFrame(this.treeLoop);
  }
  hide() {
    this.open(null);
    this.hadLevel = true;
  }
  // Back to the board, if there is one; else the front page.
  close() {
    if (this.hadLevel) this.open(null);
    else this.home();
  }
  back() {
    if (this.from === "levels") this.show();
    else this.home();
  }

  home() {
    const n = this.nextUp();
    $("play-what").textContent = this.total ? `door ${n + 1}: ${this.levels[n].name}` : "from door 1";
    $("tree-count").textContent = `${this.total} of ${this.levels.length * 3} lights lit${this.total === this.levels.length * 3 ? ". Merry Christmas! ⭐" : ""}`;
    this.open("home");
    say("");
    setTimeout(() => $("play").focus(), 0);
  }

  workshop() {
    this.from = $("levels").hidden ? "home" : "levels";
    this.open("workshop");
    setTimeout(() => $("random").focus(), 0);
  }

  // The advent calendar: chapters of doors.
  show() {
    const next = this.nextUp();
    const cur = this.current();
    const sections = [];
    let section = null;
    this.levels.forEach((def, i) => {
      if (def.chapter || !section) {
        const dress = CHAPTERS[def.chapter] ?? { icon: "🎄", title: def.chapter ?? "Levels", sub: "" };
        section = document.createElement("section");
        section.className = "chapter";
        const head = document.createElement("h3");
        head.innerHTML = `<span class="icon"></span><span class="title"></span><span class="count"></span>`;
        head.querySelector(".icon").textContent = dress.icon;
        head.querySelector(".title").textContent = dress.title;
        const sub = document.createElement("p");
        sub.className = "sub";
        sub.textContent = dress.sub;
        const doors = document.createElement("ol");
        doors.className = "doors";
        section.append(head, sub, doors);
        section.stats = { got: 0, of: 0, head };
        sections.push(section);
      }
      const n = this.starsOf(i);
      section.stats.got += n;
      section.stats.of += 3;
      const item = document.createElement("li");
      const door = document.createElement("button");
      door.className = "door";
      door.dataset.paper = DOOR_COLOURS[i % 3];
      door.dataset.i = i;
      if (n > 0) door.classList.add("done");
      if (n === 3) door.classList.add("perfect");
      if (i === next) door.classList.add("next");
      if (i === cur && this.hadLevel) door.classList.add("current");
      door.style.setProperty("--tilt", `${((i * 37) % 7) - 3}deg`);
      door.innerHTML = `<span class="num"></span><span class="name"></span><span class="mark"></span>`;
      door.querySelector(".num").textContent = i + 1;
      door.querySelector(".name").textContent = def.name;
      const mark = door.querySelector(".mark");
      if (n) mark.replaceChildren(lights(n));
      else mark.textContent = i === next ? "open me!" : `par ${def.par}`;
      const best = this.saved.data[i]?.best;
      door.title = `${i + 1}. ${def.name}: par ${def.par}${n ? `, ${n} light${n > 1 ? "s" : ""}` : ""}${best ? `, your best ${best.length}` : ""}`;
      door.addEventListener("click", () => {
        JINGLE.open();
        this.load(i);
      });
      item.append(door);
      section.querySelector(".doors").append(item);
    });
    for (const s of sections) {
      s.stats.head.querySelector(".count").replaceChildren(`${s.stats.got}/${s.stats.of} `, bulb());
      if (s.stats.got === s.stats.of) s.classList.add("complete");
    }
    $("chapters").replaceChildren(...sections);
    $("levels-stars").replaceChildren(bulb(), ` ${this.total} / ${this.levels.length * 3}`);
    $("levels-close").hidden = !this.hadLevel;
    this.open("levels");
    say("");
    const focus = $("chapters").querySelector(".door.current") ?? $("chapters").querySelector(".door.next");
    setTimeout(() => {
      focus?.focus({ preventScroll: true });
      focus?.scrollIntoView({ block: "center" });
    }, 0);
  }

  // Arrows walk the doors: left and right in order, up and down to the
  // nearest door above or below.
  walk(e) {
    const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const d = dirs[e.key];
    if (!d || !e.target.classList.contains("door")) return;
    e.preventDefault();
    e.stopPropagation();
    const doors = [...$("chapters").querySelectorAll(".door")];
    const at = doors.indexOf(e.target);
    let to = null;
    if (d[0]) to = doors[at + d[0]];
    else {
      const r = e.target.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      let best = Infinity;
      for (const door of doors) {
        const q = door.getBoundingClientRect();
        const dy = (q.top - r.top) * d[1];
        if (dy < 4) continue;
        const score = dy * 3 + Math.abs(q.left + q.width / 2 - cx);
        if (score < best) [best, to] = [score, door];
      }
    }
    if (to) {
      to.focus({ preventScroll: true });
      to.scrollIntoView({ block: "nearest" });
    }
  }

  // The won card: a cheer, lights that come on one by one, the best way
  // found so far, and the bulbs it lit on the tree.
  won(earned, score, { before = 0, random = false, best = "" } = {}) {
    $("cheer").textContent = pick(CHEERS[earned] ?? CHEERS[0]);
    $("stars").replaceChildren(lights(earned, { ring: true }));
    $("stars").dataset.lit = earned;
    $("best").textContent = best;
    $("best").hidden = !best;
    for (let k = 0; k < earned; k++) setTimeout(() => JINGLE.star(k), 250 + k * 280);
    $("score").textContent = score;
    const gained = Math.max(0, earned - before);
    $("lights").textContent = random
      ? "A workshop board: build another from the calendar's last button."
      : gained
        ? `+${gained} light${gained > 1 ? "s" : ""} on the tree: ${this.total} of ${this.levels.length * 3} lit.`
        : earned < 3
          ? `Build it in par to light all three.`
          : `All three lights on this one already shine.`;
    $("next").hidden = random || this.current() + 1 >= this.levels.length;
    this.open("won");
    say("");
    setTimeout(() => ($("next").hidden ? $("won-menu") : $("next")).focus(), 0);
  }

  // Escape opens or closes the calendar; Enter on the won card goes on. True if handled.
  key(key) {
    if (key === "Escape") {
      if (!$("levels").hidden || !$("won").hidden) this.close();
      else if (!$("workshop").hidden) this.back();
      else if (!$("home").hidden) this.show();
      else this.show();
      return true;
    }
    if (key === "Enter" && !$("won").hidden) {
      if ($("next").hidden) this.show();
      else this.load(this.current() + 1);
      return true;
    }
    return false;
  }

  // Open on the front page, with the next level behind it.
  start() {
    this.load(this.nextUp());
    this.hadLevel = false;
    this.home();
  }

  // The tree on the front page: a bulb for every light there is, lit if won.
  treeLoop(now) {
    const canvas = $("tree");
    if ($("home").hidden) return;
    requestAnimationFrame(this.treeLoop);
    drawTree(canvas, now, this.levels.map((_, i) => this.starsOf(i)));
  }
}

// Bulbs placed along garlands down the tree, three per level, in level order
// from the top: so a chapter done lights a band of the tree.
function drawTree(canvas, now, stars) {
  const W = canvas.clientWidth || 220;
  const H = canvas.clientHeight || 220;
  const dpr = devicePixelRatio || 1;
  if (canvas.width !== Math.round(W * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  const c = canvas.getContext("2d");
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);
  const cx = W / 2;
  const top = H * 0.1;
  const base = H * 0.84;
  const half = (y) => ((y - top) / (base - top)) * W * 0.36;
  // Trunk, then three tiers.
  c.fillStyle = "#6b3f22";
  c.fillRect(cx - W * 0.05, base - 2, W * 0.1, H * 0.1);
  const tiers = [[0, 0.42], [0.25, 0.72], [0.52, 1]];
  for (const [a, b] of tiers) {
    const y0 = top + (base - top) * a;
    const y1 = top + (base - top) * b;
    c.fillStyle = "#1f7a43";
    c.beginPath();
    c.moveTo(cx, y0);
    c.lineTo(cx + half(y1) * 1.05, y1);
    c.quadraticCurveTo(cx, y1 + H * 0.04, cx - half(y1) * 1.05, y1);
    c.closePath();
    c.fill();
    c.fillStyle = "rgb(255 255 255 / 85%)";
    c.beginPath();
    c.moveTo(cx - half(y1) * 1.05, y1);
    c.quadraticCurveTo(cx, y1 + H * 0.04, cx + half(y1) * 1.05, y1);
    c.quadraticCurveTo(cx, y1 + H * 0.015, cx - half(y1) * 1.05, y1);
    c.fill();
  }
  // Presents under it, one per colour.
  ["a", "b", "c"].forEach((k, j) => {
    const p = PRESENTS[k];
    const s = W * (0.1 + 0.02 * ((j + 1) % 2));
    const x = cx + (j - 1) * W * 0.17 - s / 2;
    const y = H - s - 2;
    c.fillStyle = p.paper;
    c.fillRect(x, y, s, s);
    c.fillStyle = p.ribbon;
    c.fillRect(x + s * 0.42, y, s * 0.16, s);
    c.fillRect(x, y + s * 0.42, s, s * 0.16);
  });
  // Bulbs on garlands.
  const n = stars.length * 3;
  const rows = Math.max(4, Math.round(Math.sqrt(n / 2)));
  const per = Math.ceil(n / rows);
  let k = 0;
  const COLOURS = ["#ff5a6a", "#ffd34d", "#5fb8ff", "#7dffa1", "#ff9bf0"];
  for (let r = 0; r < rows && k < n; r++) {
    const y = top + (base - top) * ((r + 0.8) / (rows + 0.2));
    const w = half(y) * 0.92;
    const count = Math.min(per, n - k);
    c.strokeStyle = "rgb(255 236 170 / 35%)";
    c.lineWidth = 1;
    c.beginPath();
    for (let j = 0; j < count; j++) {
      const u = count > 1 ? j / (count - 1) : 0.5;
      const x = cx - w + 2 * w * u;
      const yy = y + Math.sin(u * Math.PI) * H * 0.025;
      j ? c.lineTo(x, yy) : c.moveTo(x, yy);
    }
    c.stroke();
    for (let j = 0; j < count; j++, k++) {
      const u = count > 1 ? j / (count - 1) : 0.5;
      const x = cx - w + 2 * w * u;
      const yy = y + Math.sin(u * Math.PI) * H * 0.025;
      const lit = stars[Math.floor(k / 3)] > k % 3;
      const r0 = Math.max(1.4, W * 0.011);
      if (lit) {
        const tw = 0.6 + 0.4 * Math.sin(now / 400 + k * 1.7);
        c.fillStyle = COLOURS[k % COLOURS.length];
        c.shadowColor = c.fillStyle;
        c.shadowBlur = 8 * tw;
        c.globalAlpha = 0.7 + 0.3 * tw;
      } else {
        c.fillStyle = "rgb(20 40 30 / 75%)";
        c.shadowBlur = 0;
        c.globalAlpha = 1;
      }
      c.beginPath();
      c.arc(x, yy, r0, 0, Math.PI * 2);
      c.fill();
    }
    c.shadowBlur = 0;
    c.globalAlpha = 1;
  }
  // The star on top: gold once every bulb is lit, a faint outline till then.
  const all = stars.every((s) => s === 3);
  c.fillStyle = all ? "#ffd34d" : "rgb(255 211 77 / 30%)";
  if (all) {
    c.shadowColor = "#ffd34d";
    c.shadowBlur = 14 + 6 * Math.sin(now / 300);
  }
  star(c, cx, top, W * 0.07);
  c.shadowBlur = 0;
}
