import type { Stop } from './arrival';
import { $, headings, messageField, sections, site, talkButton } from './dom';
import { effects } from './effects';
import { clamp } from './math';
import { state } from './state';
import { askFor, isWaiting } from './waiting';

/** Scrolls to a part of the text version. */
export function showPart(part: Stop, smooth = false) {
  const top = part ? sections[part].offsetTop - $('#pill').getBoundingClientRect().bottom - 22 : 0;
  site.scrollTo({ top, behavior: smooth && !state.reducedMotion ? 'smooth' : 'auto' });
}

/* By mouse you arrive ready to write. By keyboard you arrive at the heading, with the message one Tab away. By touch
   the line lights, and the keyboard stays down until you ask for it. */
function goToContact(event: MouseEvent) {
  event.preventDefault();
  if (isWaiting()) {
    askFor(3);
    return;
  }
  const el = event.currentTarget as HTMLElement;
  const by = event.detail === 0 ? 'key' : state.pointer === 'touch' ? 'touch' : 'mouse';
  if (effects.go(3, { el, by, x: event.clientX, y: event.clientY })) return;
  showPart(3, true);
  (by === 'mouse' ? messageField : headings[3]).focus({ preventScroll: true });
}

function goHome(event: Event) {
  event.preventDefault();
  if (isWaiting()) askFor(0);
  else if (!effects.go(0)) showPart(0, true);
}

/* The light on a button gathers where the pointer is. The place is kept as a share of the button: turned or resized,
   it is still on it. */
export function warmAt(el: HTMLElement, x: number, y: number) {
  const box = el.getBoundingClientRect();
  const share = (v: number, start: number, size: number) =>
    `${(100 * clamp((v - start) / (size || 1), 0, 1)).toFixed(1)}%`;
  el.style.setProperty('--px', share(x, box.left, box.width));
  el.style.setProperty('--py', share(y, box.top, box.height));
}

export function listenToPlaces() {
  const contact = $('#cta');
  contact.addEventListener('click', goToContact);
  contact.addEventListener('pointerenter', (event) => warmAt($('b', contact), event.clientX, event.clientY));
  talkButton.addEventListener('click', goToContact);
  $('#home').addEventListener('click', goHome);
  /* Pressed with a mouse or a finger, a small control leaves the focus and the caret where they are: whoever is
     writing goes on writing. */
  document.querySelectorAll('.lg,.tb').forEach((control) => {
    control.addEventListener('mousedown', (event) => event.preventDefault());
  });
}
