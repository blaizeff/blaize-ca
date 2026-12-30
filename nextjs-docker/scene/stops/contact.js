import { $, emailField, messageField, sections, sendButton } from '@/page/dom';
import { effects } from '@/page/effects';
import { clamp, mix } from '@/page/math';
import { caretPoint } from '@/page/message-box';
import { warmAt } from '@/page/places';
import { state } from '@/page/state';
import { TIME } from '@/page/timing';
import { between, cancel } from '@/scene/clock';
import { lights } from '@/scene/drawing/lights';
import { ember } from '@/scene/fire/ember';
import { EASE, lead, stopLeading, straight } from '@/scene/fire/paths';
import { burst, leap, smoke, sparks } from '@/scene/fire/sparks';
import { revealField } from '@/scene/journey/input';
import { fold, measureContact, spots } from '@/scene/journey/layout';
import { measureLit } from '@/scene/journey/page-sync';
import { rail } from '@/scene/journey/rail';
import { view } from '@/scene/journey/view';
import { wake } from '@/scene/loop';
import { loop } from '@/scene/runtime';
import { sfx } from '@/scene/sound/sound';
import { handover } from './middle';
import { calm, delivery, stayPut } from './send';
import { lineFont, traceSoon } from './trace';

/* Get in touch: the lines you write on, writing, sending, copying, and the links. */
/* landed: how far the arrival has got: 0 away, 1 at the heading, 2 at the form. waited: seconds at the
   heading */
export const contact = { on: null, auto: false, landed: 0, waited: 0 };
export const contactScroll = () => sections[3].scrollTop;

/* The ember keeps under the writing: on the line of the box, below the place where the next letter comes. An
   email field does not say where its caret is, so there it is the end of what is written. With no motion
   wanted it stays where a line begins. low, high: how high its flame may stand there, over one line and in
   the message. It never reaches into the words, nor into the row that is written on next. */
export const pen = { msg: 0, from: 0, low: 12, high: 90, old: true, last: 'msg' };
export const penField = () => contact.on || (state.next === 'send' ? pen.last : state.next || 'msg');
function measurePen() {
  if (!pen.old) return;
  pen.old = false;
  const c = getComputedStyle(messageField);
  const side = parseFloat(c.paddingLeft);
  const foot = parseFloat(c.paddingBottom);
  const lh = parseFloat(c.lineHeight) || 28;
  const half = parseFloat(c.fontSize) * 0.28;
  const put = (L, x) => clamp(L.l + x, L.l + side, L.r - side) + half;
  pen.msg = put(
    spots.msg,
    state.reducedMotion || !messageField.value
      ? 0
      : caretPoint(document.activeElement === messageField ? undefined : messageField.value.length)[0] -
          messageField.getBoundingClientRect().left,
  );
  pen.from = put(
    spots.from,
    state.reducedMotion || !emailField.value ? 0 : side + lineFont().measureText(emailField.value).width,
  );
  const free = messageField.offsetHeight - foot - state.usedRows * lh;
  pen.low = foot;
  pen.high = messageField.classList.contains('long') ? foot : free > lh ? free - lh : free;
}

/* The lines at the foot of the two boxes. The one that is next is amber: it takes fire where the ember
   touches it, and the fire runs out to both ends. */
export const lines = {
  msg: { el: $('#r-msg'), on: false, k: 1, x: 0, c: '', g: 0 },
  from: { el: $('#r-from'), on: false, k: 1, x: 0, c: '', g: 0 },
};
/* how far the arrival has got: 0 away, 1 at the heading, 2 at the form */
const lineY = (k) => spots[k].y - contactScroll();
/* where the ember waits, sitting on the line */
export const emberRest = (k) => {
  measurePen();
  return [pen[k], lineY(k) - ember.r - 1.5];
};
export function strike(k, x) {
  const r = lines[k];
  const L = spots[k];
  r.on = true;
  r.k = 0;
  r.x = clamp(x - L.l, 0, L.r - L.l);
  ember.pulse = 1.2;
  burst(x, lineY(k) - 2, 6, 125, { fan: 1.3, over: 1 });
}
export function lightSend(x, y) {
  warmAt(sendButton, x, y);
  sendButton.classList.add('ready');
  if (state.reducedMotion) return;
  burst(x, y, 6, 130, { fan: 1.4 });
}
function stepLines(dt) {
  for (const k in lines) {
    const r = lines[k];
    const L = spots[k];
    const w = L.r - L.l;
    let c = '';
    if (r.on && r.k < 1) r.k = Math.min(1, r.k + dt / TIME.line);
    if (state.next === k && !state.reducedMotion && rail.t > 2.5) {
      if (!r.on) c = 'inset(0 100% 0 0)';
      else if (r.k < 1) {
        const e = EASE.io(r.k);
        const a = r.x * (1 - e);
        const b = mix(r.x, w, e);
        const y = lineY(k);
        c = `inset(-30px ${(w - b - 30 * e).toFixed(1)}px -30px ${(a - 30 * e).toFixed(1)}px)`;
        if (a > 4) lights.light(L.l + a, y, L.l + a + 10, y, 1.5, 15, 2.4, 1);
        if (b < w - 4) lights.light(L.l + b, y, L.l + b - 10, y, 1.5, 15, 2.4, 1);
      }
    }
    if (c !== r.c) {
      r.c = c;
      r.el.style.clipPath = c;
    }
    {
      /* its light on the box */ const lit =
        state.next === k && (state.reducedMotion || (r.on && rail.t > 2.5)) ? 1 : 0;
      if (r.g !== lit) {
        r.g = state.reducedMotion
          ? lit
          : lit
            ? Math.min(1, r.g + dt / (1.6 * TIME.line))
            : Math.max(0, r.g - dt / TIME.hover);
        r.el.parentNode.style.setProperty('--g', r.g.toFixed(3));
      }
    }
  }
}

/* the ember goes to whatever is next, and lights it. It falls onto a line below it and runs back along it to
   where the writing begins, and it flies up to one above. What is lit already is left alone. */
function goNext() {
  cancel('next');
  stopLeading();
  if (state.reducedMotion) return;
  const k = state.next;
  if (!k) return;
  if (k === 'send') {
    if (sendButton.classList.contains('ready')) return;
    const B = spots.send;
    const h = B[3] - B[1];
    const at = () => [clamp(ember.x, B[0] + h * 0.5, B[2] - h * 0.5), B[1] - contactScroll() + 1];
    leap(
      () => [ember.x, ember.y],
      at,
      0.24,
      () => {
        if (state.next === 'send') {
          const a = at();
          lightSend(a[0], a[1] + 2);
        }
      },
      { bow: 0.16, over: 1, heat: 2.8, w: 1 },
    );
    return;
  }
  const p0 = [ember.x, ember.y];
  const e0 = emberRest(k);
  const falls = p0[1] < e0[1] - 12;
  const d = Math.hypot(e0[0] - p0[0], e0[1] - p0[1]);
  lead([
    [
      falls ? clamp(Math.sqrt(d) * 0.016, 0.12, 0.32) : clamp(0.12 + d / 2200, 0.14, 0.3),
      () => {
        const e = emberRest(k);
        return falls
          ? [p0[0], p0[1], p0[0], mix(p0[1], e[1], 0.8), mix(p0[0], e[0], 0.3), e[1] + 2, e[0], e[1]]
          : straight(p0, e);
      },
      falls ? 'fall' : 'io',
      () => strike(k, ember.x),
    ],
  ]);
}

/* arriving: for a moment it is the full stop of the heading, then it drops to where the message begins */
export function stepContact(dt) {
  if (loop.warming) return;
  const off = Math.abs(rail.t - 3);
  const at = off < 0.012 && !(rail.ex && rail.t < 2.99);
  if (at && !contact.landed && !handover.on) {
    contact.landed = state.reducedMotion ? 2 : 1;
    contact.waited = 0;
    catchUp();
    if (state.reducedMotion) sendButton.classList.toggle('ready', state.next === 'send');
  } else if (contact.landed && off > 0.1 && !rail.hand) {
    contact.landed = 0;
    lines.msg.on = lines.from.on = false;
    sendButton.classList.remove('ready');
  }
  if (contact.landed === 1 && ember.born === 2) {
    contact.waited +=
      Math.hypot(ember.x - spots.head.x, ember.y - spots.head.y + contactScroll()) < 12 ? dt : dt * 0.25;
    if (contact.waited > 0.22) settle();
  }
  stepLines(dt);
}

/* the message may have been begun during the flight */
/* how tall the flame grows with what is written */
const flameFor = (n) => (n ? 0.1 + 0.9 * (1 - Math.exp(-n / 120)) : 0);
export function catchUp() {
  ember.fed = ember.foodT = flameFor(messageField.value.length);
  if (!messageField.value) return;
  measureContact();
  measureLit();
  traceSoon(420);
}
/* whoever starts writing does not wait for it */
export const settle = () => {
  if (contact.landed === 1) {
    contact.landed = 2;
    goNext();
  }
};
export function contactTarget() {
  if (delivery.ahead) {
    const a = delivery.ahead;
    return [
      a[0] + (state.reducedMotion ? 0 : Math.sin(loop.clock * 0.9) * 3),
      a[1] + a[2] - contactScroll() + (state.reducedMotion ? 0 : Math.sin(loop.clock * 1.3) * 4),
      1.6,
      0.9,
    ];
  }
  if (contact.landed < 2) return [spots.head.x, spots.head.y - contactScroll(), 3.2, 0.78];
  const m = emberRest(penField());
  return [m[0], m[1], 3.8, 0.84];
}
export const headroom = () =>
  contact.landed === 2 && rail.t > 2.9 && rail.t < 3.1 && (!delivery.on || delivery.low) && !delivery.ahead
    ? penField() === 'msg'
      ? pen.high
      : pen.low
    : 90;

export function listenToContact() {
  [messageField, emailField].forEach((f) =>
    ['input', 'keyup', 'focus', 'blur', 'scroll'].forEach((n) =>
      f.addEventListener(n, () => {
        pen.old = true;
        wake();
      }),
    ),
  );
  document.addEventListener('selectionchange', () => {
    pen.old = true;
  });
  effects.next = () => {
    lines.msg.on = lines.from.on = false;
    if (contact.landed === 2 && !delivery.on) goNext();
  };
  /* Each letter is a mote of light that runs from the caret to the ember, and the ember grows by it */
  effects.feed = (e) => {
    calm();
    const n = messageField.value.length;
    const del = !!(e && e.inputType && e.inputType.startsWith('delete'));
    ember.fed = ember.foodT = flameFor(n);
    if (rail.t < 2.8) return;
    traceSoon(420);
    settle();
    if (state.reducedMotion || ember.lag) return;
    const c = caretPoint();
    if (del) {
      ember.pulse = 0;
      ember.sulk = Math.max(ember.sulk, 0.35);
    } else {
      const many = e && e.inputType === 'insertFromPaste' ? 9 : 1;
      for (let i = 0; i < many; i++) {
        const x = c[0] - 4 - i * 9 * Math.random();
        const y = c[1] + 7;
        sparks.push({
          x,
          y,
          x0: x,
          y0: y,
          to: ember,
          a: 0,
          life: clamp(Math.abs(ember.x - x) / 1500, 0.13, 0.3) * between(0.85, 1.2) + i * 0.03,
          r: 1.1,
          heat: 2.3,
          bx: 0,
          by: between(-15, 15),
          wob: 0,
          done: () => {
            ember.pulse = Math.min(1.1, ember.pulse + 0.42);
          },
        });
      }
    }
  };
  effects.grew = () => {
    if (rail.t > 2.5) {
      const y = contactScroll();
      if (!view.wide) fold();
      sections[3].scrollTop = y;
      measureContact();
      measureLit();
      revealField();
    }
  };
  effects.writeFocus = (f) => {
    contact.on = f === messageField ? 'msg' : f === emailField ? 'from' : null;
    if (f) {
      pen.last = contact.on;
      stayPut();
      if (!contact.auto) settle();
    }
    wake();
  };
  effects.sputter = () => {
    ember.sulk = 1;
    ember.pulse = 0;
    if (!state.reducedMotion) smoke(ember.x, ember.y - 4, { k: 1.3 });
    sfx.sputter();
  };
}
