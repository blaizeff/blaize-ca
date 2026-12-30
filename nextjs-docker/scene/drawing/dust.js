import { BufferAttribute, BufferGeometry, Points } from 'three';
import { BEHIND } from './glsl';
import { lightUniforms, startGroup } from './name';
import { flameOrigin } from './outline';
import { add, lowPower, material, random, screenBlend } from './stage';

/* fine dust in the flame's light. Holding draws it in; a flare pushes it out and lights it as it passes. */
export const dustUniforms = {
  uCam: lightUniforms.uCam,
  uFl: lightUniforms.uFl,
  uPull: { value: 0 },
  uFrt: lightUniforms.uFrt,
  uPx: { value: 900 },
  uA: { value: 1 },
};
{
  const n = lowPower ? 150 : 260;
  const pos = new Float32Array(n * 3);
  const s = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const z = random() * 2 - 1;
    const a = random() * 6.2832;
    const c = Math.sqrt(1 - z * z);
    const r = 0.42 * Math.pow(20, random());
    const X = flameOrigin.x + c * Math.cos(a) * r;
    const Y = flameOrigin.y + c * Math.sin(a) * r * 0.9;
    let Z = flameOrigin.z + z * r;
    /* never in front of the letters */
    if (Math.abs(X) < 2.6 && Y > -1.9 && Y < 1.2 && Z > -0.25) Z = -0.25 - Math.abs(z) * r;
    pos.set([X, Y, Math.min(Z, 5)], i * 3);
    s.set([r, random(), random()], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aS', new BufferAttribute(s, 3));
  add(
    new Points(
      g,
      material(
        /* glsl */ `${BEHIND}
attribute vec3 aS;
uniform float uPull;
uniform vec2 uFrt;
uniform float uPx;
uniform float uA;
uniform float uFl;
varying float vB;
varying float vW;
void main() {
  vec3 L = vec3(${flameOrigin.x.toFixed(4)}, ${flameOrigin.y.toFixed(4)}, .05);
  vec3 p = position + aS.x * .05 * vec3(sin(uTime * .13 + aS.y * 40.), cos(uTime * .11 + aS.y * 63.),
    sin(uTime * .09 + aS.z * 17.));
  vec3 d = L - p;
  float r = length(d);
  p += d / r * min(uPull * .55 * exp(-r * .8), r * .8);
  float fr = gs((r - uFrt.x) / .35) * uFrt.y;
  p -= d / r * fr * .12;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  float ds = -mv.z;
  gl_Position = projectionMatrix * mv;
  float sz = (.006 + .011 * aS.y) * uPx / ds, a = .5 + .5 * aS.z;
  if (sz < 1.6) {
    a *= sz * sz / 2.56;
    sz = 1.6;
  }
  a *= min(1., 5. / sz);
  gl_PointSize = min(sz, 22. * uDpr);
  vW = exp(-r * r * .55) * min(uFl, 1.4);
  vB = a * (.20 + 1.7 * vW + 2.2 * fr) * uA * smoothstep(.2, .9, ds);
  vec2 q = gl_Position.xy / gl_Position.w;
  vB *= behind(vec2(q.x * .5 + .5, .5 - q.y * .5) * uVp);
}
`,
        /* glsl */ `
varying float vB;
varying float vW;
void main() {
  vec2 c = gl_PointCoord - .5;
  float r = dot(c, c) * 4., x = vB * exp(-r * 2.6) * (1. - smoothstep(.7, 1., r));
  gl_FragColor = vec4(mix(vec3(.62, .72, .84) * x * .8, fire(x * 1.6), clamp(vW * 1.5, 0., 1.)), 0.);
}
`,
        dustUniforms,
        Object.assign({}, screenBlend, { depthTest: true }),
      ),
    ),
    12,
    startGroup,
  );
}
