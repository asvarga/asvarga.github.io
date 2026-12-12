// Space Race: renders data.json. To update after a milestone, edit only
// data.json: add a milestone (or flip a "planned" one to "done"), bump
// "updated", and maybe the "headline". Nothing here needs to change.
//
// data.json shape:
//   updated     "YYYY-MM-DD"
//   headline    one line on where things stand
//   goal        the finish line, in words
//   stages      [{id, label}] in order, Earth to goal
//   racers      [{id, name, emoji, color, summary, sources}]
//   milestones  [{date, racer, stage, status: done|planned|slipped, title, detail, sources}]
//   sources     [{title, publisher, url, date}]: first one is the primary
//
// Everything on the page comes from public sources, and every claim should
// link to them: give each milestone at least one source (the agency's or
// company's own announcement first, then reporting), and each racer its
// official program pages. The page lists them per milestone and all together
// at the bottom.

const SVG = "http://www.w3.org/2000/svg";
const $ = (id) => document.getElementById(id);

function el(tag, attrs = {}, text) {
  const ns = ["svg", "g", "circle", "line", "path", "text", "title"].includes(tag);
  const node = ns ? document.createElementNS(SVG, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
}

const fmt = (iso) =>
  new Date(iso + "T00:00:00").toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

const data = await (await fetch("data.json", { cache: "no-cache" })).json();
const racers = new Map(data.racers.map((r) => [r.id, r]));
const stageIndex = new Map(data.stages.map((s, i) => [s.id, i]));
const milestones = data.milestones
  .map((m, i) => ({ ...m, i }))
  .sort((a, b) => a.date.localeCompare(b.date));
const shown = new Set(data.racers.map((r) => r.id));
let selected = Number(location.hash.match(/^#m(\d+)$/)?.[1] ?? NaN);

$("headline").textContent = data.headline;
$("updated").textContent = fmt(data.updated);
$("updated").dateTime = data.updated;
$("goal").textContent = data.goal;

// ---- The track: Earth on the left, the goal on the right, one lane per racer.

const W = 1000, LANE = 56, TOP = 34;
const H = TOP + LANE * data.racers.length + 10;
const X0 = 70, X1 = W - 70;
const stageX = (i) => X0 + ((X1 - X0) * (i + 1)) / (data.stages.length + 1);
const laneY = (r) => TOP + LANE * (data.racers.indexOf(r) + 0.5);

function drawTrack() {
  const svg = $("track");
  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

  // Earth and goal
  svg.append(el("circle", { cx: 18, cy: H / 2, r: 34, fill: "#2f6fd6", opacity: 0.85 }));
  svg.append(el("circle", { cx: W - 18, cy: H / 2, r: 26, fill: "#c9c9c2", opacity: 0.85 }));

  data.stages.forEach((s, i) => {
    const x = stageX(i);
    svg.append(el("line", { class: "stage-line", x1: x, x2: x, y1: TOP - 8, y2: H - 6 }));
    svg.append(el("text", { class: "stage-label", x, y: TOP - 14 }, s.label));
  });

  for (const r of data.racers) {
    const y = laneY(r);
    const mine = milestones.filter((m) => m.racer === r.id && stageIndex.has(m.stage));
    const reached = Math.max(-1, ...mine.filter((m) => m.status === "done").map((m) => stageIndex.get(m.stage)));
    const g = el("g", { opacity: shown.has(r.id) ? 1 : 0.15 });
    g.append(el("line", { class: "lane", x1: X0 - 20, x2: X1, y1: y, y2: y }));
    if (reached >= 0) {
      g.append(el("line", { class: "progress", x1: X0 - 20, x2: stageX(reached), y1: y, y2: y, stroke: r.color }));
    }
    // Several milestones at one stage fan out a little.
    const perStage = new Map();
    for (const m of mine) {
      const k = perStage.get(m.stage) ?? 0;
      perStage.set(m.stage, k + 1);
      const pin = el("g", { class: `pin ${m.status}${m.i === selected ? " selected" : ""}`, tabindex: 0 });
      pin.append(el("circle", { cx: stageX(stageIndex.get(m.stage)) + k * 12, cy: y, r: 7, fill: r.color, stroke: r.color }));
      pin.append(el("title", {}, `${fmt(m.date)}: ${m.title}`));
      pin.addEventListener("click", () => select(m.i));
      pin.addEventListener("keydown", (e) => e.key === "Enter" && select(m.i));
      g.append(pin);
    }
    g.append(el("text", { class: "racer-mark", x: reached >= 0 ? stageX(reached) : X0 - 20, y: y - 20 }, r.emoji));
    svg.append(g);
  }
}

function drawLegend() {
  $("legend").replaceChildren(
    ...data.racers.map((r) => {
      const li = el("li");
      li.append(el("span", { class: "swatch", style: `background:${r.color}` }), r.name);
      for (const src of r.sources ?? []) li.append(" ", sourceLink({ ...src, title: src.publisher || "Program" }));
      return li;
    })
  );
}

// ---- Sources

function sourceLink(src) {
  const a = el("a", { href: src.url, target: "_blank", rel: "noopener" }, src.title || src.url);
  a.append(el("span", { "aria-label": "(external)" }, " ↗"));
  return a;
}

function sourceList(sources = []) {
  if (!sources.length) return el("p", { class: "dim small" }, "Source to come.");
  const ul = el("ul", { class: "sources" });
  for (const src of sources) {
    const li = el("li");
    li.append(sourceLink(src));
    const by = [src.publisher, src.date && fmt(src.date)].filter(Boolean).join(", ");
    if (by) li.append(el("span", { class: "dim" }, ` · ${by}`));
    ul.append(li);
  }
  return ul;
}

// Every source on the page, deduplicated by URL, newest first.
function drawAllSources() {
  const all = new Map();
  for (const x of [...data.racers, ...milestones]) for (const src of x.sources ?? []) all.set(src.url, src);
  const list = [...all.values()].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  $("all-sources").replaceChildren(sourceList(list));
  $("source-count").textContent = `(${list.length})`;
}

// ---- Filters and timeline

function drawFilters() {
  $("filters").replaceChildren(
    ...data.racers.map((r) => {
      const b = el("button", { "aria-pressed": shown.has(r.id), style: `--racer:${r.color}` }, `${r.emoji} ${r.name}`);
      b.addEventListener("click", () => {
        shown.has(r.id) ? shown.delete(r.id) : shown.add(r.id);
        render();
      });
      return b;
    })
  );
}

function drawTimeline() {
  const today = new Date().toISOString().slice(0, 10);
  const items = [];
  let markedToday = false;
  for (const m of milestones) {
    if (!shown.has(m.racer)) continue;
    if (!markedToday && m.date > today) {
      items.push(el("li", { class: "today", style: "--racer:var(--accent)" }, "▸ Today"));
      markedToday = true;
    }
    const r = racers.get(m.racer);
    const li = el("li", { class: `${m.status}${m.i === selected ? " selected" : ""}`, style: `--racer:${r?.color}` });
    li.append(el("time", { datetime: m.date }, fmt(m.date)));
    const body = el("div");
    body.append(el("div", {}, `${r?.emoji ?? ""} ${m.title}`));
    if (m.status !== "done") body.append(el("div", { class: "status" }, m.status));
    const primary = m.sources?.[0];
    if (primary) {
      const a = sourceLink({ ...primary, title: primary.publisher || "Source" });
      a.classList.add("small");
      a.addEventListener("click", (e) => e.stopPropagation());
      body.append(a);
    }
    li.append(body);
    li.addEventListener("click", () => select(m.i));
    items.push(li);
  }
  $("timeline").replaceChildren(...items);
}

function drawDetail() {
  const m = milestones.find((m) => m.i === selected);
  if (!m) return;
  const r = racers.get(m.racer);
  const stage = data.stages[stageIndex.get(m.stage)];
  const box = $("detail");
  box.replaceChildren(el("h2", {}, m.title));
  box.append(el("p", { class: "dim small" }, [fmt(m.date), r?.name, stage?.label, m.status].filter(Boolean).join(" · ")));
  if (m.detail) box.append(el("p", {}, m.detail));
  box.append(sourceList(m.sources));
}

function select(i) {
  selected = i;
  history.replaceState(null, "", `#m${i}`);
  render();
}

function render() {
  drawTrack();
  drawFilters();
  drawTimeline();
  drawDetail();
}

drawLegend();
drawAllSources();
render();

// ---- Starfield

const canvas = $("stars");
const ctx = canvas.getContext("2d");
let stars = [];

function resize() {
  const dpr = devicePixelRatio || 1;
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  stars = Array.from({ length: Math.round((innerWidth * innerHeight) / 2500) }, () => ({
    x: Math.random() * innerWidth,
    y: Math.random() * innerHeight,
    r: Math.random() * 1.2 + 0.2,
    p: Math.random() * Math.PI * 2,
  }));
}

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
function twinkle(t) {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  for (const s of stars) {
    ctx.globalAlpha = still ? 0.7 : 0.45 + 0.45 * Math.sin(s.p + t / 900);
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!still) requestAnimationFrame(twinkle);
}

addEventListener("resize", () => (resize(), still && twinkle(0)));
resize();
requestAnimationFrame(twinkle);
