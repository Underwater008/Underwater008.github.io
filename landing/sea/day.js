// The colours of the day. Every hour is composed by hand like one painting, with few pigments that come back
// in the sky, in the water and in the light. Between two hours everything travels in OKLab, a space in which the
// middle of two colours looks like the middle.

/** The order in which the shaders know them. */
export const TONES = ['TOP', 'HIGH', 'MID', 'LOW', 'EDGE', 'DISC', 'GLOW', 'BAR', 'RIM', 'DEEP', 'BODY', 'GLASS', 'FAR', 'HEART', 'FLAME', 'EMBER', 'FOAM', 'SHADE'];

// sky: from the top down to the horizon. light: the disc and the air around it. cloud: the bars and their lit rims.
// sea: the deep, the body, light through a crest, the far water. path: the light on the water, from its heart outwards. foam: warm side, cold side.
// lamp: where it stands (share of the free width, height), its radius, how much of the disc is seen, strength of its path.
// air: haze, cloud cover, how flat the paint is, how high above the horizon the clouds begin. wind: swell, chop, foam, roughness.
const HOURS = [
  { at: 0.4, // Kuindzhi: a hole in the clouds, green silver on black water
    sky: '#0f1b17 #14231d #1e3227 #34503b #4a6549', light: '#f0f1cd #7f9f6e', cloud: '#161f18 #9bb184',
    sea: '#07110e #112722 #2f6353 #243a30', path: '#f6f4d2 #b2ca90 #557d5c', foam: '#c0cdae #526a5a',
    lamp: [0.70, 0.205, 0.020, 1, 1], air: [0.12, 0.62, 0.5, 0.004], wind: [0.85, 0.8, 0.62, 0.16] },
  { at: 3.9, // first light: a thread of copper between two blacks
    sky: '#1b1c1b #22211f #2f2b28 #5d4a40 #a87a5c', light: '#e8b98c #7a5b48', cloud: '#191918 #7d5f4c',
    sea: '#0b0e0e #1b2021 #3b4038 #454142', path: '#efc99c #b67f5a #5e4744', foam: '#a49a88 #434644',
    lamp: [0.64, 0.02, 0.018, 0, 0.75], air: [0.12, 0.55, 0.5, 0.006], wind: [0.7, 0.6, 0.5, 0.13] },
  { at: 4.9, // the blue hour: slate, and a line of rose
    sky: '#4c5a66 #636a74 #8d7c80 #d09a88 #8f7f8b', light: '#ffe2c0 #dba08c', cloud: '#4a5360 #d3a08e',
    sea: '#1f2e38 #435661 #8fa5a0 #6f7681', path: '#ffe0bd #ee9f7f #a8697a', foam: '#dfcfc6 #7d8590',
    lamp: [0.61, 0.02, 0.017, 0, 0.9], air: [0.24, 0.52, 0.45, 0.006], wind: [0.62, 0.55, 0.5, 0.12] },
  { at: 5.8, // grey rose; the sun is still under the sea
    sky: '#a39a9b #b5a2a1 #cda9a0 #e8c0a5 #b09a9b', light: '#fff0d8 #f2c7a6', cloud: '#968c92 #f0c9b0',
    sea: '#4a5a61 #87929a #bccabb #9c949c', path: '#fff0dd #f6b797 #c98a8c', foam: '#f3e4d8 #a59da6',
    lamp: [0.62, 0.028, 0.017, 0.6, 0.95], air: [0.42, 0.5, 0.35, 0.03], wind: [0.6, 0.55, 0.5, 0.10] },
  { at: 8.3, // Yoshida: a clear morning, celadon and straw
    sky: '#afc4bd #c6d1c1 #e3dcc2 #f8dfc0 #d3dac8', light: '#fffbe6 #fdecbd', cloud: '#cdbdb8 #fff0d2',
    sea: '#3f6a6c #83a89f #bcd8b2 #9dbcb5', path: '#fffdf0 #fbe2a4 #e9b896', foam: '#fffaf0 #a9bcba',
    lamp: [0.68, 0.155, 0.017, 1, 0.9], air: [0.35, 0.35, 0.25, 0.004], wind: [0.8, 0.9, 0.68, 0.14] },
  { at: 12.6, // a green noon: no sun to be seen, only what it does
    sky: '#b9c9b8 #c9d2bd #dedfca #efeacb #b9ccb0', light: '#fffef2 #f6f1d2', cloud: '#a9b9ab #fffcee',
    sea: '#14372f #23634b #7fb676 #86ab96', path: '#fffdf0 #f0f0b0 #a4cc96', foam: '#fdfaec #8cab9b',
    lamp: [0.72, 0.62, 0.02, 0, 0.8], air: [0.18, 0.74, 0.7, 0.012], wind: [1, 1.15, 0.86, 0.2] },
  { at: 16.2, // the light turns to brass
    sky: '#b7b594 #c9be95 #dfc890 #f0d698 #d2b98e', light: '#fff7d6 #f7d98c', cloud: '#b0a688 #fbe4ac',
    sea: '#1f3a3b #4c675a #82b088 #8b9c8e', path: '#fff6d6 #f8cd78 #d79a5c', foam: '#fbedcb #97997f',
    lamp: [0.75, 0.30, 0.018, 1, 1], air: [0.25, 0.4, 0.45, 0.004], wind: [0.95, 0.95, 0.76, 0.17] },
  { at: 17.4, // the sun gets its colour, the water loses its green
    sky: '#a8ab88 #bdb685 #e0bf78 #f3bb70 #c08c7e', light: '#ff9c4e #f8cd80', cloud: '#998680 #f7bc82',
    sea: '#212c35 #485a62 #809c78 #8f8480', path: '#fff1c6 #f79e50 #cb6a5c', foam: '#f7e6c2 #928a82',
    lamp: [0.76, 0.18, 0.0195, 1, 1.05], air: [0.22, 0.48, 0.65, 0.004], wind: [0.9, 0.82, 0.74, 0.16] },
  { at: 18.5, // Vallotton: olive, mustard, coral, mauve
    sky: '#959c7b #aba576 #d6ad5c #ec985c #a8707a', light: '#f4552c #f7bf74', cloud: '#86687a #ee8f68',
    sea: '#392837 #614b58 #7d9474 #90656d', path: '#ffeab0 #f57a3c #c4505e', foam: '#f7e0b6 #a48c98',
    lamp: [0.77, 0.072, 0.021, 1, 1.1], air: [0.2, 0.55, 0.8, 0.004], wind: [0.85, 0.7, 0.72, 0.15] },
  { at: 19.4, // the sun is gone, the red climbs
    sky: '#6d5a66 #8f6769 #c07a60 #e3764c #92566a', light: '#f2603a #e67c50', cloud: '#5f4557 #ea815e',
    sea: '#2c202d #503b49 #6c7a70 #79505b', path: '#ffd7a0 #e8653e #ae4c62', foam: '#e8c8a8 #87738a',
    lamp: [0.775, 0.022, 0.0205, 0.3, 1.05], air: [0.2, 0.52, 0.75, 0.005], wind: [0.75, 0.62, 0.66, 0.135] },
  { at: 20.3, // embers under smoke
    sky: '#443a46 #5a4854 #865a5b #c66a50 #704b5b', light: '#ff9a62 #cf694a', cloud: '#3c323f #d0765a',
    sea: '#1d1722 #3b2d3b #5c6661 #583f4d', path: '#ffbd8c #dc6547 #8f465c', foam: '#d2ae9c #6e6075',
    lamp: [0.78, 0.012, 0.02, 0, 0.9], air: [0.25, 0.5, 0.7, 0.01], wind: [0.65, 0.55, 0.6, 0.12] },
  { at: 22.2, // green comes back into the black
    sky: '#1b2623 #22302b #334238 #566049 #6a6c50', light: '#f0e8c2 #8d9468', cloud: '#1e2722 #929b74',
    sea: '#0c1715 #1a2d29 #3c6655 #36473d', path: '#f3ebc6 #b5b687 #64725a', foam: '#c0c2a8 #596860',
    lamp: [0.76, 0.06, 0.02, 0.8, 0.8], air: [0.18, 0.55, 0.5, 0.004], wind: [0.75, 0.7, 0.6, 0.14] },
];

const STORM = [
  { at: 0, sky: '#151815 #1b1f1a #282c22 #4a4c33 #3b3f2e', light: '#d8d6a0 #6b6b42', cloud: '#131512 #5b5d40',
    sea: '#070a08 #141a15 #3a4630 #2a2f26', path: '#d9d6a6 #83834f #3f4530', foam: '#b1af94 #4a5049',
    lamp: [0.70, 0.04, 0.02, 0, 0.8], air: [0.25, 1, 0.5, 0.055], wind: [1.75, 2, 1.05, 0.26] },
  { at: 12, sky: '#3f4340 #4a4e48 #5f6154 #aba564 #7c7d5a', light: '#efe9b0 #b9b26a', cloud: '#383b39 #b0ab72',
    sea: '#1a2523 #47564d #7f9a70 #6a7265', path: '#ece6ac #b3aa62 #66684a', foam: '#e3dcc4 #8b9086',
    lamp: [0.70, 0.04, 0.02, 0, 0.9], air: [0.25, 1, 0.5, 0.055], wind: [1.75, 2, 1.05, 0.26] },
];
const FOG = [
  { at: 0, sky: '#232a27 #272e2a #2d342e #343a32 #363c34', light: '#c9c79c #5a6049', cloud: '#262c28 #434a3e',
    sea: '#141a18 #222b27 #34433a #2e362f', path: '#b9b88f #6f765a #3f4a3f', foam: '#7f877a #3d4642',
    lamp: [0.66, 0.13, 0.022, 0.9, 0.7], air: [0.95, 0.3, 0, 0.0], wind: [0.4, 0.45, 0.4, 0.12] },
  { at: 12, sky: '#a3adab #abb1ac #b7b3ad #bfb3aa #b3aeab', light: '#ee7a48 #cfb0a0', cloud: '#9b9fa8 #c9b8ae',
    sea: '#55686b #82918e #a9b29f #a2a8a5', path: '#f7a473 #e88a60 #bf988f', foam: '#dcd8cc #979fa3',
    lamp: [0.66, 0.13, 0.022, 0.95, 0.8], air: [0.95, 0.3, 0, 0.0], wind: [0.4, 0.45, 0.4, 0.12] },
];

// ---- colour

const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const encoded = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** '#rrggbb' to OKLab. */
export function lab(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => linear(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
/** OKLab to linear light, clipped to what a screen can show. */
function light([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s].map((v) => Math.min(1, Math.max(0, v)));
}
export const css = (colour) => `rgb(${light(colour).map((v) => Math.round(encoded(v) * 255)).join(' ')})`;
/** How bright, as the contrast rules count it. */
export const luminance = (colour) => { const [r, g, b] = light(colour); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

// ---- the day

const smooth = (t) => t * t * (3 - 2 * t);
const COUNT = TONES.length * 3, NUMBERS = 13;
/** One hour as plain numbers: the tones in OKLab, then the lamp, the air and the wind. */
const plain = ({ at, sky, light: lit, cloud, sea, path, foam, lamp, air, wind }) =>
  ({ at, values: Float32Array.of(...[sky, lit, cloud, sea, path, foam].flatMap((hexes) => hexes.split(' ').flatMap(lab)), ...lamp, ...air, ...wind) });

function reader(keys) {
  const known = keys.map(plain);
  return (hour, into) => {
    let i = known.length - 1;
    while (i > 0 && known[i].at > hour) i--;
    if (known[i].at > hour) i = known.length - 1; // before the first one: still the last one of yesterday
    const a = known[i], b = known[(i + 1) % known.length], span = (b.at - a.at + 24) % 24 || 24;
    const t = ((hour - a.at + 24) % 24) / span, mix = (t + smooth(t)) / 2;
    for (let k = 0; k < into.length; k++) into[k] = a.values[k] + (b.values[k] - a.values[k]) * mix;
  };
}
const [readHour, readStorm, readFog] = [HOURS, STORM, FOG].map(reader);

const scratch = new Float32Array(COUNT + NUMBERS);
/** How high the sun or the moon stands at this hour, under a clear sky. */
export const heightAt = (hour) => { readHour(hour, scratch); return scratch[COUNT + 1]; };

export function createDay() {
  const values = new Float32Array(COUNT + NUMBERS), other = new Float32Array(COUNT + NUMBERS);
  const tones = values.subarray(0, COUNT);
  const day = { hour: 12, storm: 0, fog: 0, calm: 0, tones, tone: (name) => tones.subarray(TONES.indexOf(name) * 3, TONES.indexOf(name) * 3 + 3) };
  const names = ['x', 'up', 'radius', 'disc', 'path', 'haze', 'cover', 'flat', 'base', 'swell', 'chop', 'foam', 'rough'];
  names.forEach((name, i) => Object.defineProperty(day, name, { get: () => values[COUNT + i] }));

  function blend(read, amount) {
    if (amount < 0.001) return;
    read(day.hour, other);
    for (let k = 0; k < values.length; k++) values[k] += (other[k] - values[k]) * amount;
  }
  /** Mixes the colours of this hour and this weather. */
  day.mix = () => {
    readHour(day.hour, values);
    blend(readStorm, day.storm);
    blend(readFog, day.fog);
    values[COUNT + 9] *= 1 - 0.75 * day.calm; values[COUNT + 10] *= 1 - 0.65 * day.calm; values[COUNT + 11] *= 1 - 0.5 * day.calm; values[COUNT + 12] *= 1 - 0.55 * day.calm;
  };
  day.mix();
  return day;
}
