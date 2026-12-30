import { $, $$, headings, sections, sendButton } from '@/page/dom';
import { effects } from '@/page/effects';
import { text } from '@/page/language';
import { clamp, mix, smoothstep } from '@/page/math';
import { phrases } from '@/page/phrases';
import { state } from '@/page/state';
import { sayLater } from '@/page/voice';
import { MAX_RECTS } from '@/scene/drawing/glsl';
import { shared } from '@/scene/drawing/stage';
import { ember } from '@/scene/fire/ember';
import { HAND } from '@/scene/journey/hand';
import { wake } from '@/scene/loop';
import { focus, loop } from '@/scene/runtime';
import { contact, contactScroll } from '@/scene/stops/contact';
import { endRun, middle } from '@/scene/stops/middle';
import { starNames } from '@/scene/stops/names';
import { standClear } from '@/scene/stops/send';
import { WAY, gate, sky } from './camera';
import { reachOf } from './gestures';
import { fadeRows, layout, pageReach, pageRoom, pageShift, spots, textRects } from './layout';
import { atRest, rail } from './rail';
import { wordsIn } from './speed';
import { SWING, swingAt, swingEnds, swings } from './swing';
import { view } from './view';

let litWords = []; /* words that take light from the ember */
export const pageScale = { 2: 1, 3: 1 };
export const pageLeaving = { 2: 0, 3: 0 };
export const pageOpacity = { 0: -1, 2: -1, 3: -1 };
export const pageActive = { 0: null, 2: null, 3: null };

/* How large a page is and how far up or down, for so much of t from its stop. w: 1 where the hand moves it or it is
   being left, 0 where it comes in and swings. */
const swell = (k, v) => pageRoom[k] * (1 - Math.exp(-v / pageRoom[k]));
const sizeAt = (k, u, w) => {
  if (Math.abs(u) < 0.0002) return 1;
  const s = Math.sign(u);
  const come = SWING.deep * (1 - Math.exp(-Math.abs(u) / SWING.deep));
  const v = clamp(u, -0.3, 0.3);
  if (!view.hug) return 1 + mix(s * come * SWING.grow, v * (u < 0 ? HAND.off : HAND.near), w);
  const grown = mix(s * come * SWING.growNarrow, v * HAND.swell, w);
  return 1 + (u < 0 ? grown : swell(k, grown));
};
const shiftAt = (u, w) =>
  Math.abs(u) < 0.0002 || !view.hug
    ? 0
    : -Math.sign(u) *
      HAND.along *
      Math.min(1, view.height / 700) *
      (1 - Math.exp(-Math.abs(u) / HAND.soon)) *
      mix(SWING.shift, 1, w);

/* Whatever can be pressed keeps still by then: from here on it moves by no more than SWING.still. While the hand moves
   the page this is not asked. */
function keepsStill(k) {
  if (state.reducedMotion || (rail.hand && !rail.free)) return true;
  if (rail.hand) {
    /* as far as the spring can still take it, on either side */
    const far = Math.hypot(rail.t - k, rail.v / SWING.spring);
    if (!k) return (10 ** far - 1) * pageReach[0] <= SWING.still;
    return Math.abs(sizeAt(k, far, 1) - 1) * pageReach[k] + Math.abs(shiftAt(far, 1)) <= SWING.still;
  }
  const moved = k
    ? Math.abs(pageScale[k] - 1) * pageReach[k] + Math.abs(pageShift[k])
    : Math.abs(sky.s - 1) * pageReach[0];
  return moved <= SWING.still && (rail.t === rail.dest ? swingEnds() : !swings());
}

/* the page follows the scene */
export function syncPage(dt) {
  const t = rail.t;
  const h = rail.hide;
  /* On the straight way somewhere, a page that has not been reached yet is not shown in passing. If some of
     it could be read already, it goes out once, from where it was. */
  const left = rail.left;
  const out = (k) => left[k] * (1 - smoothstep(0, 0.1, loop.clock - left.at));
  /* Leaving a stop, its words go out in step with the way that has been made, whoever makes it: x is 1 at the
     threshold. How they come in is another matter, and pageLeaving sees to it that nothing jumps where the one
     takes over from the other. */
  const leaving = (k) => {
    const d = t - k;
    return d < 0 && rail.dest > k ? 1 : 1 - smoothstep(0, 1.25, Math.abs(d) / reachOf(k, k ? d : 1));
  };
  const way = (k, come) => {
    const w = (pageLeaving[k] =
      rail.hand && rail.dest === k
        ? 1
        : pageLeaving[k] + ((rail.dest === k ? 0 : 1) - pageLeaving[k]) * (1 - Math.exp(-dt / 0.07)));
    return mix(come, Math.min(come, leaving(k)), w);
  };
  const o0 = t < 1 ? leaving(0) : smoothstep(WAY.gone - 0.02, 3.97, t);
  const o2 =
    h > 2 && (left.t < 1.9 || (left.t < 2 && left[2] < 0.99))
      ? out(2)
      : way(2, t > 2 ? leaving(2) : smoothstep(wordsIn[0], wordsIn[1], t));
  const o3 = h === 4 && left.t < 2.99 ? out(3) : way(3, t > 3 ? leaving(3) : smoothstep(2.6, 2.86, t));
  [
    [0, o0],
    [2, o2],
    [3, o3],
  ].forEach(([k, o]) => {
    if (
      Math.abs(o - pageOpacity[k]) > 0.004 ||
      (o === 0) !== (pageOpacity[k] === 0) ||
      (o === 1) !== (pageOpacity[k] === 1) ||
      loop.dirty
    ) {
      pageOpacity[k] = o;
      sections[k].style.opacity = o.toFixed(3);
    }
    /* what is written under the word stays with it as the camera moves. A page drifts: past one on the way
       on, off into the distance on the way back. */
    if (!state.reducedMotion) {
      const u = o ? t - k : 0;
      let key = '';
      if (!k) {
        const z = sky.s;
        if (o && Math.abs(z - 1) > 0.0005) {
          key = `translate(${(sky.f[0] - view.flameAtRest[0] * z).toFixed(2)}px,${(
            sky.f[1] -
            view.flameAtRest[1] * z
          ).toFixed(2)}px) scale(${z.toFixed(4)})`;
        }
      } else {
        /* where the flight or the hand has brought it, and the swing on top of that */
        const w = pageLeaving[k];
        const over = swingAt() === k ? rail.over : 0;
        const z0 = sizeAt(k, u, w);
        const shift0 = shiftAt(u, w);
        const z = (pageScale[k] = z0 + sizeAt(k, over, 0) - 1);
        pageShift[k] = shift0;
        fadeRows(k, z0);
        pageShift[k] += shiftAt(over, 0);
        if (z !== 1) {
          key = `${pageShift[k] ? `translate(0,${pageShift[k].toFixed(2)}px) ` : ''}scale(${z.toFixed(4)})`;
        }
        if (key !== syncPage[k] || loop.dirty) {
          sections[k].style.setProperty('--sy', `${pageShift[k].toFixed(1)}px`);
        }
      }
      if (key !== syncPage[k] || loop.dirty) {
        syncPage[k] = key;
        sections[k].style.transform = key;
      }
    }
    const on = o > 0.5 && (rail.dest !== k || keepsStill(k));
    if (pageActive[k] !== on) {
      pageActive[k] = on;
      sections[k].classList.toggle('act', on);
    }
  });
  {
    const here = rail.dest === 3;
    if (here !== syncPage.here) {
      syncPage.here = here;
      if (here) contactLink.setAttribute('aria-current', 'page');
      else contactLink.removeAttribute('aria-current');
    }
  }
  const through = gate ? gate.u : t; /* both times one flies through the flame */
  {
    const f2 = Math.round(50 * smoothstep(0.34, 0.44, through) * (1 - smoothstep(0.84, 0.96, through))) / 50;
    if (f2 !== syncPage.f) {
      syncPage.f = f2;
      $('#nav').style.setProperty('--burn', f2);
    }
  } /* fire behind the glass: the glass dims it */
  {
    const q2 = 1 - smoothstep(0.09, 0.3, through) * (1 - smoothstep(0.84, 0.98, through));
    if (Math.abs(q2 - (syncPage.q || 0)) > 0.01 || loop.dirty) {
      syncPage.q = q2;
      $('#tools').style.opacity = q2.toFixed(2);
    }
  }
  /* where there are words, for whatever must know: sparks keep off them, and the stars behind them are a
     little fainter */
  let n = 0;
  const R = shared.uRect.value;
  const put = (r, a, dy) => {
    if (n < MAX_RECTS) {
      shared.uDim.value[n] = a;
      R[n++].set(r[0], r[1] - (dy || 0), r[2], r[3] - (dy || 0));
    }
  };
  textRects.nav.forEach((r) => put(r, 0));
  if (o0 > 0.03) textRects[0].forEach((r) => put(r, o0));
  if (o2 > 0.03) textRects[2].forEach((r) => put(r, r === spots.talk ? 0 : o2, sections[2].scrollTop));
  if (o3 > 0.03) textRects[3].forEach((r) => put(r, r[4] * o3, contactScroll()));
  if (t > 1.85 && t < 2.2) {
    starNames.forEach((x) => {
      if (x.on && x.box) put(x.box, 1);
    });
  }
  shared.uRectN.value = n;
  /* the ember lights the word it stands beside */
  for (const L of litWords) {
    const o = L.stop === 2 ? o2 : o3;
    if (o < 0.02) {
      if (L.a > 0) {
        L.a = 0;
        L.el.style.setProperty('--la', '0');
      }
      continue;
    }
    const x = ember.x - L.x;
    const y = ember.y - (L.y - (L.stop === 3 ? contactScroll() : sections[2].scrollTop));
    const dx = Math.max(0, -x, x - L.w);
    const dy = Math.max(0, -y, y - L.h);
    /* of the four phrases only the one it is under */
    const a =
      clamp(
        (1 - smoothstep(4, 130, Math.hypot(dx, dy * 3.4))) *
          (ember.lag ? 0 : ember.show) *
          (0.92 + 0.1 * ember.pulse),
        0,
        1,
      ) *
      (state.reducedMotion ? 0.8 : 1) *
      (L.ph < 0 ? 1 : middle.i >= 0 ? (L.ph === middle.i ? 1 : 0) : y < 0 ? 0.1 : 1);
    if (Math.abs(a - L.a) > 0.012 || (a > 0.01 && (Math.abs(x - L.px) > 0.7 || Math.abs(y - L.py) > 0.7))) {
      L.a = a;
      L.px = x;
      L.py = y;
      const s = L.el.style;
      s.setProperty('--la', a.toFixed(3));
      s.setProperty('--lx', `${x.toFixed(1)}px`);
      s.setProperty('--ly', `${y.toFixed(1)}px`);
    }
  }
  if (rail.landed || loop.dirty) {
    rail.landed = 0;
    const at = t < 1 ? 0 : t < 2.5 ? 2 : 3;
    if (rail.started && !loop.dirty) {
      sayLater(() => {
        /* a heading that has the focus is read out anyway */
        const read = document.activeElement === headings[at];
        if (at === 0) return `${read ? '' : 'Blaize. '}${text('role')} ${text('at')}`;
        return read ? null : headings[at].textContent;
      }, 450);
    }
    if (atRest()) moveFocus(at);
  }
  loop.dirty = false;
}
export const contactLink = $('#cta');
function moveFocus(at) {
  const a = document.activeElement;
  const here = a && sections[at].contains(a);
  const f = focus.landTo;
  focus.landTo = null;
  if (
    f
      ? !here
      : (focus.byKey || (focus.lastIn && focus.lastIn !== sections[at])) &&
        !here &&
        !(a && a.closest && a.closest('.nav,.tools'))
  ) {
    (f || headings[at]).focus({ preventScroll: true });
  }
  focus.byKey = false;
}
export const measureLit = () => {
  litWords = $$('.doc .lit').map((el) => {
    const b = el.getBoundingClientRect();
    const stop = el.closest('#contact') ? 3 : 2;
    return {
      el,
      stop,
      ph: phrases.indexOf(el),
      x: b.left,
      y: b.top + sections[stop].scrollTop,
      w: b.width,
      h: b.height,
      a: -1,
      px: -1,
      py: -1,
    };
  });
};
/* a window that changes does not wait for the ember: every button shows at once what it is */
export function relayout() {
  layout();
  measureLit();
  standClear();
  if (middle.run) endRun();
  if (state.touched >= 0) effects.touch(state.touched);
  if (contact.landed === 2 && state.next === 'send') sendButton.classList.add('ready');
  wake();
}

export function listenToPageSync() {
  effects.relayout = () => {
    relayout();
  };
}
