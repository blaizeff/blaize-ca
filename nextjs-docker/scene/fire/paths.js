import { clamp, mix } from '@/page/math';
import { loop } from '@/scene/runtime';
import { delivery } from '@/scene/stops/send';
import { ember } from './ember';

export const overlaps = (a, b, m) => a[0] < b[2] + m && a[2] > b[0] - m && a[1] < b[3] + m && a[3] > b[1] - m;

/* The ember led by hand along a path, piece by piece: [seconds, where, how it is timed, what happens at its
   end, true: it leaves no trail]. 'where' gives a curve: from, two points that bend it, to. It is asked again
   every frame, so it stays right if the page moves. */
const cubicAt = (a, b, c, d, u) => {
  const m = 1 - u;
  return m * m * m * a + 3 * m * m * u * b + 3 * m * u * u * c + u * u * u * d;
};
export const EASE = {
  in: (p) => p * p * (1.6 - 0.6 * p),
  fall: (p) => {
    const q = Math.pow(p, 1.3);
    return q * q * (3 - 2 * q);
  },
  dart: (p) => p * p * (2.3 - 1.3 * p),
  out: (p) => 1 - (1 - p) * (1 - p),
  io: (p) => p * p * (3 - 2 * p),
  lin: (p) => p,
};
export let leading = null;
export function lead(path, end) {
  const L = (leading = { i: 0, t0: loop.clock, last: null, was: loop.clock });
  ember.script = L.go = () => {
    if (leading !== L) return null;
    let s = path[L.i];
    let p = (loop.clock - L.t0) / s[0];
    while (p >= 1) {
      L.t0 += s[0];
      L.i++;
      if (s[3]) s[3]();
      if (leading !== L) return null;
      if (L.i >= path.length) {
        leading = null;
        ember.script = null;
        if (end) end();
        return null;
      }
      s = path[L.i];
      p = (loop.clock - L.t0) / s[0];
    }
    const q = s[1]();
    const e = EASE[s[2]] ? EASE[s[2]](clamp(p, 0, 1)) : s[2](clamp(p, 0, 1));
    const x = cubicAt(q[0], q[2], q[4], q[6], e);
    const y = cubicAt(q[1], q[3], q[5], q[7], e);
    const d = Math.max(loop.clock - L.was, 0.004);
    ember.go = L.last
      ? [clamp((x - L.last[0]) / d, -2600, 2600), clamp((y - L.last[1]) / d, -2600, 2600)]
      : [ember.vx, ember.vy];
    L.last = [x, y];
    L.was = loop.clock;
    delivery.trail.push([x, y, loop.clock, 0.6, s[4] ? 0.001 : 0.55, 0.28]);
    return [x, y, 0, 1];
  };
}
export const stopLeading = () => {
  if (leading && ember.script === leading.go) ember.script = null;
  leading = null;
};
export const straight = (a, b) => [
  a[0],
  a[1],
  mix(a[0], b[0], 1 / 3),
  mix(a[1], b[1], 1 / 3),
  mix(a[0], b[0], 2 / 3),
  mix(a[1], b[1], 2 / 3),
  b[0],
  b[1],
];

/* The way from the writing up into the sky: along the line it sits on, then up or down where there are no
   words. Many places to turn are tried, with a wide turn and with tight ones, and the way that passes over
   the fewest words is taken; none that passes over the answer. Given back as a place for every share of the
   way. */
export const cubicPoints = (P, n) => {
  const out = [];
  for (let i = 0; i + 6 < P.length; i += 6) {
    for (let k = i ? 1 : 0; k <= n; k++) {
      out.push([
        cubicAt(P[i], P[i + 2], P[i + 4], P[i + 6], k / n),
        cubicAt(P[i + 1], P[i + 3], P[i + 5], P[i + 7], k / n),
      ]);
    }
  }
  return out;
};
export const evenly = (P) => {
  const L = [0];
  for (let i = 1; i < P.length; i++) {
    L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  }
  const f = (u) => {
    const s = clamp(u, 0, 1) * f.long;
    let i = 1;
    while (i < P.length - 1 && L[i] < s) i++;
    const k = clamp((s - L[i - 1]) / (L[i] - L[i - 1] || 1), 0, 1);
    return [mix(P[i - 1][0], P[i][0], k), mix(P[i - 1][1], P[i][1], k)];
  };
  f.long = L[L.length - 1];
  return f;
};
