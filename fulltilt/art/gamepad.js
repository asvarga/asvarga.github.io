// A controller plays as the keyboard does. An Xbox pad (or any the browser
// gives the "standard" mapping) becomes key presses, sent to the page as
// keydown and keyup events, so every world that listens for keys plays with
// it as it is: Pond Town and its rooms, Automata and the open world.
//
//   D-pad or left stick  arrows: hop, held to keep hopping
//   A                    Enter: go in, talk, next puzzle
//   B                    Escape: back, close
//   X                    W: wait a tick
//   Y                    Space: superhop
//   LB / RB              Z undo / R restart
//   LT / RT              − / +: zoom out and in
//   right stick click    C: recenter
//   View / Menu          M map / P phone
//
// Like a key, a held arrow or zoom repeats (repeat: true) after a moment.

export const BUTTONS = {
  0: "Enter",
  1: "Escape",
  2: "w",
  3: " ",
  4: "z",
  5: "r",
  6: "-",
  7: "=",
  8: "m",
  9: "p",
  11: "c",
  12: "ArrowUp",
  13: "ArrowDown",
  14: "ArrowLeft",
  15: "ArrowRight",
};

const REPEATS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "-", "="]);
const DELAY = 300;
const EVERY = 120;
const DEAD = 0.5;

// The keys a pad holds down right now. The left stick counts as an arrow
// only past the dead zone, and only along the way it leans most.
export function heldKeys(pad) {
  const keys = new Set();
  if (!pad) return keys;
  pad.buttons.forEach((b, i) => {
    if (BUTTONS[i] && (b.pressed || b.value > 0.5)) keys.add(BUTTONS[i]);
  });
  const [x = 0, y = 0] = pad.axes;
  if (Math.max(Math.abs(x), Math.abs(y)) > DEAD) {
    if (Math.abs(x) > Math.abs(y)) keys.add(x > 0 ? "ArrowRight" : "ArrowLeft");
    else keys.add(y > 0 ? "ArrowDown" : "ArrowUp");
  }
  return keys;
}

// Turns what the pads hold, frame by frame, into key events: a keydown when a
// key goes down, a keyup when it comes up, and repeats while it's held.
export class Pads {
  constructor() {
    this.down = new Map(); // key -> when it next repeats
  }

  step(pads, now) {
    const held = new Set();
    for (const pad of pads) if (pad?.connected !== false) for (const k of heldKeys(pad)) held.add(k);
    const events = [];
    for (const key of this.down.keys()) {
      if (held.has(key)) continue;
      this.down.delete(key);
      events.push({ type: "keyup", key, repeat: false });
    }
    for (const key of held) {
      const due = this.down.get(key);
      if (due === undefined) {
        this.down.set(key, now + DELAY);
        events.push({ type: "keydown", key, repeat: false });
      } else if (REPEATS.has(key) && now >= due) {
        this.down.set(key, now + EVERY);
        events.push({ type: "keydown", key, repeat: true });
      }
    }
    return events;
  }
}

// Starts listening for controllers. Polls only while one is plugged in, and
// tells `connected` (a pad's name) when one turns up, after its first press.
// It polls once a page: a second call only adds its `connected`.
const hearing = [];
export function playWithPad({ connected = () => {} } = {}) {
  hearing.push(connected);
  if (hearing.length > 1 || !navigator.getGamepads) return;
  const pads = new Pads();
  let polling = false;
  const send = ({ type, key, repeat }) => {
    const at = document.activeElement ?? document.body;
    at.dispatchEvent(new KeyboardEvent(type, { key, repeat, bubbles: true, cancelable: true }));
  };
  const poll = (now) => {
    const all = [...navigator.getGamepads()].filter(Boolean);
    pads.step(all, now).forEach(send);
    polling = all.length > 0;
    if (polling) requestAnimationFrame(poll);
  };
  addEventListener("gamepadconnected", (e) => {
    for (const tell of hearing) tell(e.gamepad.id);
    if (!polling) {
      polling = true;
      requestAnimationFrame(poll);
    }
  });
  // A pad that was already plugged in when the page loaded.
  if ([...navigator.getGamepads()].some(Boolean) && !polling) {
    polling = true;
    requestAnimationFrame(poll);
  }
}
