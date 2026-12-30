import { $, $$, sendButton, site } from '@/page/dom';
import { effects } from '@/page/effects';
import { speak } from '@/page/language';
import { clamp, mix } from '@/page/math';
import { state } from '@/page/state';
import { TIME } from '@/page/timing';
import { between } from '@/scene/clock';
import { title } from '@/scene/drawing/title';
import { logoToScreen } from '@/scene/journey/camera';
import { rail } from '@/scene/journey/rail';
import { view } from '@/scene/journey/view';
import { wake } from '@/scene/loop';
import { starNames } from '@/scene/stops/names';
import { ember } from './ember';
import { leap, spark } from './sparks';

/* English and French. The words on the page burn through: the old ones are cut away along a moving edge,
   the new ones stand underneath, and only the letters the edge is touching glow. The edge is worked out as a
   real outline every frame, so the text stays sharp the whole time. */
const burnCanvas = $('#over');
const burnContext = burnCanvas.getContext('2d');
const maskCanvas = document.createElement('canvas');
const maskContext = maskCanvas.getContext('2d');
const BURNS =
  '.cta span,#h-work,.how,.invite,.btn span,label,.err,.note,#h-contact,.lk span,.place span,.fuse span';
const hash2 = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const noise2 = (x, y) => {
  const i = Math.floor(x);
  const j = Math.floor(y);
  let a = x - i;
  let b = y - j;
  a = a * a * (3 - 2 * a);
  b = b * b * (3 - 2 * b);
  return mix(mix(hash2(i, j), hash2(i + 1, j), a), mix(hash2(i, j + 1), hash2(i + 1, j + 1), a), b);
};
const isSeen = (el) => {
  const s = el.closest('.stop');
  if (s) {
    return (
      +getComputedStyle(s).opacity > 0.15 &&
      !(s.classList.contains('stop') && s.id === 'start' && rail.t > 0.3)
    );
  }
  return !el.closest('[hidden]');
};
const lookOf = (el) => {
  const c = getComputedStyle(el);
  return {
    font: c.font,
    letterSpacing: c.letterSpacing,
    textAlign: c.textAlign,
    textWrap: c.textWrap || '',
    color: el.classList.contains('lit') ? c.getPropertyValue('--tc') || '#EAF1F7' : c.color,
    lineHeight: c.lineHeight,
    paddingTop: c.paddingTop,
    paddingBottom: c.paddingBottom,
    paddingLeft: c.paddingLeft,
    paddingRight: c.paddingRight,
    bg: el.classList.contains('lit')
      ? ''
      : c.backgroundImage !== 'none'
        ? `${c.backgroundImage} ${c.backgroundPosition} / ${c.backgroundSize} no-repeat`
        : '',
    textDecoration: c.textDecorationLine === 'none' ? '' : c.textDecoration,
    textUnderlineOffset: c.textUnderlineOffset,
  };
};
let burn = null;

/* the outline of everything that has burned by the time t: closed shapes for clipping, and the edge itself */
function burntShape(b, t, ox, oy, inside, seg) {
  const { nx, ny, g, T } = b;
  let s = '';
  const f = (v) => v.toFixed(1);
  const sg = inside ? 1 : -1;
  for (let j = 0; j < ny - 1; j++) {
    let run = -1;
    const y0 = j * g - oy;
    const y1 = y0 + g;
    for (let i = 0; i <= nx - 1; i++) {
      let full = false;
      if (i < nx - 1) {
        const k = j * nx + i;
        const a = (t - T[k]) * sg;
        const c = (t - T[k + 1]) * sg;
        const d = (t - T[k + nx + 1]) * sg;
        const e = (t - T[k + nx]) * sg;
        const n = (a > 0) + (c > 0) + (d > 0) + (e > 0);
        full = n === 4;
        if (n && !full) {
          const x0 = i * g - ox;
          const x1 = x0 + g;
          const p = [];
          const q2 = [];
          const cr = (u, v, xa, ya, xb, yb) => {
            const m = u / (u - v);
            const pt = [xa + (xb - xa) * m, ya + (yb - ya) * m];
            p.push(pt);
            q2.push(pt);
          };
          if (a > 0) p.push([x0, y0]);
          if (a > 0 !== c > 0) cr(a, c, x0, y0, x1, y0);
          if (c > 0) p.push([x1, y0]);
          if (c > 0 !== d > 0) cr(c, d, x1, y0, x1, y1);
          if (d > 0) p.push([x1, y1]);
          if (d > 0 !== e > 0) cr(d, e, x1, y1, x0, y1);
          if (e > 0) p.push([x0, y1]);
          if (e > 0 !== a > 0) cr(e, a, x0, y1, x0, y0);
          s += `M${f(p[0][0])} ${f(p[0][1])}`;
          for (let z = 1; z < p.length; z++) s += `L${f(p[z][0])} ${f(p[z][1])}`;
          s += 'Z';
          if (seg && q2.length > 1) {
            for (let z = 0; z + 1 < q2.length; z += 2) {
              seg.push(q2[z][0] + ox, q2[z][1] + oy, q2[z + 1][0] + ox, q2[z + 1][1] + oy);
            }
          }
        }
      }
      if (full) {
        if (run < 0) run = i;
      } else if (run >= 0) {
        s += `M${f(run * g - ox)} ${f(y0)}H${f(i * g - ox)}V${f(y1)}H${f(run * g - ox)}Z`;
        run = -1;
      }
    }
  }
  return s || 'M0 0';
}
export function stepBurn(dt) {
  if (!burn) return;
  const B = burn;
  B.t += dt * (state.wanted !== state.language ? 2.6 : 1);
  burnContext.clearRect(0, 0, view.width, view.height);
  let live = 0;
  for (const b of B.bl) {
    if (b.done) continue;
    if (B.t < b.lo) {
      live++;
      continue;
    }
    if (B.t > b.hi + 0.02) {
      b.done = true;
      b.d.remove();
      b.el.style.clipPath = '';
      continue;
    }
    live++;
    const seg = [];
    const pn = burntShape(b, B.t, b.nd[0], b.nd[1], true, null);
    const po = burntShape(b, B.t, b.od[0], b.od[1], false, seg);
    b.el.style.clipPath = `path("${pn}")`;
    b.d.style.clipPath = `path("${po}")`;
    /* the letters heat up as the edge comes and cool once it has gone; the edge itself is one thin bright
       line */
    const c = b.wc;
    const D = B.D;
    const line = (w, col) => {
      c.lineWidth = w;
      c.strokeStyle = col;
      c.stroke();
    };
    /* only the letters that are really showing take the heat: the old ones ahead of the edge, the new ones
       behind it */
    if (maskCanvas.width < b.W * D || maskCanvas.height < b.H * D) {
      maskCanvas.width = Math.max(maskCanvas.width, b.W * D);
      maskCanvas.height = Math.max(maskCanvas.height, b.H * D);
    }
    maskContext.setTransform(D, 0, 0, D, 0, 0);
    maskContext.clearRect(0, 0, b.W, b.H);
    const cut = (img, path, o) => {
      maskContext.save();
      maskContext.translate(o[0], o[1]);
      maskContext.clip(new Path2D(path));
      maskContext.translate(-o[0], -o[1]);
      maskContext.drawImage(img, 0, 0, b.W, b.H);
      maskContext.restore();
    };
    cut(b.ink, po, b.od);
    cut(b.ink2, pn, b.nd);
    const glow = (mask, set) => {
      c.setTransform(D, 0, 0, D, 0, 0);
      c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, b.W, b.H);
      c.lineCap = c.lineJoin = 'round';
      c.beginPath();
      for (let i = 0; i < seg.length; i += 4) {
        c.moveTo(seg[i], seg[i + 1]);
        c.lineTo(seg[i + 2], seg[i + 3]);
      }
      c.globalCompositeOperation = 'lighter';
      set();
      c.globalCompositeOperation = 'destination-in';
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(mask, 0, 0);
      burnContext.drawImage(b.wk, b.x0, b.y0, b.W, b.H);
    };
    glow(maskCanvas, () => {
      line(52, 'rgba(251,150,66,.20)');
      line(34, 'rgba(251,160,76,.30)');
      line(19, 'rgba(251,176,94,.50)');
      line(8, 'rgba(255,214,158,.95)');
    });
    glow(b.soft, () => {
      line(9, 'rgba(240,120,40,.34)');
      line(3.6, 'rgba(251,176,94,.75)');
      line(1.5, 'rgba(255,243,222,1)');
    });
    if (seg.length > 8 && Math.random() < 0.22) {
      const k = Math.floor((Math.random() * seg.length) / 4) * 4;
      spark(
        seg[k] + b.x0,
        seg[k + 1] + b.y0,
        between(-22, 22),
        between(-50, -14),
        between(0.3, 0.65),
        0.8,
        2,
        { rise: 40 },
      );
    }
  }
  if (title.old.visible && title.burn(B.t / TIME.edge)) live++;
  if (!live && B.t > 0.1) {
    burn = null;
    effects.burning = false;
    burnCanvas.width = burnCanvas.height = 1;
    speak();
  }
}

/* the page goes back to its text version in the middle of it */
export function stopBurning() {
  if (!burn) return;
  burn.bl.forEach((b) => {
    b.d.remove();
    b.el.style.clipPath = '';
  });
  burn = null;
  effects.burning = false;
}

export function listenToBurn() {
  effects.burn = (btn, apply) => {
    const b = btn.getBoundingClientRect();
    const O = [b.left + b.width / 2, b.top + b.height / 2];
    const far = Math.max(
      Math.hypot(O[0], view.height - O[1]),
      Math.hypot(view.width - O[0], view.height - O[1]),
    );
    if (state.reducedMotion) {
      site.classList.add('swap');
      setTimeout(() => {
        apply();
        site.classList.remove('swap');
      }, 120);
      return;
    }
    const movers = $$('.btn .ic,.lk .ic,.place .ic,#copy .ic', site).map((e) => [
      e,
      e.getBoundingClientRect(),
    ]);
    const sw0 = sendButton.offsetWidth;
    const els = $$(BURNS, site)
      .filter(isSeen)
      .concat(starNames.filter((t) => t.on).map((t) => t.label));
    const pill = $('#pill');
    const pw = pill.getBoundingClientRect().width;
    const olds = els
      .map((el) => {
        const r = el.getBoundingClientRect();
        return r.width < 2 || r.bottom < 0 || r.top > view.height
          ? null
          : { el, r, sw: el.scrollWidth, text: el.textContent, css: lookOf(el), cl: el.cloneNode(true) };
      })
      .filter(Boolean);
    if (rail.t < 1) title.leave(O[0], O[1], far);
    apply();
    const pw2 = pill.getBoundingClientRect().width;
    if (Math.abs(pw2 - pw) > 1) {
      pill.animate([{ width: `${pw}px` }, { width: `${pw2}px` }], {
        duration: 700 * TIME.edge,
        easing: 'cubic-bezier(.3,.6,.2,1)',
      });
    }
    const when = (x, y) => TIME.edge * Math.pow(Math.hypot(x - O[0], y - O[1]) / far, 0.86);
    /* what only moves goes to its new place as the edge comes by, so an icon never stands on a word that has
       not burnt yet */
    const hit = (e) => {
      const b = (e.closest('a,button') || e).getBoundingClientRect();
      return Math.max(0, 1000 * when(b.left + b.width / 2, b.top + b.height / 2) - 30);
    };
    const slide = (e, a, b) => {
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      if (Math.abs(dx) + Math.abs(dy) > 1 && Math.abs(dx) < 400) {
        e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], {
          duration: 350 * TIME.edge,
          delay: hit(e),
          easing: 'cubic-bezier(.3,.6,.2,1)',
          fill: 'backwards',
        });
      }
    };
    if (Math.abs(sendButton.offsetWidth - sw0) > 1) {
      sendButton.animate([{ width: `${sw0}px` }, { width: `${sendButton.offsetWidth}px` }], {
        duration: 350 * TIME.edge,
        delay: hit(sendButton),
        easing: 'cubic-bezier(.3,.6,.2,1)',
        fill: 'backwards',
      });
    }
    const D = Math.min(2, window.devicePixelRatio || 1);
    const bl = [];
    olds.forEach((o) => {
      const el = o.el;
      const same = el.textContent === o.text;
      const r2 = el.getBoundingClientRect();
      if (same) {
        if (!el.classList.contains('nm')) slide(el, o.r, r2);
        const t = when(clamp(O[0], o.r.left, o.r.right), clamp(O[1], o.r.top, o.r.bottom));
        if (!el.classList.contains('lit')) {
          const c = o.css.color;
          el.animate([{ color: c }, { color: '#FFC27E', offset: 0.25 }, { color: c }], {
            duration: 440 * TIME.edge,
            delay: t * 1000 + 30,
            easing: 'ease-out',
          });
        }
        return;
      }
      const x0 = Math.min(o.r.left, r2.left) - 9;
      const y0 = Math.min(o.r.top, r2.top) - 8;
      const x1 = Math.max(o.r.right, r2.right, o.r.left + o.sw, r2.left + el.scrollWidth) + 9;
      const y1 = Math.max(o.r.bottom, r2.bottom) + 8;
      const g = o.r.height > 60 ? 5 : 4;
      const nx = Math.ceil((x1 - x0) / g) + 1;
      const ny = Math.ceil((y1 - y0) / g) + 1;
      const T = new Float32Array(nx * ny);
      let lo = 9;
      let hi = 0;
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const x = x0 + i * g;
          const y = y0 + j * g;
          const v =
            when(x, y) +
            TIME.edge *
              (0.07 * (noise2(x * 0.03, y * 0.036) - 0.5) +
                0.046 * (noise2(x * 0.085 + 9, y * 0.085) - 0.5) +
                0.017 * (noise2(x * 0.27, y * 0.27) - 0.5));
          T[j * nx + i] = v;
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
      }
      /* the old words, standing exactly where they stood */
      const d = document.createElement('div');
      d.className = 'old';
      d.setAttribute('aria-hidden', 'true');
      d.append(...o.cl.childNodes);
      Object.assign(d.style, {
        left: `${o.r.left}px`,
        top: `${o.r.top}px`,
        width: `${Math.ceil(o.r.width + 0.5)}px`,
        height: `${o.r.height}px`,
        font: o.css.font,
        letterSpacing: o.css.letterSpacing,
        textAlign: o.css.textAlign,
        textWrap: o.css.textWrap,
        color: o.css.color,
        lineHeight: o.css.lineHeight,
        paddingTop: o.css.paddingTop,
        paddingBottom: o.css.paddingBottom,
        paddingLeft: o.css.paddingLeft,
        paddingRight: o.css.paddingRight,
        background: o.css.bg,
        textDecoration: o.css.textDecoration,
        textUnderlineOffset: o.css.textUnderlineOffset,
        whiteSpace: o.r.height < parseFloat(o.css.lineHeight || 20) * 1.6 ? 'nowrap' : 'normal',
      });
      d.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
      site.append(d);
      /* where there is ink, so the glow keeps to the letters */
      const W = Math.ceil(x1 - x0);
      const H = Math.ceil(y1 - y0);
      const ink = document.createElement('canvas');
      const wk = document.createElement('canvas');
      ink.width = wk.width = W * D;
      ink.height = wk.height = H * D;
      const ic = ink.getContext('2d');
      const w = (e2, css, ic) => {
        ic.font = css.font;
        ic.textBaseline = 'alphabetic';
        ic.fillStyle = '#fff';
        try {
          ic.letterSpacing = css.letterSpacing === 'normal' ? '0px' : css.letterSpacing;
        } catch {
          /* older browsers */
        }
        const m = ic.measureText('Hg');
        const a = m.fontBoundingBoxAscent;
        const q2 = m.fontBoundingBoxDescent;
        const walker = document.createTreeWalker(e2, NodeFilter.SHOW_TEXT);
        const rg = document.createRange();
        let nd;
        while ((nd = walker.nextNode())) {
          const s = nd.data;
          let run = '';
          let rx = 0;
          let ry = null;
          const out = () => {
            if (run.trim()) ic.fillText(run, rx - x0, ry - y0 + a);
            run = '';
          };
          for (let i = 0; i < s.length; i++) {
            rg.setStart(nd, i);
            rg.setEnd(nd, i + 1);
            const c = rg.getClientRects()[0];
            if (!c) continue;
            const top = c.top + (c.height - a - q2) / 2;
            if (ry === null || Math.abs(top - ry) > 3) {
              out();
              rx = c.left;
              ry = top;
            }
            run += s[i];
          }
          out();
        }
      };
      const ink2 = document.createElement('canvas');
      ink2.width = W * D;
      ink2.height = H * D;
      ic.scale(D, D);
      w(d, o.css, ic);
      const i2 = ink2.getContext('2d');
      i2.scale(D, D);
      w(el, o.css, i2);
      const soft = document.createElement('canvas');
      soft.width = W * D;
      soft.height = H * D;
      const softContext = soft.getContext('2d');
      softContext.filter = `blur(${2.2 * D}px)`;
      softContext.drawImage(ink, 0, 0);
      softContext.drawImage(ink2, 0, 0);
      softContext.filter = 'none';
      softContext.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 2; k++) softContext.drawImage(soft, 0, 0);
      bl.push({
        el,
        d,
        x0,
        y0,
        nx,
        ny,
        g,
        T,
        lo,
        hi,
        W,
        H,
        ink,
        ink2,
        soft,
        wk,
        wc: wk.getContext('2d'),
        od: [o.r.left - x0, o.r.top - y0],
        nd: [r2.left - x0, r2.top - y0],
        done: false,
      });
    });
    movers.forEach(([e, r]) => {
      if (r.width) slide(e, r, e.getBoundingClientRect());
    });
    burnCanvas.width = view.width * D;
    burnCanvas.height = view.height * D;
    burnContext.setTransform(D, 0, 0, D, 0, 0);
    bl.forEach((k) => {
      k.el.style.clipPath = 'path("M0 0")';
    });
    burn = { t: -0.02, bl, D };
    effects.burning = true;
    const src = rail.t < 0.3 ? logoToScreen(92, 1) : [ember.x, ember.y];
    if (rail.t < 0.3 || ember.show > 0.3) {
      leap(
        () => src,
        () => O,
        0.06,
        null,
        { bow: 0.1, heat: 2.6, w: 1 },
      );
    }
    wake();
  };
}
