import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh } from 'three';
/* the places of all stars are dealt out in turn: so it is the same sky on every visit */
import './dust';
import { BEHIND } from './glsl';
import { lightUniforms, startGroup } from './name';
import { DOMAIN_GLSL, OPENING_GLSL, flameOrigin, heart, uSdf } from './outline';
import { add, lowPower, material, quad, random, screenBlend, vec2, vec4 } from './stage';

/* The night: from fine dust, thickest in one band across the sky, to a few bright stars. Each hangs at its
   own depth behind the word, so the near ones slide more as the camera goes in. They drift, no faster than
   one would notice, and near the flame they take its colour.
   They are the nearest part of the deep: as the camera sets out they are the first stars to move, draw out into
   strokes, and all fly past it, see NIGHT_GONE in sky.js. What lies further on is in stars.js. */
export const NIGHT = lowPower ? 900 : 1900;
export const ROUND = lowPower ? 900 : 2200;
/* ROUND: more of them round about, as far as WIDE windows. At rest they lie outside the window and are not
   drawn; from further off, on the way home, one sees them too */
const WIDE = 2.3;
/* how far behind the word the last of them hang */
const FARTHEST = 80;
export const nightUniforms = {
  uFew: { value: 0 },
  uSpan: { value: vec2(1, 1) },
  uGrow: { value: 1 },
  uFl: lightUniforms.uFl,
  uIg: lightUniforms.uIg,
  uTight: lightUniforms.uTight,
  uFrt: lightUniforms.uFrt,
  uA: { value: 0 },
  uDist: { value: 10 },
  /* where they fly from; how much of the way past them is made, 1 when the last has gone by; how much of it in
     the last moment, for the strokes; and the same for the camera's own movement, in units of the scene */
  uFoe: { value: vec2() },
  uGo: { value: 0 },
  uTail: { value: 0 },
  uBack: { value: 0 },
};

/* How one star is drawn: from where it was a moment ago to where it is, so that it is a point at rest and a stroke
   at speed, and the one draws together into the other. ln: how long it is; r: how thick; vH: how much of a halo it
   has. heat, warm: how it takes the colour of a flame near it. */
export const starGlsl = (heat, warm) => /* glsl */ `
varying vec2 vP;
varying vec2 vS;
varying float vH;
varying float vB;
varying float vW;
void main() {
  float ln = vS.x, r = vS.y, u = clamp(vP.x, 0., ln);
  vec2 d = vec2(vP.x - u, vP.y);
  float x = exp(-dot(d, d) / (r * r) * 1.15);
  if (ln > .01) x *= mix(1., mix(.12, 1., pow(u / ln, 1.4)), smoothstep(0., 3., ln));
  if (vH > 0.) x += vH * .13 * pow(max(1. - length(vec2(vP.x - ln, vP.y)) / (r * 7.), 0.), 3.);
  x *= vB;
  vec3 c = 1. - exp(-x * vec3(1.02, 1.16, 1.30) * 1.25);
  gl_FragColor = vec4(mix(c, fire(x * ${heat}), clamp(vW * ${warm}, 0., 1.)), 0.);
}
`;
/* and the shape for it: from tl to hd */
export const STROKE_GLSL = /* glsl */ `
varying vec2 vP;
varying vec2 vS;
varying float vH;
varying float vB;
varying float vW;
vec4 stroke(vec2 tl, vec2 hd, float r) {
  float ln = length(hd - tl), R = vH > 0. ? r * 7. : r * 2.4 + 1.2;
  vec2 dr = ln > .01 ? (hd - tl) / ln : vec2(1., 0.), nr = vec2(-dr.y, dr.x);
  vP = vec2(position.x > 0. ? ln + R : -R, position.y * R);
  vS = vec2(ln, r);
  return pxp(tl + dr * vP.x + nr * vP.y);
}
`;
/* the flame's opening, as a window for the stars. uWin.w: 1 only inside it, 2 only outside, 0 everywhere */
export const WINDOW_GLSL = /* glsl */ `
uniform sampler2D uSdf;
${DOMAIN_GLSL}${OPENING_GLSL}
uniform vec4 uWin;
uniform float uOpen;
uniform float uBl;
float window(vec2 p) {
  if (uWin.w < .5) return 1.;
  float d = aper(vec2(${heart[0]}, ${heart[1]}) + (p - uWin.xy) / (uWin.z * uBl), max(uOpen, .0001));
  return uWin.w > 1.5 ? 1. - (1. - smoothstep(.3, 1.4, d)) * smoothstep(0., .17, uOpen)
    : smoothstep(-.15, -1.1, d) * smoothstep(.05, .22, uOpen);
}
`;
export const windowUniforms = {
  uSdf,
  uWin: { value: vec4(0, 0, 1, 0) },
  uOpen: { value: 0 },
  uBl: { value: 1 },
};
/* where: how much of it there is at a place, 1 everywhere if nothing is said */
const hazeGlsl = (where = '') => /* glsl */ `
uniform vec2 uSpan;
uniform float uA;
varying vec2 vU;
void main() {
  float b = (vU.y + .62 * vU.x - .10) * 1.45;
  vec2 w = vec2(vU.x * uSpan.x / uSpan.y, vU.y);
  w = mat2(.85, .53, -.53, .85) * w;
  w += .22 * vec2(vn(w * 2.1 + 3.), vn(w * 2.3 + 17.));
  float n = vn(w * vec2(1.5, 2.9) + 4.) * .50 + vn(w * vec2(3.7, 6.3) + 9.) * .30 + vn(w * vec2(9., 14.))
    * .20;
  float m = 1.;
  ${where}
  float x = m * exp(-b * b * 3.2) * smoothstep(.22, .92, n) * uA;
  gl_FragColor = vec4(vec3(.082, .112, .152) * x + dith() * step(.004, x), 0.);
}
`;
let roundSeed = 40961;
const roundRandom = () => {
  roundSeed = (roundSeed * 16807) % 2147483647;
  return roundSeed / 2147483647;
};
const nightGeometry = (() => {
  const a = new Float32Array((NIGHT + ROUND) * 4);
  const b = new Float32Array((NIGHT + ROUND) * 4);
  const hal = (i, k) => {
    let f = 1;
    let r = 0;
    while (i > 0) {
      f /= k;
      r += f * (i % k);
      i = Math.floor(i / k);
    }
    return r;
  };
  const bell = () => (random() + random() + random() - 1.5) / 1.5;
  /* any first so many of them are a fair share of every kind */
  for (let i = 0; i < NIGHT; i++) {
    const bright = i % 64 === 7;
    const mid = !bright && i % 7 === 3;
    let u = random() * 2 - 1;
    let v = random() * 2 - 1;
    if (bright) {
      const k = (i - 7) / 64 + 1;
      u = hal(k, 2) * 2 - 1;
      v = hal(k, 3) * 2 - 1;
      if (Math.abs(u) < 0.14 && v < 0) u += 0.3;
    } else if (!mid && random() < 0.55) v = -0.62 * u + 0.1 + 0.46 * bell();
    a.set(
      [
        u,
        v,
        bright ? 6 + 16 * random() : mid ? 5 + 34 * random() : 14 + 66 * random(),
        bright ? 1.25 + 0.75 * random() : mid ? 0.62 + 0.45 * random() : 0.4 + 0.26 * random(),
      ],
      i * 4,
    );
    b.set(
      [
        bright ? 0.8 + 0.3 * random() : mid ? 0.42 + 0.5 * random() : 0.3 + 0.55 * random() * random(),
        random(),
        random(),
        bright ? 1 : 0,
      ],
      i * 4,
    );
  }
  for (let i = NIGHT; i < NIGHT + ROUND; i++) {
    const bright = i % 40 === 7;
    const mid = !bright && i % 4 === 3;
    let u = 0;
    let v = 0;
    do {
      u = (roundRandom() * 2 - 1) * WIDE;
      v = (roundRandom() * 2 - 1) * WIDE;
      if (!mid && !bright && roundRandom() < 0.45) {
        v = -0.62 * u + 0.1 + 1.1 * (roundRandom() + roundRandom() - 1);
      }
    } while (Math.abs(v) < 1 && Math.abs(u) < 1);
    a.set(
      [
        u,
        v,
        bright ? 10 + 20 * roundRandom() : mid ? 9 + 34 * roundRandom() : 14 + 66 * roundRandom(),
        bright
          ? 1.25 + 0.75 * roundRandom()
          : mid
            ? 0.62 + 0.45 * roundRandom()
            : 0.44 + 0.26 * roundRandom(),
      ],
      i * 4,
    );
    b.set(
      [
        bright
          ? 0.8 + 0.3 * roundRandom()
          : mid
            ? 0.42 + 0.5 * roundRandom()
            : 0.34 + 0.5 * roundRandom() * roundRandom(),
        roundRandom(),
        roundRandom(),
        bright ? 3 : 2,
      ],
      i * 4,
    );
  }
  const g = new InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  g.setAttribute('aP', new InstancedBufferAttribute(a, 4));
  g.setAttribute('aQ', new InstancedBufferAttribute(b, 4));
  g.instanceCount = NIGHT;
  return g;
})();
/* through: as they are seen through the opening of the flame, which hides those behind it */
const nightMaterial = (through) =>
  material(
    /* glsl */ `${BEHIND}${STROKE_GLSL}${through ? WINDOW_GLSL : ''}
attribute vec4 aP;
attribute vec4 aQ;
uniform float uFew;
uniform vec2 uSpan;
uniform float uGrow;
uniform float uFl;
uniform float uIg;
uniform float uTight;
uniform vec2 uFrt;
uniform float uA;
uniform float uDist;
uniform vec2 uFoe;
uniform float uGo;
uniform float uTail;
uniform float uBack;
void main() {
  float d = uDist + aP.z, out_ = step(1.5, aQ.w), W = mix(1., ${WIDE.toFixed(1)}, out_);
  vec2 uv = vec2(mod(aP.x + uTime * .0075 / d + W, 2. * W) - W, aP.y);
  vec4 mv = modelViewMatrix * vec4(uv * uSpan * d, -aP.z, 1.);
  float ds = -mv.z, s = length(modelMatrix[0].xyz);
  vec4 c = projectionMatrix * mv;
  vec2 p = vec2(c.x / c.w * .5 + .5, .5 - c.y / c.w * .5) * uVp;
  /* past the camera, the near ones first */
  float q = d / (uDist + ${FARTHEST.toFixed(1)}), left = max(q - uGo, .002), zoom = q / left;
  vec2 hd = uFoe + (p - uFoe) * zoom, tl = uFoe + (p - uFoe) * q / (left + uTail) * ds / (ds + uBack);
  float ln = length(hd - tl);
  /* as large as it was meant to be from where the start page is seen, larger from nearer, and not much
     smaller from further off: the sky is never empty */
  float nr = d * s / max(ds, .001), r = min(aP.w * uGrow * (nr < 1. ? pow(nr, .25) : nr), 5.), a = aQ.x * uA
    * (.86 + .14 * sin(uTime * (.4 + 1.3 * aQ.z) + aQ.y * 40.));
  r = min(r * pow(zoom, .4), max(r, 2.5));
  if (r < .6) {
    a *= r * r / .36;
    r = .6;
  }
  a *= smoothstep(0., .25 * d, ds / s) * smoothstep(0., .12 * q, q - uGo) * mix(1., .62, smoothstep(2., 30., ln));
  a *= mix(float(gl_InstanceID) < uFew ? 1. : 0., smoothstep(1., 1.05, max(abs(uv.x), abs(uv.y))), out_);
  /* the flame warms what is near it. While it holds its breath the night comes forward, and a flare runs out
     through it. */
  vec4 fl = projectionMatrix * modelViewMatrix
    * vec4(${flameOrigin.x.toFixed(4)}, ${flameOrigin.y.toFixed(4)}, 0., 1.);
  vec2 e = (hd - vec2(fl.x / fl.w * .5 + .5, .5 - fl.y / fl.w * .5) * uVp) / (projectionMatrix[1][1] * uVp.y
    * .5 * s / fl.w);
  float l = length(e);
  vW = exp(-l * l * .42) * min(uFl * 1.1, 1.) * uIg;
  a *= 1. + .7 * vW + .45 * uTight + 2.2 * gs((l - uFrt.x) / .35) * uFrt.y;
  a *= mix(behind(tl), behind(hd), position.x * .5 + .5)${through ? ' * window(hd)' : ''};
  vH = mod(aQ.w, 2.);
  vB = a;
  gl_Position = ds > .05 && a > .004 ? stroke(tl, hd, r) : vec4(2., 2., 2., 1.);
}
`,
    starGlsl('2.4', '1.3'),
    through ? { ...nightUniforms, ...windowUniforms } : nightUniforms,
    { side: DoubleSide, ...screenBlend },
  );
export const night = add(new Mesh(nightGeometry, nightMaterial(false)), 8, startGroup);
export const nightThrough = add(new Mesh(nightGeometry, nightMaterial(true)), 20);

/* the haze hangs far behind everything */
const HAZE = 70;
add(
  new Mesh(
    quad,
    material(
      /* glsl */ `
uniform vec2 uSpan;
uniform float uDist;
varying vec2 vU;
void main() {
  vU = position.xy * 2.;
  gl_Position = projectionMatrix * modelViewMatrix
    * vec4(vU * uSpan * 1.1 * (uDist + ${HAZE}.), -${HAZE}., 1.);
}
`,
      hazeGlsl(),
      nightUniforms,
      screenBlend,
    ),
  ),
  7,
  startGroup,
);

/* The haze goes on all the way, so that it is one sky: it can be seen through the opening from the first
   moment, comes nearer in the flight, and lies behind both pages. */
export const veilUniforms = {
  ...windowUniforms,
  uSpan: nightUniforms.uSpan,
  uA: { value: 0 },
  uNear: { value: 1 },
  uTurn: { value: 1 },
  uFoe: { value: vec2() },
};
export const veil = add(
  new Mesh(
    quad,
    material(
      /* glsl */ `
uniform float uTurn;
uniform float uNear;
uniform vec2 uFoe;
varying vec2 vU;
void main() {
  vec2 f = vec2(uFoe.x / uVp.x * 2. - 1., 1. - uFoe.y / uVp.y * 2.);
  vU = (f + (position.xy - f) / uNear) * uTurn;
  gl_Position = vec4(position.xy, 0., 1.);
}
`,
      /* glsl */ `
${WINDOW_GLSL}${hazeGlsl('m = window(fpos());')}`,
      veilUniforms,
      screenBlend,
    ),
  ),
  18,
);
