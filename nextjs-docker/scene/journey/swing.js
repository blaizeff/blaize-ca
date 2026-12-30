import { state } from '@/page/state';
import { fieldInUse } from './input';
import { rail } from './rail';
import { view } from './view';

/* The camera does not stop dead. It comes to a stop with some speed left, carries it a little past the rest point and
   comes back in one swing. All the numbers of it are here; what is counted along the way is in t, see rail.js. */
export const SWING = {
  /* seconds, from the rest point and back to it */
  time: 0.48,
  /* the speed that is left at the rest point, in t a second: at the middle page and the form, and at the start. How far
     it swings follows from it, about a sixteenth of it: 2 % in size on a wide window. */
  page: 0.26,
  start: 0.145,
  /* whoever hurries arrives faster, and swings further by up to this factor */
  most: 1.25,
  /* how the words of a page come in and swing. grow: in size, for so much of t; deep: how much of t has an effect at
     all, so that they never come from far. */
  grow: 1.3,
  deep: 0.12,
  /* in a narrow window they hardly grow and come from below instead, by this share of what the hand can do, see along
     in hand.js */
  growNarrow: 0.75,
  shift: 0.62,
  /* a small pull that is let go: how fast the spring is, and how firm. 1 would never swing past. In a narrow window the
     same pull moves the page further, so it is firmer there. */
  spring: 10,
  firm: 0.6,
  firmNarrow: 0.72,
  /* what is left of a swing when a hand or a field takes over is gone in about three times so many seconds */
  gone: 0.035,
  /* a thing that moves by itself can only be pressed when it will move by no more than so many pixels */
  still: 3,
};

/** Is there a swing at all? Not without motion, and not under someone who is writing. */
export const swings = () => !state.reducedMotion && !fieldInUse();

/* One swing, over at p = 1, with no speed and no force left. Its slope at 0 is 1, so it begins as fast as the flight
   ends. */
const shape = (p) => p * (1 - p) ** 2.5;
const slope = (p) => (1 - p) ** 1.5 * (1 - 3.5 * p);

/* at: the stop. p: how much of its time has gone by. v: the speed it began with, or, in what is left of one that was
   ended, the speed now. */
const swing = { at: 0, p: 1, v: 0, ended: false };
export const swingAt = () => swing.at;

/** The camera passes the rest point of a stop. @param ago  in seconds: a frame is never there on time */
export function startSwing(at, v, ago) {
  const fastest = SWING.most * (at ? SWING.page : SWING.start);
  Object.assign(swing, { at, v: Math.max(-fastest, Math.min(fastest, v)), p: 0, ended: false });
  stepSwing(ago);
}
export function stepSwing(dt) {
  if (swing.p >= 1) return;
  if (!swings()) endSwing();
  if (swing.ended) {
    const w = 1 / SWING.gone;
    const q = (swing.v + w * rail.over) * dt;
    const e = Math.exp(-w * dt);
    rail.over = (rail.over + q) * e;
    swing.v = (swing.v - w * q) * e;
    if (Math.abs(rail.over) < 0.0002) stopSwing();
    return;
  }
  swing.p += dt / SWING.time;
  if (swing.p >= 1) stopSwing();
  else rail.over = swing.v * SWING.time * shape(swing.p);
}
/** Something else moves the camera now. What is left dies away under it, without a jump. */
export function endSwing() {
  if (swing.p >= 1 || swing.ended) return;
  swing.v *= slope(swing.p);
  swing.ended = true;
}
export function stopSwing() {
  swing.p = 1;
  rail.over = 0;
}
/** It is past its furthest point and on the way back, or there is none. */
export const swingEnds = () => swing.p >= 1 || swing.ended || swing.p > 1 / 3.5;

/** Let go by the hand: a spring back to the stop that passes it once, a little. Exact for any length of step. */
export function springBack(r, dt) {
  const w = SWING.spring;
  const x = r.t - r.dest;
  /* on the way back from the other side it is firm, and ends there */
  if (!r.side) r.side = Math.sign(x);
  if (x * r.side < 0 && r.v * r.side > 0) r.back = true;
  if (r.back) {
    const q = (r.v + w * x) * dt;
    const e = Math.exp(-w * dt);
    r.t = r.dest + (x + q) * e;
    r.v = (r.v - w * q) * e;
    return;
  }
  const z = view.hug ? SWING.firmNarrow : SWING.firm;
  const wd = w * Math.sqrt(1 - z * z);
  const b = (r.v + z * w * x) / wd;
  const e = Math.exp(-z * w * dt);
  const c = Math.cos(wd * dt);
  const s = Math.sin(wd * dt);
  r.t = r.dest + e * (x * c + b * s);
  r.v = e * ((b * wd - z * w * x) * c - (x * wd + z * w * b) * s);
}
