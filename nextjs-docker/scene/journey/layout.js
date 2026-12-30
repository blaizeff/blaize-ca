import { nameIn } from '@/content/site';
import {
  $,
  $$,
  behindLine,
  emailField,
  form,
  howLine,
  messageBox,
  messageField,
  namesBox,
  sections,
  sendButton,
  site,
  talkButton,
  waysBox,
} from '@/page/dom';
import { effects } from '@/page/effects';
import { placeHero } from '@/page/hero';
import { clamp, mix, smoothstep } from '@/page/math';
import { fitRows } from '@/page/message-box';
import { phrases } from '@/page/phrases';
import { state } from '@/page/state';
import { heroIn, placeWayOn } from '@/page/waiting';
import { UNIT, flameOrigin, heart } from '@/scene/drawing/outline';
import { fitNight } from '@/scene/drawing/sky';
import { camera, canvas, renderer, shared } from '@/scene/drawing/stage';
import { starUniforms } from '@/scene/drawing/stars';
import { title } from '@/scene/drawing/title';
import { loop } from '@/scene/runtime';
import { pen } from '@/scene/stops/contact';
import { placeNames, starNames } from '@/scene/stops/names';
import { fitWayHome } from './camera';
import { syncPage } from './page-sync';
import { fitFlights } from './speed';
import { view } from './view';

export const textRects = { nav: [], 0: [], 2: [], 3: [] };
export const spots = {}; /* places the ember goes, in CSS pixels, before any scrolling */
const textRect = (el) => {
  const r = document.createRange();
  r.selectNodeContents(el);
  const b = r.getBoundingClientRect();
  return b.width ? b : el.getBoundingClientRect();
};
export const boxOf = (el, sc, tight) => {
  const b = tight ? textRect(el) : el.getBoundingClientRect();
  return [b.left, b.top + (sc || 0), b.right, b.bottom + (sc || 0)];
};

/* a paragraph, line by line */
export const rowsOf = (el, sc) => {
  const g = document.createRange();
  const out = [];
  g.selectNodeContents(el);
  for (const r of g.getClientRects()) {
    if (r.width < 1) continue;
    const t = r.top + sc;
    const b = r.bottom + sc;
    const o = out.find((q) => Math.abs(q[1] + q[3] - t - b) < r.height);
    if (o) {
      o[0] = Math.min(o[0], r.left);
      o[1] = Math.min(o[1], t);
      o[2] = Math.max(o[2], r.right);
      o[3] = Math.max(o[3], b);
    } else out.push([r.left, t, r.right, b]);
  }
  return out;
};
export const fontSize = (el) => parseFloat(getComputedStyle(el).fontSize);

/* the full stop after a word: on the baseline, a little clear of the last letter */
const fullStopOf = (el, sc) => {
  const g = document.createRange();
  g.selectNodeContents(el);
  const all = g.getClientRects();
  const b = all[all.length - 1] || el.getBoundingClientRect();
  const f = fontSize(el);
  return { x: b.right + f * 0.105 + 1, y: b.top + sc + b.height / 2 + f * 0.315, w: b.width, l: b.left };
};

/* The rows of a page, for when it moves with the hand: nothing written ever runs under the menu, or over the
   edge of the window. A row that comes near one of them has gone before it is there. */
const pageRows = { 2: [], 3: [] };
export const pageShift = { 2: 0, 3: 0 };
/* pageShift: how far up or down a page is just now, in pixels. pageRoom: how much it can grow before a letter touches
   the edge of the window */
export const pageRoom = {
  2: 0.05,
  3: 0.05,
};
/* how far from the middle of its movement the furthest corner of something written is, in pixels: so much it moves
   for so much in size */
export const pageReach = { 0: 300, 2: 600, 3: 600 };
const measureRows = (k, L) => {
  const s = sections[k].scrollTop;
  showRows(k);
  pageRows[k] = L.filter((e) => e.offsetWidth).map((e) => {
    const b = e.matches('.paper,.btn,#sendrow') ? e.getBoundingClientRect() : textRect(e);
    return { e, l: b.left, r: b.right, t: b.top + s, b: b.bottom + s, a: 1 };
  });
  pageReach[k] = Math.max(
    ...pageRows[k].map((r) =>
      Math.hypot(
        Math.max(view.width / 2 - r.l, r.r - view.width / 2),
        Math.max(view.height / 2 - r.t, Math.min(r.b, view.height) - view.height / 2),
      ),
    ),
  );
  const side = Math.min(...pageRows[k].map((r) => Math.min(r.l, view.width - r.r)), view.width / 2 - 20);
  pageRoom[k] = Math.max(0.004, (view.width / 2 - 4) / (view.width / 2 - Math.max(0, side)) - 1);
};
export const showRows = (k) =>
  pageRows[k].forEach((r) => {
    if (r.a !== 1) {
      r.a = 1;
      r.e.style.opacity = '';
    }
  });
export function fadeRows(k, z) {
  if (z === 1 && !pageShift[k]) {
    showRows(k);
    return;
  }
  const s = sections[k].scrollTop;
  const y = (v) => view.height / 2 + (v - s - view.height / 2) * z + pageShift[k];
  const x = (v) => view.width / 2 + (v - view.width / 2) * z;
  const over = (r, q) => q && x(r.l) < q[2] + 6 && x(r.r) > q[0] - 6;
  /* what is under an edge already, as in a page that has been scrolled, is not faded here */
  const near = (rest, now) => (rest < 0 ? 1 : smoothstep(0, clamp(rest, 2, 26), now));
  const nav = textRects.nav[0];
  for (const r of pageRows[k]) {
    const lo = over(r, nav) ? nav[3] : 0;
    const a = Math.min(near(r.t - s - lo, y(r.t) - lo), near(view.height - (r.b - s), view.height - y(r.b)));
    if (Math.abs(a - r.a) > 0.01 || (a === 1) !== (r.a === 1)) {
      r.a = a;
      r.e.style.opacity = a === 1 ? '' : a.toFixed(3);
    }
  }
}

/* everything is measured as it is at rest: what the flight has done to the pages is taken off, and syncPage() puts
   it back */
const flatten = () =>
  [0, 2, 3].forEach((k) => {
    if (sections[k].style.transform) {
      sections[k].style.transform = '';
      syncPage[k] = '';
    }
    if (k) showRows(k);
  });
export function layout() {
  const y3 = sections[3].scrollTop;
  flatten();
  view.width = Math.max(2, site.clientWidth);
  view.height = Math.max(2, site.clientHeight);
  view.aspect = view.width / view.height;
  view.kind =
    view.width < 560
      ? 'P'
      : view.height < 560
        ? 'L'
        : view.width < 900 || view.height > view.width
          ? 'T'
          : 'W';
  view.wide = view.kind === 'W' || view.kind === 'T';
  view.hug = view.kind !== 'W' || view.width < 1200;
  view.unit = view.kind === 'T' ? view.width * 0.016 : Math.min(view.width * 0.01, view.height * 0.017778);
  view.emberScale = view.wide ? clamp(view.unit / 14.4, 1, 1.75) : 1;
  site.classList.toggle('tight', !view.wide);
  renderer.setDrawingBufferSize(view.width, view.height, view.pixelRatio);
  shared.uRes.value.set(canvas.width, canvas.height);
  shared.uVp.value.set(view.width, view.height);
  shared.uDpr.value = canvas.width / view.width;
  const hero = heroIn(view.width, view.height);
  view.need = hero.need;
  const mxF = (46 * Math.PI) / 180;
  let fv = 2 * Math.atan(view.need / 10);
  view.distance = 10;
  if (fv > mxF) {
    fv = mxF;
    view.distance = view.need / Math.tan(fv / 2);
  }
  camera.fov = (fv * 180) / Math.PI;
  camera.aspect = view.aspect;
  view.focal = view.height / (2 * Math.tan(fv / 2));
  starUniforms.uF.value = view.height * 0.5 + view.width * 0.28;
  placeHero(site.style, hero);
  view.unitAtRest = (UNIT * view.focal) / (view.distance - flameOrigin.z);
  fitWayHome();
  fitFlights();
  view.flameAtRest = [
    view.width / 2 + (flameOrigin.x * view.focal) / (view.distance - flameOrigin.z),
    view.height / 2 - (flameOrigin.y * view.focal) / (view.distance - flameOrigin.z),
  ];
  view.ahead = [view.width * 0.5, view.height * 0.47];
  /* names are never drawn smaller than 16 pixels */
  view.nameSize = fontSize(namesBox);
  starNames.forEach((t) => {
    t.label.textContent = nameIn(state.language, t.name);
    t.w = t.label.textContent.length * view.nameSize * 0.6;
  });
  textRects.nav = [boxOf($('#pill'))];
  /* the start: the title, and the way on under it */
  {
    title.set();
    fitNight();
    const c = placeWayOn(view.width, view.height, hero);
    textRects[0] = [...rowsOf($('#role'), 0), boxOf($('#fuse'), 0, true)];
    pageReach[0] = c.y + 1.5 * c.size - view.flameAtRest[1];
    const W = $$('#role span').map(textRect);
    const L = Math.min(view.flameAtRest[0] - heart[0] * view.unitAtRest, ...W.map((r) => r.left));
    const R = Math.max(view.flameAtRest[0] + (159.4 - heart[0]) * view.unitAtRest, ...W.map((r) => r.right));
    view.startReach = view.hug
      ? Math.max(
          0.06,
          Math.log10(
            Math.min(
              (view.flameAtRest[0] - 5) / (view.flameAtRest[0] - L),
              (view.width - 5 - view.flameAtRest[0]) / (R - view.flameAtRest[0]),
            ),
          ) / 1.02,
        )
      : 1;
    view.startPan = view.hug
      ? clamp(view.flameAtRest[1] - 21 * view.unitAtRest - textRects.nav[0][3] - 6, 10, 68)
      : 0;
  }
  /* the middle page */
  {
    const w2 = sections[2];
    const sc = w2.scrollTop;
    const f = fontSize(howLine);
    const under = (b) => b[1] + (b[3] - b[1]) * 0.816 + f * 0.45;
    spots.ph = phrases.map((e) => {
      const b = boxOf(e, sc);
      return { l: b[0], r: b[2], y: under(b), t: b[1] };
    });
    spots.talk = boxOf(talkButton, sc);
    measureRows(2, [$('#h-work'), howLine, $('#invite'), talkButton]);
    textRects[2] = rowsOf($('#h-work'), sc).concat(
      rowsOf(howLine, sc),
      rowsOf($('#invite'), sc),
      state.reducedMotion ? rowsOf(behindLine, sc) : [],
      [spots.talk],
    );
  }
  placeForm();
  sections[3].scrollTop = y3;
  measureContact();
  /* while it is measured the form can be short enough for the window, and the browser scrolls it to its top
   */
  placeNames();
  if (effects.on) loop.dirty = true;
}

/* Where the form stands: with the list beside it on the optical centre of the space between the nav and the
   foot of the page, measured at its resting size. A longer message grows downward from there, as far as there
   is room, and nothing above it moves. */
function placeForm() {
  unfold();
  const st = sections[3].style;
  const c = getComputedStyle(messageField);
  const lh = parseFloat(c.lineHeight) || 27;
  const base = +c.getPropertyValue('--r0') || 4;
  const rect = (e) => e.getBoundingClientRect();
  st.removeProperty('--top');
  messageField.style.setProperty('--rows', base);
  state.rows = 0;
  if (!view.wide) {
    state.mostRows = 8;
    fitRows();
    fold();
    return;
  }
  st.setProperty('--top', '0px');
  const f = rect(form);
  const lo = textRects.nav[0][3];
  const hi = view.height - lo;
  const H = Math.max(f.bottom, rect(waysBox).bottom) - f.top;
  const top = lo + Math.max(12, (hi - lo - H) * 0.47);
  st.setProperty('--top', `${top.toFixed(1)}px`);
  state.mostRows = Math.min(
    12,
    base + Math.max(0, Math.floor((hi - 14 - top - (view.kind === 'W' ? f.height : H)) / lh)),
  );
  fitRows();
}

/* On a phone the edge of the window never runs through a row under the form. Where only a little room is
   missing the rows stand closer, and everything fits. Otherwise the row begins below the window. */
const contactRows = $$('li,.place', waysBox);
const linkList = $('#links');
export const unfold = () => {
  contactRows.forEach((e) => {
    e.style.marginTop = e.style.marginBottom = '';
  });
  linkList.style.marginTop = '';
};
export function fold() {
  flatten();
  unfold();
  const s = sections[3];
  const over = () => s.scrollHeight - s.clientHeight;
  const val = (e, k) => parseFloat(getComputedStyle(e)[k]) || 0;
  const o = over();
  if (o < 1) return;
  if (view.kind === 'P' && o <= 14) {
    linkList.style.marginTop = `${val(linkList, 'marginTop') - o}px`;
    if (over() < 1) return;
    unfold();
  }
  contactRows.forEach((e) => {
    const b = textRect($('span', e));
    const t = b.top + s.scrollTop;
    if (t < view.height + 2 && b.bottom + s.scrollTop > view.height - 3) {
      e.style.marginTop = `${(val(e, 'marginTop') + view.height - t + 10).toFixed(1)}px`;
    }
  });
}

/* contact. Also called alone when the message takes another line. */
export function measureContact() {
  flatten();
  pen.old = true;
  const w3 = sections[3];
  const s3 = w3.scrollTop;
  /* the fifth number says how it hides the stars behind it, see behind() in drawing/glsl.js: words 1, a box to write
     in below 0, a button not at all */
  textRects[3] = $$('[data-measure]', w3)
    .flatMap((e) =>
      e.classList.contains('fld')
        ? [
            [...boxOf($('label', e), s3, true), 1],
            [...boxOf($('.paper', e), s3), -0.9],
          ]
        : [[...boxOf(e, s3, true), 1]],
    )
    .concat([[...boxOf(sendButton, s3), 0]]);
  /* the full stop: of the heading, or, where there is no room for one, of the first label */
  spots.head = fullStopOf($('#h-contact').offsetHeight > 2 ? $('#h-contact') : $('label', messageBox), s3);
  spots.send = boxOf(sendButton, s3);
  const line = (e) => {
    const b = boxOf(e, s3);
    return { l: b[0], r: b[2], y: b[3] - 1 };
  };
  spots.msg = line(messageField);
  spots.from = line(emailField);
  measureRows(3, [
    $('#h-contact'),
    ...$$('.fld label,.fld .err,.fld .paper', form),
    $('#sendrow'),
    ...contactRows,
  ]);
}
export const panned = (t) => {
  const x = t / (view.startReach * 0.75);
  return -view.startPan * x * (x > 0 ? Math.exp(1 - x) : 2.7 / (1 - x));
};

/* the point one flies toward */
export const vanishingPoint = (t) => {
  const a = smoothstep(0.12, 0.92, t);
  return [mix(view.flameAtRest[0], view.ahead[0], a), mix(view.flameAtRest[1], view.ahead[1], a)];
};
