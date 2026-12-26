// The weather: slow gusts for everything that moves in the wind, and the rain, which stops when all seven fires burn.
export function createWind(shared, calm) {
  let clock = 0, clear = 0, wanted = 0; const wind = shared.uWind.value;
  return {
    clear(now = false) { wanted = 1; if (now) clear = 1; },
    get cleared() { return clear; },
    update(dt) {
      clock += dt; const t = clock * (calm.matches ? .5 : 1), a = .64 + .22 * Math.sin(t * .043) + .10 * Math.sin(t * .11 + 2);
      const gust = Math.max(0, Math.sin(t * .21 + 1.7 * Math.sin(t * .083))) ** 2 * (.6 + .4 * Math.sin(t * .37 + 1)); // it comes, leans on you, and goes
      wind.set(Math.cos(a), Math.sin(a), Math.min(1, .22 + .62 * gust + .05 * Math.sin(t * 1.9) + .04 * Math.sin(t * 3.1 + 1)));
      clear += (wanted - clear) * (1 - Math.exp(-dt / 9)); if (shared.uRain) shared.uRain.value = 1 - Math.min(1, clear * 1.05); if (shared.uClear) shared.uClear.value = clear;
    },
  };
}
