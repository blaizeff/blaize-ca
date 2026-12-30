import { $, form, sections, sendButton, site, talkButton, waysBox } from '@/page/dom';
import { effects } from '@/page/effects';
import { nameTool, speak } from '@/page/language';
import { fitRows } from '@/page/message-box';
import { showPart } from '@/page/places';
import { lessMotion, state } from '@/page/state';
import { air } from '@/scene/drawing/air';
import { canvas } from '@/scene/drawing/stage';
import { stopBurning } from '@/scene/fire/burn';
import { ember, flightSpot } from '@/scene/fire/ember';
import { flame, hold } from '@/scene/fire/flame-life';
import { stopLeading } from '@/scene/fire/paths';
import { fieldInUse, revealField, showAnswer } from '@/scene/journey/input';
import { measureContact, showRows, spots, unfold } from '@/scene/journey/layout';
import {
  contactLink,
  measureLit,
  pageActive,
  pageOpacity,
  relayout,
  syncPage,
} from '@/scene/journey/page-sync';
import { atRest, currentStop, land, rail } from '@/scene/journey/rail';
import { stopSwing } from '@/scene/journey/swing';
import { view } from '@/scene/journey/view';
import { audioGate, openSound } from '@/scene/sound/sound';
import { contact, lines, pen } from '@/scene/stops/contact';
import { handover, middle } from '@/scene/stops/middle';
import { quench } from '@/scene/stops/names';
import { endSend } from '@/scene/stops/send';
import { cancel } from './clock';
import { draw, requestFrame, wake } from './loop';
import { loop } from './runtime';

/* Starting, stopping, recovering */
export const modeButton = $('#mode');

/* the flight taken up at a stop, as if one had just come to it */
export function standAt(k) {
  rail.ex = null;
  rail.hide = 0;
  rail.t = rail.dest = k;
  rail.v = 0;
  stopSwing();
  land();
  contact.landed = 0;
  flame.lit = 1;
  if (!k) return;
  rail.started = true;
  if (ember.born !== 2) {
    const p = k === 3 ? [spots.head.x, spots.head.y] : flightSpot();
    Object.assign(ember, { born: 2, x: p[0], y: p[1], vx: 0, vy: 0, show: 1, snap: 9 });
  }
}
export function setMode(on, at = effects.where()) {
  const f = fieldInUse();
  const had = effects.on;
  effects.on = on;
  site.classList.toggle('on', on);
  nameTool(modeButton, on ? 'textVersion' : 'spatialVersion');
  $('#snd').hidden = !on;
  if (on) {
    site.scrollTop = 0;
    if (f && at !== 3) f.blur();
    contact.on = f && at === 3 ? f.id : null;
    if (contact.on) pen.last = contact.on; /* the ember goes to the line that is being written on now */
    pageOpacity[0] = pageOpacity[2] = pageOpacity[3] = -1;
    pageActive[0] = pageActive[2] = pageActive[3] = null;
    loop.dirty = true;
    loop.last = 0;
    relayout();
    standAt(at);
    requestFrame();
  } else {
    cancelAnimationFrame(loop.request);
    loop.request = 0;
    endSend();
    stopBurning();
    Object.values(sections).forEach((s) => {
      s.style.opacity = s.style.transform = s.style.paddingBottom = '';
      if (s !== sections[0]) showRows(s === sections[2] ? 2 : 3);
      s.classList.remove('act');
      s.scrollTop = 0;
    });
    $('#fuse').style.opacity = '';
    unfold();
    stopLeading();
    quench(false);
    $('#tools').style.opacity = '';
    syncPage.q = 0;
    contactLink.removeAttribute('aria-current');
    syncPage.here = false;
    lines.msg.el.style.cssText = lines.from.el.style.cssText = '';
    lines.msg.c = lines.from.c = '';
    contact.landed = 0;
    handover.on = false;
    middle.run = false;
    middle.i = -1;
    cancel('touch');
    talkButton.classList.add('ready');
    talkButton.style.setProperty('--gl', '0');
    sendButton.classList.toggle('ready', state.next === 'send');
    state.mostRows = 12;
    state.rows = 0;
    fitRows();
    if (had) showPart(at);
    speak();
  }
  audioGate();
}
export function fallBack() {
  setMode(false);
  modeButton.hidden = true;
  $('#snd').hidden = true;
}
let resizeTimer = 0;

export function listenToMode() {
  effects.where = currentStop;
  modeButton.addEventListener('click', () => {
    state.textByChoice = effects.on;
    setMode(!effects.on);
    openSound();
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    loop.lost = true;
    cancelAnimationFrame(loop.request);
    loop.request = 0;
    clearTimeout(fallBack.tm);
    fallBack.tm = setTimeout(() => {
      if (loop.lost && effects.on) {
        fallBack.back = true;
        setMode(false);
      }
    }, 2500);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    loop.lost = false;
    loop.last = 0;
    clearTimeout(fallBack.tm);
    if (fallBack.back) {
      fallBack.back = false;
      setMode(true);
    } else {
      relayout();
      requestFrame();
    }
  });
  document.addEventListener('visibilitychange', () => {
    loop.last = 0;
    if (document.hidden) hold.on = false;
    else {
      cancelAnimationFrame(loop.request);
      loop.request = 0;
      requestFrame();
    }
    audioGate();
  });
  if (lessMotion.addEventListener) {
    lessMotion.addEventListener('change', () => {
      state.reducedMotion = lessMotion.matches;
      if (state.reducedMotion) {
        air.still();
        rail.ex = null;
        stopSwing();
        rail.dest = rail.t = rail.t < 1 ? 0 : rail.t < 2.5 ? 2 : 3;
      }
      loop.last = 0;
      wake();
    });
  }
  new ResizeObserver(() => {
    if (!effects.on) return;
    if (site.clientWidth === view.width && site.clientHeight === view.height) return;
    relayout();
    if (!state.reducedMotion) draw(0);
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (effects.on) {
        relayout();
        revealField();
      }
    }, 160);
  }).observe(site);
  {
    let h = 0;
    const ro = new ResizeObserver(() => {
      const v = `${form.offsetHeight}|${waysBox.offsetTop}`;
      if (!effects.on || v === h) return;
      h = v;
      requestAnimationFrame(() => {
        if (effects.on && atRest()) {
          measureContact();
          measureLit();
          wake();
          showAnswer();
          setTimeout(showAnswer, 600);
        }
      });
    });
    ro.observe(form);
    ro.observe(waysBox);
  }
}
