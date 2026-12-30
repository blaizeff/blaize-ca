import { Mesh, PlaneGeometry } from 'three';
import { air } from './air';
import { startGroup } from './name';
import { DISTANCE_GLSL, DOMAIN, OPENING_GLSL, RISE, UNIT, WICK, heart, uSdf } from './outline';
import { add, material, overBlend, vec2 } from './stage';

/* the flame. uShp squeezes and stretches it (hold and flare), uFlu bends it (the air), uOpen parts it (going
   in). */
export const flameUniforms = {
  uSdf,
  uFlu: { value: null },
  uIg: { value: 0 },
  uShp: { value: vec2(1, 1) },
  uLean: { value: vec2() },
  uHeat: { value: 1 },
  uOpen: { value: 0 },
  uA: { value: 1 },
  uBl: { value: 1 },
  uThru: { value: 0 },
};
export const FLAME_GLSL = /* glsl */ `${DISTANCE_GLSL}${OPENING_GLSL}
uniform sampler2D uFlu;
uniform vec2 uShp;
uniform vec2 uLean;
uniform float uIg;
uniform float uOpen;
const vec2 WICK = vec2(${WICK[0]}, ${WICK[1]});
/* distance to the flame at p in logo units, after the air, the licks and the squeeze; h is the height above
   the wick. qh is the same place without the licks: the opening is drawn there, so its edge stays round.
   Whichever way the flame was leaning, it stands up straight as it opens. */
float flame(vec2 p, out float h, out vec2 q, out vec2 qh) {
  h = clamp((WICK.y - p.y) / 21., 0., 2.6);
  float calm = 1. - .94 * smoothstep(0., .17, uOpen);
  vec2 D = tcub(uFlu, (p - DOM.xy) / DOM.zw, vec2(44., 52.)).rg * calm;
  qh = q = p - D * smoothstep(-.03, .6, h) - uLean * calm * h * h * (1. - .18 * min(h, 1.6));
  float n1 = vn(vec2(p.x * .14 + 3., p.y * .10 + uTime * 1.2)),
    n2 = vn(vec2(p.x * .33 - 7., p.y * .21 + uTime * 2.5));
  q.x += (n1 - .5) * 3.4 * h * h + (n2 - .5) * 1.3 * h;
  q.y += (n2 - .5) * 2. * h;
  q = WICK + (q - WICK) / uShp;
  qh += (vec2(vn(p * .10 + vec2(1.7, uTime * .55)), vn(p * .10 + vec2(uTime * .5, 8.3))) - .5) * 1.7
    * smoothstep(.04, .40, uOpen) * smoothstep(.10, .55, h);
  return sdf(q) * min(uShp.x, uShp.y) + (1. - uIg) * (2. + h * 18.);
}
/* how much of the opening there is at a place whose distance from its edge is ah */
float opened(float ah) {
  float sf = mix(3.0, .20, smoothstep(0., .36, uOpen)) + fwidth(ah) * .8;
  return smoothstep(sf, -sf * .8, ah) * smoothstep(0., .17, uOpen);
}
`;
export const flameMesh = (() => {
  const g = new PlaneGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < 4; i++) {
    p.setXYZ(i, DOMAIN[0] + (p.getX(i) + 0.5) * DOMAIN[2], DOMAIN[1] + (0.5 - p.getY(i)) * DOMAIN[3], 0);
  }
  return add(
    new Mesh(
      g,
      material(
        /* glsl */ `
uniform float uBl;
varying vec2 vS;
void main() {
  vS = position.xy;
  vec2 s = vec2(${heart[0]}, ${heart[1]}) + (position.xy - vec2(${heart[0]}, ${heart[1]})) * uBl;
  gl_Position = projectionMatrix * modelViewMatrix
    * vec4((s.x - 79.71) * ${UNIT}, -(s.y - 26.67) * ${UNIT} + ${RISE}, .075, 1.);
}
`,
        /* glsl */ `${FLAME_GLSL}
uniform float uHeat;
uniform float uA;
uniform float uThru;
varying vec2 vS;
void main() {
  float h;
  vec2 q, qh;
  float d = flame(vS, h, q, qh), e = -d, ao = uOpen;
  float soft = mix(.30, 1.30, smoothstep(.15, 1.15, h)) * mix(1., 1.7, ao) + fwidth(d) * .7;
  float body = smoothstep(-soft * .8, soft, e), in_ = max(e, 0.);
  /* thin sheets sliding up inside it */
  float sh = vn(vec2(q.x * .46 + 1.3 * vn(q * .21), q.y * .13 + uTime * 1.7)),
    s2 = vn(vec2(q.x * 1.25, q.y * .26 + uTime * 3.));
  /* hot nearly to its edge, clear and thin where it leaves the wick, golden toward the tip */
  float X = body * (.80 + 6.6 * (1. - exp(-in_ * in_ * .085 - in_ * .23))) * (.58 + .58 * sh + .24 * s2);
  float cup = length((q - vec2(WICK.x, WICK.y - 1.2)) * vec2(.62, 1.));
  X *= mix(.50, 1., smoothstep(.2, 5.0, cup + h * 2.6));
  X *= mix(1.12, .46, smoothstep(.22, 1.25, h));
  /* the opening: a round window of night that grows from the heart. The fire round it is still the one flame,
     with its one tip: a thin line at its foot, thicker on its sides, tall above. It only ever licks outward
     and upward; nothing points into the night. */
  float hole = 0., gd = max(d, 0.), bd = body;
  if (ao > .002) {
    float up = uTime * 1.15, ah = aper(qh, ao), r = max(ah, 0.), hh = clamp((21. - vS.y) / 19., 0., 2.6);
    hole = opened(ah);
    float wv = vn(vec2(vS.x * .13 + 2., vS.y * .060 + up * .55)) - .5,
      a1 = vn(vec2(vS.x * .27 + wv * 2.2, vS.y * .080 + up)),
      a2 = vn(vec2(vS.x * .62 + wv * 4.4, vS.y * .120 + up * 1.8 + 5.)),
      a3 = vn(vec2(vS.x * 1.7 + wv * 7., vS.y * .26 + up * 3.1 + 9.));
    float rise = smoothstep(.15, 1., hh), G = 1. + .15 * smoothstep(.08, .85, ao),
      W = mix(1.2, .50, smoothstep(.1, .8, ao)) * (.45 + 1.1 * a2) * mix(.30, 1.15, smoothstep(.0, .55, hh));
    /* higher up it gathers into one tip, and the tip sways */
    float gw = smoothstep(.05, .6, ao), tp = smoothstep(.70, 2.1, hh) * gw;
    vec2 g = vec2(q.x + wv * 2.4 * rise * ao + (a3 - .5) * .7 * rise * gw, q.y
      + (3.0 * (a2 - .34) + 1.1 * (a3 - .45)) * rise * (1. - .75 * smoothstep(.9, 1.5, hh)) * gw);
    float ax = 91.9 + wv * 7. * tp + 2.2 * tp;
    g.x = ax + (g.x - ax) * (1. + 2.3 * tp);
    g.y = MID.y + (g.y - MID.y) / (1. + .62 * gw * smoothstep(0., 9., MID.y - g.y));
    float o1 = sdf(MID + (g - MID) / G) * G, o3 = ah - W, kq = clamp(.5 + .5 * (o3 - o1) / 1.6, 0., 1.),
      o2 = mix(o3, o1, kq) - 1.6 * kq * (1. - kq), s3 = .16 + .95 * rise * (.30 + a1) + 1.1 * tp + fwidth(o2)
      * .7, b2 = smoothstep(s3, -s3 * .8, o2);
    /* 0 at the edge of the night, 1 where the fire ends */
    float u = r / (r + max(-o2, 0.) + .12);
    float X2 = b2 * (.75 + 6.4 * pow(1. - u, 1.9) * (.60 + .65 * a2) + 2.1 * (1. - u))
      * (.72 + .42 * vn(vec2(g.x * .7 + wv * 3., q.y * .10 + up * 2.2)))
      * mix(1., .52, smoothstep(.8, 1.9, hh));
    float ch = smoothstep(.12, .55, ao);
    X = mix(X, X2, ch);
    bd = mix(body, b2, ch);
    gd = mix(gd, max(o2, 0.), ch);
  }
  /* the edge of the opening cools through amber to the dark of the night, never through grey */
  float hx = pow(1. - hole, 1.7);
  X *= uHeat * hx;
  /* the glow around it is the same light, only thinner */
  vec2 ed = min(vS - DOM.xy, DOM.xy + DOM.zw - vS);
  float rim_ = smoothstep(0., 15., min(ed.x, ed.y));
  float gl = (.36 * exp(-gd * .40) + .17 * exp(-gd * .13)) * rim_ * uIg * uHeat * (1. - hole)
    * mix(1., .42, ao);
  vec3 col = fire(X * 1.25 + gl * mix(1., .45, bd));
  col += vec3(.02, .04, .08) * body * (1. - smoothstep(0., .20, h)) * .6 * (1. - ao);
  float a = (1. - hole) * smoothstep(.7, 3.8, X) * .94;
  /* through the opening: the deep, not the room. On the way home (uThru) nothing is painted there: the start
     itself shows through it. */
  float nt = smoothstep(.10, .92, hole);
  a = max(a, nt * (1. - uThru));
  col = col * (1. - nt) + vec3(.030, .064, .098) * nt * (1. - uThru) + fire(X * 1.25) * nt * .8;
  /* light over light never adds past the colour of fire */
  a = max(a, dot(col, vec3(.52, .38, .10)) * .92);
  gl_FragColor = vec4(col, a) * uA;
}
`,
        flameUniforms,
        overBlend,
      ),
    ),
    14,
    startGroup,
  );
})();
flameUniforms.uFlu.value = air.tex;
