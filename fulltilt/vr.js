// Full Tilt in VR: the same game (game.js plays it; this only draws it and
// listens to the controllers), as a gingerbread tray on a table in a snowy
// wood at night. The presents are boxes wrapped in theme.js's paper, bows on
// the ones that stick on touching; bonds are candy canes across the seams;
// the wish list, the moves and what the controllers do hang on a board behind
// the table. Squeeze a grip and the tray is in your hand: tip it and
// everything slides. vr-input.js says what each button does.
//
// enter(game) starts a WebXR session (a Quest's browser, or any with a
// headset); preview(game) draws the same scene in the page, from where you'd
// stand, for trying it without one (`?3d`).
import * as THREE from "./vendor/three.module.min.js";
import { $ } from "./art/arcade.js";
import { DIRS, GLUE } from "./rules.js";
import { INK, JINGLE, PRESENTS, drawBoard, drawBond, drawPresent } from "./theme.js";
import { HandTilt, Presses, Stick, actionFor } from "./vr-input.js";

const TABLE_Y = 0.86; // the table top, metres above the floor
const TRAY = new THREE.Vector3(0, TABLE_Y + 0.035, -0.52); // the tray's middle
const MAX_SIZE = 0.56; // the board's longer side, in metres
const MAX_TIP = (18 * Math.PI) / 180; // how far a hand tips the tray, shown

let world = null; // built once, on first use

// A canvas, drawn by `paint(ctx)`, as a texture.
function canvasTexture(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"), c);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Every label's look: the top drawn by theme.js, sides of the same paper (with
// the ribbon running down them on the bowed ones), and a 3D bow on those.
// Plain presents are bare paper, as on the page.
function presentLooks() {
  const looks = {};
  for (const label of "abcABC") {
    const p = PRESENTS[label.toLowerCase()];
    // drawPresent leaves a margin round the box: draw it bigger, so the box fills the top.
    const n = 256;
    const cell = n / 0.86;
    const top = canvasTexture(n, n, (c) => {
      c.fillStyle = p.fold;
      c.fillRect(0, 0, n, n);
      drawPresent(c, cell, -cell * 0.07, -cell * 0.07, label);
    });
    const bowed = label === label.toUpperCase();
    const side = canvasTexture(128, 96, (c) => {
      c.fillStyle = p.paper;
      c.fillRect(0, 0, 128, 96);
      c.fillStyle = p.ribbon;
      if (bowed) c.fillRect(64 - 11, 0, 22, 96);
      const g = c.createLinearGradient(0, 60, 0, 96);
      g.addColorStop(0, "rgb(0 0 0 / 0%)");
      g.addColorStop(1, "rgb(0 0 0 / 28%)");
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 96);
    });
    const sideM = new THREE.MeshLambertMaterial({ map: side });
    const topM = new THREE.MeshLambertMaterial({ map: top });
    looks[label] = {
      box: [sideM, sideM, topM, sideM, sideM, sideM],
      ribbon: new THREE.MeshLambertMaterial({ color: p.ribbon }),
      knot: new THREE.MeshLambertMaterial({ color: p.knot }),
      bowed,
    };
  }
  return looks;
}

// A lump of coal: a knobbly dark stone (the same knobs wherever two faces
// share a corner, so it has no cracks), with two pale eyes.
function coalGeometry(r) {
  const g = new THREE.IcosahedronGeometry(r, 1);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = 0.82 + 0.3 * Math.abs(Math.sin(v.x * 91.7 + v.y * 47.3 + v.z * 13.1) * Math.cos(v.x * 17.9 - v.z * 61.3));
    v.multiplyScalar(k);
    v.y *= 0.8;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// The wood, the snow, the sky and the table: everything that stays put.
function buildWorld() {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local-floor");
  renderer.xr.setFoveation?.(1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0a1630");
  scene.fog = new THREE.Fog("#1a2d52", 7, 26);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 80);
  camera.position.set(0, 1.55, 0.3);
  camera.lookAt(0, TABLE_Y + 0.22, TRAY.z - 0.25);

  scene.add(new THREE.HemisphereLight("#9fb6e6", "#2a3550", 1.1));
  const sun = new THREE.DirectionalLight("#fff0d2", 1.9); // the moon, really
  sun.position.set(0.9, TABLE_Y + 2.2, TRAY.z + 0.9);
  sun.target.position.copy(TRAY);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -0.6, right: 0.6, top: 0.6, bottom: -0.6, near: 0.5, far: 5 });
  sun.shadow.bias = -0.0008;
  scene.add(sun, sun.target);
  // A warm glow on the table from the lanterns.
  const lantern = new THREE.PointLight("#ffb35c", 2.5, 3, 1.5);
  lantern.position.set(-0.55, TABLE_Y + 0.35, TRAY.z - 0.2);
  scene.add(lantern);

  // Snow underfoot.
  const ground = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshLambertMaterial({ color: "#aebdd6" }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // A ring of firs, each with a star and lights: every part one instanced
  // mesh for all the trees, to keep the headset's draw calls few.
  const fir = new THREE.MeshLambertMaterial({ color: "#1f6a3c", flatShading: true });
  const firDark = new THREE.MeshLambertMaterial({ color: "#174f2e", flatShading: true });
  const TREES = 16;
  const parts = [];
  const part = (geo, mat) => {
    const m = { mesh: new THREE.InstancedMesh(geo, mat, TREES * 9), n: 0 };
    parts.push(m);
    return m;
  };
  const trunks = part(new THREE.CylinderGeometry(0.08, 0.1, 0.5, 6), new THREE.MeshLambertMaterial({ color: "#5b3a22" }));
  const tiers = [0, 1, 2].map((k) => part(new THREE.ConeGeometry(0.75 - k * 0.18, 0.9, 7), k % 2 ? firDark : fir));
  const stars = part(new THREE.OctahedronGeometry(0.11), new THREE.MeshBasicMaterial({ color: "#ffd34d" }));
  const bulbs = ["#e23a4c", "#ffd34d", "#3a83d6", "#ffffff"].map((c) => part(new THREE.SphereGeometry(0.035, 6, 4), new THREE.MeshBasicMaterial({ color: c })));
  const m4 = new THREE.Matrix4();
  const place = (p, tree, x, y, z) => p.mesh.setMatrixAt(p.n++, m4.makeTranslation(x, y, z).premultiply(tree));
  for (let i = 0; i < TREES; i++) {
    const a = (i / TREES) * Math.PI * 2 + Math.sin(i * 7.3) * 0.18;
    const r = 4.6 + ((i * 37) % 11) * 0.6;
    const s = 0.8 + ((i * 13) % 7) * 0.12;
    const tree = new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * r, 0, -Math.cos(a) * r), new THREE.Quaternion(), new THREE.Vector3(s, s, s));
    place(trunks, tree, 0, 0.25, 0);
    tiers.forEach((t, k) => place(t, tree, 0, 0.7 + k * 0.55, 0));
    place(stars, tree, 0, 2.25, 0);
    for (let k = 0; k < 9; k++) {
      const h = 0.45 + (k / 9) * 1.5;
      const rr = 0.72 - (h / 2.1) * 0.6;
      const ba = k * 2.4 + i;
      place(bulbs[(i + k) % bulbs.length], tree, Math.cos(ba) * rr, h, Math.sin(ba) * rr);
    }
  }
  for (const p of parts) {
    p.mesh.count = p.n;
    p.mesh.instanceMatrix.needsUpdate = true;
    scene.add(p.mesh);
  }

  // The table: a wooden top on four legs, and two lanterns.
  const wood = new THREE.MeshLambertMaterial({ color: "#6b4226" });
  const table = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.8), wood);
  top.position.set(0, TABLE_Y - 0.02, TRAY.z);
  top.receiveShadow = true;
  table.add(top);
  for (const [x, z] of [[-0.5, -0.34], [0.5, -0.34], [-0.5, 0.34], [0.5, 0.34]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, TABLE_Y - 0.04, 0.05), wood);
    leg.position.set(x, (TABLE_Y - 0.04) / 2, TRAY.z + z);
    table.add(leg);
  }
  for (const x of [-0.5, 0.5]) {
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 8), new THREE.MeshBasicMaterial({ color: "#ffcf7a" }));
    glass.position.set(x, TABLE_Y + 0.05, TRAY.z - 0.3);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.05, 8), new THREE.MeshLambertMaterial({ color: "#2a2a30" }));
    cap.position.set(x, TABLE_Y + 0.125, TRAY.z - 0.3);
    table.add(glass, cap);
  }
  scene.add(table);

  // Stars, and snow that blows the way the tray tilts.
  const flake = canvasTexture(32, 32, (c) => {
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgb(255 255 255 / 100%)");
    g.addColorStop(1, "rgb(255 255 255 / 0%)");
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 32);
  });
  const starPos = [];
  for (let i = 0; i < 700; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = 0.08 + Math.random() * 1.4;
    starPos.push(Math.cos(a) * Math.cos(e) * 60, Math.sin(e) * 60, Math.sin(a) * Math.cos(e) * 60);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: "#fff8dc", size: 2, sizeAttenuation: false, fog: false })));
  const SNOW = 1400;
  const snowPos = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW; i++) snowPos.set([(Math.random() - 0.5) * 9, Math.random() * 5, (Math.random() - 0.5) * 9 - 0.5], i * 3);
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({ map: flake, size: 0.022, transparent: true, depthWrite: false, opacity: 0.9 }),
  );
  scene.add(snow);

  // Confetti for a win.
  const BITS = 260;
  const bitGeo = new THREE.BufferGeometry();
  bitGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BITS * 3), 3));
  const bitColors = new Float32Array(BITS * 3);
  const palette = ["#e23a4c", "#2f9e5b", "#ffd34d", "#3a83d6", "#ffffff"].map((c) => new THREE.Color(c));
  for (let i = 0; i < BITS; i++) palette[i % palette.length].toArray(bitColors, i * 3);
  bitGeo.setAttribute("color", new THREE.BufferAttribute(bitColors, 3));
  const confetti = new THREE.Points(bitGeo, new THREE.PointsMaterial({ size: 0.022, vertexColors: true, transparent: true }));
  confetti.visible = false;
  confetti.frustumCulled = false;
  scene.add(confetti);

  // The tray, which holds the board and its presents and tips as a whole.
  const tray = new THREE.Group();
  tray.position.copy(TRAY);
  scene.add(tray);

  // The board behind the table: wish list, moves, controls.
  const panelCanvas = document.createElement("canvas");
  panelCanvas.width = 1024;
  panelCanvas.height = 600;
  const panelTex = new THREE.CanvasTexture(panelCanvas);
  panelTex.colorSpace = THREE.SRGBColorSpace;
  panelTex.anisotropy = 4;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.54), new THREE.MeshBasicMaterial({ map: panelTex }));
  panel.position.set(0, TABLE_Y + 0.5, TRAY.z - 0.58);
  panel.rotation.x = -0.12;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.59, 0.02), new THREE.MeshLambertMaterial({ color: "#8b5a2b" }));
  frame.position.copy(panel.position).add(new THREE.Vector3(0, 0, -0.012));
  frame.rotation.x = panel.rotation.x;
  for (const x of [-0.42, 0.42]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, TABLE_Y + 0.3, 0.03), wood);
    post.position.set(x, (TABLE_Y + 0.3) / 2, TRAY.z - 0.62);
    scene.add(post);
  }
  scene.add(frame, panel);

  // Hands: a little controller where each one is.
  const handMat = new THREE.MeshLambertMaterial({ color: "#2b2f3a" });
  const ringMats = { left: new THREE.MeshBasicMaterial({ color: "#2f9e5b" }), right: new THREE.MeshBasicMaterial({ color: "#e23a4c" }) };
  const hands = {};
  for (const side of ["left", "right"]) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.11, 10), handMat);
    body.rotation.x = Math.PI / 2 - 0.5;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 6, 16), ringMats[side]);
    ring.position.set(0, 0.02, -0.04);
    ring.rotation.x = 0.6;
    g.add(body, ring);
    g.visible = false;
    scene.add(g);
    hands[side] = g;
  }

  // The hint: a golden arrow off the board's edge.
  const arrowMat = new THREE.MeshBasicMaterial({ color: "#f6c85f", transparent: true });
  const arrow = new THREE.Group();
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.8, 12), arrowMat);
  head.rotation.z = -Math.PI / 2;
  head.position.x = 0.4;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.7, 10), arrowMat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = -0.3;
  arrow.add(head, shaft);
  arrow.visible = false;
  tray.add(arrow);

  return {
    renderer,
    scene,
    camera,
    sun,
    tray,
    snow,
    confetti,
    panel: { canvas: panelCanvas, tex: panelTex, said: "" },
    hands,
    arrow,
    arrowMat,
    looks: presentLooks(),
    board: null, // this level's board (buildBoard)
    lastLevel: null,
  };
}

// The board for a level: a gingerbread slab, snow where presents go (the
// page's own drawing as its top), walls raised where they can't, and pools
// of presents, coal, bonds and goal glows to place each frame.
function buildBoard(level) {
  const { w, h, open } = level;
  const S = Math.min(0.09, MAX_SIZE / Math.max(w, h));
  const group = new THREE.Group();
  const px = 64;
  const tex = canvasTexture(w * px, h * px, (c) => {
    drawBoard(c, px, w, h, open);
    // A goal at a place: its cells, outlined in the colours they want.
    if (level.at) {
      const [x0, y0] = level.at;
      c.lineWidth = px * 0.06;
      c.setLineDash([px * 0.12, px * 0.1]);
      for (const { dx, dy, want } of level.goal.cells) {
        c.strokeStyle = INK[want] ?? INK["*"];
        c.strokeRect((x0 + dx) * px + px * 0.1, (y0 + dy) * px + px * 0.1, px * 0.8, px * 0.8);
      }
    }
  });
  const topM = new THREE.MeshLambertMaterial({ map: tex });
  const ginger = new THREE.MeshLambertMaterial({ color: "#a8653a" });
  const base = new THREE.Mesh(new THREE.BoxGeometry(w * S + 0.02, 0.03, h * S + 0.02), ginger);
  base.position.y = -0.015;
  base.receiveShadow = true;
  base.castShadow = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w * S, h * S), topM);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.0005;
  floor.receiveShadow = true;
  group.add(base, floor);

  // The walls, raised blocks whose tops are cut from the board's drawing:
  // one mesh for them all (tops in the drawing, sides plain gingerbread).
  const wallH = S * 0.45;
  const cellX = (x) => (x + 0.5 - w / 2) * S;
  const cellZ = (y) => (y + 0.5 - h / 2) * S;
  const [P, N, UV, I] = [[], [], [], []];
  const sides = [];
  const tops = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (open[y * w + x]) continue;
      const g = new THREE.BoxGeometry(S, wallH, S).translate(cellX(x), wallH / 2, cellZ(y));
      const pos = g.attributes.position;
      const uv = g.attributes.uv;
      // The top face (BoxGeometry's third, vertices 8 to 11): its cell of the drawing.
      for (let i = 8; i < 12; i++) uv.setXY(i, (pos.getX(i) / S + w / 2) / w, 1 - (pos.getZ(i) / S + h / 2) / h);
      const base = P.length / 3;
      P.push(...pos.array);
      N.push(...g.attributes.normal.array);
      UV.push(...uv.array);
      for (const grp of g.groups) {
        const from = I.length;
        for (let k = grp.start; k < grp.start + grp.count; k++) I.push(base + g.index.getX(k));
        (grp.materialIndex === 2 ? tops : sides).push([from, grp.count]);
      }
    }
  if (I.length) {
    // Sides first, then tops, so each material is one draw.
    const order = [...sides, ...tops];
    const index = order.flatMap(([from, count]) => I.slice(from, from + count));
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
    g.setIndex(index);
    const sideCount = sides.reduce((n, [, c]) => n + c, 0);
    g.addGroup(0, sideCount, 0);
    g.addGroup(sideCount, index.length - sideCount, 1);
    const walls = new THREE.Mesh(g, [ginger, topM]);
    walls.castShadow = true;
    walls.receiveShadow = true;
    group.add(walls);
  }

  // What gets placed each frame.
  const boxGeo = new THREE.BoxGeometry(S * 0.88, S * 0.7, S * 0.88);
  const loopGeo = new THREE.TorusGeometry(S * 0.13, S * 0.04, 6, 14);
  const knotGeo = new THREE.SphereGeometry(S * 0.07, 8, 6);
  const coalGeo = coalGeometry(S * 0.36);
  const coalMat = new THREE.MeshLambertMaterial({ color: "#26262e", flatShading: true });
  const eyeGeo = new THREE.SphereGeometry(S * 0.045, 6, 4);
  const eyeMat = new THREE.MeshBasicMaterial({ color: "#e8e8f2" });
  // Candy cane: red stripes slanting across white, the whole bar.
  const bondTex = canvasTexture(128, 48, (c) => {
    c.fillStyle = "#fffaf2";
    c.fillRect(0, 0, 128, 48);
    c.fillStyle = "#d7263d";
    for (let k = -48; k < 128 + 48; k += 26) {
      c.beginPath();
      c.moveTo(k, 0);
      c.lineTo(k + 12, 0);
      c.lineTo(k + 12 + 36, 48);
      c.lineTo(k + 36, 48);
      c.fill();
    }
  });
  const bondMat = new THREE.MeshLambertMaterial({ map: bondTex, emissive: "#fff6cf", emissiveIntensity: 0 });
  const bondGeo = new THREE.BoxGeometry(S * 0.5, S * 0.05, S * 0.2);
  const glowTex = canvasTexture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 8, 32, 32, 32);
    g.addColorStop(0, "rgb(255 226 122 / 90%)");
    g.addColorStop(1, "rgb(255 226 122 / 0%)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const glowGeo = new THREE.PlaneGeometry(S * 1.5, S * 1.5);

  const pool = (make) => {
    const items = [];
    let used = 0;
    return {
      begin: () => (used = 0),
      next() {
        if (used === items.length) {
          const it = make();
          group.add(it);
          items.push(it);
        }
        const it = items[used++];
        it.visible = true;
        return it;
      },
      end: () => items.slice(used).forEach((it) => (it.visible = false)),
    };
  };
  const presents = pool(() => {
    const g = new THREE.Group();
    const box = new THREE.Mesh(boxGeo);
    box.castShadow = true;
    box.receiveShadow = true;
    const bow = new THREE.Group();
    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(loopGeo);
      loop.position.set(side * S * 0.11, 0, 0);
      loop.rotation.set(Math.PI / 2 - 0.5, side * 0.5, 0);
      loop.castShadow = true;
      bow.add(loop);
    }
    const knot = new THREE.Mesh(knotGeo);
    bow.add(knot);
    // On the top, where theme.js crosses the ribbon (a little north of the middle).
    bow.position.set(0, S * 0.75, -S * 0.044);
    g.add(box, bow);
    g.userData = { box, bow, loops: bow.children.slice(0, 2), knot };
    return g;
  });
  const coals = pool(() => {
    const g = new THREE.Group();
    const lump = new THREE.Mesh(coalGeo, coalMat);
    lump.position.y = S * 0.3;
    lump.castShadow = true;
    g.add(lump);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * S * 0.11, S * 0.36, S * 0.3);
      g.add(eye);
    }
    return g;
  });
  const bonds = pool(() => new THREE.Mesh(bondGeo, bondMat));
  const glows = pool(() => {
    const m = new THREE.Mesh(glowGeo, glowMat);
    m.rotation.x = -Math.PI / 2;
    return m;
  });
  return { group, S, w, h, cellX, cellZ, presents, coals, bonds, glows, bondMat };
}

// The board behind the table, drawn when what it says changes.
function drawPanel(W, game) {
  const won = game.won;
  const text = (id) => $(id)?.textContent ?? "";
  const level = game.level;
  const says = JSON.stringify([
    won,
    text("title"),
    text("rules"),
    text("stats"),
    text("word"),
    text("message"),
    won && [text("cheer"), $("stars").dataset.lit, text("score"), text("best"), $("next").hidden],
    level?.goal.rows,
    level?.at,
    game.hinted,
    game.glues,
  ]);
  if (says === W.panel.said) return;
  W.panel.said = says;
  const c = W.panel.canvas.getContext("2d");
  const [CW, CH] = [W.panel.canvas.width, W.panel.canvas.height];
  const bg = c.createLinearGradient(0, 0, 0, CH);
  bg.addColorStop(0, "#14402e");
  bg.addColorStop(1, "#0d2c20");
  c.fillStyle = bg;
  c.fillRect(0, 0, CW, CH);
  // Candy-cane trim along the top.
  c.fillStyle = "#fffaf2";
  c.fillRect(0, 0, CW, 14);
  c.fillStyle = "#d7263d";
  for (let x = -40; x < CW + 40; x += 36) {
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + 16, 0);
    c.lineTo(x + 30, 14);
    c.lineTo(x + 14, 14);
    c.fill();
  }
  const font = (px, weight = 600) => `${weight} ${px}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  const wrap = (s, x, y, maxW, lineH, maxLines = 3) => {
    const words = s.split(/\s+/).filter(Boolean);
    let line = "";
    let n = 0;
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (c.measureText(next).width > maxW && line) {
        c.fillText(line, x, y + n * lineH);
        line = word;
        if (++n >= maxLines) return n;
      } else line = next;
    }
    if (line) c.fillText(line, x, y + n++ * lineH);
    return n;
  };
  // A controller's button, as a round cap, then what it does; returns the x after.
  const cap = (letter, x, y, r) => {
    c.fillStyle = "#fffaf0";
    c.beginPath();
    c.arc(x + r, y + r, r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#14402e";
    c.font = font(r * 1.2, 800);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(letter, x + r, y + r * 1.06);
    c.textAlign = "left";
    c.textBaseline = "top";
    return x + 2 * r;
  };
  const legend = (items, x, y, size, colour) => {
    for (const [letter, what] of items) {
      x = cap(letter, x, y - size * 0.1, size * 0.62) + size * 0.3;
      c.fillStyle = colour;
      c.font = font(size, 600);
      c.fillText(what, x, y);
      x += c.measureText(what).width + size * 1.1;
    }
    return x;
  };
  c.textBaseline = "top";
  c.textAlign = "left";

  if (won) {
    c.textAlign = "center";
    c.fillStyle = "#ffd34d";
    c.font = font(76, 800);
    c.fillText(text("cheer"), CW / 2, 70);
    // The lights won: three bulbs on a wire, lit or dark.
    const lit = Number($("stars").dataset.lit) || 0;
    c.strokeStyle = "#1f7a43";
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(CW / 2 - 170, 178);
    c.quadraticCurveTo(CW / 2, 205, CW / 2 + 170, 178);
    c.stroke();
    ["#e23a4c", "#f4b531", "#2fbf5b"].forEach((colour, k) => {
      const x = CW / 2 + (k - 1) * 110;
      c.fillStyle = "#2a5a3a";
      c.fillRect(x - 12, 180, 24, 16);
      c.save();
      if (k < lit) {
        c.shadowColor = colour;
        c.shadowBlur = 40;
      }
      c.fillStyle = k < lit ? colour : "#4a5568";
      c.beginPath();
      c.ellipse(x, 230, 26, 38, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    });
    c.fillStyle = "#fffaf0";
    c.font = font(32, 500);
    const used = wrap(text("score"), CW / 2, 300, CW - 120, 40, 2);
    c.fillStyle = "#ffd34d";
    c.font = font(28, 600);
    wrap(text("best"), CW / 2, 300 + used * 40 + 10, CW - 120, 36, 2);
    const items = $("next").hidden ? [["A", "play again"]] : [["A", "next door"], ["B", "again"]];
    c.font = font(38, 700);
    const width = items.reduce((n, [, what]) => n + 38 * 2.6 + c.measureText(what).width, 0);
    legend(items, (CW - width) / 2, CH - 110, 38, "#fffaf0");
    W.panel.tex.needsUpdate = true;
    return;
  }

  c.fillStyle = "#fffaf0";
  c.font = font(50, 800);
  wrap(text("title"), 40, 34, 600, 58, 1);
  c.fillStyle = "#d6dfe6";
  c.font = font(26, 500);
  wrap(text("rules"), 40, 100, 600, 32, 2);
  c.fillStyle = "#ffd34d";
  c.font = font(36, 700);
  c.fillText(text("stats"), 40, 170);
  c.fillStyle = "#fffaf0";
  c.font = font(28, 500);
  wrap(text("word"), 40, 222, 600, 34, 2);
  // The page's messages name keys: here they're the controller's buttons.
  const BUTTON = { Z: "B", R: "Y", G: "A", H: "X" };
  c.fillStyle = "#ffe7a0";
  c.font = font(28, 600);
  wrap(text("message").replace(/\(([ZRGH])\)/g, (_, k) => `(${BUTTON[k]})`), 40, 300, 600, 36, 4);

  // The wish list: the goal, drawn as the page draws it.
  if (level) {
    c.fillStyle = "#fbf3e4";
    c.beginPath();
    c.roundRect(680, 34, 304, 360, 22);
    c.fill();
    c.fillStyle = "#7a0f1e";
    c.font = font(30, 800);
    c.textAlign = "center";
    c.fillText("🎄 Wish list", 832, 50);
    const rows = level.goal.rows;
    const g = Math.min(64, Math.floor(240 / Math.max(rows.length, rows[0].length)));
    const ox = 832 - (rows[0].length * g) / 2;
    const oy = 100 + (250 - rows.length * g) / 2;
    const cells = new Map();
    rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== "." && cells.set(`${x},${y}`, ch)));
    for (const [k, ch] of cells) {
      const [x, y] = k.split(",").map(Number);
      drawPresent(c, g, ox + x * g, oy + y * g, ch);
    }
    for (const k of cells.keys()) {
      const [x, y] = k.split(",").map(Number);
      for (const [dx, dy] of [[1, 0], [0, 1]]) if (cells.has(`${x + dx},${y + dy}`)) drawBond(c, g, ox + x * g, oy + y * g, dx, dy);
    }
    c.fillStyle = "#5b4a3a";
    c.font = font(24, 600);
    c.fillText(level.at ? "at the marked cells" : "anywhere", 832, 356);
    c.textAlign = "left";
  }

  // What the controllers do.
  c.fillStyle = "rgb(0 0 0 / 25%)";
  c.fillRect(0, CH - 150, CW, 150);
  c.fillStyle = "#fffaf0";
  c.font = font(27, 600);
  c.fillText("Tilt: push a thumbstick, or squeeze a grip and tip the tray", 40, CH - 132);
  legend([...(game.glues ? [["A", "glue"]] : []), ["B", "undo"], ["X", "hint"], ["Y", "restart"]], 40, CH - 90, 27, "#d6dfe6");
  c.font = font(22, 500);
  c.fillText("Leave VR with the Meta button.", 40, CH - 48);
  W.panel.tex.needsUpdate = true;
}

// Each frame: the presents where game.js says they are, mid-slide or not.
function placeTiles(W, game, f, now) {
  const B = W.board;
  const { w, S, cellX, cellZ } = B;
  const [dx, dy] = f.dir ? DIRS[f.dir] : [0, 0];
  const pos = (c) => {
    const x = c % w;
    const y = (c - x) / w;
    const m = f.moved?.has(c) ? f.u : 0;
    return [cellX(x + dx * m), cellZ(y + dy * m)];
  };
  const goal = game.built();
  const goalCells = goal ? new Set(goal.cells) : null;
  const rock = f.moved ? Math.sin(f.u * Math.PI) * 0.12 : 0;
  B.presents.begin();
  B.coals.begin();
  B.bonds.begin();
  B.glows.begin();
  for (const p of f.shown.polys) {
    const sliding = f.moved && p.cells.length === 1 && f.moved.has(p.cells[0]);
    const set = new Set(p.cells);
    p.cells.forEach((c, k) => {
      const label = p.labels[k];
      const [x, z] = pos(c);
      let it;
      if (label === "s") it = B.coals.next();
      else {
        it = B.presents.next();
        const look = W.looks[label];
        const u = it.userData;
        u.box.material = look.box;
        u.box.position.y = S * 0.35;
        u.bow.visible = look.bowed;
        u.loops.forEach((l) => (l.material = look.ribbon));
        u.knot.material = look.knot;
      }
      it.position.set(x, 0, z);
      // Sliding presents rock as they go.
      it.rotation.set(sliding ? rock * dy : 0, 0, sliding ? -rock * dx : 0);
      if (goalCells?.has(c)) {
        const g = B.glows.next();
        g.position.set(x, 0.002, z);
        g.material.opacity = 0.7 + 0.3 * Math.sin(now / 200);
      }
      // A candy cane across each seam, on top.
      for (const [d, ex, ez] of [[1, 1, 0], [w, 0, 1]]) {
        if (!set.has(c + d)) continue;
        const b = B.bonds.next();
        b.position.set(x + (ex * S) / 2, S * 0.73, z + (ez * S) / 2);
        b.rotation.set(0, ez ? Math.PI / 2 : 0, 0);
      }
    });
  }
  B.presents.end();
  B.coals.end();
  B.bonds.end();
  B.glows.end();
  B.bondMat.emissiveIntensity = f.glueFlash * 1.2;

  // The hint's arrow.
  const hinted = game.hinted;
  W.arrow.visible = Boolean(hinted && hinted !== GLUE && !game.animating);
  if (W.arrow.visible) {
    const [hx, hy] = DIRS[hinted];
    W.arrow.scale.setScalar(S * 0.9);
    W.arrow.position.set(hx * (B.w / 2 + 0.9) * S, S * 0.5, hy * (B.h / 2 + 0.9) * S);
    W.arrow.rotation.set(0, -Math.atan2(hy, hx), 0);
    W.arrowMat.opacity = 0.55 + 0.45 * Math.sin(now / 180);
  }
}

// The snow drifts down, and blows the way the tray tilts; confetti falls.
let wind = 0;
let lastT = 0;
let burst = null;
function weather(W, f, now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  wind += ((f.dir ? DIRS[f.dir][0] * 1.4 : 0) - wind) * Math.min(1, dt * 2);
  const p = W.snow.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i) - dt * (0.25 + (i % 7) * 0.03);
    let x = p.getX(i) + dt * (wind + Math.sin(now / 1000 + i) * 0.08);
    if (y < 0) y += 5;
    if (x > 4.5) x -= 9;
    if (x < -4.5) x += 9;
    p.setXY(i, x, y);
  }
  p.needsUpdate = true;
  if (burst) {
    const t = (now - burst.t0) / 1000;
    const cp = W.confetti.geometry.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const [vx, vy, vz] = burst.v[i];
      cp.setXYZ(i, TRAY.x + vx * t, TRAY.y + 0.05 + vy * t - 1.6 * t * t, TRAY.z + vz * t);
    }
    cp.needsUpdate = true;
    W.confetti.material.opacity = Math.max(0, 1 - t / 2.6);
    if (t > 2.6) {
      burst = null;
      W.confetti.visible = false;
    }
  }
}
function cheer(W, now) {
  burst = {
    t0: now,
    v: Array.from({ length: W.confetti.geometry.attributes.position.count }, () => [
      (Math.random() - 0.5) * 1.2,
      1 + Math.random() * 1.4,
      (Math.random() - 0.5) * 1.2,
    ]),
  };
  W.confetti.visible = true;
}

// The headset's controllers, each frame.
const sticks = { left: new Stick(), right: new Stick() };
const presses = { left: new Presses(), right: new Presses() };
const holds = { left: new HandTilt(), right: new HandTilt() };
const swing = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
function controllers(W, game, frame) {
  const session = W.renderer.xr.getSession();
  const space = W.renderer.xr.getReferenceSpace();
  swing.identity();
  const seen = new Set();
  for (const src of session?.inputSources ?? []) {
    const hand = src.handedness === "left" ? "left" : "right";
    seen.add(hand);
    const pose = src.gripSpace && frame?.getPose(src.gripSpace, space);
    const mesh = W.hands[hand];
    mesh.visible = Boolean(pose);
    if (pose) {
      const { position: p, orientation: o } = pose.transform;
      mesh.position.set(p.x, p.y, p.z);
      mesh.quaternion.set(o.x, o.y, o.z, o.w);
    }
    const pad = src.gamepad;
    if (!pad) continue;
    const buzz = (v, ms) => pad.hapticActuators?.[0]?.pulse?.(v, ms);
    // A thumbstick tilts.
    const dir = sticks[hand].update(pad.axes[2] ?? pad.axes[0], pad.axes[3] ?? pad.axes[1]);
    if (dir && game.playing) {
      game.do(dir);
      buzz(0.3, 30);
    }
    // Squeezing holds the tray; tipping it tilts.
    const squeeze = pad.buttons[1]?.pressed;
    const h = holds[hand];
    if (squeeze && pose && !h.holding) {
      const o = pose.transform.orientation;
      h.grab([o.x, o.y, o.z, o.w]);
      buzz(0.15, 20);
    } else if (!squeeze && h.holding) h.release();
    if (h.holding && pose) {
      const o = pose.transform.orientation;
      const { up, dir: tip } = h.update([o.x, o.y, o.z, o.w]);
      // The tray follows the hand, up to MAX_TIP.
      const v = new THREE.Vector3(...up).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(UP, v);
      const angle = UP.angleTo(v);
      if (angle > MAX_TIP) q.slerp(new THREE.Quaternion(), 1 - MAX_TIP / angle);
      swing.copy(q);
      if (tip && game.playing) {
        game.do(tip);
        buzz(0.5, 40);
      }
    }
    // Buttons.
    for (const b of presses[hand].update(pad.buttons)) {
      const action = actionFor(hand, b, game.won);
      if (action) game.do(action);
    }
  }
  for (const hand of ["left", "right"]) {
    if (!seen.has(hand)) {
      W.hands[hand].visible = false;
      holds[hand].release();
    }
  }
  return session;
}

// One frame of either view.
let pieces = 0;
let wasWon = false;
function frame(W, game, frameXR) {
  const now = performance.now();
  const session = frameXR ? controllers(W, game, frameXR) : null;
  if (!frameXR) swing.identity();
  const level = game.level;
  if (level && level !== W.lastLevel) {
    if (W.board) W.tray.remove(W.board.group);
    W.board = buildBoard(level);
    W.tray.add(W.board.group);
    W.lastLevel = level;
    pieces = level.start.polys.length;
  }
  if (W.board && level) {
    const f = game.frameAt(now);
    placeTiles(W, game, f, now);
    // The tray leans the way it's tilted, on top of how a hand tips it.
    const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(f.lean[1] * 0.9, 0, -f.lean[0] * 0.9));
    W.tray.quaternion.copy(swing).multiply(lean);
    weather(W, f, now);
    // Presents that stick: a buzz in both hands.
    const n = game.state.polys.length;
    if (session && n < pieces)
      for (const src of session.inputSources) src.gamepad?.hapticActuators?.[0]?.pulse?.(0.7, 60);
    pieces = n;
  }
  const won = game.won;
  if (won && !wasWon) {
    cheer(W, now);
    if (session) for (const src of session.inputSources) src.gamepad?.hapticActuators?.[0]?.pulse?.(1, 250);
  }
  wasWon = won;
  drawPanel(W, game);
  W.renderer.render(W.scene, W.camera);
}

function ensureWorld() {
  world ??= buildWorld();
  return world;
}

// Into the headset.
export async function enter(game) {
  const W = ensureWorld();
  const session = await navigator.xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor", "bounded-floor"] });
  game.do("play");
  await W.renderer.xr.setSession(session);
  JINGLE.tilt?.(2);
  W.renderer.setAnimationLoop((t, xrFrame) => frame(W, game, xrFrame));
  session.addEventListener("end", () => {
    W.renderer.setAnimationLoop(null);
    for (const h of Object.values(holds)) h.release();
  });
}

// The same scene in the page, from where you'd stand: the keys and the
// page's buttons play it.
export function preview(game) {
  const W = ensureWorld();
  const el = W.renderer.domElement;
  el.id = "view3d";
  $("view").after(el);
  document.documentElement.classList.add("three-d");
  const fit = () => {
    W.renderer.setSize(innerWidth, innerHeight);
    W.camera.aspect = innerWidth / innerHeight;
    W.camera.updateProjectionMatrix();
  };
  fit();
  addEventListener("resize", fit);
  W.renderer.setAnimationLoop(() => frame(W, game, null));
}
