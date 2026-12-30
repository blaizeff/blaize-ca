import { site } from '@/page/dom';
import { effects } from '@/page/effects';
import { clamp, mix, smoothstep } from '@/page/math';
import { state } from '@/page/state';
import { backdropUniforms, depthAt } from '@/scene/drawing/backdrop';
import { nearSky } from '@/scene/drawing/gate';
import { lights } from '@/scene/drawing/lights';
import { fitNight, placeStars, showSky } from '@/scene/drawing/sky';
import { FRONT, camera, renderer, scene, shared } from '@/scene/drawing/stage';
import { crowd } from '@/scene/drawing/stars';
import { title } from '@/scene/drawing/title';
import { stepBurn } from '@/scene/fire/burn';
import { ember, stepEmber } from '@/scene/fire/ember';
import { flame, stepFlame } from '@/scene/fire/flame-life';
import { stepLeaps, stepSmoke, stepSparks } from '@/scene/fire/sparks';
import { gate, parallax, placeCamera, sky } from '@/scene/journey/camera';
import { payDebts } from '@/scene/journey/gestures';
import { stepGlide } from '@/scene/journey/input';
import { vanishingPoint } from '@/scene/journey/layout';
import { syncPage } from '@/scene/journey/page-sync';
import { jumpTimer, rail, stepRail } from '@/scene/journey/rail';
import { travelled } from '@/scene/journey/speed';
import { stepSwing } from '@/scene/journey/swing';
import { view } from '@/scene/journey/view';
import { audioTick } from '@/scene/sound/sound';
import { stepContact } from '@/scene/stops/contact';
import { stepMiddle } from '@/scene/stops/middle';
import { stepNames } from '@/scene/stops/names';
import { stepSend } from '@/scene/stops/send';
import { runJobs } from './clock';
import { fallBack } from './mode';
import { pointer, sinceMove } from './pointer';
import { restartCount, sharpen, sharpness } from './quality';
import { loop, quality } from './runtime';

export const requestFrame = () => {
  if (!loop.request && !loop.timer && effects.on && !loop.lost) loop.request = requestAnimationFrame(frame);
};
export const wake = () => {
  loop.asked = performance.now();
  loop.liveUntil = loop.asked + 1500;
  requestFrame();
};
function frame(now) {
  loop.request = 0;
  loop.lastFrame = performance.now();
  const dt = loop.last ? (Math.min(130, Math.max(0, now - loop.last)) / 1000) * loop.pace : 0.016;
  loop.last = now;
  try {
    draw(dt);
    loop.faults = 0;
  } catch (e) {
    if (loop.faults++ === 0) console.error(e);
    if (loop.faults > 20) {
      fallBack();
      return;
    }
  }
  if (!state.reducedMotion && !loop.warming && ++quality.frames > 45) {
    quality.pace = quality.pace * 0.95 + dt * 50;
    /* Low Power Mode and some displays cap every page at 30 frames a second. That is not weakness: if one
       step down leaves the pace at a steady 30, the quality goes back up and stays there. */
    if (quality.frames > 90 && quality.trial && quality.pace <= 27) quality.trial = null;
    if (
      quality.frames > 90 &&
      quality.trial &&
      quality.pace < 36 &&
      quality.pace > quality.trial.pace * 0.92
    ) {
      quality.tier = quality.trial.tier;
      view.pixelRatio = quality.trial.dpr;
      crowd.want = quality.trial.n;
      fitNight();
      quality.trial = null;
      sharpness.steps.pop();
      quality.capped = true;
      const w = quality.pace;
      restartCount();
      quality.pace = w;
    } else if (
      quality.frames > 90 &&
      quality.pace >
        (view.wide && view.pixelRatio <= view.fullPixelRatio * 0.851 ? 45 : quality.capped ? 38 : 27) &&
      quality.tier < 7
    ) {
      /* a weaker machine: fewer pixels first, then fewer stars. The words stay sharp, they are not on the
         canvas. */
      quality.trial = quality.capped
        ? null
        : { pace: quality.pace, tier: quality.tier, dpr: view.pixelRatio, n: crowd.want };
      if (performance.now() - sharpness.up < 12000) sharpness.need = Math.min(60, sharpness.need * 2);
      sharpness.steps.push({ dpr: view.pixelRatio, n: crowd.want });
      sharpness.calm = 0;
      quality.tier++;
      view.pixelRatio =
        view.wide && view.pixelRatio > view.fullPixelRatio * 0.851
          ? view.fullPixelRatio * 0.85
          : view.pixelRatio > 1
            ? Math.max(1, view.pixelRatio - 0.3)
            : Math.max(0.55, view.pixelRatio - 0.15);
      if (view.pixelRatio < 1) {
        crowd.want = Math.max(500, Math.round(crowd.want * 0.7));
        fitNight();
      }
      restartCount();
    } else sharpen(dt);
  }
  if (!state.reducedMotion || performance.now() < loop.liveUntil) requestFrame();
  else loop.last = 0;
}
export function draw(dt) {
  loop.clock += dt;
  if (!state.reducedMotion) shared.uTime.value = loop.clock;
  else {
    shared.uTime.value = 4.2;
    flame.lit = 1;
  }
  if (pointer.t) {
    const k = dt > 0 ? 1 / Math.max(dt, 0.008) : 0;
    const f = 1 - Math.exp(-dt / 0.05);
    pointer.vx += ((pointer.x - pointer.ox) * k - pointer.vx) * f;
    pointer.vy += ((pointer.y - pointer.oy) * k - pointer.vy) * f;
    pointer.ox = pointer.x;
    pointer.oy = pointer.y;
  }
  {
    const idle = smoothstep(2.5, 6, sinceMove());
    const gx = Math.sin(loop.clock * 0.19) * 0.35 * rail.live;
    const gy = Math.cos(loop.clock * 0.26) * 0.3 * rail.live;
    const tx = state.reducedMotion
      ? 0
      : mix(clamp((pointer.x / view.width) * 2 - 1, -1, 1), gx, pointer.in ? idle : 1);
    const ty = state.reducedMotion
      ? 0
      : mix(clamp((pointer.y / view.height) * 2 - 1, -1, 1), gy, pointer.in ? idle : 1);
    const f = 1 - Math.exp(-dt / 0.55);
    parallax[0] += (tx - parallax[0]) * f;
    parallax[1] += (ty - parallax[1]) * f;
  }
  runJobs();
  payDebts();
  stepGlide(dt);
  stepSwing(dt);
  if (state.reducedMotion) {
    if (rail.dest !== rail.t && !jumpTimer) rail.t = rail.dest;
  } else {
    for (let n = Math.ceil(dt / 0.034), i = 0; i < n; i++) {
      stepRail(dt / n);
      if (rail.dest === rail.t) break;
    }
  }
  const t = rail.t;
  const F = vanishingPoint(t);
  /* the stars swing as fast as they went by */
  const sNow = travelled(t) + rail.off + rail.over * 100 * (travelled(t + 0.01) - travelled(t));
  placeCamera();
  lights.reset();
  const sv = dt > 0 ? Math.max(0, Math.min(90, Math.abs(sNow - (draw.s || sNow)) / dt)) : 0;
  draw.s = sNow;
  loop.speed += (sv - loop.speed) * (1 - Math.exp(-dt / 0.12));
  if (state.reducedMotion) loop.speed = 0;
  backdropUniforms.uDeep.value = depthAt(sky.seen ? sky.at : t);
  stepFlame(dt);
  title.light();
  showSky(t, dt);
  stepMiddle(dt);
  stepNames(dt);
  stepContact(dt);
  stepEmber(dt);
  stepSend(dt);
  stepLeaps(dt);
  stepSmoke(dt);
  stepSparks(dt, F, t > 1 ? loop.speed : 0);
  stepBurn(dt);
  ember.heat += ((ember.script ? ember.heat : 1) - ember.heat) * (1 - Math.exp(-dt / 0.3));
  syncPage(dt);
  lights.flush();
  audioTick();
  /* on the way home there are two skies: the start page through the opening, drawn as it is at rest, and
     round it the one we are still in */
  const two = gate && sky.seen;
  const all = camera.layers.mask;
  const offset = rail.off + travelled(4) - travelled(0);
  nearSky.visible = false;
  renderer.clear(true, true, false);
  if (two) {
    camera.layers.set(0);
    placeStars(sky.at, travelled(sky.at) + offset);
    renderer.render(scene, camera);
    camera.layers.set(FRONT);
    nearSky.visible = true;
    renderer.clear(false, true, false);
  }
  placeStars(t, sNow, gate);
  renderer.render(scene, camera);
  camera.layers.mask = all;
}

export function listenToLoop() {
  /* for the checks: slow motion */
  site.addEventListener('em-pace', (e) => {
    loop.pace = +e.detail || 1;
  });
  /* Frames can stop for reasons that raise no error: a browser may drop a queued frame, or call the page
     hidden while someone is still using it (headless Chrome on a Mac does that on Escape). So a cheap check:
     if no frame has come for a while and the page is visible, ask again; if the visitor is clearly there and
     frames still do not come, run on a timer until they do. */
  setInterval(() => {
    if (!effects.on || loop.lost || (state.reducedMotion && performance.now() > loop.liveUntil)) return;
    const now = performance.now();
    const gone = now - loop.lastFrame;
    const here = now - loop.asked < 2500;
    if (document.hidden && !here) return;
    if (gone > (here ? 260 : 1200)) {
      loop.stalls++;
      cancelAnimationFrame(loop.request);
      loop.request = 0;
      clearTimeout(loop.timer);
      loop.timer = 0;
      loop.last = 0;
      if (here || loop.stalls % 3 === 0) {
        const beat = () => {
          loop.timer = setTimeout(() => {
            loop.timer = 0;
            frame(performance.now());
            if (loop.request && performance.now() - loop.asked < 2500 && document.hidden) {
              cancelAnimationFrame(loop.request);
              loop.request = 0;
              beat();
            }
          }, 16);
        };
        beat();
      } else requestFrame();
    }
  }, 240);
}
