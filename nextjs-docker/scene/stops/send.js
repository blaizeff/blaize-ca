import { $, $$, emailField, messageField, note, sendButton, site, waysBox } from '@/page/dom';
import { effects } from '@/page/effects';
import { clamp, mix, smoothstep } from '@/page/math';
import { letterMirror } from '@/page/message-box';
import { state } from '@/page/state';
import { TIME } from '@/page/timing';
import { reheat } from '@/page/voice';
import { between, cancel, later } from '@/scene/clock';
import { lights } from '@/scene/drawing/lights';
import { MAX_POINTS, wordUniforms, wordsLight } from '@/scene/drawing/words';
import { ember } from '@/scene/fire/ember';
import { EASE, cubicPoints, evenly, overlaps, stopLeading } from '@/scene/fire/paths';
import { burst } from '@/scene/fire/sparks';
import { boxOf, rowsOf, spots, textRects } from '@/scene/journey/layout';
import { atStop, rail } from '@/scene/journey/rail';
import { view } from '@/scene/journey/view';
import { loop } from '@/scene/runtime';
import { sfx } from '@/scene/sound/sound';
import { contactScroll, emberRest, pen, penField, settle } from './contact';
import { traceNow } from './trace';

/* they let go one after another. The pull travels back along the lines: the end nearest the flame goes first,
   and the beginning stays readable the longest. */
const LETGO = 0.1;
const POUR = 1.14 / TIME.pour;
let melting = null; /* the pour is drawn as 1.14 seconds long, and runs as fast as the table says */
function pour() {
  const T = traceNow();
  if (!T.out.length) return 0;
  const r = messageField.getBoundingClientRect();
  const m = emberRest('msg');
  const tx = m[0];
  const ty = m[1];
  let near = 1e9;
  let far = 1;
  T.letters.forEach((l) => {
    l.D = Math.hypot(r.left + l.x - tx, r.top + l.y - ty);
    near = Math.min(near, l.D);
    far = Math.max(far, l.D);
  });
  const span = clamp(T.letters.length * 0.013, 0.08, 0.42);
  const len = Math.max(far - near, 1);
  T.letters.forEach((l, i) => {
    l.i = i;
    l.ux = (tx - r.left - l.x) / (l.D || 1);
    l.uy = (ty - r.top - l.y) / (l.D || 1);
    l.t0 = LETGO + span * Math.pow((l.D - near) / len, 1.15) + between(-0.012, 0.012);
  });
  const A = wordsLight.a;
  let n = 0;
  /* both sides of a stroke let go together */
  for (const { Q, N, L, j } of T.out) {
    const c = Q.length / 2;
    if (n + c + 1 > MAX_POINTS) break;
    for (let q = 0; q <= c; q++) {
      const z = (q % c) * 2;
      const X = Q[z];
      const Y = Q[z + 1];
      const o = n++ * 6;
      A[o] = r.left + X;
      A[o + 1] = r.top + Y;
      A[o + 2] = N[z];
      A[o + 3] = N[z + 1];
      A[o + 4] = L.i * 8 + j;
      A[o + 5] = L.t0 - 0.0024 * ((X + N[z] - L.x) * L.ux + (Y + N[z + 1] - L.y) * L.uy);
    }
  }
  wordUniforms.uTo.value.set(tx, ty);
  wordUniforms.uFar.value = Math.max(far, 200);
  wordUniforms.uFan.value = mix(0.3, 1, smoothstep(30, 170, T.letters.length));
  wordsLight.b.clearUpdateRanges();
  wordsLight.b.addUpdateRange(0, n * 6);
  wordsLight.b.needsUpdate = true;
  wordsLight.g.instanceCount = Math.max(0, n - 1);
  /* the words themselves stay where they are until the pull reaches them: they heat, and what is left is the
     line of light */
  if (melting) melting.el.remove();
  const el = document.createElement('div');
  const t = letterMirror.cloneNode(true);
  el.className = 'pull';
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
  t.style.position = 'static';
  t.style.visibility = 'visible';
  t.style.marginTop = `${-messageField.scrollTop}px`;
  const pics = messageField.value.split(
    /(\p{Extended_Pictographic}(?:\uFE0F|\u200D|\p{Emoji_Modifier}|\p{Extended_Pictographic})*)/u,
  );
  if (pics.length > 1) {
    t.replaceChildren(
      ...pics.map((s, i) => {
        if (!(i % 2)) return s;
        const x = document.createElement('i');
        x.textContent = s;
        return x;
      }),
    );
  }
  el.append(t);
  site.append(el);
  $$('i', t).forEach((x) => {
    const b = x.getBoundingClientRect();
    const D = Math.hypot(b.left + b.width / 2 - tx, b.top + b.height / 2 - ty);
    x.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 90 / POUR,
      delay: (1000 * (LETGO + span * Math.pow(clamp((D - near) / len, 0, 1), 1.15)) - 50) / POUR,
      fill: 'both',
    });
  });
  melting = { el, x: tx - r.left, y: ty - r.top, near, len, span, end: LETGO + span + 0.1 };
  stepMelting(0);
  return n;
}
function stepMelting(t) {
  if (!melting) return;
  if (t > melting.end) {
    melting.el.remove();
    melting = null;
    return;
  }
  const u = (t - LETGO + 0.012) / melting.span;
  const R =
    u <= 0
      ? melting.near - 8 - (LETGO - t) * 60
      : melting.near - 8 + (melting.len + 24) * Math.pow(u, 1 / 1.15);
  melting.el.style.backgroundImage = `radial-gradient(circle at ${melting.x.toFixed(1)}px ${melting.y.toFixed(
    1,
  )}px,transparent ${Math.max(0, R - 6).toFixed(1)}px,#FFC987 ${Math.max(0, R + 6).toFixed(
    1,
  )}px,#FFD9A6 ${Math.max(1, R + 34).toFixed(1)}px,#EAF1F7 ${Math.max(2, R + 150).toFixed(1)}px)`;
}
/* ahead: where the ember waits, once the message is off */
export const delivery = {
  on: false,
  low: false,
  trail: [],
  res: null,
  ahead: null,
};
export const stayPut = () => {
  cancel('rise');
  comeBack();
};
export const endSend = () => {
  stayPut();
  if (!delivery.on) return;
  delivery.on = delivery.low = false;
  cancel('send');
  wordsLight.m.visible = false;
  wordUniforms.uT.value = -1;
  if (melting) {
    melting.el.remove();
    melting = null;
  }
  messageField.classList.remove('gone');
  ember.script = null;
  ember.go = null;
  ember.heat = 1;
  ember.lag = 0;
  ember.foodT = ember.fed || 0;
  ember.food = Math.min(ember.food, 0.3);
  delivery.trail.length = 0;
  if (delivery.res) {
    delivery.res();
    delivery.res = null;
  }
};

/* The answer is there to be read, so for a while nothing else moves. Only then does the ember rise off the
   line, a little larger, and wait ahead in the open sky: the way goes on there. Nobody has to wait for it:
   whoever writes, sends again or leaves has called it off, and has it back at the line. Where the window has
   no open sky it waits beside the answer. On a phone it does so whenever nothing was sent: the way through one's
   own mail is the next step then. */
export const calm = () => endSend();

/* the answer, line by line */
const answerRows = () => {
  if (!state.noteShown) return [];
  return note.children.length ? [...note.children].flatMap((e) => rowsOf(e, 0)) : rowsOf(note, 0);
};

/* the place in the sky that is clearest of every word, and near the point one flies toward. It scrolls with
   the page, as the words round it do. */
function clearestSky() {
  const s = contactScroll();
  const W = textRects[3].map((r) => [r[0], r[1] - s, r[2], r[3] - s]).concat(answerRows());
  const lo = textRects.nav[0][3];
  const clear = view.wide ? 46 : 26;
  let best = null;
  let best2 = -1e9;
  for (let j = 0; j < 34; j++) {
    for (let i = 1; i < 32; i++) {
      const x = (view.width * i) / 32;
      const y = mix(lo + clear, view.height - clear, j / 33);
      let d = Math.min(x, view.width - x) + 10;
      for (const r of W) {
        d = Math.min(d, Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - y, 0, y - r[3])));
      }
      if (d < clear) continue;
      const c =
        Math.min(d, clear * 2.6) * 2 - Math.hypot(x - view.ahead[0], (y - view.ahead[1]) * 1.2) * 0.45;
      if (c > best2) {
        best2 = c;
        best = [x, y, s];
      }
    }
  }
  return best;
}

/* to the right of the answer, level with its last line: the link, if nothing was sent */
function besideAnswer() {
  const rows = answerRows();
  if (!rows.length) return null;
  const [, top, , bottom] = rows.at(-1);
  const x = Math.max(...rows.map((r) => r[2])) + 30;
  return x < view.width - 16 ? [x, (top + bottom) / 2, contactScroll()] : null;
}
function waitingPlace() {
  const nextIsMail = !view.wide && $('a', note);
  return (nextIsMail && besideAnswer()) || clearestSky() || besideAnswer();
}

/* along a way that crosses no word, there and back */
function flyAlong(f, seconds, end) {
  const t0 = loop.clock;
  const s0 = contactScroll();
  const step = (ember.script = () => {
    const u = (loop.clock - t0) / seconds;
    if (u >= 1) {
      if (ember.script === step) ember.script = null;
      ember.go = null;
      if (end) end();
      return null;
    }
    const p = f(EASE.io(u));
    const x = p[0];
    const y = p[1] + s0 - contactScroll();
    ember.go = [clamp((x - ember.x) * 60, -900, 900), clamp((y - ember.y) * 60, -900, 900)];
    return [x, y, 0, 1];
  });
}
function riseUp() {
  if (delivery.on || ember.script || ember.lag || rail.dest !== 3 || !atStop()) return;
  const to = waitingPlace();
  if (!to) return;
  const f = clearWay([ember.x, ember.y], to);
  if (clearWay.cost > 40) return;
  delivery.ahead = to;
  ember.foodT = Math.max(ember.foodT, 0.5);
  ember.pulse = 0.8;
  burst(ember.x, ember.y, 4, 90, { fan: 1.2 });
  flyAlong(f, TIME.rise);
}

/* the window has changed under it: the clearest place is another one now, or there is none */
export function standClear() {
  if (!delivery.ahead) return;
  if (ember.script) ember.script = ember.go = null;
  delivery.ahead = waitingPlace();
  if (!delivery.ahead) ember.foodT = ember.fed || 0;
}
function comeBack() {
  if (!delivery.ahead) return;
  delivery.ahead = null;
  ember.foodT = ember.fed || 0;
  if (ember.script) ember.script = ember.go = null;
  if (rail.dest !== 3 || !atStop()) return;
  const f = clearWay(emberRest(penField()), [ember.x, ember.y]);
  flyAlong((u) => f(1 - u), TIME.back);
}
function clearWay(a, b) {
  const L = spots.msg;
  const q = emailField.getBoundingClientRect();
  const m = messageField.getBoundingClientRect();
  const side = L.l < 40 ? 11 : 20;
  const words = $$('.write label,#h-contact,.ways .lk,.ways .place,#copy', site)
    .filter((e) => e.offsetWidth)
    .map((e) => boxOf(e, 0, true))
    .concat(
      [boxOf(sendButton)],
      emailField.value ? [[q.left + 8, q.top + q.height * 0.25, pen.from, q.bottom - q.height * 0.25]] : [],
      messageField.value
        ? [
            [
              m.left + 8,
              m.top + 4,
              state.usedRows > 1 ? m.right - 8 : pen.msg,
              Math.min(
                m.bottom,
                m.top +
                  pen.low +
                  state.usedRows * (parseFloat(getComputedStyle(messageField).lineHeight) || 28),
              ) - 8,
            ],
          ]
        : [],
    );
  const said = answerRows();
  const d = b[1] - a[1];
  const sg = d < 0 ? -1 : 1;
  const D = Math.abs(d);
  const route = (x, most) => {
    const r = clamp(Math.abs(x - a[0]) * 0.4, 8, most);
    const h = Math.min(D * 0.34, 64);
    const y1 = a[1] + sg * Math.min(r + 6, D * 0.4);
    const y2 = b[1] - sg * h;
    return evenly(
      cubicPoints(
        [
          a[0],
          a[1],
          mix(a[0], x, 0.8),
          a[1] + sg,
          x,
          a[1] + sg * 2,
          x,
          y1,
          x,
          mix(y1, y2, 0.33),
          x,
          mix(y1, y2, 0.67),
          x,
          y2,
          x,
          y2 + sg * h * 0.5,
          mix(x, b[0], 0.25),
          b[1],
          b[0],
          b[1],
        ],
        18,
      ),
    );
  };
  let best = null;
  let least = 1e9;
  const xs = [L.l - side, L.r + side, (L.r + waysBox.getBoundingClientRect().left) / 2, b[0]];
  for (let i = 0; i <= 12; i++) xs.push(mix(L.l, L.r, i / 12));
  for (const x of xs) {
    for (const most of [46, 22, 8]) {
      if (x < 7 || x > view.width - 7) continue;
      const f = route(x, most);
      let c = f.long / 260 - most / 200;
      for (let s = 0; s <= f.long; s += 7) {
        const p = f(s / f.long);
        const o = [p[0], p[1], p[0], p[1]];
        if (said.some((r) => overlaps(o, r, 12))) c += 60;
        if (words.some((r) => overlaps(o, r, 5))) c += 1;
      }
      if (c < least) {
        least = c;
        best = f;
      }
    }
  }
  clearWay.cost = least;
  return best;
}
export function stepSend(dt) {
  if (wordUniforms.uT.value >= 0) {
    wordUniforms.uT.value += dt * POUR;
    stepMelting(wordUniforms.uT.value);
    if (wordUniforms.uT.value > 1.3) {
      wordUniforms.uT.value = -1;
      wordsLight.m.visible = false;
    }
  }
  const T = delivery.trail;
  if (T.length > 1) {
    const pts = [];
    for (let i = T.length - 1; i >= 0; i--) {
      const a = loop.clock - T[i][2];
      const f = 1 - a / (T[i][5] || 0.42);
      if (f <= 0) {
        T.splice(0, i + 1);
        break;
      }
      pts.push([T[i][0], T[i][1], (0.5 + 1.5 * f) * T[i][3], 3.0 * f * f * (T[i][4] || 1)]);
    }
    if (pts.length > 2) lights.line(pts, pts.length, 1);
  }
  if (rail.t < 2.9 || rail.t > 3.12) {
    cancel('rise');
    if (delivery.on) endSend();
    if (rail.t < 2.9 || rail.t > 3.4) delivery.ahead = null;
  }
}

/* The words are poured into the flame, and then the answer decides. Has the message been sent, they stay gone.
   Has it not, they are back where they were, cooling: nothing has left. */
function answered(sent) {
  wordsLight.m.visible = false;
  wordUniforms.uT.value = -1;
  if (melting) {
    melting.el.remove();
    melting = null;
  }
  messageField.classList.remove('gone');
  if (sent) ember.fed = 0;
  else reheat(messageField);
  ember.script = null;
  ember.foodT = ember.fed || 0;
  ember.food = Math.min(ember.food, 0.6);
  delivery.on = delivery.low = false;
  pen.last = 'msg';
}

export function listenToSend() {
  /* Done when the words have come to rest. The page empties the field right after it, before anyone sees it. */
  effects.send = async (answer) => {
    if (rail.t < 2.95 || state.reducedMotion) {
      await answer;
      return;
    }
    await new Promise((done) => {
      endSend();
      settle();
      stopLeading();
      delivery.on = true;
      delivery.res = done;
      /* if frames should stop coming in the middle of it */
      const guard = setTimeout(endSend, 15000);
      const f0 = ember.food;
      pour();
      wordUniforms.uT.value = 0;
      wordsLight.m.visible = true;
      messageField.classList.add('gone');
      sfx.gather(TIME.pour);
      /* gather: it swells as the words come in, and has drawn back from their place before they could return to it */
      later(
        TIME.pour * 0.84,
        () => {
          delivery.low = true;
          ember.foodT = ember.fed || 0;
        },
        'send',
      );
      for (let i = 1; i <= 8; i++) {
        later(
          TIME.pour * (0.2 + (0.6 * i) / 8),
          () => {
            ember.foodT = mix(f0, 1.45, i / 8);
            ember.pulse = Math.max(ember.pulse, 0.25 + 0.05 * i);
            ember.heat = 1 + 0.1 * i;
          },
          'send',
        );
      }
      ember.script = () => {
        const m = emberRest('msg');
        return [m[0], m[1], 3.4, 0.8];
      };
      later(
        TIME.answer,
        async () => {
          const sent = await answer;
          if (delivery.res !== done) return;
          clearTimeout(guard);
          delivery.res = null;
          answered(sent);
          done();
        },
        'send',
      );
    });
  };
  emailField.addEventListener('input', calm);
  effects.said = () => {
    if (!state.reducedMotion && rail.t > 2.95) later(TIME.read, riseUp, 'rise');
  };
}
