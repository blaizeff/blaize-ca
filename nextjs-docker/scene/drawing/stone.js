import { DoubleSide } from 'three';
import { plainStone } from '@/page/plain-stone';
import { SLAB } from './marble/marble';
import marble from './marble/marble.json';
import { RISE, UNIT } from './outline';
import { overBlend } from './stage';

const float = (x) => x.toFixed(4);
const colour = (parts) => `vec3(${parts.map(float).join(',')})`;
const { across, down, strip, width, height } = SLAB;
/* the slab in the units of the name, and what part of its picture it is, down to the strip for the title */
const TABLE = /* glsl */ `
const float LIGHT = ${float(marble.light)};
const float SHEEN = ${float(marble.sheen)};
const float FIRE = ${float(marble.fire)};
const vec2 SLAB_AT = vec2(${float(SLAB.x)}, ${float(SLAB.y)});
const vec2 SLAB_SIZE = vec2(${float(width)}, ${float(height)});
const vec2 STRIP_SIZE = vec2(${float(width)}, ${float((strip / across) * width)});
const float SLAB_PART = ${float(down / (down + strip))};
const float STRIP_FROM = ${float((down + 5) / (down + strip))};
const float STRIP_PART = ${float((strip - 10) / (down + strip))};
`;

/* The marble that the name and the job title are sawn from, in the light of the night and of the flame. */
export const STONE = /* glsl */ `
uniform vec3 uL;
uniform vec3 uCam;
uniform float uFl;
uniform float uTight;
uniform float uIg;
uniform float uAmb;
uniform vec2 uFrt;
uniform float uFade;
uniform float uRel;
uniform vec2 uPar;
uniform sampler2D uSlab;
varying vec3 vP;
varying vec3 vN;
${TABLE}
#ifdef TITLE
varying float vT;
uniform vec4 uBurn;
uniform float uSide;
uniform float uDeep;
uniform float uGain;
const vec3 PLAIN = ${colour(plainStone.title)};
#else
uniform sampler2D uInk;
const vec3 PLAIN = ${colour(plainStone.name)};
const float vT = 1.;
#endif
/* the tones of the picture as light, the veins a little deeper than they are painted */
vec3 lin(vec3 c) {
  return c * c * (.695 * c + .305);
}
/* the sky as the polish shows it: dark, with a soft window high on the left that the cut edges catch */
float window(vec3 r) {
  vec2 q = vec2(dot(r, vec3(.80, -.52, .30)), dot(r, vec3(.52, .80, -.10)));
  return smoothstep(.62, .05, abs(q.x + .02)) * smoothstep(-.16, .30, q.y) * smoothstep(1.08, .62, q.y);
}
void main() {
  vec3 n = normalize(vN), V = normalize(uCam - vP);
  vec2 m = vec2(vP.x / ${UNIT} + 79.71, 26.67 - (vP.y - ${RISE}) / ${UNIT});
  float z = vP.z / ${UNIT}, side = 1. - step(.2, n.z), front = 1. - side;
#ifdef TITLE
  vec2 q = (m + vec2(20., 0.)) / STRIP_SIZE * 1.2;
  q = 1. - abs(mod(q, 2.) - 1.);
  vec3 alb = lin(texture2D(uSlab, vec2(q.x, STRIP_FROM + q.y * STRIP_PART)).rgb);
  float back = smoothstep(-uDeep, 0., vP.z), shade = .62;
#else
  vec2 w = (m - SLAB_AT) / SLAB_SIZE, e = vec2(n.x, -n.y);
  /* the sides are the slab folded back over the edge: the veins go round it without a seam */
  vec2 q = (m + e * side * min(z, 0.) - SLAB_AT) / SLAB_SIZE;
  vec3 alb = lin(texture2D(uSlab, vec2(q.x, min(q.y, .995) * SLAB_PART)).rgb);
  /* how much stone stands close by and keeps the light away */
  float ink = texture2D(uInk, w + e * 1.6 / max(length(e), .01) / SLAB_SIZE).r;
  float back = smoothstep(-8.5, -.2, z), shade = mix(1., 1. - smoothstep(.18, .62, ink) * .62, side);
#endif
  float turned = 1. - n.z;

  /* the night's own light: soft and nearly white, from high on the left in front. From below and from behind it is
     only blue. */
  float key = max(dot(n, normalize(vec3(-.40, .52, .76))), 0.);
  vec3 sky = mix(vec3(.140, .153, .183), vec3(.225, .245, .285), .5 + .5 * n.y);
  vec3 col = alb * (sky * 1.15 + vec3(.985, .975, .955) * LIGHT * key) * mix(1., shade * mix(.34, 1., back), side);

  /* the flame, a small warm light just in front of the word, and the front of a flare that runs out over it */
  vec3 L = uL - vP;
  float dl = length(L);
  L /= dl;
  float lam = max(dot(n, L), 0.), wrap = max((dot(n, L) + .35) / 1.35, 0.);
  float at = 1. / (1. + dl * dl * (.78 + uTight * 7.)), on = smoothstep(0., 1., uIg);
  float fl = uFl / (1. + max(uFl - 1., 0.) * .5);
  float flare = gs((dl - uFrt.x) / (.20 + .06 * uFrt.x)) * uFrt.y;
  float warm = fl * at * (lam * FIRE * mix(1., .62, side) + wrap * wrap * .22) + flare * (.22 + .7 * side);
#ifdef TITLE
  /* the title stands further off and is given more of the light, most of it under the i */
  float dx = vP.x - uL.x;
  warm = warm * uGain * .55 + fl * .085 * exp(-dx * dx * .8) * front;
#endif
  /* marble lets a little light in: near the flame it comes out again, warm */
  warm += fl * exp(-dl * dl * 2.1) * (.05 + .40 * turned);
  vec3 lit = alb * warm * mix(vec3(1., .50, .19), vec3(1., .62, .33), exp(-dl * dl * 1.2));

  /* polish */
  vec3 E = normalize(uCam + vec3(uPar * vec2(6., 1.), 0.) - vP), R = reflect(-E, n), H = normalize(L + V);
  float glance = .045 + .22 * pow(1. - max(dot(n, V), .22), 5.), sp = max(dot(n, H), 0.);
  /* the broad pale reflection that lies across the flat faces and goes with the pointer. It asks where one looks from,
     not how the edge leans, so it draws no line there. */
  float pane = .55 * gs((E.x * .8 - E.y * 1.6 - .05) / .085) * smoothstep(.72, .98, n.z) * front;
  vec3 shine = vec3(.93, .97, 1.) * (window(R) + pane) * glance * SHEEN * mix(1., .10, side) * back;
  vec3 glint = vec3(1., .66, .34) * on * fl * at * (pow(sp, 70.) * 1.1 + pow(sp, 14.) * .10);
  col = (col + shine) * uAmb * vT;

  /* uRel: how much of the stone shows. None before there is a fire: it begins as the plain one that the page drew. */
  col = mix(col, pow(PLAIN * vT, vec3(2.2)) * mix(.35, 1., front), 1. - uRel) + (lit + glint) * on;

  /* bright, never burnt out: what goes over .7 comes nearer to white and does not reach it. The last step is dithered,
     so a soft gradient shows no bands. */
  vec3 o = max(col - .70, 0.);
  col = min(col, .70) + .30 * (1. - exp(-o / .30));
  col = pow(col, vec3(1. / 2.2)) + (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) - .5) / 255.;
#ifdef TITLE
  /* from one language to the other: the same burning edge as in fire/burn.js. uBurn: where it starts, how far
     it has to go, seconds. */
  if (uSide != 0.) {
    vec2 p = fpos();
    float T = pow(length(p - uBurn.xy) / uBurn.z, .86) + .070 * (vn(p * vec2(.030, .036)) - .5) + .046
      * (vn(p * .085 + 9.) - .5) + .012 * (vn(p * .2) - .5), z = (uBurn.w - T) * uSide;
    if (z < 0.) discard;
    float hot = 3.6 * exp(-z * 90.) + 1.1 * exp(-z * 24.);
    col = mix(col, fire(hot), clamp(hot * .8, 0., 1.));
  }
#endif
  gl_FragColor = vec4(col, 1.) * uFade;
}
`;
export const stoneOptions = Object.assign({ side: DoubleSide }, overBlend, { depthWrite: true });
