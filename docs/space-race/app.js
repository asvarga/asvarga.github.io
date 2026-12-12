// Space Race 2027. The words live in index.html; what changes often lives in
// data.json, so most updates are a data.json edit:
//
//   updated     "YYYY-MM-DD", shown at the top
//   categories  [{id, label, color}]: news topics, in filter order. Add one
//               (say "pop culture") and give items that cat.
//   news        [{date, when?, cat, camp: us|cn|mid, title, text, src}]
//               date is "YYYY-MM-DD", "YYYY-MM" or "YYYY"; when overrides how
//               it's shown ("1–10 Apr 2026"). Newest first on the page.
//               link: optional, the URL (one of its claims' sources) that the
//               item's Read link opens; otherwise the first source.
//   years       the timeline: [{id, label, us, cn, ot}], each lane a list of
//               {s: done|slipped|target|none, t, key?, src}
//   claims      {id: {label, sources: [{title, publisher, url, date}], note}}
//
// Everything on the page comes from public sources. Any claim in index.html
// cites one with <a class="cite" data-cite="id"></a>, and news items and
// timeline entries with "src": [ids]. Each id must be in claims with at least
// one source (the agency's or company's own page first, then reporting); the
// page numbers them in order of first appearance, links each number straight
// to the first source, and lists them all on the Sources tab. A cite whose
// claim has no sources yet stays hidden.

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style") el.style.cssText = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function fmtDate(iso, long = false) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!m) return String(y);
  const mon = long ? new Date(y, m - 1).toLocaleString("en-GB", { month: "long" }) : MONTHS[m - 1];
  return d ? `${d} ${mon} ${y}` : `${mon} ${y}`;
}

const data = await (await fetch("data.json", { cache: "no-cache" })).json();
const claims = data.claims ?? {};
const has = (id) => claims[id]?.sources?.length > 0;

// ---------- Citations

const order = []; // claim ids in order of first appearance
const number = new Map();
function cite(id) {
  const a = h("a", { class: "cite", "data-cite": id });
  fill(a);
  return a;
}
function fill(a) {
  const id = a.dataset.cite;
  if (!has(id)) return;
  if (!number.has(id)) {
    order.push(id);
    number.set(id, order.length);
  }
  const n = number.get(id);
  const [first] = claims[id].sources;
  a.textContent = n;
  a.href = first.url;
  a.target = "_blank";
  a.rel = "noopener";
  const more = claims[id].sources.length > 1 ? ` (+${claims[id].sources.length - 1} more on the Sources tab)` : "";
  a.title = `${first.publisher ? first.publisher + ": " : ""}${first.title}${more}`;
  a.setAttribute("aria-label", `Source ${n}: ${a.title}`);
}

// ---------- Static bits drawn from attributes

for (const el of $$(".steps")) {
  for (let i = 0; i < 4; i++) el.append(h("span", { class: i < +el.dataset.steps ? "sg on" : "sg" }));
}
for (const el of $$(".waffle")) {
  for (let i = 0; i < +el.dataset.total; i++) el.append(h("span", { class: i < +el.dataset.on ? "on" : "" }));
}
for (const el of $$("[data-tankers]")) {
  for (let i = 0; i < +el.dataset.tankers; i++) el.append(h("span", { class: "rk us-dash" }));
}
$("#updated").textContent = $("#compiled").textContent = fmtDate(data.updated, true);
$("#updated").dateTime = data.updated;

// Number the page's own citations first, in reading order across the tabs.
$$(".cite").forEach(fill);

// ---------- News

const cats = new Map(data.categories.map((c) => [c.id, c]));
const news = [...data.news].sort((a, b) => b.date.localeCompare(a.date));
const CAMP = { us: "var(--us)", cn: "var(--cn)", mid: "var(--grey)" };

function newsItem(n) {
  const c = cats.get(n.cat);
  const src = (n.src ?? []).filter(has);
  // "link" picks which of the claims' articles the item's Read link opens.
  const all = src.flatMap((id) => claims[id].sources);
  const first = all.find((s) => s.url === n.link) ?? all[0];
  return h(
    "li",
    { class: "news", style: `--camp:${CAMP[n.camp] ?? "var(--grey)"}` },
    h("time", { datetime: n.date }, n.when ?? fmtDate(n.date)),
    h(
      "div",
      { class: "body" },
      h("h3", { class: "title" }, n.title, src.map(cite)),
      n.text ? h("p", { class: "p" }, n.text) : null,
      h(
        "div",
        { class: "meta" },
        c ? h("span", { class: "topic", style: `--tc:${c.color}` }, c.label) : null,
        first
          ? h("a", { class: "read", href: first.url, target: "_blank", rel: "noopener" }, `${first.publisher || "Source"} ↗`)
          : null
      )
    )
  );
}

let topic = "all";
function drawNews() {
  const counts = new Map();
  for (const n of news) counts.set(n.cat, (counts.get(n.cat) ?? 0) + 1);
  const chips = [{ id: "all", label: "All", color: "#6B7488" }, ...data.categories.filter((c) => counts.get(c.id))];
  $("#cats").replaceChildren(
    ...chips.map((c) =>
      h(
        "button",
        { "aria-pressed": String(c.id === topic), onclick: () => ((topic = c.id), drawNews()) },
        h("span", { class: "dot", style: `background:${c.color}` }),
        c.label,
        h("span", { class: "count" }, c.id === "all" ? news.length : counts.get(c.id))
      )
    )
  );
  const shown = news.filter((n) => topic === "all" || n.cat === topic);
  $("#news-list").replaceChildren(...(shown.length ? shown.map(newsItem) : [h("li", { class: "empty" }, "Nothing here yet.")]));
}
drawNews();
$("#latest").replaceChildren(...news.slice(0, 4).map(newsItem));

// ---------- Timeline

const TAG = { done: "DONE", slipped: "SLIPPED", target: "TARGET", none: "NONE" };
const DOT = { us: "var(--us)", cn: "var(--cn)", ot: "var(--grey)" };
let year = data.years.find((y) => y.id === String(new Date().getFullYear() + 1))?.id ?? data.years[0].id;

function drawYears() {
  $("#years").replaceChildren(
    ...data.years.map((y) =>
      h(
        "button",
        { "aria-pressed": String(y.id === year), onclick: () => ((year = y.id), drawYears()) },
        h("span", { class: "y" }, y.label),
        h(
          "span",
          { class: "dots", "aria-hidden": "true" },
          ["us", "cn", "ot"].flatMap((k) => y[k].filter((e) => e.s !== "none").map(() => h("span", { style: `background:${DOT[k]}` })))
        )
      )
    )
  );
  const sel = data.years.find((y) => y.id === year);
  $$(".sel-label").forEach((el) => (el.textContent = sel.label));
  for (const k of ["us", "cn", "ot"]) {
    const list = sel[k].length ? sel[k] : [{ s: "none", t: "No dated milestones" }];
    $(`#lane-${k}`).replaceChildren(
      ...list.map((e) =>
        h(
          "div",
          { class: "ev" },
          h("span", { class: `tg ${e.s}` }, TAG[e.s]),
          h("span", { class: e.key ? "key-ev" : null }, e.t, (e.src ?? []).map(cite))
        )
      )
    );
  }
}
// Number the timeline's citations in year order, not in whichever year opens first.
for (const y of data.years) for (const k of ["us", "cn", "ot"]) for (const e of y[k]) (e.src ?? []).forEach((id) => fill(h("a", { "data-cite": id })));
drawYears();

// ---------- Map: highlight a camp

$("#camps").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const camp = b.dataset.camp;
  $$("#camps button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  $$(".map [data-camp]").forEach((g) => {
    const c = g.dataset.camp;
    g.classList.toggle("dim", camp !== "all" && c !== camp && c !== "B");
  });
});

// ---------- Sources

$("#biblio").replaceChildren(
  ...order.map((id, i) => {
    const c = claims[id];
    return h(
      "li",
      { id: `src-${i + 1}` },
      h("span", { class: "n" }, i + 1),
      h("span", { class: "claim" }, c.label ?? id),
      h(
        "ul",
        {},
        c.sources.map((s) =>
          h(
            "li",
            {},
            h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.title || s.url, " ↗"),
            h("span", { class: "by" }, " · " + [s.publisher, s.date && fmtDate(s.date)].filter(Boolean).join(", "))
          )
        )
      ),
      c.note ? h("span", { class: "note" }, c.note) : null
    );
  })
);

// ---------- Count up the headline numbers, once

let counted = false;
function countUp() {
  if (counted || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  counted = true;
  const els = $$(".num[data-count]");
  const t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / 1200);
    const e = 1 - Math.pow(1 - p, 3);
    for (const el of els) el.textContent = Math.round(+el.dataset.count * e) + (el.dataset.suffix ?? "");
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------- Tabs

const tabs = $$('[role="tab"]');
// Tabs are addressed by #name; their panels are #panel-name, so the browser
// never jumps to a panel on its own.
const nameOf = (t) => t.getAttribute("href").slice(1);
const panels = new Map(tabs.map((t) => [nameOf(t), $(`#${t.getAttribute("aria-controls")}`)]));

function show(id, { focus = false, scroll = false } = {}) {
  if (!panels.has(id)) id = "overview";
  for (const t of tabs) {
    const on = nameOf(t) === id;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    if (on) {
      t.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (focus) t.focus();
    }
  }
  for (const [pid, p] of panels) {
    const on = pid === id;
    if (on && p.hidden) {
      p.hidden = false;
      p.classList.remove("enter");
      void p.offsetWidth;
      p.classList.add("enter");
    } else if (!on) p.hidden = true;
  }
  if (id === "overview") countUp();
  if (scroll && $(".tabs").getBoundingClientRect().top < 0) $(".tabs").scrollIntoView();
}

// Keep the address in step with the tab, where the frame allows it.
function setHash(id, push) {
  try {
    history[push ? "pushState" : "replaceState"](null, "", `#${id}`);
  } catch {}
}

// #<tab> opens a tab; #src-N opens Sources at entry N.
function route() {
  const hash = decodeURIComponent(location.hash.slice(1));
  if (/^src-\d+$/.test(hash)) {
    show("sources");
    $(`#${hash}`)?.scrollIntoView();
  } else show(hash);
}

document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const id = a.getAttribute("href").slice(1);
  if (!panels.has(id)) return;
  e.preventDefault();
  if (location.hash !== `#${id}`) setHash(id, true);
  show(id, { scroll: true });
});

$(".tabs").addEventListener("keydown", (e) => {
  const i = tabs.indexOf(document.activeElement);
  if (i < 0) return;
  const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
  if (j == null) return;
  e.preventDefault();
  const t = tabs[(j + tabs.length) % tabs.length];
  setHash(nameOf(t), false);
  show(nameOf(t), { focus: true });
});

addEventListener("popstate", route);
addEventListener("hashchange", route);
route();
