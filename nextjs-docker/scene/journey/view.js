import { lowPower, smallScreen } from '@/scene/drawing/stage';

const fullPixelRatio = Math.min(window.devicePixelRatio || 1, lowPower ? (smallScreen ? 2.25 : 1.6) : 2);

/* What the scene and the page both stand on, in CSS pixels with y down: that is how a light can sit exactly on
   a word. journey/layout.js measures it anew whenever the window changes. */
export const view = {
  width: 2,
  height: 2,
  aspect: 1,
  /** So many pixels does one unit of the scene take up at a distance of one. */
  focal: 1000,
  /** How far the camera stands from the name at the start, and half the height of what it sees there. */
  distance: 10,
  need: 2.5,
  /** Drawn pixels to a pixel of the page: how many now, and how many at best. */
  pixelRatio: fullPixelRatio,
  fullPixelRatio,
  /** At the start: how far the first page moves under the hand and the camera with it. */
  startReach: 1,
  startPan: 0,
  /** The pages move with the hand itself, as on a phone. */
  hug: false,

  /** W: a wide window, T: a tablet, P: a phone, L: a phone on its side. */
  kind: 'W',
  wide: true,
  /** The one unit that sizes on the pages come from, and the size of the names of the stars. */
  unit: 14,
  nameSize: 17,
  emberScale: 1,
  /** Where the flame stands at the start, how many pixels a unit of the logo has there, and where each flight leads. */
  flameAtRest: [0, 0],
  unitAtRest: 5,
  ahead: [0, 0],
};
