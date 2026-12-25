// Keeps the film moving. When frames come too slowly it asks for fewer pixels, and for more
// again once things have been calm for a while. If fewer pixels do not help (a screen capped
// at 30, a busy processor) it puts them back and leaves them alone for a time.

const FRAMES = 40, SECONDS = 1.2; // one decision per window: whichever comes first
const SLOW = 1 / 54, SMOOTH = 1 / 56;

export function createPace({ lowest = 0.5, onChange }) {
  let detail = 1;
  let times = [], total = 0, skip = 0;
  let trial = null; // { was, before }: fewer pixels, on trial
  let raised = null; // { was, ago }: more pixels, on trial
  let calm = 0, patience = 12; // windows of smooth running before asking for more
  let rest = 0, nextRest = 40; // windows to sit out after a change that did not help

  function change(to) {
    detail = to;
    skip = 8; // the first frames after a change pay for the change
    calm = 0;
    onChange(to);
  }

  return {
    get detail() { return detail; },
    /** Once per frame, with the real time since the last one in seconds. */
    frame(seconds) {
      if (seconds > 1) return; // the tab was asleep
      if (skip > 0) { skip--; return; }
      times.push(seconds);
      total += seconds;
      if (times.length < 5 || (times.length < FRAMES && total < SECONDS)) return;
      // The average, because a screen shows every picture for one or two whole beats, never for one
      // and a half. Without the two longest: a hiccup is not a slow machine.
      times.sort((a, b) => a - b).splice(-2);
      const usual = times.reduce((sum, t) => sum + t, 0) / times.length;
      times = [];
      total = 0;
      if (rest > 0) { rest--; return; }

      if (trial) {
        const { was, before } = trial;
        trial = null;
        if (usual > before * 0.9) {
          rest = nextRest;
          nextRest = Math.min(1000, nextRest * 4);
          return change(was);
        }
      }
      if (raised && ++raised.ago > 8) raised = null;
      if (usual > SLOW && raised) { // that was one step too many
        patience = Math.min(400, patience * 3);
        change(raised.was);
        raised = null;
      } else if (usual > SLOW && detail > lowest) {
        trial = { was: detail, before: usual };
        change(Math.max(lowest, detail * 0.7));
      } else if (usual < SMOOTH && detail < 1 && ++calm > patience) {
        raised = { was: detail, ago: 0 };
        change(Math.min(1, detail * 1.2));
      }
    },
  };
}
