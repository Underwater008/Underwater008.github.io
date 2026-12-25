// One small sound: two pieces of plastic meeting. Silent until the page has been touched.

export function createClick() {
  let audio = null, hiss = null, last = 0;
  function wake() {
    if (audio) { if (audio.state === 'suspended') audio.resume(); return; }
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!Audio) return;
    audio = new Audio();
    hiss = audio.createBuffer(1, audio.sampleRate * 0.03, audio.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audio.sampleRate * 0.0035));
  }
  /** force 0 to 1; size in studs: longer bricks sound lower. */
  function click(force, size = 4) {
    if (!audio || audio.state !== 'running') return;
    const t = audio.currentTime;
    if (t - last < 0.022) return;
    last = t;
    const loud = 0.015 + 0.09 * force, pitch = (1 + Math.random() * 0.12) * (1.25 - Math.min(size, 12) * 0.035);
    const out = audio.createGain();
    out.gain.value = loud;
    out.connect(audio.destination);
    const snap = audio.createBufferSource(), band = audio.createBiquadFilter();
    snap.buffer = hiss;
    band.type = 'bandpass'; band.frequency.value = 3600 * pitch; band.Q.value = 1.4;
    snap.connect(band).connect(out);
    snap.start(t);
    for (const [hertz, length, level] of [[1150, 0.045, 0.5], [2480, 0.022, 0.35]]) {
      const tone = audio.createOscillator(), fade = audio.createGain();
      tone.frequency.setValueAtTime(hertz * pitch, t);
      tone.frequency.exponentialRampToValueAtTime(hertz * pitch * 0.86, t + length);
      fade.gain.setValueAtTime(level, t);
      fade.gain.exponentialRampToValueAtTime(0.001, t + length);
      tone.connect(fade).connect(out);
      tone.start(t); tone.stop(t + length);
    }
  }
  return { wake, click };
}
