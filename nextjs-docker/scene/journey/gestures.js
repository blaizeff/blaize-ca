import { isWritten } from '@/page/form';
import { clamp, mix } from '@/page/math';
import { state } from '@/page/state';
import { HAND } from '@/scene/journey/hand';
import { wake } from '@/scene/loop';
import { loop } from '@/scene/runtime';
import { canScroll } from './input';
import { atStop, depart, nextStop, rail } from './rail';
import { endSwing, springBack } from './swing';
import { view } from './view';

/* A wheel does not say where one gesture ends and the next begins, so it is worked out here, from the size of
   the events and the time between them. A flick swells and then only ever fades, for up to four seconds. New
   is: what comes after a pause, what turns round, what clearly swells again after it has faded, what does not
   fade at all, and every click of a wheel. */
const ear = {
  at: -1e9,
  s: 0,
  size: 0,
  lvl: 0,
  top: 0,
  low: 1e9,
  fall: false,
  up: 0,
  from: -1e9,
  clicks: -1e9,
  same: 0,
  run: 0,
  drops: 0,
  mixed: 0,
  beat: 0,
  was: 1e9,
};
export function hear(d, now) {
  const q = ear;
  const big = Math.abs(d);
  const s = Math.sign(d);
  const gap = now - q.at;
  const even = Math.abs(big - q.size) < 1;
  const pause = gap > 420;
  if (pause) q.run = q.drops = 0;
  /* mixed: how often the size has changed. That of a wheel stays the same from the first click on */
  if (gap > 100) q.mixed = 0;
  else if (!even) q.mixed++;
  if (big > q.size * 1.3 + 1) q.drops = 0;
  else if (big < q.size - 0.5) q.drops++;
  /* row: a trackpad, for the events come close together, or have faded step by step. On a machine that is
     busy they come further apart, but they still fade. */
  const row = q.run > 3 || (q.drops > 2 && gap < 100);
  q.same = even && gap > 30 ? q.same + 1 : 0;
  q.run = gap < 30 ? q.run + 1 : q.run;
  const click =
    big >= HAND.tick &&
    ((even && gap > 25 && q.mixed < 3 && (big > 30 || q.same > 1 || now - q.clicks < 1500)) ||
      (!row && big > 48 && gap > 60));
  /* events that come late come in one: such a one is not a rise */
  const eff = big / Math.max(1, Math.min(gap, 420) / 24);
  const rise = q.fall && now - q.from > 250 && eff > q.low * 1.8 + 3;
  q.up = rise ? q.up + 1 : 0;
  let steady = false;
  if (now - q.beat > 350) {
    steady = q.lvl > 5 && q.lvl >= q.was * 0.93;
    q.was = q.lvl;
    q.beat = now;
  }
  const anew = pause || (s !== q.s && big > 2) || q.up > 1;
  const fresh = click || anew || steady;
  if (click) q.clicks = now;
  if (click || anew) {
    Object.assign(q, {
      drops: 0,
      from: now,
      lvl: big,
      top: big,
      low: 1e9,
      fall: false,
      up: 0,
      beat: now,
      was: 1e9,
    });
  } else {
    q.lvl = mix(q.lvl, big, 0.4);
    q.top = Math.max(q.top, q.lvl);
    if (gap > 90 || q.lvl < q.top * 0.72) q.fall = true;
    if (q.fall) q.low = Math.min(q.low, (big + q.size) / 2);
  }
  q.at = now;
  q.size = big;
  q.s = s;
  return {
    click,
    fresh,
    steady: steady && !anew && !click,
    alone: gap > 70 && !click && !row && big >= HAND.tick,
  };
}

/* Wheel, trackpad and drag all come here, in pixels, forward positive. `g` is the drag it belongs to. */
export function feed(d, at, g) {
  const now = at || performance.now();
  rail.started = true;
  if (!d) return;
  if (g) {
    const first = !g.fed;
    g.fed = true;
    take(
      (d * HAND.need) / (clamp(view.height * HAND.finger, HAND.least, HAND.most) + HAND.slop),
      'touch',
      first,
      g,
    );
    return;
  }
  payClick(now);
  const q = hear(d, now);
  const since = now - rail.rolled;
  const s = Math.sign(d);
  /* since a page has scrolled: the front of a flick that began by scrolling it is still the same flick */
  const big = Math.abs(d);
  rail.tick = q.alone && big < HAND.click ? { s, owe: HAND.click - big, at: now } : null;
  take(
    q.click ? s * Math.max(big, HAND.click) : d,
    q.click ? 'wheel' : 'pad',
    q.fresh && since > (q.click || q.steady ? 600 : 350),
  );
}

/* what had to wait for its moment: an event that has stayed alone was a click of a wheel, and gets what it is
   worth; a key pressed just after landing */
const payClick = (now) => {
  const k = rail.tick;
  if (k && now - k.at > 75) {
    rail.tick = null;
    ear.clicks = k.at;
    take(k.s * k.owe, 'wheel', now - rail.rolled > 600);
  }
};
export function payDebts() {
  const now = performance.now();
  payClick(now);
  if (rail.key && now >= rail.till && atStop()) {
    const d = rail.key;
    rail.key = 0;
    keyPush(d);
  }
}
function take(d, by, fresh, g) {
  if (rail.ex) return;
  if (fresh) rail.same = false;
  /* what is left of a flick that began in the flight does nothing */
  if (atStop()) {
    if (!g && !rail.armed && !fresh) return;
    rail.armed = true;
    pull(d, by, fresh, g);
    return;
  }
  /* In the flight: the rest of the flick that began it changes nothing, but whoever goes on, with more
     clicks, another flick or the same finger, hurries it. Back works at once: slower, to a halt, and round.
     */
  const along = d * rail.dir;
  if (along > 0 && rail.same && !g) return;
  if (along > 0) hurry((Math.min(along, 110) / 110) * HAND.each);
  else {
    rail.push = Math.max(-1.7, Math.min(rail.push, 0) + (Math.max(along, -110) / 110) * 0.62);
    if (rail.push < -1.05) {
      rail.dir *= -1;
      rail.dest = nextStop(rail.t, rail.dir);
      rail.push = 0;
    }
  }
}
export const hurry = (k) => {
  rail.push = Math.min(HAND.hurry, rail.push + k);
};

/* The part that belongs to the hand, see hand.js. What comes in the same direction adds up, what
   comes back undoes it. A half-written message is not left by a stray scroll, one swipe or one flick: the
   second one goes. Once it is sent there is nothing to guard. */
const guarded = () => rail.dest === 3 && atStop() && isWritten() && !state.noteShown && !state.sending;
const threshold = () => (guarded() ? HAND.draft : HAND.need);

/* not in the first moment, not to before the start, and not with the finger that has only just come here */
const mayGo = (s, g) =>
  performance.now() >= rail.till &&
  !(s < 0 && rail.dest === 0) &&
  !(g && g.t0 < rail.restAt && s === rail.came);
function pull(d, by, anew, g) {
  const r = rail;
  const now = performance.now();
  const max = threshold();
  const old = now - r.heard > 1000 * HAND.keep;
  /* without motion nothing settles back, it only is forgotten */
  if (old) {
    if (state.reducedMotion) r.pull = 0;
    r.tot = r.pull;
    r.tries = 0;
  }
  r.heard = now;
  if (anew) {
    r.tries++;
    r.part = 0;
  }
  if (guarded() && by !== 'wheel') {
    d = Math.sign(d) * Math.min(Math.abs(d), Math.max(0, max * HAND.share - r.part));
    r.part += Math.abs(d);
  }
  if (r.tot * d < 0 && r.pull * d >= 0) r.tot = r.pull;
  r.tot += d;
  r.pull += d;
  if (r.tot * r.pull <= 0 || Math.abs(r.tot) < Math.abs(r.pull)) r.tot = r.pull;
  const s = Math.sign(r.pull);
  const may = mayGo(s, g);
  /* pulled back over the end of a page that is longer than the window: now it scrolls */
  if (s && s === Math.sign(d) && canScroll(s)) r.pull = r.tot = 0;
  if (may && Math.abs(r.tot) >= max) {
    goOn(s);
    return;
  }
  const lim = max * (now < r.till ? HAND.early[by] : 1);
  r.pull = clamp(r.pull, -lim, lim);
  if (!may) r.tot = clamp(r.tot, -lim * 0.95, lim * 0.95);
  if (!state.reducedMotion) {
    endSwing();
    Object.assign(r, { hand: true, by, down: by === 'touch', last: loop.clock });
  }
  wake();
}
const goOn = (s) => {
  rail.armed = false;
  rail.pull = 0;
  depart(s);
  rail.same = true;
  rail.leftAt = performance.now();
};
export const reachOf = (k, s) =>
  k || s < 0 ? HAND.reach[k][s > 0 ? 0 : 1] : Math.min(HAND.reach[0][0], view.startReach);

const easeNow = () => HAND.ease[rail.by === 'touch' && !rail.dest ? 'first' : rail.by];

/* where the hand has brought it, counted from the stop */
const leanNow = () => {
  const s = Math.sign(rail.pull);
  const x = Math.min(1, Math.abs(rail.pull) / threshold());
  const e = easeNow();
  return s * reachOf(rail.dest, s) * x * (e + (1 - e) * x);
};

/* and the other way round: the pull that would have brought it as far as u */
const pullTo = (u) => {
  const s = Math.sign(u);
  const x = Math.min(1, Math.abs(u) / reachOf(rail.dest, s));
  const e = easeNow();
  const share = Math.abs(1 - e) < 0.01 ? x : (Math.sqrt(e * e + 4 * (1 - e) * x) - e) / (2 * (1 - e));
  return s * share * threshold();
};

/* let go: with a quick flick it goes on, otherwise it springs back */
export function letGo(v, g) {
  if (!rail.hand || !rail.down) return;
  rail.down = false;
  rail.last = -1e9;
  const s = Math.sign(rail.pull);
  if (
    (!guarded() || rail.tries > 1) &&
    v * s > HAND.quick &&
    Math.abs(rail.pull) > HAND.need * 0.12 &&
    mayGo(s, g)
  ) {
    goOn(s);
  }
}
export function stepHand(r, dt) {
  r.free = !r.down && loop.clock - r.last > HAND.wait[r.by];
  if (r.free) {
    springBack(r, dt);
    /* whoever takes hold of it again does so where it is now */
    r.pull = pullTo(r.t - r.dest);
    if (Math.abs(r.t - r.dest) < 0.0003 && Math.abs(r.v) < 0.008) {
      Object.assign(r, { t: r.dest, v: 0, pull: 0, hand: false, free: false });
    }
    return;
  }
  r.side = 0;
  r.back = false;
  const to = r.dest + leanNow();
  const w = HAND[r.by];
  const t0 = r.t;
  const x = t0 - to;
  const q = (r.v + w * x) * dt;
  const e = Math.exp(-w * dt);
  r.t = to + (x + q) * e;
  r.v = (r.v - w * q) * e; /* a spring that never swings past, exact for any length of step */
  if (r.by !== 'touch' && Math.abs(r.v) > HAND.top) {
    r.v = Math.sign(r.v) * HAND.top;
    r.t = t0 + r.v * dt;
  }
}

/* a key is one push */
export function keyPush(d) {
  const early = performance.now() < rail.till;
  if (early) rail.key = d;
  if (guarded() || early) {
    pull(d * threshold() * HAND.share, 'wheel', true);
    rail.heard += early ? 0 : 3000;
  } else depart(d);
}
