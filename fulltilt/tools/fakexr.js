// A stand-in headset for headless Chromium: navigator.xr with one session,
// two eye views from a head looking down at the table, and a right
// controller whose stick, buttons and grip turn window.__xr sets.
(() => {
  const mat = ([x, y, z, w], [px, py, pz]) => new Float32Array([
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
    px, py, pz, 1]);
  const a = (-38 * Math.PI) / 360;
  const headQ = [Math.sin(a), 0, 0, Math.cos(a)];
  const headP = [0, 1.55, 0.15];
  const n = 0.05, f = 100, fy = 1 / Math.tan(Math.PI / 4), asp = 0.8;
  const proj = new Float32Array([fy / asp, 0, 0, 0, 0, fy, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
  const X = (window.__xr = { buttons: Array.from({ length: 6 }, () => ({ pressed: false, touched: false, value: 0 })), axes: [0, 0, 0, 0], grip: [0, 0, 0, 1], buzz: 0, frames: 0, canvases: [] });
  const make = Document.prototype.createElementNS;
  Document.prototype.createElementNS = function (ns, tag) {
    const el = make.call(this, ns, tag);
    if (tag === "canvas") X.canvases.push(el);
    return el;
  };
  if (window.WebGL2RenderingContext) WebGL2RenderingContext.prototype.makeXRCompatible = async () => {};
  const pad = { mapping: "xr-standard", get buttons() { return X.buttons; }, get axes() { return X.axes; }, hapticActuators: [{ pulse: async () => (X.buzz++, true) }] };
  const gripSpace = { kind: "grip" }, raySpace = { kind: "ray" };
  const src = { handedness: "right", targetRayMode: "tracked-pointer", gripSpace, targetRaySpace: raySpace, gamepad: pad, profiles: ["oculus-touch-v3"] };
  window.XRWebGLLayer = class {
    constructor() { Object.assign(this, { framebuffer: null, framebufferWidth: 1280, framebufferHeight: 800, antialias: true, ignoreDepthValues: false }); }
    getViewport(v) { return { x: v.eye === "left" ? 0 : 640, y: 0, width: 640, height: 800 }; }
  };
  const on = {};
  const pose = (q, p) => ({ transform: { matrix: mat(q, p), position: { x: p[0], y: p[1], z: p[2] }, orientation: { x: q[0], y: q[1], z: q[2], w: q[3] } }, emulatedPosition: false });
  const view = (eye) => ({ eye, projectionMatrix: proj, ...pose(headQ, [headP[0] + (eye === "left" ? -0.032 : 0.032), headP[1], headP[2]]) });
  let session;
  const frame = {
    get session() { return session; },
    getViewerPose: () => ({ views: [view("left"), view("right")], ...pose(headQ, headP) }),
    getPose: (space) => (space === gripSpace ? pose(X.grip, [0.2, 1.05, -0.3]) : space === raySpace ? pose(X.grip, [0.2, 1.05, -0.3]) : null),
  };
  session = {
    renderState: { baseLayer: null, depthNear: 0.1, depthFar: 1000 },
    inputSources: [src],
    enabledFeatures: ["local-floor"],
    environmentBlendMode: "opaque",
    visibilityState: "visible",
    updateRenderState(s) { Object.assign(this.renderState, s); },
    requestReferenceSpace: async () => ({ getOffsetReferenceSpace() { return this; } }),
    requestAnimationFrame: (cb) => setTimeout(() => (X.frames++, cb(performance.now(), frame)), 16),
    cancelAnimationFrame: (id) => clearTimeout(id),
    addEventListener: (t, fn) => (on[t] ??= []).push(fn),
    removeEventListener() {},
    end: async () => (on.end ?? []).forEach((fn) => fn({})),
  };
  X.end = () => session.end();
  if (navigator.xr) {
    navigator.xr.isSessionSupported = async () => true;
    navigator.xr.requestSession = async () => session;
  }
})();
