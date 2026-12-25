// Everything on the beach, in the order it is drawn. To add a block: put it in blocks/, list
// it here, and give it an entry in content.js.

import { create as sky } from './sky.js';
import { create as sea } from './sea.js';
import { create as shore } from './shore.js';
import { create as flowers } from './flowers.js';
import { create as title } from './title.js';
import { create as fire } from './fire.js';
import { create as memory } from './memory.js';
import { create as woulder } from './woulder.js';
import { create as boat } from './boat.js';
import { create as uncredited } from './blocks/uncredited.js';
import { create as junk } from './blocks/junk.js';
import { create as masterworks } from './blocks/masterworks.js';
import { create as stellarune } from './blocks/stellarune.js';
import { create as fu } from './blocks/fu.js';
import { create as erose } from './blocks/erose.js';
import { create as udream } from './blocks/udream.js';
import { create as threads } from './threads.js';

export const modules = {
  sky, sea, shore, flowers, title, fire, memory, woulder, boat,
  'blocks/uncredited': uncredited,
  'blocks/junk': junk,
  'blocks/masterworks': masterworks,
  'blocks/stellarune': stellarune,
  'blocks/fu': fu,
  'blocks/erose': erose,
  'blocks/udream': udream,
  threads,
};
