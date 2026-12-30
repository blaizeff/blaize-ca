import { $, $$, addressText, copyButton } from '@/page/dom';
import { effects } from '@/page/effects';
import { state } from '@/page/state';
import { ember } from '@/scene/fire/ember';
import { scatter } from '@/scene/fire/sparks';
import { boxOf, fontSize } from '@/scene/journey/layout';
import { rail } from '@/scene/journey/rail';
import { sfx } from '@/scene/sound/sound';

/* Sparks where the address is copied and where GitHub or LinkedIn is pressed. Pointing at a link does what the style
   sheet says and nothing else, and no link is heard. */

/* one box around several things, and how large they are: 1 is a line of ordinary text */
const boxAround = (...parts) => {
  const boxes = parts.map((el) => boxOf(el));
  const all = (side, most) => most(...boxes.map((box) => box[side]));
  return [all(0, Math.min), all(1, Math.min), all(2, Math.max), all(3, Math.max)];
};
const sizeOf = (el) => fontSize(el) / 17.5;

export function listenToLinks() {
  effects.copied = () => {
    sfx.copy();
    if (state.reducedMotion || rail.t < 2.9) return;
    ember.pulse = Math.max(ember.pulse, 0.6);
    /* the button shows its check mark by now, and the other icon has no place */
    const icon = $('.b', copyButton);
    const own = boxAround($('#addr .ic'), addressText, icon);
    scatter(boxOf(icon), 0, 20, sizeOf(addressText), { along: boxOf(addressText), own });
  };
  for (const link of $$('#links a')) {
    const press = () => {
      if (effects.on && rail.t > 2.9) scatter(boxOf($('.ic', link)), -1, 18, sizeOf(link), { glow: 1.25 });
    };
    link.addEventListener('pointerdown', (e) => {
      if (e.button === 0) press();
    });
    /* from the keyboard a click comes alone */
    link.addEventListener('click', (e) => {
      if (e.detail === 0) press();
    });
  }
}
