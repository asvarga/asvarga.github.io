// Full Tilt offline: the page and everything it loads, kept so the installed
// app (on a Quest, a phone, anywhere) plays without a connection. Network
// first, so a new version shows as soon as it's online; the cache is the
// fallback. Bump VERSION when the list below changes. The VR version (vr.js,
// vr-input.js, vendor/three) isn't listed, to spare everyone else its
// download: a headset fetches it when it finds VR, and that caches it.
const VERSION = "fulltilt-1";
const FILES = [
  "./",
  "index.html",
  "game.js",
  "levels.js",
  "menu.js",
  "quest.js",
  "rules.js",
  "search.js",
  "style.css",
  "theme.js",
  "variants.js",
  "art/arcade.css",
  "art/arcade.js",
  "art/gamepad.js",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("fulltilt-") && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit ?? Response.error())),
  );
});
