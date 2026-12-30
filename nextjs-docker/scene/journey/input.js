import { $, emailField, headings, messageField, note, sections, site, talkButton } from '@/page/dom';
import { effects } from '@/page/effects';
import { clamp, mix } from '@/page/math';
import { caretPoint } from '@/page/message-box';
import { touch } from '@/page/phrases';
import { state } from '@/page/state';
import { TIME } from '@/page/timing';
import { ember } from '@/scene/fire/ember';
import { flareUp, hold, holdEnd, holdStart } from '@/scene/fire/flame-life';
import { HAND } from '@/scene/journey/hand';
import { wake } from '@/scene/loop';
import { pointer } from '@/scene/pointer';
import { focus, loop } from '@/scene/runtime';
import { sfx } from '@/scene/sound/sound';
import { contact, settle } from '@/scene/stops/contact';
import { handOver } from '@/scene/stops/middle';
import { feed, hear, hurry, keyPush, letGo } from './gestures';
import { pageShift, spots, textRects } from './layout';
import { pageActive, pageOpacity, pageScale } from './page-sync';
import { atRest, atStop, depart, express, goTo, jump, rail, takeBack, turnBack } from './rail';
import { view } from './view';

/* Input */
const controlAt = (e) =>
  e.target && e.target.closest && e.target.closest('a,button,input,textarea,label,.how');
export const fieldInUse = () => {
  const a = document.activeElement;
  return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') ? a : null;
};
export function leaveFocus() {
  const a = document.activeElement;
  if (a && a !== document.body && a.closest && a.closest('.stop')) a.blur();
}
const currentPage = () =>
  rail.t > 1.9 && rail.t < 2.1 ? sections[2] : rail.t > 2.9 && rail.t < 3.1 ? sections[3] : null;

/* A page that is longer than the window scrolls first. The gesture that scrolled it does nothing else: it
   takes a new one, begun at the end, to move on. The browser itself scrolls for a wheel. A finger moves in
   parts of a pixel, but some browsers scroll in whole ones: so that the page stays under it, the exact place
   is kept here. */
/* is there more of the page that way */
export const canScroll = (s) => {
  const e = currentPage();
  const max = e ? e.scrollHeight - e.clientHeight : 0;
  return max > 2 && (s > 0 ? e.scrollTop < max - 1 : e.scrollTop > 0);
};
const scrollPage = (d, by, at) => {
  const s = currentPage();
  if (!s || !atRest() || !canScroll(d)) return false;
  const max = s.scrollHeight - s.clientHeight;
  if (by === 'wheel') {
    hear(d, at);
    rail.tick = null;
    rail.rolled = at;
  } else if (by === 'hand') {
    const a = drag.sc ? drag.top : s.scrollTop;
    drag.top = clamp(a + d, 0, max);
    drag.sc += Math.abs(drag.top - a);
    s.scrollTop = drag.top;
  } else s.scrollTop += d;
  rail.armed = false;
  return true;
};

/* let go while it moves, it runs on a little, as pages do under a finger */
const glide = { v: 0, y: 0 };
const stopGlide = () => {
  glide.v = 0;
};
export function stepGlide(dt) {
  if (!glide.v) return;
  const s = currentPage();
  const max = s ? s.scrollHeight - s.clientHeight : 0;
  if (!s || !atRest() || Math.abs(glide.v) < 14) {
    stopGlide();
    return;
  }
  glide.y = clamp(glide.y + glide.v * dt, 0, max);
  s.scrollTop = glide.y;
  glide.v = glide.y <= 0 || glide.y >= max ? 0 : glide.v * Math.exp(-dt / 0.3);
}

/* Zooming belongs to the browser: a pinch, or Ctrl and the wheel. While the page is larger than the window,
   wheel and finger move it about. */
const visual = window.visualViewport;
const zoomed = () => !!visual && visual.scale > 1.02;
let zoomedAt = -1e9;

/* two fingers are never a swipe */
const fingers = new Set();
/* led: it has set the camera going. sc: how far it has scrolled the page, top: to where. v: how fast it goes,
   in pixels a second */
const drag = {
  id: -1,
  x: 0,
  y: 0,
  ly: 0,
  mv: false,
  t0: 0,
  ctl: null,
  fed: false,
  led: false,
  sc: 0,
  top: 0,
  v: 0,
  at: 0,
};
const trackPointer = (e) => {
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.t = performance.now();
  pointer.touch = e.pointerType === 'touch';
  if (!pointer.in) {
    pointer.in = true;
    pointer.ox = pointer.x;
    pointer.oy = pointer.y;
    pointer.vx = pointer.vy = 0;
  }
  wake();
};
const dragEnd = (e) => {
  if (drag.id !== e.pointerId) return;
  const c = drag.ctl;
  const mv = drag.mv;
  const ms = performance.now() - drag.t0;
  drag.id = -1;
  site.classList.remove('hold');
  const h = holdEnd();
  letGo(e.type === 'pointerup' && performance.now() - drag.at < 70 ? drag.v : 0, drag);
  if (
    mv &&
    drag.sc > 12 &&
    !state.reducedMotion &&
    e.type === 'pointerup' &&
    performance.now() - drag.at < 70 &&
    Math.abs(drag.v) > 90 &&
    currentPage()
  ) {
    glide.v = clamp(drag.v, -2600, 2600);
    glide.y = currentPage().scrollTop;
  }
  if (e.type === 'pointercancel' || c) return;
  if (drag.t0 < rail.restAt) return;
  if (!mv && ms < 420 && rail.t < 0.02 && h <= 230) depart(1);
  else if (!mv && rail.t > 1 && rail.t < 1.9) hurry(HAND.each * 2);
};

/* phones: with the keyboard up, Send stays in view above it, and so does the line being written. In a low
   window without one the page moves only when something is missing: the foot of the message box while one
   writes in it, and Send after the address. */
let keyboardHeight = 0;
export function revealField() {
  const a = fieldInUse();
  const s = sections[3];
  const y = s.scrollTop;
  if (!a || !s.contains(a) || (!keyboardHeight && !(effects.on && rail.t === 3))) return;
  const lo = textRects.nav[0][3];
  const line = (a === messageField ? caretPoint()[1] : emailField.getBoundingClientRect().top - 40) + y - 14;
  const foot = keyboardHeight || a === emailField ? spots.send[3] : spots.msg.y + 1;
  const to = clamp(
    Math.min(Math.max(foot + 12 - (view.height - keyboardHeight), 0), line - lo - 12),
    0,
    s.scrollHeight - s.clientHeight,
  );
  if (keyboardHeight || to > y) {
    s.scrollTop = to;
    wake();
  }
}

/* whatever changes its height moves what is below it: measure again. The answer after Send is brought into
   view if it is not. */
export const showAnswer = () => {
  if (!state.noteShown || !effects.on || !atRest()) return;
  const b = note.getBoundingClientRect();
  const s = sections[3];
  const lo = textRects.nav[0][3] + 8;
  const up = b.bottom > view.height - 16 ? b.bottom - view.height + 16 : b.top < lo ? b.top - lo : 0;
  if (up) s.scrollTo({ top: s.scrollTop + up, behavior: state.reducedMotion ? 'auto' : 'smooth' });
};

/* While a page still swings, its buttons, links and fields cannot be hit by the browser: they would slip away under
   the pointer. A press on one of them counts all the same, where one sees it as well as where it comes to rest. */
let early = null;
function controlUnder(x, y) {
  const k = rail.dest;
  if (!k || rail.t < k - 0.2 || rail.t > k + 0.2 || pageActive[k] || pageOpacity[k] < 0.5) return null;
  const page = sections[k];
  const z = pageScale[k];
  const there = [
    view.width / 2 + (x - view.width / 2) * z,
    view.height / 2 + (y - view.height / 2) * z + pageShift[k],
  ];
  page.classList.add('act');
  const hit = [[x, y], there]
    .map((p) => document.elementFromPoint(...p)?.closest('a,button,input,textarea,label'))
    .find((el) => el && page.contains(el));
  page.classList.remove('act');
  return hit ?? null;
}
function pressEarly(e) {
  if (!effects.on || !e.isPrimary || e.button > 0 || e.target.closest?.('a,button,input,textarea,label'))
    return;
  const el = controlUnder(e.clientX, e.clientY);
  early = el && { el, id: e.pointerId, x: e.clientX, y: e.clientY };
}
function releaseEarly(e) {
  const was = early;
  early = null;
  if (!was || was.id !== e.pointerId || Math.hypot(e.clientX - was.x, e.clientY - was.y) > 12) return;
  const field = was.el.matches('label') ? was.el.control : was.el;
  if (field.matches('input,textarea')) field.focus({ preventScroll: true });
  else {
    const { clientX, clientY } = e;
    field.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX, clientY, view: window }),
    );
  }
}

export function listenToInput() {
  window.addEventListener('pointerdown', pressEarly, true);
  window.addEventListener('pointerup', releaseEarly);
  window.addEventListener('pointercancel', () => (early = null));
  window.addEventListener(
    'wheel',
    (e) => {
      stopGlide();
      if (!effects.on) return;
      /* and what runs on after it belongs to it */
      if (e.ctrlKey || e.metaKey || zoomed() || e.timeStamp - zoomedAt < 250) {
        zoomedAt = e.timeStamp;
        return;
      }
      const ta = e.target.closest && e.target.closest('textarea');
      /* a long message scrolls in its box, and at its end the page takes over */
      if (ta && (e.deltaY < 0 ? ta.scrollTop > 0 : ta.scrollTop < ta.scrollHeight - ta.clientHeight - 1)) {
        hear(e.deltaY, e.timeStamp);
        rail.rolled = e.timeStamp;
        rail.armed = false;
        return;
      }
      const d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1);
      if (scrollPage(d, 'wheel', e.timeStamp)) return;
      e.preventDefault();
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.5) return;
      feed(d, e.timeStamp);
    },
    { passive: false },
  );
  if (visual) visual.addEventListener('resize', () => site.classList.toggle('zoomed', zoomed()));
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType !== 'touch') return;
      if (e.isPrimary) fingers.clear();
      fingers.add(e.pointerId);
      if (fingers.size > 1 && drag.id >= 0) {
        drag.id = -1;
        site.classList.remove('hold');
        if (hold.on) {
          hold.on = false;
          sfx.draw(false);
        }
        if (drag.led) takeBack();
      }
    },
    true,
  );
  ['pointerup', 'pointercancel'].forEach((n) =>
    window.addEventListener(n, (e) => fingers.delete(e.pointerId), true),
  );
  site.addEventListener('pointerdown', (e) => {
    stopGlide();
    if (
      !effects.on ||
      e.button > 0 ||
      drag.id >= 0 ||
      fingers.size > 1 ||
      (e.pointerType === 'touch' && zoomed())
    ) {
      return;
    }
    trackPointer(e);
    const c = controlAt(e);
    if (c && e.pointerType !== 'touch') return;
    if (c && c.classList.contains('long')) return;
    Object.assign(drag, {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      ly: e.clientY,
      mv: false,
      t0: performance.now(),
      ctl: c,
      fed: false,
      led: false,
      sc: 0,
      v: 0,
      at: performance.now(),
    });
    if (!c && rail.t < 0.02) {
      holdStart();
      site.classList.add('hold');
    }
    if (!c && fieldInUse()) fieldInUse().blur();
  });
  window.addEventListener('pointermove', (e) => {
    if (!effects.on) return;
    trackPointer(e);
    if (drag.id !== e.pointerId) return;
    const dy = e.clientY - drag.ly;
    if (!drag.mv) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < HAND.slop) return;
      drag.mv = true;
      if (hold.on) {
        hold.on = false;
        sfx.draw(false);
      }
      site.classList.remove('hold');
      try {
        site.setPointerCapture(e.pointerId);
      } catch {
        /* fine */
      }
    }
    drag.ly = e.clientY;
    {
      const n = performance.now();
      const d = Math.max(4, n - drag.at);
      drag.v = mix(drag.v, (-dy / d) * 1000, 1 - Math.exp(-d / 28));
      drag.at = n;
    }
    if (scrollPage(-dy, 'hand') || drag.sc > 3) return;
    const to = rail.dest;
    feed(-dy, 0, drag);
    if (rail.dest !== to || rail.hand) drag.led = true;
  });
  window.addEventListener('pointerup', dragEnd);
  window.addEventListener('pointercancel', dragEnd);
  document.documentElement.addEventListener('pointerleave', () => {
    pointer.in = false;
  });
  site.addEventListener('contextmenu', (e) => {
    if (effects.on && pointer.touch && !controlAt(e)) e.preventDefault();
  });
  window.addEventListener('keydown', (e) => {
    const k = e.key;
    const f = fieldInUse();
    /* Option or AltGr, writing a sign and not giving an order */
    const sign = e.altKey && !e.metaKey && (k === 'Dead' || (k.length === 1 && !/[a-z0-9 ]/i.test(k)));
    if (!effects.on || ((e.altKey || e.ctrlKey || e.metaKey) && !sign)) return;
    loop.asked = performance.now();
    if (k === 'Escape') {
      if (document.activeElement && document.activeElement !== document.body) {
        e.preventDefault();
        document.activeElement.blur();
      }
      return;
    }
    if (f) return;
    const own = !(
      document.activeElement &&
      document.activeElement.closest &&
      document.activeElement.closest('a,button')
    );
    /* On the contact page, and on the way to it, the keyboard is for writing. What is typed while no field
       has the focus goes to the message: the field takes the focus here, and the browser then puts the letter
       in it. Nothing typed ever moves the camera. */
    const soft = k === 'Enter'; /* it begins nothing: an empty message only takes the focus */
    if (
      rail.dest === 3 &&
      !(k === ' ' && own) &&
      (k.length === 1 || /^(Enter|Backspace|Dead|Process)$/.test(k)) &&
      (own || !soft)
    ) {
      if (e.repeat || (soft && !(atRest() && messageField.value))) e.preventDefault();
      if (!e.repeat && (!soft || atRest())) {
        focus.landTo = null;
        messageField.focus({ preventScroll: true });
      }
      return;
    }
    const push = (d) => {
      if (atStop()) {
        if (!e.repeat) {
          focus.byKey = true;
          keyPush(d);
        }
      } else if (rail.dir * d < 0) depart(d);
      else if (d * rail.dir > 0) hurry(HAND.each * 2);
    };
    if (k === ' ' && own) {
      e.preventDefault();
      if (e.repeat) return;
      if (e.shiftKey) {
        push(-1);
        return;
      }
      if (rail.t < 0.02) {
        focus.byKey = true;
        holdStart(true);
      } else if (atStop()) push(1);
      return;
    }
    if (k === 'ArrowDown' || k === 'ArrowRight' || k === 'PageDown' || (k === 'Enter' && own)) {
      e.preventDefault();
      if (!scrollPage(k === 'PageDown' ? 300 : 60)) push(1);
    } else if (k === 'ArrowUp' || k === 'ArrowLeft' || k === 'PageUp') {
      e.preventDefault();
      if (!scrollPage(k === 'PageUp' ? -300 : -60)) push(-1);
    } else if (k === 'Home') {
      e.preventDefault();
      effects.go(0);
    } else if (k === 'End') {
      e.preventDefault();
      effects.go(3);
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === ' ' && hold.on && hold.key) {
      const ms = holdEnd();
      if (ms <= 230) depart(1);
    }
  });
  window.addEventListener('blur', () => {
    hold.on = false;
  });
  effects.go = (to, o) => {
    if (!effects.on) return false;
    rail.started = true;
    o = o || {};
    touch(-1);
    if (to === 3) {
      /* by mouse the message has the focus from the press on, so that nothing typed on the way is lost */
      const write = () => {
        if (o.by !== 'mouse') return;
        contact.auto = true;
        messageField.focus({ preventScroll: true });
        contact.auto = false;
      };
      const key = o.by !== 'mouse' && o.by !== 'touch';
      if (rail.dest === 3 && atStop()) {
        if (o.by === 'touch') settle();
        else if (key) headings[3].focus({ preventScroll: true });
        else messageField.focus({ preventScroll: true });
        return true;
      }
      leaveFocus();
      focus.landTo = key ? headings[3] : null;
      if (state.reducedMotion) jump(3);
      else if (o.el === talkButton && Math.abs(rail.t - 2) < 0.05 && ember.born === 2) handOver(o);
      else express(3, 1000 * (rail.t > 1.9 && rail.t < 3 ? TIME.hand : TIME.toForm));
      write();
      return true;
    }
    if (rail.dest === 0 && atStop()) {
      if (!state.reducedMotion) flareUp(0.8);
      return true;
    }
    leaveFocus();
    focus.landTo = null;
    if (state.reducedMotion) jump(0);
    else if (rail.t < 1) turnBack(0);
    else express(4, 1000 * TIME.home);
    return true;
  };
  /* tabbing to something that is out of sight brings the camera to it */
  $('#doc').addEventListener('focusin', (e) => {
    const s = (focus.lastIn = e.target.closest('.stop'));
    if (!effects.on || focus.landTo) return;
    const to = s === sections[2] ? 2 : s === sections[3] ? 3 : 0;
    if (!to || Math.abs(rail.dest - to) < 0.01) return;
    if (state.reducedMotion) jump(to);
    else if (to === 2) goTo(2);
    else express(3, 1000 * TIME.hand);
  });
  /* the pages scroll, never what holds them. The style sheet sees to it (overflow: clip), this is for
     browsers that do not know that word */
  site.addEventListener('scroll', () => {
    if (effects.on && site.scrollTop) site.scrollTop = 0;
  });
  Object.values(sections).forEach((s) =>
    s.addEventListener('scroll', () => {
      if (s === sections[0]) s.scrollTop = 0;
      s.classList.toggle('rolled', s.scrollTop > 4);
      wake();
    }),
  );
  if (visual) {
    visual.addEventListener('resize', () => {
      const h = Math.max(0, window.innerHeight - visual.height * (visual.scale || 1));
      const n = h > 120 ? h : 0;
      if (n === keyboardHeight) return;
      keyboardHeight = n;
      sections[3].style.paddingBottom = keyboardHeight ? `${keyboardHeight + 20}px` : '';
      if (keyboardHeight) revealField();
      else if (atRest()) sections[3].scrollTop = 0;
      wake();
    });
  }
  [messageField, emailField].forEach((f) =>
    f.addEventListener('focus', () => {
      setTimeout(revealField, 60);
      setTimeout(revealField, 380);
    }),
  );
}
