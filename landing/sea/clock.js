// What time it is out there, and the weather. The clock shows the visitor's own hour. A hand can move it, with weight,
// and when it is left alone it drifts back to now.
import { createDay, heightAt } from './day.js';

const DAY = 24, ALONE = 25, PATIENCE = 90; // hours; seconds without a hand until the hour goes back, and until the weather clears
const around = (hour) => ((hour % DAY) + DAY) % DAY;
const present = () => { const now = new Date(); return now.getHours() + now.getMinutes() / 60; };

export function createClock() {
  const day = createDay(), wanted = { storm: 0, fog: 0, calm: 0 };
  let at = present(), to = at, speed = 0, pull = 0.16, alone = ALONE; // at and to run on past 24

  /** Lets the day pass by this many hours. eager: how closely it follows. */
  function pass(hours, eager) { to += hours; pull = eager; alone = 0; }
  function show() { day.hour = around(at); day.mix(); }

  /** Tells whether anything has changed. */
  function move(dt) {
    alone += dt;
    if (alone > ALONE) { // the shorter way round
      to = at + around(present() - at + DAY / 2) - DAY / 2;
      pull += (0.16 - pull) * Math.min(1, dt);
    }
    if (alone > PATIENCE) weather('clear');
    speed += ((to - at) * pull * pull - speed * 2 * pull) * dt;
    at += speed * dt;
    let changing = Math.abs(speed) + Math.abs(to - at) > 0.002;
    for (const name in wanted) {
      const way = wanted[name] - day[name];
      if (Math.abs(way) < 0.002) continue;
      day[name] += way * (1 - Math.exp(-dt * (alone > PATIENCE ? 0.15 : 0.8)));
      changing = true;
    }
    show();
    return changing;
  }

  /** 'storm', 'calm' and 'fog', and anything else for a clear sky. */
  function weather(name) { for (const each in wanted) wanted[each] = each === name ? 1 : 0; }

  show();
  return {
    day, pass, move,
    /** On to an hour that is still ahead. */
    until(hour) { pass(around(hour - to), 1.5); },
    weather(name) { weather(name); alone = 0; },
    /** From this many hours ago the day comes up to where it is now. */
    arrive(hours) { at = to - hours; speed = 0; pull = 1.1; alone = 0; show(); },
    /** Somebody is here: do not drift away now. */
    keep() { alone = Math.min(alone, 0); },
    /** How many hours it takes the light to rise by one unit of height; negative while it sinks. */
    steep() { const slope = (heightAt(around(to + 0.1)) - heightAt(around(to - 0.1))) / 0.2; return (heightAt(around(to + 0.4)) < heightAt(around(to - 0.4)) ? -1 : 1) / Math.max(0.035, Math.abs(slope)); },
    /** At once, for a look. */
    set(hour, name) { at = to = hour; speed = 0; alone = -1e6; if (name !== undefined) { weather(name); Object.assign(day, wanted); } show(); },
  };
}
