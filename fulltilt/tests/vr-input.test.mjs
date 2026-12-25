import assert from "node:assert/strict";
import { test } from "node:test";
import { FIRE, HandTilt, Presses, Stick, actionFor, dirOf, qInv, qMul, upOf } from "../../docs/fulltilt/vr-input.js";

// A turn of `angle` about a unit axis, as [x, y, z, w].
const turn = ([x, y, z], angle) => {
  const s = Math.sin(angle / 2);
  return [x * s, y * s, z * s, Math.cos(angle / 2)];
};
const deg = (d) => (d * Math.PI) / 180;
const close = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} vs ${b}`));

test("a stick points the way it's pushed: toward you is down the board", () => {
  assert.equal(dirOf(1, 0.2), "right");
  assert.equal(dirOf(-1, 0), "left");
  assert.equal(dirOf(0.1, 1), "down");
  assert.equal(dirOf(0, -1), "up");
});

test("a stick tilts once per push, however long it's held", () => {
  const s = new Stick();
  assert.equal(s.update(0.5, 0), null); // not far enough
  assert.equal(s.update(0.9, 0), "right");
  assert.equal(s.update(1, 0), null); // still held
  assert.equal(s.update(0.5, 0.1), null); // easing back, not let go
  assert.equal(s.update(0.1, 0), null); // let go
  assert.equal(s.update(0, -0.95), "up");
});

test("a button counts once, when it goes down", () => {
  const p = new Presses();
  const b = (...down) => Array.from({ length: 6 }, (_, i) => ({ pressed: down.includes(i), value: 0 }));
  assert.deepEqual(p.update(b(4)), [4]);
  assert.deepEqual(p.update(b(4)), []);
  assert.deepEqual(p.update(b(4, 5)), [5]);
  assert.deepEqual(p.update(b()), []);
  assert.deepEqual(p.update(b(4)), [4]);
});

test("buttons: A glue, B undo, X hint, Y restart; on the won card, next and again", () => {
  assert.equal(actionFor("right", 4, false), "glue");
  assert.equal(actionFor("right", 5, false), "undo");
  assert.equal(actionFor("left", 4, false), "hint");
  assert.equal(actionFor("left", 5, false), "restart");
  assert.equal(actionFor("right", 0, false), null); // the trigger does nothing mid-level
  assert.equal(actionFor("right", 1, false), null); // the grip is for holding the tray
  for (const hand of ["left", "right"]) {
    assert.equal(actionFor(hand, 4, true), "next");
    assert.equal(actionFor(hand, 0, true), "next");
    assert.equal(actionFor(hand, 5, true), "again");
  }
});

test("quaternions: a turn undone is no turn, and up turns as it should", () => {
  const q = turn([0, 0, 1], deg(30));
  close(qMul(q, qInv(q)), [0, 0, 0, 1]);
  close(upOf([0, 0, 0, 1]), [0, 1, 0]);
  // A quarter turn about -z (rolling right, as you face -z) points up to +x.
  close(upOf(turn([0, 0, -1], deg(90))), [1, 0, 0]);
  // A quarter turn about -x tips up away from you, to -z.
  close(upOf(turn([-1, 0, 0], deg(90))), [0, 0, -1]);
});

test("holding the tray: tip your hand past FIRE and it tilts that way, once, until it's level again", () => {
  // The hand starts turned anyhow: only the turn since the squeeze counts.
  const start = turn([0.6, 0.8, 0], deg(70));
  const h = new HandTilt();
  h.grab(start);
  const tip = (axis, d) => h.update(qMul(turn(axis, deg(d)), start));
  assert.equal(tip([0, 0, -1], 10).dir, null); // a little: the tray follows, no tilt
  assert.ok(Math.abs(tip([0, 0, -1], 10).up[0] - Math.sin(deg(10))) < 1e-9);
  assert.equal(tip([0, 0, -1], (FIRE * 180) / Math.PI + 3).dir, "right");
  assert.equal(tip([0, 0, -1], 40).dir, null); // still tipped
  assert.equal(tip([0, 0, -1], 18).dir, null); // not level enough to re-arm
  assert.equal(tip([0, 0, 1], 5).dir, null); // level: re-armed
  assert.equal(tip([-1, 0, 0], 30).dir, "up"); // tipped away from you
  h.release();
  assert.equal(h.holding, false);
  assert.equal(h.update(start).dir, null);
});

test("turning the hand about the vertical doesn't tip the tray", () => {
  const h = new HandTilt();
  h.grab([0, 0, 0, 1]);
  const { up, dir } = h.update(turn([0, 1, 0], deg(80)));
  close(up, [0, 1, 0]);
  assert.equal(dir, null);
});
