import { Mesh } from 'three';
import { smoothstep } from '@/page/math';
import { add, material, quad, vec4 } from './stage';

/* The backdrop: slate, lit by whatever burns in front of it */
export const backdropUniforms = {
  uDeep: { value: 0 },
  uFlm: { value: vec4(0, 0, 300, 0) },
  uEmb: { value: vec4(0, 0, 200, 0) },
};
export const BACKDROP_GLSL = /* glsl */ `
uniform float uDeep;
uniform vec4 uFlm;
uniform vec4 uEmb;
vec3 backdrop() {
  vec2 p = fpos(), uv = p / uVp;
  float as = uVp.x / uVp.y;
  vec2 c = uv - vec2(.5, .42);
  c.x *= min(as, 1.8);
  float r = length(c);
  vec3 col = mix(mix(vec3(.066, .130, .187), vec3(.036, .077, .116), smoothstep(0., .92, r)),
    mix(vec3(.044, .090, .133), vec3(.023, .051, .079), smoothstep(0., 1., r)), uDeep);
  /* light hangs in the air around a flame, unevenly, as it does in a dark room */
  float hz = .72 + .56 * (vn(p * .0052 + vec2(uTime * .021, -uTime * .034)) * .62
    + vn(p * .0131 + vec2(-uTime * .03, -uTime * .06)) * .38);
  vec2 w = (p - uFlm.xy) / uFlm.z;
  float g = exp(-length(w) * 2.5) * uFlm.w * hz;
  col = airlit(col, g);
  w = (p - uEmb.xy) / uEmb.z;
  g = exp(-length(w) * 3.) * uEmb.w * hz;
  col = airlit(col, g);
  return col + dith();
}
`;
add(
  new Mesh(
    quad,
    material(
      `void main() { gl_Position = vec4(position.xy, 1., 1.); }`,
      /* glsl */ `${BACKDROP_GLSL}void main() {
  gl_FragColor = vec4(backdrop(), 1.);
}
`,
      backdropUniforms,
      { depthTest: false, depthWrite: false },
    ),
  ),
  -1000,
);

/* how deep the sky is: a room at the start, the night on the way, a little lighter where there is something
   to read */
export const depthAt = (t) =>
  smoothstep(0.5, 1, t) * (1 - 0.8 * (smoothstep(1.5, 1.95, t) - smoothstep(3, 3.35, t)));
