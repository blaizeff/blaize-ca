import { Mesh } from 'three';
import { BACKDROP_GLSL, backdropUniforms } from './backdrop';
import { FLAME_GLSL, flameMesh, flameUniforms } from './flame';
import { heart } from './outline';
import { add, material, overBlend, quad, shared, vec2, vec4 } from './stage';

/* The way home: the same flame once more, met from far off, and the sky one is still in, with its opening
   left out. What is behind them is the start page itself, drawn just before, see draw(). */
export const gateUniforms = Object.assign({}, flameUniforms, {
  uIg: { value: 1 },
  uShp: { value: vec2(1, 1) },
  uLean: { value: vec2() },
  uHeat: { value: 1 },
  uOpen: { value: 0 },
  uA: { value: 1 },
  uBl: { value: 1 },
  uThru: { value: 1 },
});
export const gateMesh = add(new Mesh(flameMesh.geometry, flameMesh.material.clone()), 14);
gateMesh.material.uniforms = Object.assign({}, shared, gateUniforms);
export const nearSkyUniforms = Object.assign({}, backdropUniforms, gateUniforms, {
  uDeep: { value: 1 },
  uFlm: { value: vec4(0, 0, 300, 0) },
  uAt: { value: vec4(0, 0, 1, 0) },
});
export const nearSky = add(
  new Mesh(
    quad,
    material(
      `void main() { gl_Position = vec4(position.xy, 1., 1.); }`,
      /* glsl */ `${BACKDROP_GLSL}${FLAME_GLSL}
uniform vec4 uAt;
uniform float uA;
uniform float uBl;
void main() {
  float a = uA;
  if (uOpen > .002) {
    float h;
    vec2 q, qh, c = vec2(${heart[0]}, ${heart[1]});
    flame(c + (fpos() - uAt.xy) / (uAt.z * uBl), h, q, qh);
    a *= 1. - smoothstep(.10, .92, opened(aper(qh, uOpen)));
  }
  gl_FragColor = vec4(backdrop() * a, a);
}
`,
      nearSkyUniforms,
      Object.assign({}, overBlend, { depthTest: false }),
    ),
  ),
  -950,
);
nearSky.visible = gateMesh.visible = false;
