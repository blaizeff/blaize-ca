import title from '@/content/title.json';
import { arrival, type Stop } from './arrival';
import { $, site } from './dom';
import { effects } from './effects';
import { cueBox, heroBox, placeCue, placeHero } from './hero';
import { fitRows } from './message-box';
import { offerPhrases } from './phrases';
import { showPart } from './places';
import { keep } from './stash';
import { state } from './state';

/* While the scene is on its way the first screen stands still, asleep. Nothing on it has to be waited for: whatever is
   asked for in the meantime is done as soon as the scene is there. If that takes too long, the text version steps in. */

/** Where the visitor comes in, and whether the text version was chosen before. */
export const visitor = arrival();
export const waiting = {
  asked: 0 as Stop,
  tooLate: false,
  timer: undefined as ReturnType<typeof setTimeout> | undefined,
};

export const isWaiting = () => site.classList.contains('boot');

export function askFor(stop: Stop) {
  if (!isWaiting()) return;
  waiting.asked = stop;
  site.classList.toggle('soon', stop !== 0);
}

export const heroIn = (w: number, h: number) => heroBox(w, h, title.wide[state.language]);

export function placeWayOn(w: number, h: number, hero = heroIn(w, h)) {
  const cue = cueBox(w, h, hero, $('#role').getBoundingClientRect().bottom);
  placeCue(site.style, cue);
  return cue;
}

function placeFirstScreen() {
  if (!isWaiting()) return;
  const { clientWidth: w, clientHeight: h } = site;
  const hero = heroIn(w, h);
  placeHero(site.style, hero);
  placeWayOn(w, h, hero);
}

/** The text version, opened where the visitor was. */
export function showText() {
  site.classList.remove('boot', 'soon');
  if (waiting.asked) {
    showPart(waiting.asked);
    return;
  }
  showPart(visitor.at);
  /* and put there again once the font is in, which changes the height of the lines above */
  if (!visitor.at) return;
  document.fonts.ready.then(() => {
    if (!effects.on && performance.now() < 2500) showPart(visitor.at);
  });
}

export function listenWhileWaiting() {
  state.textByChoice = visitor.text;
  if (visitor.text) showText();
  placeFirstScreen();
  waiting.timer = setTimeout(
    () => {
      waiting.tooLate = true;
      showText();
    },
    Math.max(0, 7000 - performance.now()),
  );

  window.addEventListener('resize', () => {
    placeFirstScreen();
    offerPhrases();
    if (!effects.on) fitRows();
  });

  const passive = { passive: true };
  let touchStart: number | null = null;
  $('#start').addEventListener('click', () => askFor(2));
  window.addEventListener(
    'wheel',
    (event) => {
      if (event.deltaY > 4 && !event.ctrlKey) askFor(2);
    },
    passive,
  );
  window.addEventListener(
    'touchstart',
    (event) => {
      touchStart = event.touches.length === 1 ? event.touches[0].clientY : null;
    },
    passive,
  );
  window.addEventListener(
    'touchmove',
    (event) => {
      if (touchStart !== null && touchStart - event.touches[0].clientY > 24) askFor(2);
    },
    passive,
  );
  window.addEventListener('keydown', (event) => {
    const onward = /^(ArrowDown|PageDown| )$/.test(event.key);
    const modified = event.metaKey || event.ctrlKey || event.altKey || event.shiftKey;
    if (onward && !modified && !document.activeElement?.closest('a,button')) askFor(2);
  });

  const keepPlace = () => keep('place', { at: effects.where(), text: state.textByChoice });
  window.addEventListener('pagehide', keepPlace);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) keepPlace();
  });
}
