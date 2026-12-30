import { mix, smoothstep } from '@/page/math';
import { flameUniforms } from '@/scene/drawing/flame';
import { gateMesh } from '@/scene/drawing/gate';
import { lightUniforms, startGroup } from '@/scene/drawing/name';
import { UNIT, flameOrigin, heart } from '@/scene/drawing/outline';
import { camera, vec3 } from '@/scene/drawing/stage';
import { ember } from '@/scene/fire/ember';
import { panned, vanishingPoint } from './layout';
import { rail } from './rail';
import { runningTotal } from './running-total';
import { view } from './view';

/* The way home: from 3 to 4. The ember flies ahead until it is a point of light, and that point is
   a flame: the same one as on the start page, met from far off. It grows by the same share every moment, and
   parts exactly as the first one does. The start page is already there behind it, some way further on, so it
   is small in the opening and still comes nearer when the flame has gone by. Three things follow from t:
   sky.at     the start page's own t. 0: at rest. Below 0: from further off. Above 0: going in. gate       the
   flame ahead, or null: u is its own t, counted as on the first flight (0: as large as at rest, 1: flown
   through) The start is drawn first, just as at rest, then the sky one is still in is laid over it with the
   opening left out, see draw(). When the flame has gone by, only the start is left, so the last picture of
   the way and the first at rest are drawn by the same lines. */
/* where the flame is first seen and where it has gone by; how high it is then, in pixels; how far off the
   start is when the flame has just parted, so that the whole word is inside from the first moment it can be
   made out, and which u of the flame that is; from where on the start is drawn */
export const WAY = {
  from: 3.09,
  gone: 3.86,
  small: 9,
  back: 1.12,
  /* so much of the way in is made evenly. The rest slows down, and this is what the swing takes over. */
  even: 0.55,
  at: 0.28,
  sees: 3.42,
};
const approach = runningTotal(
  [
    [0, 0],
    [0.1, 1.15],
    [0.5, 1.1],
    [0.66, 0.74],
    [1, 0.82],
  ],
  400,
  0,
  1,
);
const approachEnd = approach(1); /* it slows a little for the opening */
let gateStart = -1;
/* the flame's own t where it is first seen, and where on the way it has just parted: both depend on how large
   it is in this window */
let gateParts = 3.54;
const gateAt = (t) => mix(gateStart, 1, approach((t - WAY.from) / (WAY.gone - WAY.from)) / approachEnd);
export function fitWayHome() {
  gateStart = Math.log10(WAY.small / (21 * view.unitAtRest)) / 1.02;
  let a = WAY.from;
  let b = WAY.gone;
  for (let i = 0; i < 20; i++) {
    const m = (a + b) / 2;
    if (gateAt(m) < WAY.at) a = m;
    else b = m;
  }
  gateParts = a;
}

/* how the flame parts, for its own t. One flame, one opening, at both ends of the way. */
export const parted = (u) => ({
  open: smoothstep(0.13, 0.6, u),
  swell: 1 + 0.5 * smoothstep(0.16, 0.6, u) + 4.2 * Math.pow(smoothstep(0.42, 1, u), 1.5),
  heat: 1 - 0.72 * smoothstep(0.74, 0.95, u),
  a: 1 - smoothstep(0.93, 0.99, u),
  glow: (1 - 0.75 * smoothstep(0.13, 0.6, u)) * (1 - smoothstep(0.6, 0.95, u)),
  rim: 0.2 * smoothstep(0.13, 0.6, u) * (1 - smoothstep(0.62, 0.98, u)),
});
/* how the start page comes nearer, 0 where it rests; p: 1 where the flame has just parted, 0 at the end */
const wayIn = (p) => -WAY.back * (WAY.even * p + (1 - WAY.even) * p ** 3);
/** how fast that is at the end, for so much of t */
export const skySpeed = () => (WAY.back * WAY.even) / (4 - gateParts);
export const sky = { at: 0, seen: true };
export let gate = null;
const scratch = vec3();
const toScreen = (v) => {
  scratch.copy(v).project(camera);
  return [(scratch.x * 0.5 + 0.5) * view.width, (0.5 - scratch.y * 0.5) * view.height];
};
export let flamePoint = [0, 0];
export let unitSize = 5;
export const parallax = [0, 0]; /* the flame on the i, and one logo unit there, in pixels */

/* put the camera and the start page in place. It looks straight ahead the whole way and only ever goes
   forward along t. */
export function placeCamera() {
  const t = rail.t;
  const home = t > 1.05;
  const parx = parallax[0] * 0.26;
  const pary = parallax[1] * 0.17;
  sky.at = home ? wayIn(Math.max(0, 4 - Math.max(t, WAY.sees)) / (4 - gateParts)) : t + rail.over;
  sky.seen = home ? t > WAY.sees : t < 1;
  const s = Math.pow(10, sky.at * 1.02);
  const D = (view.distance - flameOrigin.z) / s;
  /* from further off everything draws together toward the point ahead */
  const f =
    sky.at > 0
      ? vanishingPoint(sky.at)
      : [mix(view.ahead[0], view.flameAtRest[0], s), mix(view.ahead[1], view.flameAtRest[1], s)];
  if (!home) f[1] += panned(t) * rail.pan;
  camera.position.set(
    flameOrigin.x - ((f[0] - view.width / 2) / view.focal) * D + (parx * D) / 10,
    flameOrigin.y + ((f[1] - view.height / 2) / view.focal) * D + (pary * D) / 10,
    flameOrigin.z + D,
  );
  camera.near = (0.02 * view.distance) / s;
  camera.far = (16 * view.distance) / s;
  const mx = flameOrigin.x - ((f[0] - view.width / 2) / view.focal) * D;
  const my = flameOrigin.y + ((f[1] - view.height / 2) / view.focal) * D;
  camera.lookAt(mx, my, flameOrigin.z);
  /* what is in the middle of the window */ camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  startGroup.visible = sky.seen;
  unitSize = (UNIT * view.focal) / D;
  lightUniforms.uCam.value.copy(camera.position);
  lightUniforms.uPar.value.set(parx, pary);
  sky.f = f;
  sky.s = s;
  scratch.set(flameOrigin.x, flameOrigin.y, 0.1);
  flamePoint = toScreen(scratch);
  /* the flame ahead starts where the ember is, and ends up straight in front */
  gate = null;
  /* the opening is a little to the left of the flame's heart, and one flies through its middle. on: how far
     it has taken over from the ember */
  if (t > WAY.from && t < WAY.gone) {
    const u = gateAt(t);
    const k = smoothstep(WAY.from + 0.06, WAY.from + 0.22, t);
    gate = Object.assign(parted(u), {
      u,
      u0: gateStart,
      x: mix(ember.x, view.ahead[0], k),
      y: mix(ember.y, view.ahead[1], k),
      unit: view.unitAtRest * Math.pow(10, u * 1.02),
    });
    gate.x += 2.1 * gate.unit * gate.swell * smoothstep(0.08, 0.28, u);
    gate.on = smoothstep(WAY.from, WAY.from + 0.07, t);
    gate.a *= gate.on;
  }
  gateMesh.visible = !!gate;
  if (gate) {
    const w = (camera.position.z - 0.075) / view.focal;
    const k = (gate.unit * w) / UNIT;
    gateMesh.scale.setScalar(k);
    gateMesh.position.set(
      mx + (gate.x - view.width / 2) * w - flameOrigin.x * k,
      my - (gate.y - view.height / 2) * w - flameOrigin.y * k,
      0.075 - 0.075 * k,
    );
  }
}

/* logo units to pixels and back, wherever the flame is just now */
export const logoToScreen = (x, y) => [
  flamePoint[0] + (x - heart[0]) * unitSize * flameUniforms.uBl.value,
  flamePoint[1] + (y - heart[1]) * unitSize * flameUniforms.uBl.value,
];
export const screenToLogo = (x, y) => [
  heart[0] + (x - flamePoint[0]) / unitSize / flameUniforms.uBl.value,
  heart[1] + (y - flamePoint[1]) / unitSize / flameUniforms.uBl.value,
];
