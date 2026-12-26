// Sound, made on the spot: wind, thin rain, the river, steps on every kind of ground, the staff, fire, and the scan. No files, no music.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), random = (a, b) => a + (b - a) * Math.random();

/** What one hears, in any audio context (also in an offline one, to check it). */
export function createAir(context) {
  const rate = context.sampleRate, at = () => context.currentTime;
  const gain = (value, to) => { const g = context.createGain(); g.gain.value = value; if (to) g.connect(to); return g; };
  const filter = (type, f, q, to) => { const b = context.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const pan = (p, to) => { if (!context.createStereoPanner) return to; const s = context.createStereoPanner(); s.pan.value = clamp(p, -1, 1); s.connect(to); return s; };

  // three noises: white, pink, and brown for the deep ones; the end runs into the beginning
  const noise = (kind, seconds) => {
    const n = Math.floor(seconds * rate), over = Math.floor(.4 * rate), raw = new Float32Array(n + over); let a = 0, b = 0, c = 0;
    for (let i = 0; i < raw.length; i++) { const w = Math.random() * 2 - 1; if (kind === 'white') raw[i] = w * .5; else if (kind === 'pink') { a = .99765 * a + w * .099046; b = .963 * b + w * .2965164; c = .57 * c + w * 1.0526913; raw[i] = (a + b + c + w * .1848) * .11; } else { a = (a + .02 * w) / 1.02; raw[i] = a * 3.4; } }
    const buffer = context.createBuffer(1, n, rate), d = buffer.getChannelData(0); for (let i = 0; i < n; i++) d[i] = i < over ? raw[i] * Math.sqrt(i / over) + raw[n + i] * Math.sqrt(1 - i / over) : raw[i]; return buffer;
  };
  const white = noise('white', 3.1), pink = noise('pink', 7.3), brown = noise('brown', 9.7);
  const endless = (buffer, to, speed = 1) => { const s = context.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = speed; s.connect(to); s.start(0, Math.random() * 2); return s; };

  const limit = context.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 6; limit.attack.value = .004; limit.release.value = .22; const out = gain(0, limit); limit.connect(context.destination);
  // the valley answers, late and dull
  const room = context.createConvolver(), length = Math.floor(3.6 * rate), echo = context.createBuffer(2, length, rate);
  for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); let low = 0; for (let i = 0; i < length; i++) { const t = i / rate, k = .05 + .32 * Math.exp(-t * 1.9); low += (Math.random() * 2 - 1 - low) * k; d[i] = t < .045 ? 0 : low * Math.exp(-t * 1.55) * (1 - Math.exp(-(t - .045) * 9)); } }
  room.buffer = echo; const valley = gain(.5, room); room.connect(out);

  const open = filter('highpass', 62, .5, out), wind = gain(0, open), windTone = filter('lowpass', 300, .4, wind); endless(brown, windTone); const wind2 = gain(0, pan(.45, open)), windTone2 = filter('lowpass', 420, .5, wind2); endless(brown, windTone2, .83);
  const howl = gain(0, pan(-.3, out)), howlTone = filter('bandpass', 520, 7, howl); endless(pink, howlTone);
  const rain = gain(0, out); endless(white, filter('highpass', 3200, .3, filter('lowpass', 8800, .3, rain)));
  const river = gain(0, out); endless(pink, filter('bandpass', 760, .5, river)); const river2 = gain(0, pan(-.4, out)), riverTone = filter('bandpass', 1500, 1.4, river2); endless(pink, riverTone, 1.21);
  const hearth = context.createStereoPanner ? context.createStereoPanner() : gain(1); const near = gain(0, out); hearth.connect(near); const veil = filter('lowpass', 7000, .3, hearth), roar = gain(.5, veil); endless(brown, filter('lowpass', 210, .6, roar), 1.3);

  /** A short piece of noise with a shape: the stuff of steps, drops and sparks. */
  function puff(to, { buffer = white, when = at(), type = 'bandpass', f = 1000, to_f = f, q = 1, loud = .2, rise = .003, fall = .08 }) {
    const s = context.createBufferSource(), b = context.createBiquadFilter(), g = context.createGain(); s.buffer = buffer; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, when); if (to_f !== f) b.frequency.exponentialRampToValueAtTime(to_f, when + rise + fall);
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(loud, when + rise); g.gain.setTargetAtTime(0, when + rise, fall / 3.2); s.connect(b); b.connect(g); g.connect(to); s.start(when, Math.random() * (buffer.duration - 1)); s.stop(when + rise + fall * 2.4 + .02);
  }
  function tone(to, { when = at(), f = 100, to_f = f, glide = .1, loud = .2, rise = .004, fall = .1, type = 'sine' }) {
    const o = context.createOscillator(), g = context.createGain(); o.type = type; o.frequency.setValueAtTime(f, when); if (to_f !== f) o.frequency.exponentialRampToValueAtTime(to_f, when + glide);
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(loud, when + rise); g.gain.setTargetAtTime(0, when + rise, fall / 3); o.connect(g); g.connect(to); o.start(when); o.stop(when + rise + fall * 2.6 + .05);
  }

  const ground = {
    rock(to, s, w) { puff(to, { when: w, f: random(950, 1500), q: .8, loud: .10 * s, rise: .002, fall: .045 }); puff(to, { when: w + .035, f: random(2300, 3400), q: 1.2, loud: .030 * s, fall: .05 }); tone(to, { when: w, f: 104, to_f: 58, glide: .06, loud: .17 * s, fall: .07 }); },
    gravel(to, s, w) { for (let i = 0; i < 5; i++) puff(to, { when: w + i * random(.012, .03), f: random(1500, 3600), q: 2.2, loud: random(.03, .09) * s, fall: random(.02, .05) }); tone(to, { when: w, f: 88, to_f: 55, glide: .06, loud: .12 * s, fall: .08 }); },
    moss(to, s, w) { puff(to, { when: w, buffer: pink, type: 'lowpass', f: 620, to_f: 260, q: .4, loud: .30 * s, rise: .016, fall: .15 }); puff(to, { when: w + .05, f: random(1700, 2500), q: 1.4, loud: .012 * s, rise: .02, fall: .09 }); tone(to, { when: w, f: 72, to_f: 48, glide: .08, loud: .12 * s, rise: .01, fall: .1 }); },
    sand(to, s, w) { puff(to, { when: w, buffer: pink, type: 'lowpass', f: 1500, to_f: 520, q: .4, loud: .22 * s, rise: .014, fall: .15 }); puff(to, { when: w + .07, f: 3100, q: .8, loud: .022 * s, rise: .02, fall: .10 }); },
    water(to, s, w) { puff(to, { when: w, buffer: pink, f: 620, to_f: 1500, q: .7, loud: .34 * s, rise: .012, fall: .26 }); puff(to, { when: w + .12, f: 2600, q: .8, loud: .045 * s, rise: .04, fall: .28 }); for (let i = 0; i < 3; i++) { const f = random(420, 900); tone(to, { when: w + random(.05, .32), f, to_f: f * 1.7, glide: .05, loud: .018 * s, fall: .05 }); } },
  };

  let crackle = 0, drop = 0;
  const soft = (param, value, time = .3) => param.setTargetAtTime(value, at(), time);
  return {
    out,
    /** How things stand; call it some times a second. gust 0..1, high 0..1 how exposed, wet 0..1, stream 0..1, fire 0..1 how close, side -1..1 */
    set({ gust, high, wet, stream, fire, side }, dt) {
      const g = gust * (.55 + .45 * high); soft(wind.gain, .07 + .50 * g * g + .10 * g, .5); soft(windTone.frequency, 170 + 520 * g, .6); soft(wind2.gain, .04 + .36 * g * g, .9); soft(windTone2.frequency, 210 + 640 * g * g, .8); soft(howl.gain, .16 * g ** 3, .7); soft(howlTone.frequency, 380 + 420 * g + 60 * Math.sin(at() * .7), .5);
      soft(rain.gain, .030 * wet); soft(river.gain, .17 * stream * stream); soft(river2.gain, .06 * stream * stream); soft(riverTone.frequency, 1500 + 380 * Math.sin(at() * .9), .4);
      soft(near.gain, 1.35 * fire); soft(veil.frequency, 700 + 7000 * fire); if (hearth.pan) soft(hearth.pan, clamp(side, -1, 1) * .6); soft(roar.gain, .30 + .22 * Math.sin(at() * 8.1) * Math.sin(at() * 5.3), .06);
      if (fire > .02 && (crackle -= dt) <= 0) { // sparse and uneven: most of them tiny, now and then a loud one
        crackle = random(.02, .30) * random(.3, 1.4); const l = Math.random() ** 5; puff(veil, { f: random(1400, 5200), q: random(1, 4), loud: .05 + .75 * l, rise: .0008, fall: .006 + .030 * Math.random() }); if (l > .3) tone(veil, { f: 190, to_f: 90, glide: .02, loud: .20 * l, fall: .03 });
      }
      if (wet > .1 && (drop -= dt) <= 0) { drop = random(.05, .32); puff(pan(random(-.9, .9), out), { f: random(2400, 6200), q: 5, loud: random(.004, .022) * wet, rise: .0006, fall: random(.006, .02) }); }
    },
    step({ kind = 'rock', strength = .7, side = 1 }) { const to = pan(side * .10, out); const s = clamp(strength, .15, 1.4) * random(1.5, 2.2), w = at() + .002; (ground[kind] ?? ground.rock)(to, s, w); puff(valley, { when: w, f: 700, q: .6, loud: .02 * s, fall: .05 }); },
    staff({ kind = 'rock', strength = .6 }) { const to = pan(.14, out), s = strength * random(1.3, 1.8), w = at() + .002; if (kind === 'rock' || kind === 'gravel') { for (const [f, l] of [[640, .10], [1490, .050], [2750, .018]]) tone(to, { when: w, f: f * random(.97, 1.03), loud: l * s, rise: .001, fall: .055 }); puff(to, { when: w, f: 2600, q: 1.5, loud: .05 * s, rise: .0008, fall: .012 }); } else puff(to, { when: w, buffer: pink, type: 'lowpass', f: 700, q: .5, loud: .10 * s, rise: .004, fall: .06 }); },
    /** One deep soft tone that runs away over the land. */
    scan() {
      const w = at() + .01; for (const [f, l, d] of [[73.4, .30, 2.6], [110, .13, 2.1], [146.8, .055, 1.5]]) { tone(out, { when: w, f, to_f: f * .943, glide: 2.4, loud: l, rise: .055, fall: d }); tone(valley, { when: w, f, to_f: f * .943, glide: 2.4, loud: l * .8, rise: .05, fall: d * .7 }); }
      puff(valley, { when: w, buffer: pink, f: 2600, to_f: 240, q: 1.1, loud: .34, rise: .05, fall: 1.5 }); puff(out, { when: w, buffer: pink, f: 1700, to_f: 160, q: 1.4, loud: .10, rise: .03, fall: .9 });
    },
    wood() { const w = at(); for (let i = 0; i < 5; i++) { const t = w + .11 * i + random(0, .05), f = random(330, 520); tone(out, { when: t, f, loud: .07, rise: .001, fall: .05 }); tone(out, { when: t, f: f * 2.6, loud: .025, rise: .001, fall: .03 }); puff(out, { when: t, f: 1500, q: 1, loud: .05, rise: .001, fall: .03 }); } },
    /** The moment it takes hold. */
    catches() { const w = at() + .1; puff(out, { when: w, buffer: brown, type: 'lowpass', f: 180, to_f: 620, q: .5, loud: .55, rise: .5, fall: 1.3 }); },
  };
}

/** For the page: silent until somebody presses the word. */
export function createSound(button) {
  let context = null, air = null, on = false, wait = 0;
  const wake = () => { if (!context) return; if (on && !document.hidden) context.resume?.(); else if (document.hidden) context.suspend?.(); };
  button.addEventListener('click', () => {
    on = !on; button.setAttribute('aria-pressed', on);
    if (!context) { const Audio = window.AudioContext ?? window.webkitAudioContext; if (!Audio) return; try { context = new Audio(); air = createAir(context); } catch { return; } }
    wake(); air.out.gain.cancelScheduledValues(context.currentTime); air.out.gain.setTargetAtTime(on ? .85 : 0, context.currentTime, on ? .7 : .18);
  });
  document.addEventListener('visibilitychange', wake);
  const sound = { get on() { return on; }, update(dt, state) { if (!on || !air) return; wait -= dt; if (wait > 0) return; wait = .06; air.set(state(), .06); } };
  for (const n of ['step', 'staff', 'scan', 'wood', 'catches']) sound[n] = (...a) => { if (on && air) air[n](...a); };
  return sound;
}
