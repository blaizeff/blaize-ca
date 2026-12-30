import { Mesh } from 'three';
import { sections } from '@/page/dom';
import { clamp, mix, smoothstep } from '@/page/math';
import { state } from '@/page/state';
import { between } from '@/scene/clock';
import { backdropUniforms } from '@/scene/drawing/backdrop';
import { flameUniforms } from '@/scene/drawing/flame';
import { lights } from '@/scene/drawing/lights';
import { lipAt, uSdf } from '@/scene/drawing/outline';
import { SMALL_FLAME_GLSL } from '@/scene/drawing/small-flame';
import { add, material, quad, screenBlend, vec2, vec4 } from '@/scene/drawing/stage';
import { starUniforms } from '@/scene/drawing/stars';
import { WAY, gate, logoToScreen, screenToLogo } from '@/scene/journey/camera';
import { pageShift, spots, vanishingPoint } from '@/scene/journey/layout';
import { pageScale } from '@/scene/journey/page-sync';
import { rail } from '@/scene/journey/rail';
import { travelled } from '@/scene/journey/speed';
import { view } from '@/scene/journey/view';
import { pointer, sinceMove } from '@/scene/pointer';
import { loop } from '@/scene/runtime';
import { sfx } from '@/scene/sound/sound';
import { contactTarget, headroom } from '@/scene/stops/contact';
import { middleTarget } from '@/scene/stops/middle';
import { stopLeading } from './paths';
import { burst, clearOfWords, spark } from './sparks';

const emberUniforms = {
  uSdf,
  uP: { value: vec2(-99, -99) },
  uR: { value: 4.5 },
  uK: { value: 0 },
  uV: { value: vec2() },
  uB: { value: 1 },
  uHalo: { value: 1 },
  uBend: { value: 0 },
  uQ: { value: 60 },
  uNk: { value: vec4(0, 0, -1, 0) },
  uNs: { value: 0 },
};
add(
  new Mesh(
    quad,
    material(
      /* glsl */ `
uniform vec2 uP;
uniform float uQ;
varying vec2 vP;
void main() {
  vP = position.xy * vec2(uQ, -uQ);
  gl_Position = pxp(uP + vP);
}
`,
      /* glsl */ `${SMALL_FLAME_GLSL}
uniform vec4 uNk;
uniform float uNs;
uniform float uR;
uniform float uK;
uniform vec2 uV;
uniform float uB;
uniform float uHalo;
uniform float uBend;
uniform float uQ;
varying vec2 vP;
void main() {
  vec2 p = vP;
  float s = length(uV);
  vec2 dr = s > .001 ? uV / s : vec2(0., -1.);
  float a = dot(p, dr), b = dot(p, vec2(-dr.y, dr.x));
  /* moving, it draws out behind itself like a drop */
  float bk = smoothstep(uR * .4, -uR * 4., a);
  vec2 q = vec2(a < 0. ? a / (1. + s * 1.7) : a * (1. + .12 * s), b * (1. + s * .55 * bk));
  float d0 = length(q) - uR;
  float hgt = uR * 2. + uR * uK * 3.6;
  float d = d0;
  if (uK > .004) {
    float d1 = tiny(p - vec2(0., uR * .95), hgt, uBend, 1.7);
    d = mix(d0, d1, smoothstep(0., .35, uK));
  }
  float e = -d;
  float body = smoothstep(-.9, .9 + max(uR - 5.2, 0.) * .9, e + .15),
    deep = smoothstep(0., uR * (1. + uK * .5), e);
  float x = body * (1.0 + 7.6 * deep * deep * (.86 + .28 * vn(vec2(uTime * 4., p.y / uR)))) * uB;
  if (uK > .004) {
    float hh = clamp((uR * .95 - p.y) / hgt, 0., 1.3), y = body
      * (.8 + 6.6 * (1. - exp(-max(e, 0.) / (hgt * .14)))) * mix(1.05, .50, smoothstep(.25, 1.05, hh))
      * mix(.45, 1., smoothstep(-.02, .22, hh + .02)) * uB;
    x = mix(x, y, smoothstep(.05, .6, uK));
  }
  /* while it is being born: one liquid shape with the edge it comes from. The neck thins in the middle and
     keeps a foot on the edge. */
  if (uNk.z >= 0.) {
    float L = max(length(uNk.xy), 1.);
    vec2 nd = uNk.xy / L;
    float u0 = dot(p, nd), t = clamp(u0 / L, 0., 1.),
      v = abs(dot(p, vec2(-nd.y, nd.x)) - uNk.w * sin(3.1416 * t)), lu = L + uNs * p.x - u0;
    float r = mix(3., .34, pow(uNk.z, .5)) + uR * .34 * exp(-max(u0 - uR * .5, 0.) / (uR * .9)) + 9.
      * exp(-max(lu, 0.) / 6.5), dn = max(v - r, max(-u0, -lu) * .7);
    float hot = smoothstep(.9, -min(r, 3.2), dn)
      * (2.9 + 2.6 * exp(-u0 / (uR * 2.4)) + 1.6 * exp(-max(lu, 0.) / 14.))
      * (.80 + .40 * vn(vec2(u0 * .10 + uTime * 5., 3.))) * smoothstep(0., uR * .8, u0) * uB;
    x = max(x, hot);
    d = min(d, max(dn, 0.) + 1.5 * uNk.z);
  }
  float l = max(d, 0.), g = uB * uHalo * (.50 * exp(-l / (uR * .72)) + .16 * exp(-l / (uR * 2.9 + 2.)));
  float w = 1. - smoothstep(uQ * .62, uQ * .98, length(p));
  gl_FragColor = vec4(1. - (1. - fire(x * w)) * exp(-g * w * vec3(1., .53, .21)), 0.);
}
`,
      emberUniforms,
      screenBlend,
    ),
  ),
  220,
);

/* The ember itself */
export const ember = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  r: 4.6,
  food: 0,
  foodT: 0,
  show: 0,
  pulse: 0,
  heat: 1,
  born: 0,
  snap: 9,
  trail: [],
  script: null,
  bend: 0,
  neck: 0,
  sulk: 0,
  lag: 0,
  lim: 90,
};
/* how far things trail behind themselves at this speed */
export const trailing = () => clamp(loop.speed * 0.036, 0, 2.1);
export const flightSpot = () => [view.width * 0.5, view.height * (view.wide ? 0.655 : 0.62)];

/* Where it waits for the words, clear of all of them: level with the button on the open side; on a phone,
   where the button is as wide as the window, in the empty sky under it. */
const berth = () => {
  const B = spots.talk;
  const A = flightSpot();
  return B[2] - B[0] > view.width * 0.6
    ? [view.width * 0.5, Math.min(B[3] + clamp(view.height * 0.09, 40, 84), view.height - 40)]
    : [Math.max(A[0], B[2] + 70), clamp(A[1], (B[1] + B[3]) / 2 - 8, B[3] + 24)];
};

/* how high the ember stands over the line it sits on, and the size at which it stands no higher than it may
 */
const emberHeight = (f) =>
  1.5 + view.emberScale * ((view.wide ? 4.5 : 4.2) + 3.4 * f) * (2 + 3.6 * smoothstep(0.04, 0.85, f));
const fitFlame = (f, lim) => {
  if (emberHeight(f) <= lim) return f;
  let a = 0;
  let b = f;
  for (let i = 0; i < 9; i++) {
    const m = (a + b) / 2;
    if (emberHeight(m) > lim) b = m;
    else a = m;
  }
  return a;
};

/* a place on the middle page or the form, wherever the hand has brought that page */
export const onPage = (k, g) => {
  const z = pageScale[k];
  return z === 1
    ? g
    : [
        view.width / 2 + (g[0] - view.width / 2) * z,
        view.height / 2 + (g[1] - view.height / 2) * z + pageShift[k],
        g[2],
        g[3],
      ];
};
function emberTarget(t) {
  /* where it wants to be: x, y, how quickly it gets there (Hz), how firmly it stops */
  if (ember.script) {
    const p = ember.script();
    if (p) return p;
  }
  const A = flightSpot();
  /* it follows the hand, until the words are on their way */
  const hand = pointer.in && sinceMove() < (pointer.touch ? 1.1 : 4) && t < 1.42;
  if (t < 1.0) return [A[0], A[1], 2.3, 0.5];
  if (t < 1.88) {
    const k = smoothstep(1.05, 1.5, t);
    const B = berth();
    let x = mix(A[0] + Math.sin(loop.clock * 0.62) * view.width * 0.07, B[0], k);
    let y = mix(A[1] + Math.sin(loop.clock * 0.93 + 1) * view.height * 0.035, B[1], k);
    if (k > 0.5 && !hand) return [x, y, 2.4, 0.85];
    if (hand) {
      x = clamp(pointer.x + (pointer.touch ? 0 : 17), 24, view.width - 24);
      y = clamp(pointer.y - (pointer.touch ? 62 : 15), 84, view.height - 52);
      return [x, y, 2.1, 0.72];
    }
    return [x, y, 1.05, 0.8];
  }
  if (t < 2.14) return onPage(2, middleTarget());
  if (t < 2.84) {
    const F = vanishingPoint(t);
    const h = onPage(3, [spots.head.x, spots.head.y - sections[3].scrollTop]);
    const k = smoothstep(2.3, 2.84, t);
    return [mix(mix(A[0], F[0], 0.25), h[0], k), mix(A[1], h[1], k), 1.5, 0.85];
  }
  /* past the form it flies ahead, straight in front, as far as the hand lets it */
  const c = onPage(3, contactTarget());
  const k = smoothstep(3, WAY.from + 0.08, t);
  /* first along the line, so that it crosses no word */
  return k
    ? [mix(c[0], view.ahead[0], 1 - (1 - k) ** 3), mix(c[1], view.ahead[1], k ** 4), mix(c[2], 4.2, k), 0.92]
    : c;
}
export function stepEmber(dt) {
  const t = rail.t;
  const F = vanishingPoint(t);
  const flow = trailing();
  /* it is born on the edge of the parted flame: a drop that stays when the edge moves on, on a thread that
     thins and breaks */
  if (t < 0.3 || (rail.dir < 0 && t < 0.42)) {
    ember.born = 0;
    ember.show = Math.max(0, ember.show - dt * 6);
    if (ember.show <= 0) ember.trail.length = 0;
  } else if (t < WAY.gone) {
    const A = flightSpot();
    const lx = clamp(screenToLogo(A[0], 0)[0], 86, 98);
    const rim = logoToScreen(lx, lipAt(lx, flameUniforms.uOpen.value));
    /* what draws back stays on the edge, and leaves with it */
    if (ember.born === 2 && ember.snap < 0.2 && t < 1) ember.rim = rim;
    if (!ember.born) {
      if (rail.t > 0.34 || rail.hide) {
        ember.born = t > 0.98 ? 2 : 1;
        ember.x = rim[0];
        ember.y = Math.min(rim[1], A[1]);
        ember.vx = ember.vy = 0;
        ember.show = t > 0.98 ? 0 : 0.0;
        ember.neck = 0;
        ember.snap = 9;
        if (t > 0.98 && t < 3) {
          const s = t > 2.5 ? [spots.head.x, spots.head.y] : A;
          ember.x = s[0];
          ember.y = s[1];
        }
      }
    }
    /* on the way home the flame ahead takes over from it */
    ember.show = gate ? 1 - gate.on : Math.min(1, ember.show + dt * 5.5);
    if (ember.born === 1) {
      const gap = rim[1] - A[1];
      const L = Math.min(view.height * 0.36, 330);
      ember.neck = clamp(gap / L, 0, 1);
      ember.rim = rim;
      if (gap <= 0) {
        ember.x = rim[0];
        ember.y = rim[1] - 2;
        ember.vx = ember.vy = 0;
      } else {
        ember.x = mix(rim[0], A[0], smoothstep(0, 0.7, ember.neck));
        ember.y = A[1] + Math.min(gap, L) * 0.26;
      }
      if (ember.neck >= 1 || t > 0.93) {
        ember.born = 2;
        ember.snap = 0;
        ember.vy = -420;
        ember.pulse = 1;
        ember.drop = 1;
        burst(ember.x, ember.y + L * 0.3, 7, 150, { rise: -60, fan: 2.8 });
        sfx.snap();
      }
    }
  } else {
    ember.show = Math.max(0, ember.show - dt * 9);
  }
  /* on the way on, nothing holds it */
  if (t > 3.04 && ember.script) {
    stopLeading();
    ember.script = ember.go = null;
  }
  ember.snap += dt;
  if (ember.born === 2) {
    const g = emberTarget(t);
    const w = g[2] * 6.2832;
    const z = g[3];
    const n = Math.max(3, Math.ceil(dt / 0.008));
    const h = dt / n;
    if (state.reducedMotion) {
      if (Math.hypot(g[0] - ember.x, g[1] - ember.y) > 3) ember.show = 0;
      ember.x = g[0];
      ember.y = g[1];
      ember.vx = ember.vy = 0;
    } else if (w === 0) {
      ember.x = g[0];
      ember.y = g[1];
      const v = ember.go || [0, 0];
      ember.vx = v[0];
      ember.vy = v[1];
    } else {
      for (let i = 0; i < n; i++) {
        const ax = w * w * (g[0] - ember.x) - 2 * z * w * ember.vx;
        const ay = w * w * (g[1] - ember.y) - 2 * z * w * ember.vy;
        ember.vx += ax * h;
        ember.vy += ay * h;
        const s = Math.hypot(ember.vx, ember.vy);
        const m = 5200;
        if (s > m) {
          ember.vx *= m / s;
          ember.vy *= m / s;
        }
        ember.x += ember.vx * h;
        ember.y += ember.vy * h;
      }
    }
  }
  ember.pulse *= Math.exp(-dt / 0.2);
  ember.food += (ember.foodT - ember.food) * (1 - Math.exp(-dt / (ember.foodT > ember.food ? 0.16 : 0.35)));
  ember.sulk *= Math.exp(-dt / 0.5);
  /* threads: the neck while it is still attached, then the two ends drawing back */
  const nk = ember.born === 1 && ember.neck > 0.004 && ember.show > 0.01;
  emberUniforms.uNk.value.set(
    nk ? ember.rim[0] - ember.x : 0,
    nk ? ember.rim[1] + 3 - ember.y : 1,
    nk ? ember.neck : -1,
    Math.sin(loop.clock * 9) * 3 * ember.neck,
  );
  if (nk) {
    const lx = screenToLogo(ember.rim[0], 0)[0];
    const o = flameUniforms.uOpen.value;
    emberUniforms.uNs.value = clamp((lipAt(lx + 0.7, o) - lipAt(lx - 0.7, o)) / 1.4, -1, 1);
  }
  if (ember.snap < 0.2 && ember.rim) {
    const k = ember.snap / 0.2;
    const n = 10;
    const p1 = [];
    const p2 = [];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const l = (1 - k) * (1 - k) * 120;
      p1.push([
        ember.x,
        ember.y + 3 + u * l,
        4.2 * (1 - u) + 0.3,
        3.4 * (1 - u * 0.6) * (1 - k) * smoothstep(0, 0.16, u),
      ]);
      p2.push([
        ember.rim[0],
        ember.rim[1] + 5 - u * l * 1.2,
        3 * (1 - u) ** 1.5 + 0.3,
        3 * (1 - u) * (1 - k) * smoothstep(0, 0.14, u) * (1 - smoothstep(0.72, 0.9, t)),
      ]);
    }
    lights.line(p1, n, 1);
    lights.line(p2, n, 1);
  }
  /* the line of light it leaves in the air. You fly along it, so it streams back past you. */
  const Z0 = 9;
  const sn = travelled(t + rail.over) + rail.off;
  if (ember.born === 2 && t > 1.12 && t < 2.9 && !state.reducedMotion) {
    const T = ember.trail;
    const l = T[T.length - 1];
    if (!l || sn - l.s > 0.16) {
      T.push({
        X: ((ember.x - F[0]) * Z0) / starUniforms.uF.value,
        Y: ((ember.y - F[1]) * Z0) / starUniforms.uF.value,
        s: sn,
        a: 0,
      });
    }
    if (T.length > 64) T.shift();
  }
  {
    const T = ember.trail;
    const pts = [];
    for (let i = T.length - 1; i >= 0; i--) {
      const p = T[i];
      p.a += dt;
      const Z = Z0 - (sn - p.s);
      if (Z < 1.1 || p.a > 0.55) {
        if (p.a > 0.55 || rail.dir > 0) {
          T.splice(0, i + 1);
          break;
        }
        continue;
      }
      const f = 1 - p.a / 0.55;
      const q = starUniforms.uF.value / Z;
      pts.push([
        F[0] + p.X * q,
        F[1] + p.Y * q,
        clamp((0.55 * Z0) / Z, 0.5, 2.1),
        clearOfWords(F[0] + p.X * q, F[1] + p.Y * q) *
          0.62 *
          (rail.ex ? 0.5 : 1) *
          f *
          f *
          f *
          ember.show *
          smoothstep(8.98, 8.2, Z) *
          smoothstep(1.1, 3, Z) *
          clamp(flow * 1.3, 0, 1) *
          smoothstep(30, 260, Math.abs(ember.vx)) *
          (1 - smoothstep(1.8, 1.88, t) * (1 - smoothstep(2.1, 2.2, t))),
      ]);
    }
    if (pts.length > 2) lights.line(pts, pts.length, 1);
  }
  if (ember.born === 2 && t > 0.95 && t < 2.9 && loop.speed > 5 && !state.reducedMotion) {
    ember.shed = (ember.shed || 0) - dt * clamp(loop.speed / 16, 0, 1.6);
    if (ember.shed < 0) {
      ember.shed = between(0.05, 0.13);
      const a = Math.random() * 6.2832;
      const v = between(8, 46);
      spark(
        ember.x + between(-2, 2),
        ember.y + between(-1, 3),
        Math.cos(a) * v,
        Math.sin(a) * v + 10,
        between(0.55, 1.15),
        between(0.7, 1.1),
        between(1.1, 2.1),
        { rise: 0, drag: 0.4 },
      );
    }
  }
  /* and itself */
  /* what it has no room to show as a flame it shows as light on the page around it */
  {
    const h = headroom();
    ember.lim += (h - ember.lim) * (1 - Math.exp(-dt / (h < ember.lim ? 0.035 : 0.07)));
  }
  const food = fitFlame(ember.food, ember.lim);
  const fl = state.reducedMotion
    ? 0.97
    : 0.93 + 0.07 * Math.sin(loop.clock * 6.1) * Math.sin(loop.clock * 2.7 + 1);
  const kf = smoothstep(0.04, 0.85, food);
  const sp = Math.hypot(ember.vx, ember.vy);
  const st = clamp(sp / 900, 0, 1.6) * (1 - kf * 0.8);
  ember.drop = (ember.drop || 0) * Math.exp(-dt / 0.42);
  ember.r =
    view.emberScale *
    ((view.wide ? 4.5 : 4.2) + 3.4 * food) *
    (1 - 0.45 * smoothstep(3.05, WAY.from + 0.12, t)) *
    (1 + (ember.born === 1 ? 0.95 : 0.85 * ember.drop));
  const vis = ember.show * (ember.lag > 0 ? 0 : 1);
  ember.bend +=
    (clamp(-ember.vx / 700, -0.8, 0.8) + (ember.aim || 0) - ember.bend) * (1 - Math.exp(-dt / 0.12));
  emberUniforms.uP.value.set(ember.x, ember.y);
  emberUniforms.uR.value = ember.r * (1 + 0.3 * ember.pulse) * (0.5 + 0.5 * vis);
  emberUniforms.uK.value = kf;
  emberUniforms.uV.value.set(sp > 1 ? (ember.vx / sp) * st : 0, sp > 1 ? (ember.vy / sp) * st : 0);
  emberUniforms.uB.value =
    vis *
    fl *
    ember.heat *
    (1 + 0.8 * ember.pulse) *
    (1 - 0.6 * ember.sulk * (0.5 + 0.5 * Math.sin(loop.clock * 38)));
  /* close under a line of writing it glows less, so that the letters stand out from it */
  emberUniforms.uHalo.value = mix(0.45, 1, smoothstep(16, 44, ember.lim));
  emberUniforms.uBend.value = ember.bend;
  emberUniforms.uQ.value = Math.max(
    (70 + 90 * kf + 60 * st) * view.emberScale,
    nk ? ember.rim[1] - ember.y + 34 : 0,
  );
  const near = vis * fl;
  backdropUniforms.uEmb.value.set(
    ember.x,
    ember.y,
    (190 + 190 * ember.food) * view.emberScale,
    near * (0.1 + 0.2 * ember.food + 0.1 * ember.pulse),
  );
}
