// Plays the VR version in headless Chromium with a stand-in headset
// (tools/fakexr.js: a session, two eyes, a right controller): enter from the
// front page, a thumbstick tilt, B undoes, a win, A for the next door, and
// holding the tray (squeeze, tip 12°: nothing; 30°: a tilt). Prints each step
// and saves what the eyes see to $TMPDIR/fulltilt-headset.png.
//
//   cd docs && python3 -m http.server 8766 &
//   CHROME=$(command -v chromium) node fulltilt/tools/headset.mjs http://127.0.0.1:8766/fulltilt/
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const ch = spawn(process.env.CHROME, ["--headless", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--remote-debugging-port=9336", "--window-size=1280,800", `--user-data-dir=${mkdtempSync(join(tmpdir(), "fulltilt-"))}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1500);
const tabs = await (await fetch("http://127.0.0.1:9336/json")).json();
const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } else if (d.method === "Runtime.exceptionThrown") console.log("EXC", JSON.stringify(d.params.exceptionDetails).slice(0, 800)); else if (d.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(d.params.type)) console.log("CONSOLE", d.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 400)); };
const cdp = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (e) => { const r = await cdp("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) console.log("EVAL", JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result?.result?.value; };
await cdp("Runtime.enable"); await cdp("Page.enable");
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: readFileSync(new URL("./fakexr.js", import.meta.url), "utf8") });
await cdp("Page.navigate", { url: process.argv[2] });
await sleep(3000);
const where = async (label) => console.log(label.padEnd(34), await ev("[document.getElementById('title').textContent, document.getElementById('stats').textContent, document.getElementById('word').textContent, 'won:' + !document.getElementById('won').hidden, 'buzz:' + __xr.buzz, 'frames:' + __xr.frames].join(' | ')"));
console.log("VR button shown:", await ev("!document.getElementById('vr').hidden && !document.getElementById('home-vr').hidden"));
await ev("document.getElementById('home-vr').click()");
await sleep(2500);
await where("entered (home → door 1)");
const stick = async (x, y, ms = 400) => { await ev(`__xr.axes = [0, 0, ${x}, ${y}]`); await sleep(ms); await ev("__xr.axes = [0, 0, 0, 0]"); await sleep(600); };
const press = async (b) => { await ev(`__xr.buttons[${b}].pressed = true`); await sleep(150); await ev(`__xr.buttons[${b}].pressed = false`); await sleep(700); };
await stick(0, -1, 800);
await where("stick held up (one tilt)");
await press(5);
await where("B: undo");
await stick(0, -1);
await stick(1, 0);
await sleep(1200);
await where("stick up, stick right: won?");
await press(4);
await sleep(500);
await where("A on the won card: next door");
// Hold the tray: squeeze, then roll the hand right, past FIRE.
const roll = (d) => { const h = (-d * Math.PI) / 360; return `[0, 0, ${Math.sin(h)}, ${Math.cos(h)}]`; };
await ev(`__xr.grip = [0, 0, 0, 1]; __xr.buttons[1].pressed = true`);
await sleep(200);
await ev(`__xr.grip = ${roll(12)}`);
await sleep(400);
await where("squeeze, tip 12° (no tilt)");
await ev(`__xr.grip = ${roll(30)}`);
await sleep(800);
await where("tip 30° right: tilt");
const c = await ev("(() => { const c = __xr.canvases.find((c) => c.width === 1280 && c.height === 800); if (!c) return 'no canvas'; c.style.cssText = 'position:fixed;inset:0;z-index:99;width:1280px;height:800px'; document.body.append(c); return 'ok'; })()");
await sleep(500);
const shot = await cdp("Page.captureScreenshot", { format: "png" });
writeFileSync(join(tmpdir(), "fulltilt-headset.png"), Buffer.from(shot.result.data, "base64"));
await ev(`__xr.grip = [0, 0, 0, 1]; __xr.buttons[1].pressed = false`);
await sleep(300);
await ev("__xr.end()");
const f0 = await ev("__xr.frames"); await sleep(500);
console.log("after end, frames still coming:", (await ev("__xr.frames")) !== f0, "| canvas:", c);
ws.close(); ch.kill();
