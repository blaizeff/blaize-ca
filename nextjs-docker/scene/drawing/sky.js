import { clamp, mix, smoothstep } from '@/page/math';
import { state } from '@/page/state';
import { TIME } from '@/page/timing';
import { WAY, flamePoint, parallax, sky, unitSize } from '@/scene/journey/camera';
import { vanishingPoint } from '@/scene/journey/layout';
import { rail } from '@/scene/journey/rail';
import { travelled } from '@/scene/journey/speed';
import { view } from '@/scene/journey/view';
import { loop } from '@/scene/runtime';
import { flameUniforms } from './flame';
import {
  NIGHT,
  ROUND,
  night,
  nightThrough,
  nightUniforms,
  veil,
  veilUniforms,
  windowUniforms,
} from './night';
import { camera } from './stage';
import { DEPTH, keepStars, starUniforms, stars, stepCrowd } from './stars';

/* By this t the start page's own stars have all flown past, and those of the deep are the only ones. */
const NIGHT_GONE = 1.04;
/* a stroke is as long as the way of so many seconds, in the start page's sky and in the deep, where it is never
   longer than so many units */
const STROKE = 0.105;
const LONGEST = 3.6;
/* on the way home they are seen from far off, and hardly draw out: a calm sky in the opening */
const STROKE_HOME = 0.025;
/* what the start page's stars did last: how far they had gone by, where the camera was, and how fast both went */
const last = { go: 0, z: 0, seen: false, goes: 0, moves: 0 };
let calm = 1;
let starCount = 0;

/* the start page's stars go past the camera, or it comes nearer to them from far off, on the way home */
function moveNight(t, dt) {
  const seen = sky.at < 0 || t < NIGHT_GONE;
  const whole = travelled(NIGHT_GONE);
  const go = travelled(clamp(sky.at, 0, NIGHT_GONE)) / whole;
  const z = camera.position.z;
  if (!seen || !last.seen || state.reducedMotion) last.goes = last.moves = 0;
  else if (dt > 0) {
    const f = 1 - Math.exp(-dt / 0.12);
    last.goes += (Math.min(Math.abs(go - last.go) / dt, LONGEST / STROKE / whole) - last.goes) * f;
    last.moves += (Math.min(Math.abs(z - last.z) / dt, 240) - last.moves) * f;
  }
  Object.assign(last, { go, z, seen });
  nightUniforms.uGo.value = go;
  nightUniforms.uTail.value = last.goes * STROKE;
  nightUniforms.uBack.value = last.moves * STROKE_HOME;
  nightUniforms.uFoe.value.set(sky.f[0], sky.f[1]);
  nightThrough.visible = t > 0.12 && t < NIGHT_GONE;
  night.geometry.instanceCount = sky.at < 0 ? NIGHT + ROUND : starCount;
}
/* On the way home the deep is left behind for good: as the flame ahead comes nearer, so do its stars, faster and
   faster, until the last one has gone by and there are only those of the start page, which were there all the time. */
const LEAVE = { from: 3.3, till: 3.93, nearer: 5.4, longest: 0.07 };
const leaving = { nearer: 0, rush: 0 };
function leaveDeep(t, dt) {
  const nearer = LEAVE.nearer * clamp((t - LEAVE.from) / (LEAVE.till - LEAVE.from), 0, 1) ** 1.8;
  if (state.reducedMotion || t < 3) leaving.rush = 0;
  else if (dt > 0) {
    const rate = Math.min((Math.abs(nearer - leaving.nearer) / dt) * STROKE, LEAVE.longest);
    leaving.rush += (rate - leaving.rush) * (1 - Math.exp(-dt / 0.12));
  }
  leaving.nearer = nearer;
  starUniforms.uPast.value = Math.exp(nearer);
  starUniforms.uRush.value = leaving.rush;
}
export function showSky(t, dt) {
  moveNight(t, dt);
  leaveDeep(t, dt);
  stepCrowd(dt);
  /* they stir as soon as one leaves, and settle slowly while one reads */
  const flying = loop.speed > 6 || (t > 0.1 && t < 1.9);
  calm = state.reducedMotion ? 1 : clamp(calm + dt * (flying ? -1 / TIME.stir : 1 / TIME.settle), 0, 1);
  starUniforms.uCalm.value = smoothstep(0, 1, calm);
  veil.visible = t > 0.12 && t < WAY.gone;
  if (!veil.visible) return;
  /* the haze lies still at a stop. Where it turns over from one page to the next it is at its faintest. */
  const two = smoothstep(1.68, 1.95, t) * (1 - smoothstep(2.12, 2.42, t));
  const three = smoothstep(2.58, 2.9, t) * (1 - smoothstep(3.03, 3.35, t));
  veilUniforms.uA.value = Math.max(
    two * HAZE.pages[0],
    three * HAZE.pages[1],
    mix(HAZE.first, HAZE.way, smoothstep(0.7, 1.3, t)) * (1 - smoothstep(2.12, 2.42, t)),
    HAZE.way * smoothstep(2.58, 2.9, t),
  );
  veilUniforms.uNear.value =
    t < 2.5 ? 1 + 0.55 * Math.max(0, t - 2) + 0.3 * smoothstep(0.12, 2, t) - 0.3 : 1 + 0.5 * (t - 3);
  veilUniforms.uTurn.value = t < 2.5 ? 1 : -1;
}
/* how bright the haze is, against the start page: behind each page, in the first opening and on the way */
const HAZE = { pages: [0.72, 0.5], first: 0.8, way: 0.3 };
/* behind a page there is one star to so many square pixels: fewer in a wide window, which sees more of the deep */
const EACH = 1320;

/* the sky fills any window, with a little to spare for when the view shifts */
export function fitNight() {
  const k = (view.height / 2 / view.focal) * 1.12;
  nightUniforms.uSpan.value.set(k * view.aspect, k);
  nightUniforms.uDist.value = view.distance;
  nightUniforms.uGrow.value = clamp(Math.min(view.width, view.height) / 900, 0.92, 1.6);
  nightUniforms.uFew.value = starCount = Math.round(
    NIGHT * clamp(Math.sqrt((view.width * view.height) / 1.6e6), 0.78, 1),
  );
  starUniforms.uAsp.value = clamp(view.aspect / 1.55, 0.36, 1.12);
  keepStars((view.width * view.height) / EACH / clamp(view.aspect, 1, 1.5), view.width, view.height);
}

/* the stars as they are at t, when so much of the way has gone by; g: the flame ahead covers them */
export function placeStars(t, s, g) {
  const F = vanishingPoint(t);
  starUniforms.uTail.value = clamp(loop.speed * STROKE, 0, LONGEST);
  starUniforms.uTw.value = 0.2 * rail.live;
  starUniforms.uFoe.value.set(F[0], F[1]);
  starUniforms.uS.value = (s + rail.drift) % DEPTH;
  starUniforms.uPar.value.set(parallax[0] * -26, parallax[1] * 18);
  stars.visible = t > 0.12;
  starUniforms.uOpen.value = g ? g.open : flameUniforms.uOpen.value;
  starUniforms.uBl.value = g ? g.swell : flameUniforms.uBl.value;
  stars.renderOrder = g ? 5 : 20;
  veilUniforms.uFoe.value.set(F[0], F[1]);
  /* The start page is seen through the opening of a flame, and on the first flight so is the deep. On the way home the
     deep is on this side of it, and only its haze ends there. */
  const w = windowUniforms.uWin.value;
  if (g) w.set(g.x, g.y, g.unit, 2);
  else if (t < 0.985) w.set(flamePoint[0], flamePoint[1], unitSize, 1);
  else w.w = 0;
  starUniforms.uWin.value.copy(w);
  if (g) starUniforms.uWin.value.w = 0;
}
