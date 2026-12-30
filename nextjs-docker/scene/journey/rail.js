import { $, sections, site } from '@/page/dom';
import { clamp } from '@/page/math';
import { state } from '@/page/state';
import { TIME } from '@/page/timing';
import { later } from '@/scene/clock';
import { canvas } from '@/scene/drawing/stage';
import { HAND } from '@/scene/journey/hand';
import { draw, wake } from '@/scene/loop';
import { loop } from '@/scene/runtime';
import { stepHand } from './gestures';
import { skySpeed } from './camera';
import { leaveFocus } from './input';
import { pageOpacity } from './page-sync';
import { arrivesWith, fly, nextFlight, travelled } from './speed';
import { endSwing, startSwing, stopSwing, swings } from './swing';

/* hand: the scene is off its stop by the hand, and there is no trip. pull: how far, in pixels. tot: the same
   with what is remembered of the gestures before, see HAND.keep. by: touch, pad or wheel. down: a finger
   holds it. last: when it was moved last. free: it has been let go and
   springs back, side: from this side, back: and is on its way back from the other one. tries: gestures in a row.
   tick: an event that may be a wheel's click. key: a key pressed too early. came: which way it was going when
   it landed. */
/* over: how far the camera has swung past the stop where it has landed, see swing.js. What is drawn is at t + over;
   whoever asks where one is asks for t. pan: how far the start page goes up and down with the hand, 0 when it only
   comes back. */
/* live: 1 while the sky moves, 0 where there is something to read */
export const rail = {
  t: 0,
  v: 0,
  dest: 0,
  from: 0,
  dir: 1,
  push: 0,
  hand: false,
  pull: 0,
  by: 'pad',
  down: false,
  last: -1e9,
  free: false,
  side: 0,
  back: false,
  over: 0,
  pan: 1,
  part: 0,
  tot: 0,
  heard: -1e9,
  tries: 0,
  tick: null,
  key: 0,
  came: 1,
  armed: true,
  ex: null,
  off: 0,
  drift: 0,
  restAt: 0,
  till: 0,
  hide: 0,
  started: false,
  landed: 0,
  live: 1,
  same: false,
  leftAt: 0,
  rolled: -1e9,
  left: { t: 0, at: 0, 2: 0, 3: 0 },
};
export const atRest = () => !rail.ex && rail.dest === rail.t;
export const atStop = () => rail.hand || atRest();
export const nextStop = (t, d) =>
  d > 0 ? (t < 1.999 ? 2 : t < 2.999 ? 3 : 4) : t > 3.001 ? 3 : t > 2.001 ? 2 : 0;
export function depart(d) {
  rail.started = true;
  endSwing();
  leaveFocus(d);
  const at = rail.hand ? rail.dest : rail.t;
  if (atStop()) rail.from = at;
  if (state.reducedMotion) {
    jump(at < 1 && d < 0 ? 0 : nextStop(at, d));
    return;
  }
  /* there is nothing behind the start: it gives a little and comes back */
  if (d < 0 && at < 0.001) {
    Object.assign(rail, {
      hand: true,
      pull: -HAND.need,
      by: 'wheel',
      down: false,
      last: loop.clock - HAND.wait.wheel + 0.14,
    });
    wake();
    return;
  }
  rail.whole = d > 0 && rail.t < 0.5;
  rail.dir = d;
  rail.dest = nextStop(at, d);
  rail.push = 0;
  rail.hand = rail.down = false;
  rail.pull = rail.tot = rail.key = 0;
  rail.ex = null;
  rail.hide = 0;
  wake();
}

/* A stop is there to be seen: for a moment after landing the hand moves it, but cannot leave it yet. */
export function land() {
  /* whoever comes back finds a page at its top */
  [2, 3].forEach((k) => {
    if (k !== rail.t) sections[k].scrollTop = 0;
  });
  rail.restAt = performance.now();
  rail.till = rail.restAt + 1000 * TIME.rest;
  rail.armed = rail.hand = rail.down = false;
  rail.came = rail.dir;
  rail.pull = rail.tot = rail.push = rail.key = 0;
  rail.landed = 1;
  if (rail.t === 2 && rail.whole) {
    rail.whole = false;
    later(1.2, nextFlight, 'turn');
  }
}

/* a second finger has come down, so it was never a swipe: what the first one began is taken back */
export function takeBack() {
  if (state.reducedMotion) {
    if (jumpTimer || performance.now() - rail.restAt < 500) jump(rail.from);
    return;
  }
  if (rail.hand) {
    rail.down = false;
    rail.last = -1e9;
    return;
  }
  if (atRest() || rail.ex || performance.now() - rail.leftAt > 700 || Math.abs(rail.t - rail.from) > 0.5) {
    return;
  }
  rail.dir = Math.sign(rail.from - rail.dest);
  rail.dest = rail.from;
  rail.push = 0;
}

/* straight there, skipping what lies between. The cut is inside the warp, where one patch of stars is as good
   as another. */
export function express(to, ms, wait) {
  endSwing();
  const t = rail.t;
  let a;
  if (to === 3) {
    a =
      t < 1.08
        ? [
            [t, 1.08],
            [2.42, 3],
          ]
        : t < 1.9
          ? [
              [t, t + 0.05],
              [2.42, 3],
            ]
          : t <= 3.001
            ? [[t, 3]]
            : [
                [t, 4],
                [0, 1.08],
                [2.42, 3],
              ];
  } else if (to === 2) {
    a =
      t < 1.7
        ? [
            [t, Math.max(t + 0.03, 1.08)],
            [1.72, 2],
          ]
        : [[t, 2]];
  } else {
    a =
      t < 1.9
        ? [
            [t, Math.max(t + 0.05, 1.08)],
            [3.14, 4],
          ]
        : t < 2.9
          ? [
              [t, t + 0.06],
              [3.14, 4],
            ]
          : [[t, 4]];
  }
  let sum = 0;
  a.forEach((s) => {
    sum += s[1] - s[0];
  });
  /* what could be read on leaving, see syncPage() */
  rail.left = {
    t,
    at: loop.clock,
    2: Math.max(0, pageOpacity[2]),
    3: Math.max(0, pageOpacity[3]),
  };
  rail.ex = { a, sum, t0: performance.now() + (wait || 0), ms: ms || 1350, to };
  rail.dest = to;
  rail.dir = 1;
  rail.push = rail.pull = rail.tot = rail.key = 0;
  rail.hand = rail.down = false;
  rail.hide = to;
  rail.started = true;
  wake();
}
export function stepRail(dt) {
  const r = rail;
  const was = r.t;
  const held = r.hand && !r.ex;
  if (r.ex) {
    const p = clamp((performance.now() - r.ex.t0) / r.ex.ms, 0, 1);
    /* faster and faster for half the time, then slower, down to the speed that is left for the swing */
    const s = r.ex.ms / 1000;
    const end = (r.ex.end ??= swings() ? arrivesWith(r.ex.to, 1) : 0);
    const top = (2 * r.ex.sum) / s - end / 2;
    const q = p - 0.5;
    let d = p < 0.5 ? top * s * p * p : s * (top / 4 + top * q + (end - top) * q * q);
    let i = 0;
    while (i < r.ex.a.length - 1 && d > r.ex.a[i][1] - r.ex.a[i][0]) {
      d -= r.ex.a[i][1] - r.ex.a[i][0];
      i++;
    }
    if (r.ex.i === undefined) r.ex.i = 0;
    while (r.ex.i < i) {
      r.off += travelled(r.ex.a[r.ex.i][1]) - travelled(r.ex.a[r.ex.i + 1][0]);
      r.ex.i++;
    }
    r.t = r.ex.a[i][0] + d;
    r.v = (r.ex.sum / r.ex.ms) * 1000 * (p < 0.5 ? 4 * p : 4 * (1 - p)) * 0.5;
    if (p >= 1) {
      r.t = r.ex.to;
      r.v = r.ex.end;
      r.late = Math.min(dt, (performance.now() - r.ex.t0 - r.ex.ms) / 1000);
      r.ex = null;
    }
  } else if (held) stepHand(r, dt);
  else if (r.dest !== r.t) {
    r.push *= Math.exp(-dt / (r.push > 0 ? HAND.lasts : 0.5));
    fly(r, dt, swings());
  } else r.v = 0;
  if (r.t === r.dest && was !== r.t && !held) {
    let v = r.v;
    if (r.t >= 4) {
      r.t = r.dest = 0;
      r.off += travelled(4) - travelled(0);
      v *= skySpeed();
    }
    r.v = 0;
    if (v && swings()) startSwing(r.t, v, r.late);
    r.hide = 0;
    r.ex = null;
    land();
  }
  r.pan = r.t ? r.pan + ((r.hand || r.dest ? 1 : 0) - r.pan) * (1 - Math.exp(-dt / 0.07)) : 1;
  r.live += ((r.t && atRest() ? 0 : 1) - r.live) * (1 - Math.exp(-dt / 0.5));
  r.drift += dt * 0.22 * r.live;
}

/* reduced motion: a cut between composed stills, through a quick fade */
export let jumpTimer = 0;
export function jump(to) {
  const t2 = to === 4 ? 0 : to;
  if (t2 === rail.t && !jumpTimer) return;
  rail.dest = t2;
  rail.hide = 0;
  clearTimeout(jumpTimer);
  site.classList.add('cut');
  canvas.style.transition = 'opacity .17s ease';
  canvas.style.opacity = '0';
  $('#names').style.opacity = '0';
  jumpTimer = setTimeout(() => {
    jumpTimer = 0;
    rail.t = rail.dest;
    rail.v = 0;
    stopSwing();
    land();
    draw(0);
    canvas.style.opacity = '';
    $('#names').style.opacity = '';
    site.classList.remove('cut');
  }, 190);
  wake();
}
export function goTo(stop) {
  if (state.reducedMotion) {
    jump(stop);
    return;
  }
  if (rail.dest === stop && atStop()) return;
  if (stop === 2 && rail.t > 2) turnBack(2);
  else express(stop, 1000 * TIME.toForm);
}
export const turnBack = (to) => {
  endSwing();
  Object.assign(rail, { ex: null, hide: 0, dir: -1, dest: to, push: 0, pull: 0, hand: false, down: false });
  rail.started = true;
  wake();
};

/* the stop one is at, or on the way to */
export const currentStop = () => {
  const t = atRest() ? rail.t : rail.dest;
  return t < 1 || t > 3.5 ? 0 : t < 2.5 ? 2 : 3;
};
