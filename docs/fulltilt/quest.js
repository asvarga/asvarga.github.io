// On a Meta Quest. Its browser has no keyboard and doesn't hand the
// controllers to the Gamepad API outside VR: the trigger clicks where the
// laser points, and a thumbstick scrolls. So on a Quest the tilt pad shows
// (bigger, for the laser), and a push of either thumbstick tilts, one tilt per
// push. `?quest` in the URL plays as if on one.
export const QUEST = /OculusBrowser|\bQuest\b/.test(navigator.userAgent) || new URLSearchParams(location.search).has("quest");

const PUSH = 18; // pixels of scroll that count as a push
const QUIET = 180; // ms without scrolling before the stick counts as let go

// Calls tilt(dir) once per thumbstick push, while `active()` says so: a push
// goes on scrolling as long as the stick is held, so the next tilt waits
// until it has been let go.
export function thumbstickTilts(tilt, active) {
  let held = false;
  let quietAt = null;
  let sum = { x: 0, y: 0 };
  addEventListener(
    "wheel",
    (e) => {
      if (!active()) return;
      e.preventDefault();
      clearTimeout(quietAt);
      quietAt = setTimeout(() => {
        held = false;
        sum = { x: 0, y: 0 };
      }, QUIET);
      if (held) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
      sum.x += e.deltaX * unit;
      sum.y += e.deltaY * unit;
      if (Math.max(Math.abs(sum.x), Math.abs(sum.y)) < PUSH) return;
      held = true;
      tilt(Math.abs(sum.x) > Math.abs(sum.y) ? (sum.x > 0 ? "right" : "left") : sum.y > 0 ? "down" : "up");
    },
    { passive: false },
  );
}
