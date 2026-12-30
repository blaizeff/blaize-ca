import { clamp, mix, smoothstep } from '@/page/math';
import { TIME } from '@/page/timing';
import { skySpeed } from './camera';
import { rail } from './rail';
import { runningTotal } from './running-total';
import { SWING } from './swing';

/* The flight from the start to the middle page. TIME.flight stretches the curve below, and the stars get as much more
   way to go, so that they always stream by at the same pace. */
const STEP = 1 / 240;
let flightPace = 1; /* 1: as drawn here, 1.5: in two thirds of the time */
const travelCurve = (k) =>
  runningTotal(
    [
      [0, 1 / k],
      [0.3, 7 / k],
      [0.7, 16 / k],
      [1, 18.5 / k],
      [1.98, 18.5 / k],
      [2.3, 14],
      [3, 13],
      [3.2, 30],
      [3.8, 30],
      [4, 12],
    ],
    640,
    0,
    4,
  );
export let travelled = travelCurve(flightPace); /* how far the stars have gone by */
/* how fast each part goes */
const CRUISE = [
  [0, 1],
  [0.6, 1.05],
  [1, 0.9],
  [1.98, 0.9],
  [2.2, 1.6],
  [2.9, 1.6],
  [3.04, 0.56],
  [3.8, 0.5],
  [4, 0.5],
];
let homePace = 1; /* the same for the way home: see beyond in the table of durations */
const cruise = (t) => {
  let i = 0;
  while (i < CRUISE.length - 2 && t > CRUISE[i + 1][0]) i++;
  return (
    mix(CRUISE[i][1], CRUISE[i + 1][1], smoothstep(CRUISE[i][0], CRUISE[i + 1][0], t)) *
    (t < 2 ? flightPace : t > 3 ? homePace : 1)
  );
};

/* the speed that is left at a stop, for the swing past it */
export const arrivesWith = (dest) =>
  dest === 4 ? SWING.start / skySpeed() : dest ? SWING.page : SWING.start;

/* Coming to a stop: slower and slower. With a swing it flies as if the rest point were a little further on, and passes
   the real one with some speed left. Without one it does end there, and softly. */
const stopping = (dest, d, dir, swung) => {
  const a = dest === 4 ? 1.55 * homePace : dest === 2 && dir > 0 ? 1.924 * flightPace : 3.2;
  const beyond = swung ? (arrivesWith(dest) / a) ** 1.5 : 0;
  return a * Math.pow(Math.max(0, d) + beyond, 2 / 3) + (swung ? 0 : 0.004);
};
/* how closely the speed follows, in seconds: slowing down and speeding up */
const SLOWER = 0.05;
const FASTER = 0.14;
export function fly(r, dt, swung) {
  const d = r.dest - r.t;
  const k = r.push > 0 ? 1 + r.push : Math.max(0.1, 1 + r.push);
  /* a little ahead of time, because the speed follows late */
  const ahead = swung ? Math.abs(r.v) * SLOWER : 0;
  const stop = stopping(r.dest, Math.abs(d) - ahead, r.dir, swung) * (1 + 0.5 * Math.max(0, r.push));
  const want = Math.sign(d) * Math.min(cruise(r.t) * k * (r.dir < 0 ? 1.7 : 1), stop);
  r.v += (want - r.v) * (1 - Math.exp(-dt / (r.v * d > 0 && stop < Math.abs(r.v) ? SLOWER : FASTER)));
  r.t += r.v * dt; /* it takes over the speed the hand gave it, and only the landing is firm */
  const past = (r.t - r.dest) * d > 0;
  if (past || (!swung && Math.abs(r.dest - r.t) < (r.dest === 4 ? 0.00004 : 0.0012))) {
    r.late = past && swung ? (r.t - r.dest) / r.v : 0;
    r.t = r.dest;
    if (!swung) r.v = 0;
  }
}

/* where an undisturbed flight is after so many seconds */
let charted = [];
export let wordsIn = [1.7, 1.9];
export let flights = 0; /* turn: how many whole flights there have been */
const chart = () => {
  const r = { t: 0, v: 0, dest: 2, dir: 1, push: 0 };
  charted = [0];
  while (r.t < 2 && charted.length < 2000) {
    fly(r, STEP, true);
    charted.push(r.t);
  }
  /* with the last of the words there the camera is as well: it swings with all of them */
  const q = flights ? TIME.later / TIME.flight : 1;
  const there = charted.length * STEP;
  wordsIn = [
    after(Math.min((TIME.words - TIME.fade * 0.75) * q, there - TIME.fade)),
    after(Math.min((TIME.words + TIME.fade * 0.25) * q, there - 0.02)),
  ];
};
export const after = (s) => {
  const f = clamp(s / STEP, 0, charted.length - 1);
  const i = Math.min(charted.length - 2, f | 0);
  return mix(charted[i], charted[i + 1], f - i);
};
/* how long the way takes at the pace that is set, and the pace at which it takes so many seconds, with the swing */
const timed = (t, dest) => {
  const r = { t, v: 0, dest, dir: 1, push: 0 };
  let n = 0;
  while (r.t < dest && n++ < 2000) fly(r, STEP, true);
  return n * STEP;
};
const fitFlight = (seconds) => {
  for (let i = 0; i < 4; i++) flightPace *= timed(0, 2) / (seconds - SWING.time);
  travelled = travelCurve(flightPace);
  chart();
};
/** For this window: how far off the start stands on the way home depends on it. */
export function fitFlights() {
  if (!charted.length) fitFlight(TIME.flight);
  for (let i = 0; i < 4; i++) homePace *= timed(3, 4) / (TIME.beyond - SWING.time);
}

/* once it has been seen, the flight takes less time, over a shorter way */
export function nextFlight() {
  const s = travelled(rail.t);
  flights++;
  fitFlight(TIME.later);
  rail.off += s - travelled(rail.t);
}
