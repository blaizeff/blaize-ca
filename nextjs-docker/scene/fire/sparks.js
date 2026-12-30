import { clamp, mix, smoothstep } from '@/page/math';
import { state } from '@/page/state';
import { between } from '@/scene/clock';
import { lights } from '@/scene/drawing/lights';
import { shared } from '@/scene/drawing/stage';
import { loop } from '@/scene/runtime';

/* nothing that burns may cross a word: how clear a point is of every piece of text on screen. own: the box it comes
   from, whose words do not count. */
export const clearOfWords = (x, y, pad, own) => {
  let m = 1;
  const R = shared.uRect.value;
  const n = shared.uRectN.value;
  for (let i = 0; i < n && m > 0.01; i++) {
    const r = R[i];
    if (own && r.x < own[2] && r.z > own[0] && r.y < own[3] && r.w > own[1]) continue;
    const dx = Math.max(r.x - x, x - r.z, 0);
    const dy = Math.max(r.y - y, y - r.w, 0);
    if (dx < 14 && dy < 14) m *= smoothstep(1, pad || 9, Math.hypot(dx, dy));
  }
  return m;
};

/* Sparks: few, thin, short-lived */
export const sparks = [];
export const spark = (x, y, vx, vy, life, r, heat, o) => {
  if (sparks.length < 110 && !state.reducedMotion) {
    sparks.push(
      Object.assign(
        { x, y, vx, vy, a: 0, life, r, heat, drag: 1.6, rise: 46, free: 0, wob: Math.random() * 9 },
        o || {},
      ),
    );
  }
};
export function stepSparks(dt, F, flow) {
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.a += dt;
    if (s.a < 0) continue; /* it has not left yet */
    if (s.a >= s.life) {
      sparks.splice(i, 1);
      if (s.done) s.done();
      continue;
    }
    const k = s.a / s.life;
    if (s.to) {
      /* a mote on its way to the ember */
      const e = k * k * (3 - 2 * k);
      const tx = s.to.x;
      const ty = s.to.y;
      const x = mix(s.x0, tx, e) + Math.sin(k * 3.1416) * s.bx;
      const y = mix(s.y0, ty, e) + Math.sin(k * 3.1416) * s.by;
      {
        const vx = x - s.x;
        const vy = y - s.y;
        const l = Math.hypot(vx, vy) || 1;
        const m = Math.min(1, 9 / l);
        lights.light(x, y, x - vx * m, y - vy * m, s.r, 0, s.heat * Math.min(1, k * 6) * (1 - 0.35 * k), 1);
      }
      s.x = x;
      s.y = y;
      continue;
    }
    const d = Math.exp(-dt * s.drag);
    s.vx *= d;
    s.vy = s.vy * d - s.rise * dt;
    s.vx += Math.sin(loop.clock * 7 + s.wob) * 30 * dt;
    if (flow > 0.01) {
      const g = (flow * dt) / 9;
      s.vx += (s.x - F[0]) * g * 5;
      s.vy += (s.y - F[1]) * g * 5;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    const f =
      (1 - k) *
      (1 - k) *
      (0.8 + 0.2 * Math.sin(loop.clock * 31 + s.wob)) *
      (s.over ? 1 : clearOfWords(s.x, s.y, 5, s.own));
    lights.light(s.x, s.y, s.x - s.vx * 0.018, s.y - s.vy * 0.018, s.r * (1 - 0.35 * k), 0, s.heat * f, 1);
  }
}
export const burst = (x, y, n, sp, o) => {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + between(-1, 1) * ((o && o.fan) || 1.1);
    const v = sp * between(0.35, 1);
    spark(
      x,
      y,
      Math.cos(a) * v,
      Math.sin(a) * v,
      between(0.35, 0.95),
      between(0.7, 1.15),
      between(1.2, 2.4),
      o,
    );
  }
};

/* A handful of sparks thrown from an icon, away from the words beside it. No two alike: they leave one after another
   within a moment, fine ones and large ones, and the few brightest go out last.
   side: where it is free, -1 on the left, 0 only above and below. along: a box beside it, from whose edges some of them come.
   size: 1 at a line of ordinary text. own: see clearOfWords() */
export function scatter(icon, side, count, size, { along, glow = 1, own } = {}) {
  for (let i = 0; i < count; i++) {
    const bright = i < 4;
    const speed = size * mix(70, 330, Math.random() ** 1.6);
    let x;
    let y;
    let angle;
    if (along && !bright && Math.random() < 0.4) {
      const up = Math.random() < 0.6 ? -1 : 1;
      x = between(along[0], along[2]);
      y = up < 0 ? along[1] : along[3];
      angle = up * between(0.7, 2.4);
    } else {
      angle = side
        ? Math.PI + between(-2.1, 2.1)
        : (Math.random() < 0.6 ? -1 : 1) * (Math.PI / 2 + between(-0.8, 0.8));
      const out = between(0.5, 0.72);
      x = mix(icon[0], icon[2], 0.5 + Math.cos(angle) * out);
      y = mix(icon[1], icon[3], 0.5 + Math.sin(angle) * out);
    }
    spark(
      x,
      y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      bright ? between(0.7, 0.9) : between(0.32, 0.7),
      Math.sqrt(size) * glow * (bright ? between(1.5, 2.3) : mix(0.6, 2.2, Math.random() ** 2)),
      glow * (bright ? between(3.4, 4.6) : between(1.6, 3.2)),
      { a: -between(0, 0.08), drag: between(4.5, 6.5), rise: between(50, 130), own },
    );
  }
}

/* A leap: light jumps up and over from one place to another, and is there */
export const leaps = [];
const quadraticAt = (a, b, c, u) => (1 - u) * (1 - u) * a + 2 * (1 - u) * u * b + u * u * c;
export function leap(from, to, dur, done, o) {
  o = o || {};
  leaps.push({
    from,
    to,
    dur,
    done,
    a: 0,
    bow: o.bow === undefined ? 0.3 : o.bow,
    heat: o.heat || 2.2,
    w: o.w || 0.8,
    hold: o.hold || 0.16,
    over: o.over,
  });
}
export const resolve = (p) => (typeof p === 'function' ? p() : p);
export function stepLeaps(dt) {
  for (let i = leaps.length - 1; i >= 0; i--) {
    const l = leaps[i];
    const b = resolve(l.to);
    if (!l.p0) l.p0 = resolve(l.from).slice();
    const a = l.p0;
    l.a += dt;
    const p = clamp(l.a / l.dur, 0, 1);
    const head = 1 - (1 - p) * (1 - p) * (1 - 0.4 * p);
    const tail = clamp((l.a - l.dur * 0.38) / (l.dur * 0.75 + l.hold), 0, 1);
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const mx = (a[0] + b[0]) / 2;
    const my = Math.min(a[1], b[1]) * 0.5 + (a[1] + b[1]) / 4 - d * l.bow;
    if (head > tail + 0.01) {
      const n = 16;
      const pts = [];
      for (let k = 0; k < n; k++) {
        const u = mix(tail, head, k / (n - 1));
        const f = k / (n - 1);
        const px = quadraticAt(a[0], mx, b[0], u);
        const py = quadraticAt(a[1], my, b[1], u);
        pts.push([
          px,
          py,
          l.w * (0.35 + 0.65 * f),
          l.heat * f * f * (1 - tail * 0.7) * (l.over ? 1 : clearOfWords(px, py)),
        ]);
      }
      lights.line(pts, n, 1);
    }
    if (p < 1) {
      const hx = quadraticAt(a[0], mx, b[0], head);
      const hy = quadraticAt(a[1], my, b[1], head);
      lights.light(
        hx,
        hy,
        quadraticAt(a[0], mx, b[0], Math.max(0, head - 0.05)),
        quadraticAt(a[1], my, b[1], Math.max(0, head - 0.05)),
        1.7,
        13,
        3 * (l.over ? 1 : clearOfWords(hx, hy)),
        1,
      );
    } else if (!l.hit) {
      l.hit = 1;
      if (l.done) l.done();
    }
    if (l.a > l.dur + l.hold && tail >= 1) leaps.splice(i, 1);
  }
}

/* A thread of smoke, when a small flame goes out */
const smokes = [];
export const smoke = (x, y, o) => {
  if (!state.reducedMotion && smokes.length < 9) {
    smokes.push({
      x,
      y,
      a: 0,
      life: between(1.0, 1.35),
      h: between(26, 38),
      ph: Math.random() * 6,
      k: (o && o.k) || 1,
    });
  }
};
export function stepSmoke(dt) {
  for (let i = smokes.length - 1; i >= 0; i--) {
    const s = smokes[i];
    s.a += dt;
    const k = s.a / s.life;
    if (k >= 1) {
      smokes.splice(i, 1);
      continue;
    }
    const n = 14;
    const pts = [];
    const up = s.h * (1 - Math.pow(1 - k, 2.2));
    const lift = s.h * 0.55 * k * k;
    for (let j = 0; j < n; j++) {
      const f = j / (n - 1);
      const y = lift + f * (up - lift * 0.4);
      pts.push([
        s.x + Math.sin(f * 4.2 - s.a * 3.4 + s.ph) * 4.6 * f * (0.4 + k),
        s.y - 3 - y,
        0.7 + 1.7 * f * k,
        0.3 *
          s.k *
          Math.sin(Math.min(1, f * 1.2 + 0.04) * 3.1416) *
          (1 - k) *
          Math.min(1, k * 9) *
          clearOfWords(s.x, s.y - 3 - y, 5),
      ]);
    }
    lights.line(pts, n, -1);
  }
}
