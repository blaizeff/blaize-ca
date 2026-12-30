import { now } from './clock';

export const pointer = {
  x: -999,
  y: -999,
  ox: -999,
  oy: -999,
  vx: 0,
  vy: 0,
  t: -1e9,
  down: false,
  touch: false,
  in: false,
};
export const sinceMove = () => (now() - pointer.t) / 1000;
