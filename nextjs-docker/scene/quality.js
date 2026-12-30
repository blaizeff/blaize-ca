import { canvas, renderer, shared } from '@/scene/drawing/stage';
import { fitNight } from '@/scene/drawing/sky';
import { crowd } from '@/scene/drawing/stars';
import { ember } from '@/scene/fire/ember';
import { atRest } from '@/scene/journey/rail';
import { view } from '@/scene/journey/view';
import { draw } from './loop';
import { quality } from './runtime';

/* How sharp the picture is. A machine that falls behind gets fewer pixels, first of all; as soon as it has
   kept up for a while at a stop it gets them back, one step at a time. If it falls behind again soon after
   that, it is given longer the next time. Where the window is wide the first step is a small one, and further
   down it only goes when the frames stay very slow. */
export const sharpness = { steps: [], calm: 0, need: 4, up: -1e9 };
const applyPixels = () => {
  renderer.setPixelRatio(view.pixelRatio);
  renderer.setSize(view.width, view.height, false);
  shared.uRes.value.set(canvas.width, canvas.height);
  shared.uDpr.value = canvas.width / view.width;
};
export const restartCount = () => {
  quality.pace = 16;
  quality.frames = 45;
  applyPixels();
  draw(0);
};
export function sharpen(dt) {
  if (!sharpness.steps.length || !atRest() || ember.script || quality.pace > (quality.capped ? 36 : 19)) {
    sharpness.calm = 0;
    return;
  }
  sharpness.calm += dt;
  if (sharpness.calm < sharpness.need) return;
  const s = sharpness.steps.pop();
  sharpness.calm = 0;
  sharpness.up = performance.now();
  quality.trial = null;
  quality.tier--;
  view.pixelRatio = s.dpr;
  crowd.want = s.n;
  fitNight();
  restartCount();
}
