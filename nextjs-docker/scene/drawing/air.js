import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three';
import { mix, smoothstep } from '@/page/math';
import { DOMAIN, WICK } from './outline';

/* The air around the flame: a small fluid simulation on a 44 by 52 grid, in logo units. It carries two
   things: a velocity (kept free of divergence, so it curls) and how far the flame has been pushed from its
   resting outline, which always wants to come back. A slow draught runs upward the whole time, so whatever
   you do to the flame travels up through it and leaves by the tip. */
export const air = (() => {
  const nx = 44;
  const ny = 52;
  const n = nx * ny;
  const hx = DOMAIN[2] / nx;
  const hy = DOMAIN[3] / ny;
  const F = () => new Float32Array(n);
  let u = F();
  let v = F();
  let u2 = F();
  let v2 = F();
  let X = F();
  let Y = F();
  let X2 = F();
  let Y2 = F();
  const p = F();
  const dv = F();
  const up = new Float32Array(ny);
  const rel = new Float32Array(ny);
  const fre = new Float32Array(ny);
  const tex = new DataTexture(new Uint16Array(n * 4), nx, ny, RGBAFormat, HalfFloatType);
  tex.minFilter = tex.magFilter = LinearFilter;
  tex.needsUpdate = true;
  const half = DataUtils.toHalfFloat;
  for (let j = 0; j < ny; j++) {
    const y = DOMAIN[1] + (j + 0.5) * hy;
    const h = (WICK[1] - y) / 21;
    up[j] = 30 * smoothstep(-0.35, 0.5, h) + 6;
    rel[j] = mix(0.07, 0.4, smoothstep(0, 1.1, h));
    fre[j] = smoothstep(-0.1, 0.7, h);
  }
  const smp = (A, x, y) => {
    x = x < 0.5 ? 0.5 : x > nx - 1.5 ? nx - 1.5 : x;
    y = y < 0.5 ? 0.5 : y > ny - 1.5 ? ny - 1.5 : y;
    const i = x | 0;
    const j = y | 0;
    const a = x - i;
    const b = y - j;
    const k = j * nx + i;
    return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + nx] * (1 - a) + A[k + nx + 1] * a) * b;
  };
  const S = { tex, x: 0, y: 0, tipx: 0, tipy: 0, lean: 0, acc: 0, clock: 0 };
  /* inp: the pointer in logo units with its speed, pull (drawing in, 0 to 1), burst (a flare), draft (a push
     from the camera) */
  const step = (dt, inp) => {
    S.clock += dt;
    const T0 = S.clock;
    const px = inp.x;
    const py = inp.y;
    const r2 = 1 / (8.6 * 8.6);
    const pk = 1 - Math.exp(-dt * 26);
    const sp = Math.hypot(inp.vx, inp.vy);
    const lim = sp > 210 ? 210 / sp : 1;
    const vx = inp.vx * lim * 0.95;
    const vy = inp.vy * lim * 0.7;
    const far = inp.vx * lim * 0.16;
    const damp = Math.exp(-dt * 2.1);
    for (let j = 0, k = 0; j < ny; j++) {
      const y = DOMAIN[1] + (j + 0.5) * hy;
      const fr = fre[j];
      const wv = Math.sin(T0 * 3.1 + y * 0.3) * 0.6 + Math.sin(T0 * 5.3 - y * 0.21 + 1.3) * 0.4;
      for (let i = 0; i < nx; i++, k++) {
        const x = DOMAIN[0] + (i + 0.5) * hx;
        const dx = x - px;
        const dy = y - py;
        const g = inp.on * Math.exp(-(dx * dx + dy * dy) * r2);
        if (g > 0.003) {
          const s = pk * g * Math.min(1, sp / 14);
          u[k] += (vx - u[k]) * s;
          v[k] += (vy - v[k]) * s;
        }
        const cx = x - WICK[0];
        const cy = y - 12;
        const rr = Math.hypot(cx, cy) + 3;
        /* its own small restlessness, stronger low down where the draught feeds it */
        u[k] += dt * fr * (far * 6 + wv * 13 * Math.exp(-cx * cx * 0.012));
        if (inp.pull > 0.01) {
          const q = (inp.pull * 210 * Math.exp(-rr * 0.1)) / rr;
          u[k] -= dt * cx * q;
          v[k] -= dt * cy * q;
        }
        if (inp.burst > 0.01) {
          const q = (inp.burst * 1500 * Math.exp(-rr * 0.09)) / rr;
          u[k] += dt * cx * q * 0.55;
          v[k] += dt * (cy * q * 0.35 - inp.burst * 260 * Math.exp(-cx * cx * 0.02));
        }
      }
    }
    /* carry the velocity along with itself and the draught */
    for (let j = 0, k = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++, k++) {
        const a = i - (dt * u[k]) / hx;
        const b = j - (dt * (v[k] - up[j])) / hy;
        u2[k] = smp(u, a, b) * damp;
        v2[k] = smp(v, a, b) * damp;
      }
    }
    let t = u;
    u = u2;
    u2 = t;
    t = v;
    v = v2;
    v2 = t;
    /* take the divergence out, which is what makes it turn into curls. A burst is allowed to swell. */
    const keep = 1 - 0.55 * Math.min(1, inp.burst + inp.pull * 0.6);
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const k = j * nx + i;
        dv[k] = keep * 0.5 * (u[k + 1] - u[k - 1] + v[k + nx] - v[k - nx]);
        p[k] *= 0.6;
      }
    }
    for (let s = 0; s < 12; s++) {
      for (let j = 1; j < ny - 1; j++) {
        for (let k = j * nx + 1, e = j * nx + nx - 1; k < e; k++) {
          p[k] = (p[k - 1] + p[k + 1] + p[k - nx] + p[k + nx] - dv[k]) * 0.25;
        }
      }
    }
    for (let j = 1; j < ny - 1; j++) {
      for (let k = j * nx + 1, e = j * nx + nx - 1; k < e; k++) {
        u[k] -= 0.5 * (p[k + 1] - p[k - 1]);
        v[k] -= 0.5 * (p[k + nx] - p[k - nx]);
      }
    }
    /* and the push on the flame: carried up, added to, and slowly forgiven */
    for (let j = 0, k = 0; j < ny; j++) {
      const f = 1 - Math.exp(-dt / rel[j]);
      const lx = inp.leanx * fre[j] * fre[j];
      const ly = inp.leany * fre[j] * fre[j];
      for (let i = 0; i < nx; i++, k++) {
        const a = i - (dt * u[k]) / hx;
        const b = j - (dt * (v[k] - up[j])) / hy;
        let x = smp(X, a, b) + u[k] * dt;
        let y = smp(Y, a, b) + v[k] * dt;
        x += (lx - x) * f;
        y += (ly - y) * f;
        const m = Math.hypot(x, y);
        if (m > 9) {
          const c = (9 + 5 * (1 - Math.exp(-(m - 9) / 5))) / m;
          x *= c;
          y *= c;
        }
        X2[k] = x;
        Y2[k] = y;
      }
    }
    t = X;
    X = X2;
    X2 = t;
    t = Y;
    Y = Y2;
    Y2 = t;
  };
  S.step = (dt, inp) => {
    S.acc = Math.min(S.acc + dt, 0.05);
    let did = 0;
    while (S.acc >= 1 / 90 && did < 4) {
      const h = Math.min(S.acc, 1 / 60);
      step(h, inp);
      S.acc -= h;
      did++;
    }
    if (!did) return;
    const d = tex.image.data;
    for (let k = 0; k < n; k++) {
      d[k * 4] = half(X[k]);
      d[k * 4 + 1] = half(Y[k]);
      d[k * 4 + 2] = half(u[k]);
      d[k * 4 + 3] = half(v[k]);
    }
    tex.needsUpdate = true;
    const at = (A, x, y) => smp(A, (x - DOMAIN[0]) / hx - 0.5, (y - DOMAIN[1]) / hy - 0.5);
    S.x = (at(X, 92, 13) + at(X, 92, 8) * 1.4 + at(X, 92, 3)) / 3.4;
    S.y = (at(Y, 92, 13) + at(Y, 92, 8) * 1.4 + at(Y, 92, 3)) / 3.4;
    S.tipx = at(X, 92, -1);
    S.tipy = at(Y, 92, -1);
  };
  S.vel = (x, y) => [
    smp(u, (x - DOMAIN[0]) / hx - 0.5, (y - DOMAIN[1]) / hy - 0.5),
    smp(v, (x - DOMAIN[0]) / hx - 0.5, (y - DOMAIN[1]) / hy - 0.5),
  ];
  S.still = () => {
    u.fill(0);
    v.fill(0);
    X.fill(0);
    Y.fill(0);
    tex.image.data.fill(0);
    tex.needsUpdate = true;
    S.x = S.y = S.tipx = S.tipy = 0;
  };
  return S;
})();
