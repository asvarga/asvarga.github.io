// What a headset's controllers mean in Full Tilt's VR (vr.js), as plain math
// with nothing to draw, so the tests can check it:
//
//   either thumbstick        tilt, one tilt per push
//   squeeze a grip and       tilt the way you tip your hand, as if holding the
//   tip your hand            tray: tip it past FIRE and it tilts; level it
//                            (within REARM) to tilt again
//   A (right)                glue        on the won card: next door
//   B (right)                undo        on the won card: again
//   X (left)                 hint        on the won card: next door
//   Y (left)                 restart     on the won card: again
//   either trigger           —           on the won card: next door
//
// Buttons are a WebXR "xr-standard" gamepad's: 0 trigger, 1 squeeze,
// 3 thumbstick press, 4 A or X, 5 B or Y; the thumbstick is axes 2 and 3.

export const PUSH = 0.7; // a thumbstick pushed this far tilts
export const LET_GO = 0.3; // and must come back this far before the next
export const FIRE = (25 * Math.PI) / 180; // a hand tipped this far tilts
export const REARM = (12 * Math.PI) / 180; // and must come back this far

// The way a stick (x right, y toward you) or a tipped hand points: toward you
// is down the board (south), away is up (north).
export function dirOf(x, y) {
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? "right" : "left";
  return y > 0 ? "down" : "up";
}

// One tilt per push: a direction when the stick goes past PUSH, then nothing
// until it has come back within LET_GO.
export class Stick {
  held = false;
  update(x = 0, y = 0) {
    const m = Math.max(Math.abs(x), Math.abs(y));
    if (this.held) {
      if (m < LET_GO) this.held = false;
      return null;
    }
    if (m < PUSH) return null;
    this.held = true;
    return dirOf(x, y);
  }
}

// The buttons that went down since the last update.
export class Presses {
  was = new Set();
  update(buttons) {
    const now = new Set();
    buttons.forEach((b, i) => (b?.pressed || b?.value > 0.6) && now.add(i));
    const fresh = [...now].filter((i) => !this.was.has(i));
    this.was = now;
    return fresh;
  }
}

// What a button does, by hand and by whether the won card is up.
export function actionFor(hand, button, won) {
  if (won) {
    if (button === 0 || button === 4) return "next";
    if (button === 5) return "again";
    return null;
  }
  if (hand === "left") return { 4: "hint", 5: "restart" }[button] ?? null;
  return { 4: "glue", 5: "undo" }[button] ?? null;
}

// Quaternions as [x, y, z, w].
export const qMul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [
  aw * bx + ax * bw + ay * bz - az * by,
  aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw,
  aw * bw - ax * bx - ay * by - az * bz,
];
export const qInv = ([x, y, z, w]) => {
  const n = x * x + y * y + z * z + w * w || 1;
  return [-x / n, -y / n, -z / n, w / n];
};
// Where q turns "up" (0, 1, 0).
export const upOf = ([x, y, z, w]) => [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)];

// Holding the tray: from the hand's turn since it squeezed, how far the tray
// is tipped (`up`, where its up now points, in the room: x right, z toward
// you) and, once it passes FIRE, the tilt.
export class HandTilt {
  from = null;
  armed = true;
  grab(q) {
    this.from = qInv(q);
    this.armed = true;
  }
  release() {
    this.from = null;
  }
  get holding() {
    return this.from !== null;
  }
  update(q) {
    if (!this.from) return { up: [0, 1, 0], dir: null };
    const up = upOf(qMul(q, this.from));
    const angle = Math.acos(Math.max(-1, Math.min(1, up[1])));
    let dir = null;
    if (this.armed && angle > FIRE) {
      dir = dirOf(up[0], up[2]);
      this.armed = false;
    } else if (!this.armed && angle < REARM) this.armed = true;
    return { up, dir };
  }
}
