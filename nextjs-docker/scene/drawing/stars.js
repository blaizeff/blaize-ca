import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh } from 'three';
import { clamp } from '@/page/math';
import { backdropUniforms } from './backdrop';
import { BEHIND } from './glsl';
import { STROKE_GLSL, WINDOW_GLSL, nightUniforms, starGlsl, windowUniforms } from './night';
import { add, lowPower, material, quad, random, screenBlend, vec2, vec4 } from './stage';

/* The deep: one corridor of stars, from the start page's sky to its return. They stand still, and the camera flies
   through them: what streams past in the flight is what stands behind a page when it has landed, and what stands
   there is the first to move when it leaves. Each one is a point at rest and a stroke at speed. One that has gone by
   comes back as the farthest, too faint to be seen yet.
   Close to the way they are always alike (NEAR). The wide field round it (WIDE) looks one way in flight and another
   behind a page, where it has to be calm: every star has a size and a light for rest as well, and there the faintest
   of them, as many as are too many for the window, are hardly more than dust. uCalm goes from the one to the other,
   slowly. */
export const DEPTH = 130;
const NEAR = lowPower ? 1100 : 2300;
const WIDE = lowPower ? 900 : 2300;
const ALL = NEAR + WIDE;
/* where the light of those too many ends, against what they would have */
const FAINT = 0.2;
/* the last so many fade when a weaker machine is given fewer of them */
const EDGE = 150;
export const starUniforms = {
  uFoe: { value: vec2() },
  uF: { value: 800 },
  uS: { value: 0 },
  uTail: { value: 0 },
  uPar: { value: vec2() },
  uEmb: backdropUniforms.uEmb,
  uTw: { value: 0.2 },
  uAsp: { value: 1 },
  uGrow: nightUniforms.uGrow,
  /* 1: as behind a page, 0: as in flight; how many of the wide field keep their light at rest, 1: all; how many
     stars there are, and EDGE more */
  uCalm: { value: 1 },
  uKept: { value: 1 },
  uMany: { value: ALL + EDGE },
  /* the way home, see leaveDeep() in sky.js: so many times nearer they are than they would be, and how much of that
     came in the last moment, for the strokes */
  uPast: { value: 1 },
  uRush: { value: 0 },
  ...windowUniforms,
  uWin: { value: vec4(0, 0, 1, 0) },
};
/* how far to the side of the way each star of the wide field is, and the near ones too far to be counted */
const aside = [];
export const stars = (() => {
  const a = new Float32Array(ALL * 4);
  const b = new Float32Array(ALL * 4);
  const c = new Float32Array(ALL * 3);
  for (let i = 0; i < NEAR; i++) {
    const an = random() * 6.2832;
    const big = random() < 0.05;
    const r = big ? 9 + 20 * random() : 1.5 + 26 * Math.pow(random(), 0.72);
    a.set(
      [
        Math.cos(an) * r,
        Math.sin(an) * r * 0.82,
        random() * DEPTH,
        big ? 0.03 + 0.035 * random() : 0.0085 + 0.017 * Math.pow(random(), 3),
      ],
      i * 4,
    );
    b.set([big ? 0.24 : 0.42 + 0.85 * Math.pow(random(), 1.5), random(), random(), big ? 1 : 0], i * 4);
  }
  /* a wide field that reaches every corner at middle depth, and one in six near enough to slide past */
  let sd = 77317;
  const rn = () => {
    sd = (sd * 16807) % 2147483647;
    return sd / 2147483647;
  };
  for (let i = NEAR; i < ALL; i++) {
    const an = rn() * 6.2832;
    const near = rn() < 0.17;
    const r = near ? 3 + 11 * rn() : 7 + 66 * Math.sqrt(rn());
    const x = Math.cos(an) * r;
    const y = Math.sin(an) * r * 0.8;
    a.set([x, y, rn() * DEPTH, near ? 0.012 + 0.012 * rn() : 0.03 + 0.04 * rn()], i * 4);
    aside.push(near ? 1e9 : Math.abs(x), Math.abs(y));
    const u = rn();
    const v = rn();
    b.set([near ? 0.75 + 0.55 * u : 0.3 + 0.95 * Math.pow(u, 2.4), v, rn(), near ? 3 : 2], i * 4);
    /* At rest the bright ones are the ones that were bright in flight: a size, a light and a rank, 0 the first. The
       near ones would gather round the point ahead, so they are the first to become dust. */
    const rank = near ? 2 : 1 - u;
    c.set(
      u > 0.988 && !near
        ? [1.25 + 0.75 * v, 0.68 + 0.25 * v, rank]
        : u > 0.88
          ? [0.62 + 0.45 * v, 0.36 + 0.42 * v, rank]
          : [0.4 + 0.26 * v, 0.26 + 0.46 * v * v, rank],
      i * 3,
    );
  }
  const g = new InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  g.setAttribute('aP', new InstancedBufferAttribute(a, 4));
  g.setAttribute('aQ', new InstancedBufferAttribute(b, 4));
  g.setAttribute('aR', new InstancedBufferAttribute(c, 3));
  g.instanceCount = ALL;
  return add(
    new Mesh(
      g,
      material(
        /* glsl */ `${BEHIND}${STROKE_GLSL}${WINDOW_GLSL}
attribute vec4 aP;
attribute vec4 aQ;
attribute vec3 aR;
uniform vec2 uFoe;
uniform float uF;
uniform float uS;
uniform float uTail;
uniform vec2 uPar;
uniform vec4 uEmb;
uniform float uTw;
uniform float uAsp;
uniform float uGrow;
uniform float uCalm;
uniform float uKept;
uniform float uMany;
uniform float uPast;
uniform float uRush;
void main() {
  float wide = step(1.5, aQ.w), calm = uCalm * wide, far = mod(aP.z - uS, ${DEPTH}.), Z = far / uPast,
    zc = max(Z, .35), zt = (zc + uTail / uPast) * (1. + uRush);
  vec2 x = vec2(aP.x * mix(1., uAsp, wide), -aP.y) * uF;
  vec2 hd = uFoe + x / zc + uPar * (9. / (zc + 5.)), tl = uFoe + x / zt + uPar
    * (9. / (zt + 5.));
  float ln = length(hd - tl), still = 1. - smoothstep(1.5, 11., ln);
  /* in flight */
  float r = aP.w * uF / zc, a = aQ.x * mix(1., .34 + .66 * smoothstep(82., 14., Z), wide)
    * (.80 + uTw * sin(uTime * (.5 + 1.7 * aQ.z) + aQ.y * 40.));
  float lim = wide > .5 ? 1.35 : aQ.w > .5 ? 7. : 2.5;
  if (wide > .5) r = clamp(r, .62, lim);
  if (r < .62) {
    a *= r * r / .3844;
    r = .62;
  }
  if (r > lim) {
    a *= lim / r;
    r = lim;
  }
  a *= mix(1., .62, smoothstep(2., 30., ln)) * (1. + .55 * still * wide);
  r = mix(r, max(r, 1.), still * wide);
  /* at rest */
  float rr = min(aR.x * uGrow, 5.), ar = aR.y * mix(1., ${FAINT}, smoothstep(uKept - .04, uKept + .04, aR.z));
  if (rr < .6) {
    ar *= rr * rr / .36;
    rr = .6;
  }
  a = mix(a, ar, calm);
  r = mix(r, rr, calm);
  vH = step(1.2, aR.x) * calm * still;
  /* it comes out of the distance, and goes by */
  a *= smoothstep(${DEPTH}., ${DEPTH}. * .66, far) * smoothstep(.6, 3.2, Z)
    * (1. - smoothstep(uMany - ${EDGE}., uMany, float(gl_InstanceID)));
  vec2 e = hd - uEmb.xy;
  vW = exp(-dot(e, e) / (uEmb.z * uEmb.z * .10)) * min(uEmb.w * 3., 1.);
  a *= (1. + 1.6 * vW) * window(hd);
  float b = mix(behind(tl), behind(hd), position.x * .5 + .5);
  vB = a * mix(b, b * b, calm);
  gl_Position = a > .003 && Z > .5 ? stroke(tl, hd, r) : vec4(2., 2., 2., 1.);
}
`,
        starGlsl('2.6', '1.'),
        starUniforms,
        Object.assign({ side: DoubleSide }, screenBlend),
      ),
    ),
    20,
  );
})();

/** As many of the wide field keep their light at rest as `want` in a window of this size. How many are seen in it is
    the sum of how likely each one is to be: the further to the side, the deeper it has to be. */
export function keepStars(want, width, height) {
  let seen = 0;
  const n = Math.min(aside.length, 2 * Math.max(0, crowd.want - EDGE - NEAR));
  for (let i = 0; i < n; i += 2) {
    const from =
      2 *
      starUniforms.uF.value *
      Math.max((aside[i] * starUniforms.uAsp.value) / width, aside[i + 1] / height);
    seen += Math.max(0, DEPTH * 0.83 - Math.max(from, 3)) / DEPTH;
  }
  /* 0.04: half of the soft step in the shader */
  starUniforms.uKept.value = seen > want ? want / seen : 1.04;
}

/* How many are drawn. A weaker machine gets fewer, and they go and come back gently. */
export const crowd = { want: ALL + EDGE };
export function stepCrowd(dt) {
  const many = starUniforms.uMany;
  const step = ((ALL + EDGE) / 1.5) * dt;
  many.value += clamp(crowd.want - many.value, -step, step);
  stars.geometry.instanceCount = Math.min(ALL, Math.ceil(many.value));
}
