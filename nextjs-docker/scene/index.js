import 'three';
import { giveWay } from './give-way';

/* eslint-disable @typescript-eslint/no-require-imports --
   Everything is loaded at once, but run part by part, with a turn for the browser in between. import() would only ask
   for a part when the one before it has run. */

/** three.js first, then its renderer, the outline of the flame, and everything that is made with them. */
export async function start() {
  await giveWay();
  require('./drawing/stage');
  await giveWay();
  require('./drawing/marble/marble'); /* its pictures are on their way from here on */
  require('./drawing/letters/letters'); /* and the letters */
  require('./drawing/outline');
  await giveWay();
  const { begin } = require('./scene');
  await giveWay();
  await begin();
}
