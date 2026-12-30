import { behind } from '@/content/site';
import { namesBox, sections } from '@/page/dom';
import { effects } from '@/page/effects';
import { clamp, mix, smoothstep } from '@/page/math';
import { state } from '@/page/state';
import { TIME } from '@/page/timing';
import { cancel, later } from '@/scene/clock';
import { lights } from '@/scene/drawing/lights';
import { ember, trailing } from '@/scene/fire/ember';
import { overlaps } from '@/scene/fire/paths';
import { burst, leap, resolve, smoke } from '@/scene/fire/sparks';
import { parallax } from '@/scene/journey/camera';
import { spots, textRects, vanishingPoint } from '@/scene/journey/layout';
import { rail } from '@/scene/journey/rail';
import { travelled } from '@/scene/journey/speed';
import { view } from '@/scene/journey/view';
import { loop } from '@/scene/runtime';
import { sfx } from '@/scene/sound/sound';
import { endRun, handover, middle } from './middle';

/* every name of a star is a real word on the page */
const namedStar = (name) => {
  const s = document.createElement('span');
  s.className = 'nm';
  namesBox.append(s);
  return { name, label: s, on: false, h: 0, f: 0, x: -99, y: -99, w: 60 };
};
export const starGroups = behind.map((names) => names.map(namedStar));
export const starNames = starGroups.flat();

/* The middle page, and the names of stars that light up around it by hand. */
const parallaxAt = (Z) => 9 / (Z + 5);
const labelBox = (x, y, w, h, side) => {
  const g = h * 0.68;
  return side > 0
    ? [x + g, y - h * 0.62, x + g + w, y + h * 0.62]
    : [x - g - w, y - h * 0.62, x - g, y + h * 0.62];
};

/* where the names light up: in the dark around the block, each phrase in the part of the sky nearest to it,
   well clear of every word. What finds no room at this size is left out. */
const halton = (i, b) => {
  let f = 1;
  let r = 0;
  while (i > 0) {
    f /= b;
    r += f * (i % b);
    i = Math.floor(i / b);
  }
  return r;
};
/* the places in the window that are tried for each star, from side to side and from top to bottom */
const PLACES = Array.from({ length: 619 }, (_, i) => [halton(i + 1, 2), halton(i + 1, 3)]);
const AIM = {
  W: [
    [0.78, 0.24],
    [0.84, 0.36],
    [0.8, 0.5],
    [0.78, 0.7],
  ],
  T: [
    [0.28, 0.24],
    [0.68, 0.22],
    [0.36, 0.78],
    [0.66, 0.8],
  ],
  P: [
    [0.3, 0.24],
    [0.62, 0.22],
    [0.46, 0.25],
    [0.56, 0.27],
  ],
  L: [
    [0.66, 0.3],
    [0.74, 0.32],
    [0.72, 0.32],
    [0.7, 0.34],
  ],
};
export function placeNames() {
  /* a small window has no dark left to put names in: there the phrases only glow */
  if (!view.wide && !(view.kind === 'P' && textRects[2][0][1] - textRects.nav[0][3] > view.nameSize * 10)) {
    quench(false);
    starNames.forEach((s) => {
      s.ok = false;
    });
    return;
  }
  const top = textRects.nav[0][3] + view.nameSize * 1.4;
  const bot = view.height - view.nameSize * 2.6;
  const pad = view.nameSize * (view.wide ? 2 : 1.7);
  const hop = clamp(Math.min(view.width, view.height * 1.25) * 0.135, 58, 250);
  const bar = textRects[2].map((r) => [r[0] - pad, r[1] - pad * 0.7, r[2] + pad, r[3] + pad * 0.7]);
  const all = [];
  starGroups.forEach((L, p) => {
    const ph = spots.ph[p];
    const mine = [];
    const A = [AIM[view.kind][p][0] * view.width, AIM[view.kind][p][1] * view.height];
    let prev = [(ph.l + ph.r) / 2, ph.y];
    L.forEach((s, k) => {
      s.ok = false;
      let best = null;
      for (const [across, down] of PLACES) {
        for (let side = 1; side > -2; side -= 2) {
          const x = 22 + across * (view.width - 44);
          const y = top + down * (bot - top);
          const b = labelBox(x, y, s.w, view.nameSize, side);
          const B = [Math.min(b[0], x - 9), b[1] - 3, Math.max(b[2], x + 9), b[3] + 3];
          if (
            B[0] < 16 ||
            B[2] > view.width - 16 ||
            bar.some((r) => overlaps(B, r, 0)) ||
            mine.some((o) => overlaps(B, o.B, view.nameSize * 0.6))
          ) {
            continue;
          }
          const d = Math.hypot(x - prev[0], y - prev[1]);
          let cost =
            (k ? Math.abs(d - hop) : d * 0.5) +
            Math.hypot(x - A[0], y - A[1]) * 0.5 +
            (side < 0 ? 12 : 0) +
            (k && Math.abs(y - prev[1]) < view.nameSize * 1.5 ? 45 : 0);
          for (const o of all) {
            if (Math.hypot(o.x0 - x, o.y0 - y) < 26) cost += 300;
            else if (overlaps(B, o.B, 4)) cost += 40;
          }
          if (!best || cost < best.cost) best = { cost, x, y, side, B };
        }
      }
      if (!best) return;
      Object.assign(s, {
        ok: true,
        x0: best.x,
        y0: best.y,
        side: best.side,
        B: best.B,
        z: 9 + 10 * halton(all.length + 3, 2),
        dim: 0.05 + 0.3 * Math.pow(halton(all.length + 5, 3), 2),
      });
      mine.push(s);
      all.push(s);
      prev = [best.x, best.y];
    });
    if (mine.length < 2) {
      mine.forEach((s) => {
        s.ok = false;
      });
    }
  });
  /* a lit name that has no place in this window goes out */
  starNames.forEach((s) => {
    if (!s.ok) {
      putOut(s, false);
      s.h = s.f = 0;
    }
  });
}
const lightUp = (x) => {
  x.tg = 1;
  x.f = 1;
  if (!x.on) {
    x.on = true;
    x.label.classList.add('on');
  }
};
export const putOut = (x, puff) => {
  if (puff && x.tg && x.h > 0.4) smoke(x.x, x.y);
  x.tg = 0;
  if (x.on) {
    x.on = false;
    x.label.classList.remove('on');
  }
};
export function quench(puff, but) {
  let k = 0;
  starNames.forEach((x) => {
    if (!x.on && !x.tg) return;
    if (but && but.includes(x)) return;
    if (puff) later(0.03 * k++, () => putOut(x, true), 'out');
    else putOut(x, false);
  });
}
export function stepNames(dt) {
  const t = rail.t;
  const al = smoothstep(1.6, 1.92, t) * (1 - smoothstep(2.1, 2.36, t));
  namesBox.classList.toggle('fast', t > 2.002);
  if (al < 0.01 || (rail.hide > 2 && t < 2)) {
    starNames.forEach((x) => {
      x.h = x.f = 0;
    });
    return;
  }
  /* the names stay behind; only their lights fly past */
  if (Math.abs(t - 2) > 0.02) {
    starNames.forEach((x) => {
      if (x.on) putOut(x, false);
    });
  }
  const s2 = travelled(2);
  const s0 = travelled(t + rail.over);
  const F = vanishingPoint(t);
  const sc = sections[2].scrollTop * (Math.abs(t - 2) < 0.2 ? 1 : 0);
  const g = clamp(view.nameSize / 17, 1, 1.5);
  for (const x of starNames) {
    if (!x.ok) continue;
    const Z = x.z + s2 - s0;
    const k = x.z / Math.max(Z, 0.5);
    const px = parallax[0] * -26 * parallaxAt(Z);
    const py = parallax[1] * 18 * parallaxAt(Z) - sc;
    x.x = F[0] + (x.x0 - view.ahead[0]) * k + px;
    x.y = F[1] + (x.y0 - view.ahead[1]) * k + py;
    x.h += ((x.tg || 0) - x.h) * (1 - Math.exp(-dt / (x.tg ? 0.045 : 0.28)));
    x.f *= Math.exp(-dt / 0.19);
    const hot = x.h;
    const fl = state.reducedMotion
      ? 1
      : 1 + 0.09 * Math.sin(loop.clock * 5.3 + x.z * 2.1) * Math.sin(loop.clock * 2.1 + x.z);
    const zz = smoothstep(1.2, 5, Z) * al;
    const kt = x.z / (Z + trailing() * 0.8);
    lights.light(
      x.x,
      x.y,
      F[0] + (x.x0 - view.ahead[0]) * kt + px,
      F[1] + (x.y0 - view.ahead[1]) * kt + py,
      (1.25 + 1.3 * hot + 2.3 * x.f) * g,
      hot > 0.05 || x.f > 0.02 ? (13 + 21 * hot + 34 * x.f) * g : 0,
      (mix(x.dim, 0.55 + 1.15 * hot, smoothstep(0.02, 0.3, hot)) * fl + 2.1 * x.f) * zz,
      smoothstep(0.02, 0.22, Math.max(hot, x.f)),
    );
    const b = (x.box = labelBox(x.x, x.y, x.w, view.nameSize, x.side));
    x.label.style.transform = `translate3d(${b[0].toFixed(1)}px,${(x.y - view.nameSize / 2).toFixed(1)}px,0)`;
  }
}

export function listenToNames() {
  /* from the phrase to the nearest star, and each star lights the next */
  effects.touch = (i) => {
    cancel('touch');
    if (state.reducedMotion) return;
    if (i < 0) {
      later(
        0.75 * TIME.touch,
        () => {
          middle.i = -1;
          quench(true);
        },
        'touch',
      );
      return;
    }
    if (Math.abs(rail.t - 2) > 0.02 || handover.on) return;
    if (middle.run) endRun();
    middle.i = i;
    const set = starGroups[i].filter((x) => x.ok);
    quench(true, set);
    ember.pulse = Math.max(ember.pulse, 0.5);
    const go = (k, src) => {
      const x = set[k];
      if (!x || middle.i !== i) return;
      if (x.on) {
        go(k + 1, () => [x.x, x.y]);
        return;
      }
      const a = resolve(src);
      const d = Math.hypot(x.x - a[0], x.y - a[1]);
      leap(
        src,
        () => [x.x, x.y],
        clamp(d / 2700, 0.06, 0.15),
        () => {
          if (middle.i !== i || !x.ok) return;
          cancel(`out${i}`);
          lightUp(x);
          sfx.lit();
          burst(x.x, x.y, 2, 40);
          go(k + 1, () => [x.x, x.y]);
        },
        { bow: 0.28 },
      );
    };
    later(TIME.touch, () => go(0, () => [ember.x, ember.y - 4]), 'touch');
  };
}
