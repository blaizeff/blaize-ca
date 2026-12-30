import {
  CustomBlending,
  OneFactor,
  OneMinusSrcColorFactor,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  ZeroFactor,
} from 'three';
import { $ } from '@/page/dom';
import { COMMON, FRAGMENT, MAX_RECTS } from './glsl';

export const canvas = $('#gl');
const context = canvas.getContext('webgl2', {
  antialias: true,
  alpha: false,
  depth: true,
  stencil: false,
  powerPreference: 'high-performance',
});
if (!context) throw new Error('no webgl2');
export const renderer = new WebGLRenderer({ canvas, context });
renderer.autoClear = false;
export const smallScreen = Math.min(screen.width, screen.height) < 560;
export const lowPower = smallScreen || (navigator.hardwareConcurrency || 8) <= 4;
export const scene = new Scene();
export const camera = new PerspectiveCamera(30, 1.6, 0.1, 200);
export const vec2 = (x, y) => new Vector2(x || 0, y || 0);
export const vec3 = (x, y, z) => new Vector3(x || 0, y || 0, z || 0);
export const vec4 = (x, y, z, w) => new Vector4(x || 0, y || 0, z || 0, w || 0);

/* the same stars on every visit */
let seed = 20261223;
export const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};
export const shared = {
  uTime: { value: 0 },
  uRes: { value: vec2(2, 2) },
  uVp: { value: vec2(2, 2) },
  uDpr: { value: 1 },
  uRect: { value: Array.from({ length: MAX_RECTS }, () => vec4()) },
  uDim: { value: new Float32Array(MAX_RECTS) },
  uRectN: { value: 0 },
};
export const material = (vs, fs, uniforms, o) =>
  new ShaderMaterial(
    Object.assign(
      {
        vertexShader: COMMON + vs,
        fragmentShader: FRAGMENT + fs,
        uniforms: Object.assign({}, shared, uniforms),
      },
      o || {},
    ),
  );

/* light that adds to what is behind it, but never past white: result = src + dst * (1 - src) */
export const screenBlend = {
  transparent: true,
  depthWrite: false,
  depthTest: false,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcColorFactor,
  blendSrcAlpha: ZeroFactor,
  blendDstAlpha: OneFactor,
};
export const overBlend = { transparent: true, depthWrite: false, premultipliedAlpha: true };
export const quad = new PlaneGeometry(2, 2);
export const add = (mesh, order, parent) => {
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  (parent || scene).add(mesh);
  return mesh;
};

/* The start page is what is on layer 0. What belongs to the way and not to a place is on layer 1, so that the
   start can be drawn without it. */
export const FRONT = 1;
