import {
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  MaxEquation,
  Mesh,
  OneFactor,
} from 'three';
import { add, lowPower, material, quad, vec2 } from './stage';

/* Words that turn to light. Every letter of the message is one fine line of light along its own outline. It
   comes loose from the page whole, glides, and is drawn out into a thread that thins as it stretches. Threads
   never add up where they cross: the brighter one wins, so the skein stays fine however long the message is.
   */
export const MAX_POINTS = lowPower ? 12000 : 48000;
export const wordUniforms = {
  uT: { value: -1 },
  uTo: { value: vec2() },
  uFar: { value: 400 },
  uFan: { value: 1 },
};
export const wordsLight = (() => {
  const a = new Float32Array(MAX_POINTS * 6);
  const b = new InstancedInterleavedBuffer(a, 6, 1);
  b.setUsage(DynamicDrawUsage);
  /* a point: x, y, the way to the middle of its stroke; letter * 8 + loop, when it lets go. Each instance is
     the piece from one point to the next. */
  const g = new InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  [
    ['aP', 4, 0],
    ['aI', 2, 4],
    ['aQ', 4, 6],
    ['aJ', 2, 10],
  ].forEach(([n, z, o]) => g.setAttribute(n, new InterleavedBufferAttribute(b, z, o)));
  g.instanceCount = 1;
  const m = add(
    new Mesh(
      g,
      material(
        /* glsl */ `
attribute vec4 aP;
attribute vec2 aI;
attribute vec4 aQ;
attribute vec2 aJ;
uniform float uT;
uniform vec2 uTo;
uniform float uFar;
uniform float uFan;
varying vec3 vP;
varying float vW;
varying float vH;
varying float vB;
float sd(float i) {
  return fract(sin(i * 78.233 + 1.7) * 43758.5453);
}
/* where a point is, t seconds after it let go: its outline closes to one line, and it leaves slowly, then
   faster and faster, along an arc of its own. What is nearer is always further ahead, so everything draws out
   and nothing crowds. */
vec2 at(vec4 a, float t, float k, out float r) {
  vec2 d = a.xy + a.zw * smoothstep(-.01, .10, t) - uTo;
  t = max(t, 0.);
  float D0 = max(length(d), .5), u = min(t / .56, 1.3);
  r = pow(max(1. - pow(uFar / D0, 1.25) * u * u * (1.35 - .35 * u), 0.), .8);
  float w = 1. - r, an = w * w * (.36 + .22 * (k - .5) * uFan);
  k = .5 + (k - .5) * uFan;
  mat2 m = mat2(cos(an), sin(an), -sin(an), cos(an));
  return uTo + m * d * r + vec2(d.y, -d.x) / D0 * (k - .5) * min(D0 * .15, 44.) * 4. * w * w * r;
}
void main() {
  float k = sd(floor(aI.x / 8.)), r1, r2, t1 = uT - aI.y, t2 = uT - aJ.y;
  vec2 p = at(aP, t1, k, r1), q = at(aQ, t2, k, r2), e = q - p;
  float ln = length(e);
  vec2 dr = ln > .001 ? e / ln : vec2(1., 0.), nr = vec2(-dr.y, dr.x);
  float st = ln / max(length(aQ.xy - aP.xy), .05), S = position.x * .5 + .5, t = mix(t1, t2, S),
    r = mix(r1, r2, S), R = 3.4;
  vW = mix(.52, .28, smoothstep(1.2, 8., st));
  vec2 P = mix(p, q, S) + (dr * position.x + nr * position.y) * R;
  vP = vec3(dot(P - p, dr), dot(P - p, nr), ln);
  vH = mix(5.6, 3.9, smoothstep(0., .24, t)) + 1.2 * smoothstep(.30, .05, r);
  vB = step(abs(aI.x - aJ.x), .1) * smoothstep(-.06, .03, t) * smoothstep(.015, .10, r)
    * mix(1., .55, smoothstep(1.6, 12., st)) * (.80 + .20 * k);
  gl_Position = abs(aI.x - aJ.x) < .1 ? pxp(P) : vec4(2., 2., 2., 1.);
}
`,
        /* glsl */ `
varying vec3 vP;
varying float vW;
varying float vH;
varying float vB;
void main() {
  float l = length(vec2(vP.x - clamp(vP.x, 0., vP.z), vP.y)), aa = .62 / uDpr, c = 1.
    - smoothstep(vW - aa, vW + aa, l), h = exp(-l * l * .55) * (1. - smoothstep(2.2, 3.4, l));
  gl_FragColor = vec4(max(fire(vH) * c, fire(.40) * h) * vB, 0.);
}
`,
        wordUniforms,
        {
          transparent: true,
          depthWrite: false,
          depthTest: false,
          side: DoubleSide,
          blending: CustomBlending,
          blendEquation: MaxEquation,
          blendSrc: OneFactor,
          blendDst: OneFactor,
        },
      ),
    ),
    205,
  );
  m.visible = false;
  return { m, a, b, g };
})();
