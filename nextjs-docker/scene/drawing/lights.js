import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
} from 'three';
import { add, material, quad, screenBlend } from './stage';

/* The fire layer: everything small that burns, placed in CSS pixels. Rebuilt every frame. */
export const lights = (() => {
  const NL = 420;
  const a = new Float32Array(NL * 4);
  const b = new Float32Array(NL * 4);
  const A = new InstancedBufferAttribute(a, 4);
  const B = new InstancedBufferAttribute(b, 4);
  A.setUsage(DynamicDrawUsage);
  B.setUsage(DynamicDrawUsage);
  const g = new InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  g.setAttribute('aA', A);
  g.setAttribute('aB', B);
  g.instanceCount = 0;
  /* a light: head, tail, core radius, glow radius, heat, warmth (1 fire, 0 starlight) */
  add(
    new Mesh(
      g,
      material(
        /* glsl */ `
attribute vec4 aA;
attribute vec4 aB;
varying vec2 vP;
varying vec4 vB;
varying float vL;
void main() {
  vec2 h = aA.xy, t = aA.zw, d = h - t;
  float ln = length(d);
  vec2 dr = ln > .01 ? d / ln : vec2(1., 0.), nr = vec2(-dr.y, dr.x);
  float R = max(aB.x * 3.2, aB.y) + 1.;
  vec2 p = mix(t, h, position.x * .5 + .5) + dr * position.x * R + nr * position.y * R;
  vP = vec2(dot(p - t, dr), dot(p - t, nr));
  vB = aB;
  vL = ln;
  gl_Position = pxp(p);
}
`,
        /* glsl */ `
varying vec2 vP;
varying vec4 vB;
varying float vL;
void main() {
  float u = clamp(vP.x, 0., vL);
  vec2 d = vec2(vP.x - u, vP.y);
  float l = length(d), k = vL > .5 ? mix(.05, 1., pow(u / vL, 1.6)) : 1.;
  float hd = length(vec2(vP.x - vL, vP.y)), c = exp(-l * l / (vB.x * vB.x) * 1.1), gl = vB.y > vB.x
    ? pow(max(1. - hd / vB.y, 0.), 3.) : 0.;
  float x = vB.z * c * 2.5 * k, g = vB.z * gl * .30;
  vec3 cool = 1. - exp(-(x + g) * vec3(.92, 1.06, 1.20) * .8);
  gl_FragColor = vec4(mix(cool, 1. - (1. - fire(x)) * exp(-g * vec3(1., .53, .21)), vB.w), 0.);
}
`,
        {},
        Object.assign({ side: DoubleSide }, screenBlend),
      ),
    ),
    210,
  );
  /* a thread: a line with a hot centre, its own width and heat at every point */
  const NV = 2600;
  const lp = new Float32Array(NV * 2);
  const lq = new Float32Array(NV * 4);
  const ix = new Uint16Array(NV * 3);
  const LP = new BufferAttribute(lp, 2);
  const LQ = new BufferAttribute(lq, 4);
  LP.setUsage(DynamicDrawUsage);
  LQ.setUsage(DynamicDrawUsage);
  const IX = new BufferAttribute(ix, 1);
  IX.setUsage(DynamicDrawUsage);
  const lg = new BufferGeometry();
  lg.setAttribute('position', new BufferAttribute(new Float32Array(NV * 3), 3));
  lg.setAttribute('aP', LP);
  lg.setAttribute('aQ', LQ);
  lg.setIndex(IX);
  add(
    new Mesh(
      lg,
      material(
        /* glsl */ `
attribute vec2 aP;
attribute vec4 aQ;
varying vec4 vQ;
void main() {
  vQ = aQ;
  gl_Position = pxp(aP);
}
`,
        /* glsl */ `
varying vec4 vQ;
void main() {
  float l = abs(vQ.x), w = vQ.y;
  float c = exp(-l * l / (w * w) * 1.2), gl = exp(-l / (w * 2.6 + 1.5)) * .16;
  float tg = step(1.5, vQ.w), e = 1. - smoothstep(mix(w * 3. + 4., w * 1.6 + .8, tg),
    mix(w * 4. + 7., w * 2.6 + 2.2, tg), l);
  float x = vQ.z * (c * 1.7 + gl) * e;
  vec3 cool = vec3(.62, .72, .84) * x * .7;
  gl_FragColor = vec4(vQ.w < -.5 ? vec3(.50, .60, .70) * vQ.z * exp(-l * l / (w * w * 5.)) * .6
    : mix(cool, fire(x), min(vQ.w, 1.)), 0.);
}
`,
        {},
        Object.assign({ side: DoubleSide }, screenBlend),
      ),
    ),
    200,
  );
  let nl = 0;
  let nv = 0;
  let ni = 0;
  const L = {
    reset() {
      nl = nv = ni = 0;
    },
    light(x, y, tx, ty, r, glow, heat, warm) {
      if (nl >= NL || heat < 0.004) return;
      const k = nl++ * 4;
      a[k] = x;
      a[k + 1] = y;
      a[k + 2] = tx;
      a[k + 3] = ty;
      b[k] = r;
      b[k + 1] = glow;
      b[k + 2] = heat;
      b[k + 3] = warm;
    },
    /* pts: [x, y, width, heat] per point */
    line(pts, n, warm) {
      if (n < 2 || nv + n * 2 > NV) return;
      const s = nv;
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        const q = pts[Math.min(n - 1, i + 1)];
        const o = pts[Math.max(0, i - 1)];
        let dx = q[0] - o[0];
        let dy = q[1] - o[1];
        const l = Math.hypot(dx, dy) || 1;
        dx /= l;
        dy /= l;
        /* warm 2: a tight stroke, for drawings with bends */
        const R = warm > 1.5 ? p[2] * 2.6 + 2.2 : p[2] * 4 + 7;
        for (let e = -1; e < 2; e += 2) {
          lp[nv * 2] = p[0] - dy * R * e;
          lp[nv * 2 + 1] = p[1] + dx * R * e;
          lq[nv * 4] = R * e;
          lq[nv * 4 + 1] = p[2];
          lq[nv * 4 + 2] = p[3];
          lq[nv * 4 + 3] = warm;
          nv++;
        }
        if (i < n - 1) {
          const k = s + i * 2;
          ix[ni++] = k;
          ix[ni++] = k + 1;
          ix[ni++] = k + 2;
          ix[ni++] = k + 1;
          ix[ni++] = k + 3;
          ix[ni++] = k + 2;
        }
      }
    },
    flush() {
      g.instanceCount = nl;
      A.needsUpdate = B.needsUpdate = true;
      lg.setDrawRange(0, ni);
      LP.needsUpdate = LQ.needsUpdate = true;
      IX.needsUpdate = true;
    },
  };
  return L;
})();
