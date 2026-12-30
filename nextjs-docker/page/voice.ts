import { $ } from './dom';

const live = $('#live');

let next: ReturnType<typeof setTimeout>;

/** Said by a screen reader, not shown. It replaces whatever was still waiting to be said. */
export function say(text: string) {
  live.textContent = '';
  clearTimeout(next);
  next = setTimeout(() => {
    live.textContent = text;
  }, 60);
}

/** Said in a moment, unless something else is said first. Nothing is said if there is no text by then. */
export function sayLater(text: () => string | null, milliseconds: number) {
  clearTimeout(next);
  next = setTimeout(() => {
    const now = text();
    if (now) say(now);
  }, milliseconds);
}

/** Something has just changed: it glows, and cools. */
export function reheat(el: Element) {
  el.classList.remove('cool');
  el.getBoundingClientRect(); /* so that the animation starts over */
  el.classList.add('cool');
}
