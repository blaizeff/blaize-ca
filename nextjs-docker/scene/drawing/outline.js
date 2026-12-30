import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RedFormat } from 'three';
import { clamp, mix, smoothstep } from '@/page/math';
import { vec3 } from './stage';

/* The flame's outline, as an exact distance field */
export const UNIT = 4.4 / 159.42;
export const RISE = 0.34;
export const DOMAIN = [59, -40, 66, 76];
const GRID_WIDTH = 132;
const GRID_HEIGHT = 152;
const outline = [];
[
  [91.97, 0, 91.97, 0, 94.89, 6.54, 87.42, 11.21],
  [87.42, 11.21, 81.17, 15.12, 85.17, 20.57, 89.92, 20.97],
  [89.92, 20.97, 95.87, 21.48, 104.01, 15.93, 101.07, 8.01],
  [101.07, 8.01, 99.05, 2.57, 91.97, 0, 91.97, 0],
].forEach((b) => {
  for (let i = 0; i < 24; i++) {
    const s = i / 24;
    const m = 1 - s;
    outline.push([
      m * m * m * b[0] + 3 * m * m * s * b[2] + 3 * m * s * s * b[4] + s * s * s * b[6],
      m * m * m * b[1] + 3 * m * m * s * b[3] + 3 * m * s * s * b[5] + s * s * s * b[7],
    ]);
  }
});
export let heart = [92.5, 14];
const distances = new Float32Array(GRID_WIDTH * GRID_HEIGHT);
const distanceTexture = (() => {
  const a = new Uint16Array(GRID_WIDTH * GRID_HEIGHT);
  /* each edge once: where it starts, how it runs, and its length squared */
  const edges = outline.flatMap(([x, y], k) => {
    const next = outline[(k + 1) % outline.length];
    const ex = next[0] - x;
    const ey = next[1] - y;
    return [x, y, ex, ey, ex * ex + ey * ey || 1];
  });
  const n = edges.length;
  let best = -1;
  for (let j = 0; j < GRID_HEIGHT; j++) {
    for (let i = 0; i < GRID_WIDTH; i++) {
      const x = DOMAIN[0] + ((i + 0.5) / GRID_WIDTH) * DOMAIN[2];
      const y = DOMAIN[1] + ((j + 0.5) / GRID_HEIGHT) * DOMAIN[3];
      let d2 = 1e9;
      let inside = false;
      for (let k = 0; k < n; k += 5) {
        const ex = edges[k + 2];
        const ey = edges[k + 3];
        const qx = x - edges[k];
        const qy = y - edges[k + 1];
        let h = (qx * ex + qy * ey) / edges[k + 4];
        h = h < 0 ? 0 : h > 1 ? 1 : h;
        const dx = qx - ex * h;
        const dy = qy - ey * h;
        const near = dx * dx + dy * dy;
        if (near < d2) d2 = near;
        if (qy < 0 !== qy < ey && qx < (ex * qy) / ey) inside = !inside;
      }
      const d = Math.sqrt(d2) * (inside ? -1 : 1);
      if (-d > best) {
        best = -d;
        heart = [x, y];
      }
      a[j * GRID_WIDTH + i] = DataUtils.toHalfFloat(d);
      distances[j * GRID_WIDTH + i] = d;
    }
  }
  const t = new DataTexture(a, GRID_WIDTH, GRID_HEIGHT, RedFormat, HalfFloatType);
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
})();

/* The opening: the flame's own outline, smaller and rounder, growing from its heart. Negative inside. The
   same few numbers serve the flame, the stars seen through it, and the ember that is born on its lower lip.
   */
const MIDDLE = [93.0, 13.3];
const OPEN_SCALE = [0.24, 0.735, 1.1];
const OPEN_GROWTH = [1.3, 2.5];
const distanceAt = (x, y) => {
  const cx = clamp(x, DOMAIN[0] + 0.6, DOMAIN[0] + DOMAIN[2] - 0.6);
  const cy = clamp(y, DOMAIN[1] + 0.6, DOMAIN[1] + DOMAIN[3] - 0.6);
  const u = ((cx - DOMAIN[0]) / DOMAIN[2]) * GRID_WIDTH - 0.5;
  const v = ((cy - DOMAIN[1]) / DOMAIN[3]) * GRID_HEIGHT - 0.5;
  const i = clamp(Math.floor(u), 0, GRID_WIDTH - 2);
  const j = clamp(Math.floor(v), 0, GRID_HEIGHT - 2);
  const k = j * GRID_WIDTH + i;
  return (
    mix(
      mix(distances[k], distances[k + 1], u - i),
      mix(distances[k + GRID_WIDTH], distances[k + GRID_WIDTH + 1], u - i),
      v - j,
    ) + Math.hypot(x - cx, y - cy)
  );
};

/* a drop: round below, narrow above, leaning the way the flame's own tip leans */
const dropAt = (x, y, k) => {
  const r1 = 7.6 * k;
  const r2 = 0.8 * k;
  const h = 9.6 * k;
  const dx = x - MIDDLE[0];
  const dy = MIDDLE[1] + 0.3 - y;
  const px = Math.abs(dx * 0.988 + dy * 0.152);
  const py = dy * 0.988 - dx * 0.152;
  const b = (r1 - r2) / h;
  const a = Math.sqrt(1 - b * b);
  const q = -b * px + a * py;
  return q < 0 ? Math.hypot(px, py) - r1 : q > a * h ? Math.hypot(px, py - h) - r2 : a * px + b * py - r1;
};
const openingAt = (x, y, o) => {
  const k = mix(OPEN_SCALE[0], OPEN_SCALE[1], Math.pow(o, OPEN_SCALE[2]));
  return (
    mix(
      distanceAt(MIDDLE[0] + (x - MIDDLE[0]) / k, MIDDLE[1] + (y - MIDDLE[1]) / k) * k,
      dropAt(x, y, k),
      mix(1, 0.46, smoothstep(0.05, 0.7, o)),
    ) -
    mix(OPEN_GROWTH[0], OPEN_GROWTH[1], o) * smoothstep(0, 0.08, o)
  );
};
export const lipAt = (x, o) => {
  let was = -1;
  for (let y = MIDDLE[1]; y < 24; y += 0.16) {
    const v = openingAt(x, y, o);
    if (v > 0) return y - (0.16 * v) / (v - was);
    was = v;
  }
  return 21;
};
export const toWorldX = (x) => (x - 79.71) * UNIT;
export const toWorldY = (y) => -(y - 26.67) * UNIT + RISE; /* logo units to world units */
export const flameOrigin = vec3(toWorldX(heart[0]), toWorldY(heart[1]), 0.03);
export const DOMAIN_GLSL = `const vec4 DOM=vec4(${DOMAIN.map((v) => v.toFixed(1)).join(',')});
`;
export const DISTANCE_GLSL = `uniform sampler2D uSdf;${DOMAIN_GLSL}
float sdf(vec2 p) {
  return tcub(uSdf, (p - DOM.xy) / DOM.zw, vec2(${GRID_WIDTH}., ${GRID_HEIGHT}.)).r;
}
`;
export const OPENING_GLSL = /* glsl */ `
const vec2 MID = vec2(${MIDDLE[0].toFixed(2)}, ${MIDDLE[1].toFixed(2)});
float drop(vec2 p, float k) {
  float r1 = 7.6 * k, r2 = .8 * k, h = 9.6 * k;
  vec2 w = vec2(p.x - MID.x, MID.y + .3 - p.y);
  w = vec2(abs(w.x * .988 + w.y * .152), w.y * .988 - w.x * .152);
  float b = (r1 - r2) / h, a = sqrt(1. - b * b), q = dot(w, vec2(-b, a));
  return q < 0. ? length(w) - r1 : q > a * h ? length(w - vec2(0., h)) - r2 : dot(w, vec2(a, b)) - r1;
}
float aper(vec2 p, float o) {
  float k = mix(${OPEN_SCALE[0]}, ${OPEN_SCALE[1]}, pow(max(o, .0001), ${OPEN_SCALE[2].toFixed(2)}));
  vec2 z = MID + (p - MID) / k, c = clamp(z, DOM.xy + .6, DOM.xy + DOM.zw - .6);
  return mix((texture2D(uSdf, (c - DOM.xy) / DOM.zw).r + length(z - c)) * k, drop(p, k),
    mix(1., .46, smoothstep(.05, .7, o)))
    - mix(${OPEN_GROWTH[0].toFixed(2)}, ${OPEN_GROWTH[1].toFixed(2)}, o) * smoothstep(0., .08, o);
}
`;
export const uSdf = { value: distanceTexture };
export const WICK = [91.2, 20.6];
