export const MAX_RECTS = 30;

/* Shared shader code. One material for everything that burns: fire(x) is the colour of x units of heat, from
   a dull coal through the amber of the brand to nearly white. */
export const COMMON = /* glsl */ `
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uVp;
uniform float uDpr;
vec3 fire(float x) {
  x = max(x, 0.);
  float a = min(x, 2.), b = clamp(x - 2., 0., 2.4), c = max(x - 4.4, 0.);
  return 1. - exp(-vec3(x, .420 * a + .165 * b + .255 * c, .145 * a + .095 * b + .185 * c));
}
vec3 airlit(vec3 c, float x) {
  x = max(x, 0.);
  c *= exp(-x * vec3(.0, .20, .62));
  return 1. - (1. - c) * exp(-x * vec3(1., .47, .185));
}
float h1(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x),
    f.y);
}
float gs(float x) {
  return exp(-x * x);
}
float rbox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}
vec4 pxp(vec2 p) {
  return vec4(p.x / uVp.x * 2. - 1., 1. - p.y / uVp.y * 2., 0., 1.);
}
`;
export const FRAGMENT = /* glsl */ `${COMMON}
vec2 fpos() {
  return vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
}
float dith() {
  return (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
}
/* smooth lookups, so nothing shows a grid when the camera is close */
vec4 tcub(sampler2D s, vec2 uv, vec2 sz) {
  vec2 p = uv * sz - .5, i = floor(p), f = p - i;
  vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f
    * f / 6., w2 = 1. - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, a = (i - .5 + w1 / g0) / sz, b = (i + 1.5 + w3 / g1) / sz;
  return g0.y * (g0.x * texture2D(s, a) + g1.x * texture2D(s, vec2(b.x, a.y))) + g1.y
    * (g0.x * texture2D(s, vec2(a.x, b.y)) + g1.x * texture2D(s, b));
}
`;

/* Stars are everywhere, behind the words too. Behind a line of text they are a little fainter: 1 in the open,
   less in the middle of a line, and nowhere between the two an edge. uDim: how much of each line can be read
   just now; below 0 it is a box one can see, whose glass dims whatever is behind it. */
export const BEHIND = /* glsl */ `
uniform vec4 uRect[${MAX_RECTS}];
uniform float uDim[${MAX_RECTS}];
uniform int uRectN;
float behind(vec2 p) {
  float m = 1.;
  for (int i = 0; i < ${MAX_RECTS}; i++) {
    if (i >= uRectN) break;
    vec4 r = uRect[i];
    float h = r.w - r.y;
    if (uDim[i] < 0.) {
      vec2 q = max(r.xy - p, p - r.zw);
      m = min(m, 1. + uDim[i] * step(max(q.x, q.y), 0.));
      continue;
    }
    vec2 q = max(vec2(r.x, r.y + h * .3) - p, p - vec2(r.z, r.w - h * .3));
    float l = length(max(q, 0.)) / (h * .42);
    m = min(m, 1. - .5 * uDim[i] * exp(-l * l));
  }
  return m;
}
`;
