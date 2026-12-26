// Changes one paint in planet.bin without baking (for small changes: the coloured light it throws on its neighbours stays as it was; change ../world.js too):
//   node repaint.mjs pine '#248046'
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
const [name, colour] = process.argv.slice(2), file = new URL('../planet.bin', import.meta.url), data = gunzipSync(readFileSync(file)), size = data.readUInt32LE(0), text = data.subarray(4, 4 + size).toString(), was = JSON.parse(text).paints[name];
if (!was || !/^#[0-9a-f]{6}$/.test(colour)) throw new Error('node repaint.mjs <name of a paint> <#rrggbb>');
Buffer.from(text.replace(`"${name}":"${was}"`, `"${name}":"${colour}"`)).copy(data, 4); writeFileSync(file, gzipSync(data, { level: 9 })); console.log(`${name}: ${was} is now ${colour}`);
