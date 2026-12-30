import { sections, sendButton, talkButton } from '@/page/dom';
import { effects } from '@/page/effects';
import { clamp, smoothstep } from '@/page/math';
import { warmAt } from '@/page/places';
import { state } from '@/page/state';
import { TIME } from '@/page/timing';
import { cancel, later } from '@/scene/clock';
import { ember, onPage } from '@/scene/fire/ember';
import { lead, stopLeading } from '@/scene/fire/paths';
import { burst } from '@/scene/fire/sparks';
import { spots } from '@/scene/journey/layout';
import { express, rail } from '@/scene/journey/rail';
import { after } from '@/scene/journey/speed';
import { view } from '@/scene/journey/view';
import { pointer } from '@/scene/pointer';
import { loop } from '@/scene/runtime';
import { sfx } from '@/scene/sound/sound';
import { catchUp, contact, contactScroll, emberRest, lightSend, strike } from './contact';
import { quench } from './names';

/* The middle page. While the first line is being read, the ember flies straight to the button and lights
   it, and from then on it lives there. Its way never crosses a word: from the open side, level with the
   button, or on a phone from the sky under it. */
export const middle = { here: false, seen: false, run: false, i: -1, near: 0, px: 0, py: 0 };
/* the page is still settling while the ember is already on it */
const onMiddle = (x, y) => onPage(2, [x, y - sections[2].scrollTop]);
function lightTalk(x, y, quiet) {
  if (talkButton.classList.contains('ready')) return;
  warmAt(talkButton, x, y);
  talkButton.classList.add('ready');
  if (quiet || state.reducedMotion) return;
  ember.pulse = 1.3;
  burst(x, y, 7, 150, { fan: 1.5, over: 1 });
  sfx.catch_(0.9);
}
function flyIn() {
  middle.run = middle.seen = true;
  talkButton.classList.remove('ready');
  const x0 = ember.x;
  const y0 = ember.y;
  const vx = ember.vx;
  const vy = ember.vy;
  lead(
    [
      [
        TIME.reach,
        () => {
          const B = spots.talk;
          const under = B[2] - B[0] > view.width * 0.6;
          const p = under
            ? onMiddle(clamp(x0, B[0] + 40, B[2] - 40), B[3] + 1)
            : onMiddle(B[2] + 1, (B[1] + B[3]) / 2);
          return under
            ? [x0, y0, x0 + vx * 0.1, Math.max(y0 + 8, p[1] + 18), p[0], p[1] + 26, p[0], p[1]]
            : [x0, y0, x0 + vx * 0.1, y0 + vy * 0.1 + 10, p[0] + (x0 - p[0]) * 0.35, p[1] + 5, p[0], p[1]];
        },
        'dart',
        () => lightTalk(ember.x, ember.y),
      ],
    ],
    () => {
      middle.run = false;
      if (state.touched >= 0) effects.touch(state.touched);
    },
  );
}

/* whoever does something does not wait for it */
export function endRun(x, y) {
  if (middle.run) {
    stopLeading();
    middle.run = false;
  }
  const B = spots.talk;
  lightTalk(
    x === undefined ? B[2] : x,
    y === undefined ? (B[1] + B[3]) / 2 - sections[2].scrollTop : y,
    true,
  );
}
export function middleTarget() {
  const sc = sections[2].scrollTop;
  const B = spots.talk;
  const h = B[3] - B[1];
  if (middle.i >= 0 && spots.ph[middle.i]) {
    const p = spots.ph[middle.i];
    const by = pointer.in && !pointer.touch && pointer.x > p.l - 20 && pointer.x < p.r + 20;
    return [by ? clamp(pointer.x, p.l + 6, p.r - 6) : (p.l + p.r) / 2, p.y - sc, 4.4, 0.8];
  }
  if (middle.near > 0.3) {
    return [clamp(middle.px, B[0] + h * 0.5, B[2] - h * 0.5), B[1] - sc - ember.r * 0.72, 5.4, 0.72];
  }
  return [B[2] - h * 0.5, (B[1] + B[3]) / 2 - sc, 3.6, 0.9];
}
export function stepMiddle(dt) {
  const t = rail.t;
  const sc = sections[2].scrollTop;
  if (loop.warming) return;
  /* on the first way here the button is dark before anyone sees it: it waits for the ember */
  if (
    !middle.seen &&
    !state.reducedMotion &&
    !rail.ex &&
    rail.dest === 2 &&
    rail.dir > 0 &&
    t > 1 &&
    t < 1.6
  ) {
    if (ember.born === 2) talkButton.classList.remove('ready');
  }
  if (
    !middle.here &&
    !rail.ex &&
    rail.hide === 0 &&
    t < 2.06 &&
    t > (middle.seen || state.reducedMotion ? 1.93 : after(TIME.run)) &&
    (rail.dir > 0 || t < 2.02)
  ) {
    middle.here = true;
    if (state.reducedMotion || middle.seen || ember.born !== 2) {
      middle.seen = middle.seen || state.reducedMotion;
      if (middle.seen) endRun();
      else middle.here = false;
    } else flyIn();
  }
  if (middle.here && (t < after(TIME.run) - 0.06 || t > 2.12)) {
    middle.here = false;
    if (middle.run) endRun();
    cancel('touch');
    middle.i = -1;
    middle.near = 0;
    quench(false);
    ember.foodT = ember.fed || 0;
  }
  /* reaching for the button: the ember stands up on its edge, under the hand, and its light gathers there */
  const B = spots.talk;
  if (!B) return;
  const by = pointer.in && !pointer.touch;
  const d = by
    ? Math.hypot(
        Math.max(B[0] - pointer.x, 0, pointer.x - B[2]),
        Math.max(B[1] - sc - pointer.y, 0, pointer.y + sc - B[3]),
      )
    : 1e3;
  const key = talkButton.matches(':focus-visible');
  const want =
    middle.here && !middle.run && !handover.on && Math.abs(t - 2) < 0.004 && middle.i < 0
      ? key || middle.press
        ? 1
        : 1 - smoothstep(4, view.wide ? 70 : 40, d)
      : 0;
  if (middle.run && (d < 3 || key || middle.press)) {
    endRun(by ? pointer.x : undefined, by ? pointer.y : undefined);
  }
  middle.near += (want - middle.near) * (1 - Math.exp(-dt / (want > middle.near ? 0.06 : 0.16)));
  if (middle.near < 0.004) middle.near = 0;
  if (want > 0.02) {
    middle.px = key && d > 60 ? (B[0] + B[2]) / 2 : pointer.x;
    middle.py = key && d > 60 ? (B[1] + B[3]) / 2 - sc : pointer.y;
  }
  if (middle.here && !handover.on) {
    ember.foodT = Math.max(ember.fed || 0, (middle.press ? 0.72 : 0.48) * middle.near);
    if (middle.near > 0.01 || middle.warm) {
      const g = middle.near > 0.01 ? 0.85 * middle.near : 0;
      middle.warm = g > 0;
      talkButton.style.setProperty('--gl', g.toFixed(2));
      if (g) warmAt(talkButton, clamp(middle.px, B[0], B[2]), clamp(middle.py, B[1] - sc, B[3] - sc));
    }
  }
}

/* the handing over. The light of the button gathers under the hand and becomes the ember; the ember goes
   first, the camera after it. It rises out over the page and comes down where the message begins: the line
   under it takes fire from there. */
export const handover = { on: false };
export function handOver(o) {
  const B = spots.talk;
  const sc = sections[2].scrollTop;
  const p0 =
    o.by === 'key'
      ? [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2 - sc]
      : [clamp(o.x, B[0] + 8, B[2] - 8), clamp(o.y, B[1] - sc + 4, B[3] - sc - 4)];
  endRun();
  cancel('touch');
  quench(true);
  middle.i = -1;
  middle.press = 0;
  handover.on = true;
  sendButton.classList.remove('ready');
  warmAt(talkButton, p0[0], p0[1]);
  talkButton.classList.remove('ready');
  later(1.1, () => talkButton.classList.add('ready'), 'hand');
  const x0 = ember.x;
  const y0 = ember.y;
  ember.lag = 0;
  ember.show = 1;
  ember.pulse = 1.2;
  ember.heat = 1.9;
  ember.foodT = 0.55;
  later(
    TIME.gather,
    () => {
      burst(p0[0], p0[1], 8, 190, { fan: 2.2, over: 1 });
    },
    'hand',
  );
  later(
    0.5,
    () => {
      ember.foodT = ember.fed || 0;
    },
    'hand',
  );
  express(3, 1000 * TIME.hand, 40);
  /* usually that is the message; with something written already, it is whatever comes next */
  const land = () => {
    const L = spots[state.next];
    return state.next === 'send' ? [L[0] + 14, L[1] - contactScroll() + 2] : emberRest(state.next);
  };
  const arrive = () => {
    handover.on = false;
    contact.landed = 2;
    catchUp();
    if (state.next === 'send') lightSend(ember.x, ember.y + 2);
    else strike(state.next, ember.x);
  };
  lead([
    [TIME.gather, () => [x0, y0, x0, y0, p0[0], p0[1] + 5, p0[0], p0[1]], 'out'],
    [
      TIME.drop,
      () => {
        const p = land();
        const w = spots.msg.r - spots.msg.l;
        return [
          p0[0],
          p0[1],
          Math.max(p0[0], p[0]) + w * 0.62,
          Math.min(p0[1], p[1]) - view.height * 0.22,
          p[0] + w * 0.62,
          p[1] - view.height * 0.16,
          p[0],
          p[1],
        ];
      },
      (p) => p + 0.085 * Math.sin(6.2832 * p),
      arrive,
    ] /* thrown: quick to rise, it hangs while the page flies by, quick to fall */,
  ]);
}

export function listenToMiddle() {
  talkButton.addEventListener('pointerdown', (e) => {
    if (!effects.on) return;
    middle.press = 1;
    pointer.x = middle.px = e.clientX;
    pointer.y = middle.py = e.clientY;
    ember.pulse = 1;
  });
  ['pointerup', 'pointercancel'].forEach((n) =>
    window.addEventListener(n, () => {
      middle.press = 0;
    }),
  );
}
