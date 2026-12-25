// Plays the page as a Quest would, in headless Chromium over CDP: the Quest
// Browser's user agent, thumbstick pushes as wheel events, then whether it
// installs (manifest, service worker) and reloads offline.
//
//   cd docs && python3 -m http.server 8766 &
//   CHROME=$(command -v chromium) node fulltilt/tools/quest.mjs http://127.0.0.1:8766/fulltilt/
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const CHROME = process.env.CHROME, URL0 = process.argv[2];
const ch = spawn(CHROME, ["--headless", "--no-sandbox", "--disable-gpu", "--remote-debugging-port=9333", "--window-size=1280,720", `--user-data-dir=${mkdtempSync(join(tmpdir(), "fulltilt-"))}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1500);
const tabs = await (await fetch("http://127.0.0.1:9333/json")).json();
const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
const cdp = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (e) => (await cdp("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
await cdp("Network.setUserAgentOverride", { userAgent: "Mozilla/5.0 (X11; Linux x86_64; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/40.0.0 SamsungBrowser/4.0 Chrome/132.0 VR Safari/537.36" });
await cdp("Page.enable");
await cdp("Page.navigate", { url: URL0 + "#level=1" });
await sleep(2500);
console.log("quest class:", await ev("document.documentElement.classList.contains('quest')"));
console.log("pad shown:", await ev("getComputedStyle(document.getElementById('pad')).display"));
const stats = () => ev("document.getElementById('stats').textContent + ' | ' + document.getElementById('word').textContent");
console.log("before:", await stats());
const wheel = async (dx, dy, n) => { for (let i = 0; i < n; i++) { await cdp("Input.dispatchMouseEvent", { type: "mouseWheel", x: 640, y: 360, deltaX: dx, deltaY: dy }); await sleep(30); } };
await wheel(0, 40, 8); // stick held down: one tilt
await sleep(700);
console.log("after held push down:", await stats());
await wheel(40, 0, 5); // a second push, right
await sleep(700);
console.log("after push right:", await stats());
const shot = await cdp("Page.captureScreenshot", { format: "png" });
writeFileSync(join(tmpdir(), "fulltilt-quest.png"), Buffer.from(shot.result.data, "base64"));
console.log("sw:", await ev("navigator.serviceWorker.ready.then(r => r.active?.scriptURL)"));
console.log("manifest errors:", JSON.stringify((await cdp("Page.getAppManifest")).result?.errors));
console.log("installability:", JSON.stringify((await cdp("Page.getInstallabilityErrors")).result));
await cdp("Network.enable");
await cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await cdp("Page.reload");
await sleep(2500);
console.log("offline reload, title:", await ev("document.title"), "| levels loaded:", await ev("document.getElementById('title').textContent"));
ws.close(); ch.kill();
