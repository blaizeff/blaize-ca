import { sections } from '@/page/dom';
import { effects } from '@/page/effects';
import { clamp, mix, smoothstep } from '@/page/math';
import { state } from '@/page/state';
import { TIME } from '@/page/timing';
import { between, now } from '@/scene/clock';
import { air } from '@/scene/drawing/air';
import { backdropUniforms, depthAt } from '@/scene/drawing/backdrop';
import { dustUniforms } from '@/scene/drawing/dust';
import { nightUniforms } from '@/scene/drawing/night';
import { flameUniforms } from '@/scene/drawing/flame';
import { gateUniforms, nearSkyUniforms } from '@/scene/drawing/gate';
import { lightUniforms } from '@/scene/drawing/name';
import { UNIT, flameOrigin } from '@/scene/drawing/outline';
import { camera, canvas } from '@/scene/drawing/stage';
import { flamePoint, gate, logoToScreen, parted, screenToLogo, sky, unitSize } from '@/scene/journey/camera';
import { rail } from '@/scene/journey/rail';
import { pointer } from '@/scene/pointer';
import { loop } from '@/scene/runtime';
import { sfx } from '@/scene/sound/sound';
import { spark } from './sparks';

/* The flame on the first screen. Come close slowly and it leans toward you. Move fast and it is
   blown. Hold, and it draws in while the letters fall dark; let go, and it flares: a front of light runs out
   through the word. */
const flameLean = { x: 0, y: 0, vx: 0, vy: 0 };
export const hold = { on: false, c: 0, t: 0, key: false };
const flare = { t: 9, a: 0 };
const squeeze = { y: 0, v: 0 };
const sway = (t) => Math.sin(t * 0.83) * 0.8 + Math.sin(t * 1.71 + 2) * 0.5;
/* how far it has caught, from 0 to 1, and whether it has been lit since the page was opened */
export const flame = { lit: 0, awake: false };
export const flareUp = (a) => {
  flare.t = 0;
  flare.a = a;
  squeeze.v += 12.5 * a;
  hold.c *= 0.25;
  const p = logoToScreen(92, 2);
  if (!state.reducedMotion) {
    const n = Math.round(5 + 9 * a);
    for (let i = 0; i < n; i++) {
      const an = -Math.PI / 2 + between(-0.75, 0.75);
      const v = between(90, 330) * a * clamp(unitSize / 4.6, 0.35, 2);
      spark(
        p[0] + between(-4, 4) * unitSize,
        p[1] + between(0, 9) * unitSize,
        Math.cos(an) * v,
        Math.sin(an) * v,
        between(0.5, 1.5),
        between(0.65, 1.1) * clamp(unitSize / 4, 0.45, 1.3),
        between(1.4, 2.8),
        { rise: 60 * clamp(unitSize / 4.6, 0.3, 1.4), drag: 1.3 },
      );
    }
  }
};
export const holdStart = (key) => {
  if (rail.t > 0.02 || hold.on) return;
  hold.on = true;
  hold.key = !!key;
  hold.t = now();
  sfx.draw(true);
};
export const holdEnd = () => {
  if (!hold.on) return 0;
  const ms = now() - hold.t;
  hold.on = false;
  sfx.draw(false);
  if (ms > 230) {
    flareUp(clamp(0.45 + ms / 1100, 0.5, 1.25));
    sfx.flare(clamp(0.4 + ms / 1400, 0.4, 1));
  }
  return ms;
};
export function stepFlame(dt) {
  const t = sky.at;
  const P = parted(t);
  const op = P.open;
  const lp = screenToLogo(pointer.x, pointer.y);
  const k = 1 / Math.max(unitSize, 0.2);
  if (flame.lit < 1 && effects.on) {
    const was = flame.lit;
    flame.lit = Math.min(1, flame.lit + (dt / TIME.kindle) * (rail.dest ? 3 : 1));
    if (was < 0.16 && flame.lit >= 0.16) {
      flare.t = 0;
      flare.a = 0.55;
      squeeze.v += 3.2;
      sfx.catch_(0.8);
    }
  }
  if (!flame.awake && flame.lit >= 0.16 && !loop.warming) {
    flame.awake = true;
    sections[0].classList.remove('asleep');
  }
  hold.c += ((hold.on ? 1 : 0) - hold.c) * (1 - Math.exp(-dt / (hold.on ? 0.3 : 0.07)));
  flare.t += dt;
  const fd = flare.a * Math.exp(-flare.t * 2.9);
  for (let n = Math.ceil(dt / 0.017), h = dt / n, i = 0; i < n; i++) {
    squeeze.v += (-210 * (squeeze.y + 0.36 * hold.c) - 11.5 * squeeze.v) * h;
    squeeze.y += squeeze.v * h;
  }
  if (state.reducedMotion) squeeze.y = squeeze.v = 0;
  /* attention: near and slow, it leans toward you */
  const near =
    sky.seen && pointer.in
      ? Math.exp(-Math.pow(Math.hypot(lp[0] - 92, lp[1] - 6) / 34, 2)) *
        (1 - smoothstep(20, 90, Math.hypot(pointer.vx, pointer.vy) * k)) *
        (1 - op)
      : 0;
  const dx = clamp((lp[0] - 92) / 22, -1, 1);
  const dy = clamp((lp[1] - 4) / 22, -1, 0.6);
  if (!state.reducedMotion) {
    air.step(dt, {
      on: pointer.in && sky.seen && t < 0.5 ? 1 : 0,
      x: lp[0],
      y: lp[1],
      vx: clamp(pointer.vx * k, -260, 260),
      vy: clamp(pointer.vy * k, -260, 260),
      pull: hold.c * (1 - op),
      burst: flare.t < 0.16 ? flare.a : 0,
      leanx: 0,
      leany: 0,
    });
  }
  {
    /* it turns to whoever comes close */ const gx = near * dx * 8.5 + sway(loop.clock) * 0.5;
    const gy = near * dy * 4.5;
    const w = 13;
    for (let n = Math.ceil(dt / 0.017), h = dt / n, i = 0; i < n && !state.reducedMotion; i++) {
      flameLean.vx += (w * w * (gx - flameLean.x) - 1.15 * w * flameLean.vx) * h;
      flameLean.vy += (w * w * (gy - flameLean.y) - 1.15 * w * flameLean.vy) * h;
      flameLean.x += flameLean.vx * h;
      flameLean.y += flameLean.vy * h;
    }
    flameUniforms.uLean.value.set(clamp(flameLean.x, -12, 12), clamp(flameLean.y, -8, 6));
  }
  const fk = state.reducedMotion
    ? 0.97
    : 0.94 +
      0.05 * Math.sin(loop.clock * 7.3) * Math.sin(loop.clock * 3.1 + 1.7) +
      0.03 * Math.sin(loop.clock * 12.7);
  const fades = (a, b) => 1 - smoothstep(a, b, t);
  flameUniforms.uIg.value = smoothstep(0.08, 0.62, flame.lit);
  flameUniforms.uShp.value.set(
    1 - (state.reducedMotion ? 0 : 0.3) * hold.c + 0.1 * Math.max(squeeze.y, 0),
    clamp(1 + squeeze.y, 0.4, 1.9),
  );
  flameUniforms.uHeat.value = (1 + 0.75 * hold.c + 0.6 * fd) * P.heat;
  flameUniforms.uOpen.value = op;
  flameUniforms.uBl.value = P.swell;
  flameUniforms.uA.value = P.a;
  /* its light: where the flame leans, the light goes too */
  lightUniforms.uL.value.set(
    flameOrigin.x + clamp(air.x * 1.5 + flameLean.x * 0.75, -12, 12) * UNIT * 1.6,
    flameOrigin.y - clamp(air.y, -7, 7) * UNIT * 0.8 + 0.1 * squeeze.y,
    0.34 + 0.14 * Math.max(0, squeeze.y),
  );
  lightUniforms.uFl.value = fk * (1 - 0.66 * hold.c + 1.15 * fd) * (1 - 0.84 * smoothstep(0.16, 0.58, t));
  lightUniforms.uTight.value = hold.c;
  lightUniforms.uIg.value = smoothstep(0.1, 1, flame.lit);
  lightUniforms.uRel.value = smoothstep(0.16, 0.8, flame.lit);
  lightUniforms.uAmb.value =
    (0.46 + 0.54 * smoothstep(0.14, 0.75, flame.lit)) * (1 - 0.5 * hold.c) * mix(0.84, 1, fades(0.06, 0.5));
  lightUniforms.uFrt.value.set(
    flare.t * 3.4,
    1.35 *
      flare.a *
      Math.exp(-flare.t * 0.85) *
      smoothstep(0, 0.06, flare.t) *
      (1 - smoothstep(0.9, 1.4, flare.t)),
  );
  lightUniforms.uFade.value = fades(0.7, 0.97);
  dustUniforms.uPull.value = hold.c;
  nightUniforms.uA.value = smoothstep(0.1, 0.8, flame.lit);
  dustUniforms.uA.value = fades(0.55, 0.95) * nightUniforms.uA.value;
  dustUniforms.uPx.value = canvas.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  if (sky.seen) {
    backdropUniforms.uFlm.value.set(
      flamePoint[0],
      flamePoint[1],
      Math.max(60, unitSize * 62),
      flameUniforms.uIg.value * (0.4 * fk * (1 - 0.6 * hold.c) + 0.55 * fd) * P.glow + P.rim,
    );
  } else backdropUniforms.uFlm.value.w = 0;
  /* the flame ahead, on the way home: the same numbers, for its own t */
  if (!gate) return;
  gateUniforms.uHeat.value = gate.heat;
  gateUniforms.uOpen.value = gate.open;
  gateUniforms.uBl.value = gate.swell;
  gateUniforms.uA.value = gate.a;
  nearSkyUniforms.uAt.value.set(gate.x, gate.y, gate.unit, 0);
  nearSkyUniforms.uDeep.value = depthAt(rail.t);
  (sky.seen ? nearSkyUniforms : backdropUniforms).uFlm.value.set(
    gate.x,
    gate.y,
    Math.max(60, gate.unit * 62),
    (0.4 * fk * gate.glow + gate.rim) * mix(0.3, 1, smoothstep(0, 0.4, gate.u - gate.u0)) * gate.on,
  );
}
