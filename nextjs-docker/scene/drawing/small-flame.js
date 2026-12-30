import { DISTANCE_GLSL } from './outline';

/* The ember's flame, in CSS pixels. It is cut from the logo's. */
export const SMALL_FLAME_GLSL = /* glsl */ `${DISTANCE_GLSL}
/* the brand flame standing on the origin, one unit tall per u pixels, bent by b at the tip */
float tiny(vec2 p, float u, float b, float t) {
  float h = clamp(-p.y / u, 0., 1.15);
  vec2 q = p;
  q.x -= b * h * h * u;
  q.x += ((vn(vec2(p.x / u * 2.2 + t, p.y / u * 1.9 + uTime * 1.5 + t)) - .5) * .20 * h * h
    + (vn(vec2(p.x / u * 5. + t, p.y / u * 3.7 + uTime * 3.)) - .5) * .07 * h) * u;
  q.y += (vn(vec2(t * 3., uTime * 2.2 + p.y / u * 2.)) - .5) * .16 * h * u;
  float k = 20.97 / u;
  vec2 z = vec2(91.7, 20.97) + q * k, c = clamp(z, DOM.xy + 1., DOM.xy + DOM.zw - 1.);
  return (sdf(c) + length(z - c)) / k;
}
`;
