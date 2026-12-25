// All sound is synthesised here: sea, fire, wood on stone, a voice made of pebbles.
// Silent until the visitor turns it on.

export function createSound() {
  let audio = null; // { ctx, out, sea, fire, noise }
  let on = false;
  let crackle = 0;
  let lastThump = 0;

  function start() {
    if (navigator.audioSession) navigator.audioSession.type = 'playback'; // or an iPhone's ring switch mutes it
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const out = ctx.createGain();
    out.gain.value = 0;
    const press = ctx.createDynamicsCompressor(); // seven blocks can land at once
    press.threshold.value = -16;
    press.ratio.value = 14;
    press.attack.value = 0.002;
    out.connect(press).connect(ctx.destination);

    // brown-ish noise, four seconds, looped
    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.2; }
    const loop = (rate) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 3); return s; };
    const filter = (type, frequency, Q = 0.7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = Q; return f; };
    const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };

    const sea = { low: gain(0.5), wash: gain(0) };
    loop(0.7).connect(filter('lowpass', 260)).connect(sea.low).connect(out);
    loop(1.9).connect(filter('bandpass', 900, 0.4)).connect(sea.wash).connect(out);
    const fire = gain(0);
    loop(1.1).connect(filter('bandpass', 170, 0.8)).connect(fire).connect(out);
    return { ctx, out, sea, fire, noise, filter, gain };
  }

  /** A short filtered burst of noise. */
  function burst({ at = 0, frequency, Q = 1, length, volume, type = 'bandpass' }) {
    const { ctx, out, noise, filter, gain } = audio;
    const t = ctx.currentTime + at, s = ctx.createBufferSource(), g = gain(0);
    s.buffer = noise;
    s.playbackRate.value = 3;
    s.connect(filter(type, frequency, Q)).connect(g).connect(out);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    s.start(t, Math.random() * 3, length + 0.05);
  }
  /** A sine that falls in pitch: anything that knocks. */
  function knock({ from, to, length, volume, type = 'sine' }) {
    const { ctx, out, gain } = audio;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = gain(0);
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + length * 0.7);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + length + 0.02);
  }

  // In another tab or app the sea is not heard.
  document.addEventListener('visibilitychange', () => {
    if (on) audio.ctx[document.hidden ? 'suspend' : 'resume']();
  });

  return {
    get on() { return on; },
    async toggle(want = !on) {
      if (want && !audio) try { audio = start(); } catch { return; } // no sound here: the button stays off
      on = want;
      if (!audio) return;
      if (on) await audio.ctx.resume();
      audio.out.gain.setTargetAtTime(on ? 0.8 : 0, audio.ctx.currentTime, 0.25);
      if (!on) setTimeout(() => !on && audio.ctx.suspend(), 900);
    },
    /** A block landing; `force` 0..1 */
    thump(force = 1) {
      if (!on || force < 0.04 || audio.ctx.currentTime - lastThump < 0.028) return;
      lastThump = audio.ctx.currentTime;
      const f = Math.min(1, force);
      knock({ from: 150 + 60 * Math.random(), to: 62, length: 0.2 + 0.1 * f, volume: 0.5 * f });
      burst({ frequency: 700 + 500 * Math.random(), length: 0.06, volume: 0.55 * f });
    },
    /** Woulder's voice: one pebble per letter, pitched by the letter. */
    letter(char) {
      if (!on || !/[\p{L}\p{N}]/u.test(char)) return;
      const n = (char.toLowerCase().codePointAt(0) * 7) % 12;
      const pitch = 148 * 2 ** (n / 12);
      knock({ from: pitch * 1.25, to: pitch, length: 0.08, volume: 0.26, type: 'triangle' });
    },
    /** The world turning into writing, or back. */
    sweep(open) {
      if (!on) return;
      for (let i = 0; i < 9; i++) burst({ at: i * 0.055, frequency: open ? 600 + i * 330 : 3600 - i * 330, Q: 6, length: 0.09, volume: 0.35 });
    },
    update(stage) {
      if (!on || !audio) return;
      const { ctx, sea, fire } = audio;
      const t = ctx.currentTime;
      const near = Math.min(1, Math.max(0, stage.p / 2)) * (1 - 0.55 * Math.min(1, Math.max(0, (stage.dawn - 0.4) / 0.5)));
      const wash = 0.5 + 0.5 * Math.sin(stage.t * 0.52 - 0.6);
      sea.low.gain.setTargetAtTime(0.32 - 0.1 * near, t, 0.3);
      sea.wash.gain.setTargetAtTime(0.03 + 0.13 * wash * wash, t, 0.25);
      fire.gain.setTargetAtTime(0.32 * near, t, 0.3);
      crackle -= stage.dt;
      if (crackle < 0 && near > 0.1) {
        crackle = 0.04 + Math.random() ** 3 * 0.9;
        burst({ frequency: 1500 + Math.random() * 3500, Q: 3, length: 0.012 + Math.random() * 0.03, volume: (0.15 + 0.7 * Math.random() ** 2) * near });
      }
    },
  };
}
