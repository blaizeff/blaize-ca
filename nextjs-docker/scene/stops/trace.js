import { messageField, sendButton } from '@/page/dom';
import { effects } from '@/page/effects';
import { clamp } from '@/page/math';
import { letterMirror, mirrorText } from '@/page/message-box';
import { state } from '@/page/state';
import { MAX_POINTS } from '@/scene/drawing/words';
import { rail } from '@/scene/journey/rail';
import { delivery } from './send';

/* the outline of every letter in the message, exactly where it stands. It is traced in the pauses after
   typing, a few thousandths of a second at a time, so that Send never has to wait for it and nothing is ever
   held up. */
const EDGES = [
  [],
  [-1, -1, 3, 2],
  [-1, 2, 1, -1],
  [-1, 3, -1, 1],
  [1, 0, -1, -1],
  [3, 2, 1, 0],
  [2, -1, 0, -1],
  [3, -1, -1, 0],
  [3, -1, -1, 0],
  [2, -1, 0, -1],
  [1, 0, 3, 2],
  [1, 0, -1, -1],
  [-1, 3, -1, 1],
  [-1, 2, 1, -1],
  [-1, -1, 3, 2],
  [],
];
let traced = null;
let tracing = 0;
const lineCanvas = document.createElement('canvas');
function* traceMessage(T) {
  const lh = (T.lh = mirrorText(messageField.value, letterMirror));
  const node = letterMirror.firstChild;
  const v = messageField.value;
  const st = messageField.scrollTop;
  const H = messageField.clientHeight;
  const rows = [];
  if (!node) return;
  const o = letterMirror.getBoundingClientRect();
  const rg = document.createRange();
  let line = null;
  for (let i = 0; i < v.length && i < 6000; i++) {
    if (i % 24 === 23) yield;
    if (v[i] === '\n') continue;
    rg.setStart(node, i);
    rg.setEnd(node, i + 1);
    const q = rg.getClientRects()[0];
    if (!q) continue;
    const y = Math.round(q.top + q.height / 2 - o.top - lh / 2);
    if (!line || Math.abs(y - line.y) > lh * 0.5) {
      line = { s: '', x: q.left - o.left, y, t: y - st, xs: [] };
      if (line.t > H) break;
      rows.push(line);
    }
    line.s += v[i];
    line.xs.push(q.left - o.left, q.right - o.left);
  }
  const seen = rows.filter((l) => l.s.trim() && l.t + lh / 2 > 0 && l.t + lh / 2 < H);
  T.many = seen.reduce((n, l) => n + l.xs.length / 2, 0) * 34 > MAX_POINTS;
  for (const l of seen) {
    T.i++;
    yield* traceLine(T, l);
  }
}
const readAlpha = (d, A, a, b) => {
  let s = 0;
  for (let i = a; i < b; i++) if (d[i]) s += A[i] = d[i] >>> 24;
  return s;
};
const nextEdge = (A, V, i, end) => {
  for (; i < end; i++) if (A[i] > 127 !== A[i + 1] > 127 && !V[i]) return i;
  return -1;
};

/* once round one shape, at half coverage, starting on the top edge of cell x, y */
function walkOutline(A, V, w, h, x, y) {
  const P = [];
  const cut = 127.5;
  let cx = x;
  let cy = y;
  let e = 0;
  for (let n = 0; n < 4000; n++) {
    const j = cy * w + cx;
    const tl = A[j];
    const tr = A[j + 1];
    const bl = A[j + w];
    const br = A[j + w + 1];
    if (e === 0) {
      V[j] = 1;
      P.push(cx + (cut - tl) / (tr - tl), cy);
    } else if (e === 2) {
      V[j + w] = 1;
      P.push(cx + (cut - bl) / (br - bl), cy + 1);
    } else if (e === 3) P.push(cx, cy + (cut - tl) / (bl - tl));
    else P.push(cx + 1, cy + (cut - tr) / (br - tr));
    e = EDGES[(tl > cut) * 8 + (tr > cut) * 4 + (br > cut) * 2 + (bl > cut)][e];
    if (e === 0) {
      cy--;
      e = 2;
    } else if (e === 1) {
      cx++;
      e = 3;
    } else if (e === 2) {
      cy++;
      e = 0;
    } else if (e === 3) {
      cx--;
      e = 1;
    } else break;
    if ((cx === x && cy === y && e === 0) || cx < 0 || cy < 0 || cx > w - 2 || cy > h - 2) break;
  }
  return P;
}

/* keep only the points that carry the shape, and never leave a long gap: it has to bend smoothly later */
function thinOut(P, eps, longest) {
  const n = P.length / 2;
  const keep = new Uint8Array(n);
  const Q = [];
  let far = 0;
  let fd = -1;
  for (let q = 1; q < n; q++) {
    const a = P[q * 2] - P[0];
    const b = P[q * 2 + 1] - P[1];
    const dd = a * a + b * b;
    if (dd > fd) {
      fd = dd;
      far = q;
    }
  }
  keep[0] = keep[far] = 1;
  const S = [0, far, far, n];
  while (S.length) {
    const b = S.pop();
    const a = S.pop();
    const bi = b % n;
    const bx = P[bi * 2];
    const by = P[bi * 2 + 1];
    const ax = P[a * 2];
    const ay = P[a * 2 + 1];
    const ex = bx - ax;
    const ey = by - ay;
    const L = Math.hypot(ex, ey) || 1;
    let m = -1;
    let md = eps * L;
    for (let q = a + 1; q < b; q++) {
      const dd = Math.abs((P[q * 2] - ax) * ey - (P[q * 2 + 1] - ay) * ex);
      if (dd > md) {
        md = dd;
        m = q;
      }
    }
    if (m < 0 && L > longest && b - a > 1) m = (a + b) >> 1;
    if (m > 0) {
      keep[m] = 1;
      S.push(a, m, m, b);
    }
  }
  for (let q = 0; q < n; q++) if (keep[q]) Q.push(P[q * 2], P[q * 2 + 1]);
  return Q;
}

/* every point learns the way to the middle of its stroke: straight in, and half as far as the ink goes */
function inward(Q, solid, hg) {
  const n = Q.length;
  const N = new Float32Array(n);
  let v = 0;
  for (let q = 0; q < n; q += 2) {
    const a = (q + n - 2) % n;
    const b = (q + 2) % n;
    const ax = Q[q] - Q[a];
    const ay = Q[q + 1] - Q[a + 1];
    const bx = Q[b] - Q[q];
    const by = Q[b + 1] - Q[q + 1];
    const la = Math.hypot(ax, ay) || 1;
    const lb = Math.hypot(bx, by) || 1;
    const nx = -(ay / la + by / lb);
    const ny = ax / la + bx / lb;
    const z = Math.hypot(nx, ny) || 1;
    N[q] = nx / z;
    N[q + 1] = ny / z;
    v +=
      (solid(Q[q] + N[q] * 0.6, Q[q + 1] + N[q + 1] * 0.6) ? 1 : 0) -
      (solid(Q[q] - N[q] * 0.6, Q[q + 1] - N[q + 1] * 0.6) ? 1 : 0);
  }
  const sg = v < 0 ? -1 : 1;
  for (let q = 0; q < n; q += 2) {
    const ux = N[q] * sg;
    const uy = N[q + 1] * sg;
    let t = 0.34;
    while (t < hg * 3.2 && solid(Q[q] + ux * t, Q[q + 1] + uy * t)) t += 0.17;
    const m = Math.min(t / 2, hg * 1.35);
    N[q] = ux * m;
    N[q + 1] = uy * m;
  }
  return N;
}
export const lineFont = () => {
  const g = lineCanvas.getContext('2d', { willReadFrequently: true });
  const c = getComputedStyle(messageField);
  g.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
  return g;
};
function* traceLine(T, l) {
  const lh = T.lh;
  const k = 3;
  const pad = 5;
  const w = Math.ceil((l.xs[l.xs.length - 1] + pad * 2) * k);
  const h = Math.ceil((lh + pad * 2) * k);
  const c = getComputedStyle(messageField);
  const eps = (T.many ? 0.22 : 0.08) * k;
  const longest = (T.many ? 7 : 3.6) * k;
  const out = [];
  let round = 0;
  let area = 0;
  lineCanvas.width = w;
  lineCanvas.height = h;
  const g = lineCanvas.getContext('2d', { willReadFrequently: true });
  g.scale(k, k);
  g.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
  g.fillStyle = '#fff';
  g.textBaseline = 'alphabetic';
  const mt = g.measureText('x');
  const up = mt.fontBoundingBoxAscent || 18;
  const dn = mt.fontBoundingBoxDescent || 6;
  g.fillText(l.s, l.x + pad, pad + (lh - up - dn) / 2 + up);
  yield;
  const d = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer);
  const A = new Uint8Array(w * h);
  const V = new Uint8Array(w * h);
  const end = w * (h - 1);
  yield;
  for (let a = w; a < end; a += 40000) {
    area += readAlpha(d, A, a, Math.min(end, a + 40000));
    yield;
  }
  for (let i = w; ;) {
    const to = Math.min(end, i + 40000);
    const f = nextEdge(A, V, i, to);
    if (f < 0) {
      if (to >= end) break;
      i = to;
      yield;
      continue;
    }
    i = f + 1;
    const P = walkOutline(A, V, w, h, f % w, (f / w) | 0);
    if (P.length < 16) continue;
    const Q = thinOut(P, eps, longest);
    let x0 = 1e9;
    let x1 = -1e9;
    for (let q = 0; q < Q.length; q += 2) {
      Q[q] = (Q[q] + 0.5) / k - pad;
      Q[q + 1] = (Q[q + 1] + 0.5) / k - pad;
      x0 = Math.min(x0, Q[q]);
      x1 = Math.max(x1, Q[q]);
    }
    for (let q = 0; q < Q.length; q += 2) {
      round += Math.hypot(Q[q] - Q[(q + 2) % Q.length], Q[q + 1] - Q[(q + 3) % Q.length]);
    }
    /* which letter is it */
    const mx = (x0 + x1) / 2;
    let at = 0;
    for (let q = 0; q < l.xs.length; q += 2) if (mx >= l.xs[q] - 0.5) at = q;
    const id = `${T.i}:${at}`;
    let L = T.letters.find((z) => z.id === id);
    if (!L) {
      L = { id, x: (l.xs[at] + l.xs[at + 1]) / 2, y: l.t + lh * 0.52, n: 0 };
      T.letters.push(L);
    }
    out.push({ Q, L, j: Math.min(7, L.n++) });
    yield;
  }
  const hg = (1.15 * area) / 255 / k / k / (round || 1);
  const solid = (x, y) =>
    A[
      clamp(Math.round((y + pad) * k - 0.5), 0, h - 1) * w + clamp(Math.round((x + pad) * k - 0.5), 0, w - 1)
    ] > 127;
  for (const o of out) {
    o.N = inward(o.Q, solid, hg);
    for (let q = 1; q < o.Q.length; q += 2) o.Q[q] += l.t;
    T.out.push(o);
    yield;
  }
}

/* go on with it for ms (0: to the end); gives the letters back once they are all there */
function continueTrace(ms) {
  const r = messageField.getBoundingClientRect();
  const key = [messageField.value, r.width, r.height, messageField.scrollTop].join('|');
  const t0 = performance.now();
  if (!traced || traced.key !== key) {
    traced = { key, i: 0, out: [], letters: [], many: false, done: false };
    traced.it = traceMessage(traced);
  }
  while (!traced.done) {
    traced.done = traced.it.next().done;
    if (ms && !traced.done && performance.now() - t0 > ms) return null;
  }
  return traced;
}
export function traceSoon(ms) {
  clearTimeout(tracing);
  if (state.reducedMotion || !effects.on) return;
  tracing = setTimeout(() => {
    if (delivery.on || !messageField.value.trim() || rail.t < 2.9) return;
    if (!continueTrace(4)) traceSoon(14);
  }, ms);
}
export function traceNow() {
  clearTimeout(tracing);
  return continueTrace(0);
}

export function listenToTrace() {
  ['pointerenter', 'focus', 'touchstart'].forEach((n) =>
    sendButton.addEventListener(n, () => traceSoon(0), { passive: true }),
  );
  messageField.addEventListener('blur', () => traceSoon(60));
}
