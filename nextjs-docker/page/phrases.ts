import { behind, howIn, nameIn, names, type Language } from '@/content/site';
import { $$, behindLine, howLine, site } from './dom';
import { effects } from './effects';
import { noHover, state } from './state';

/* The second sentence. Four phrases in it answer to a touch, and the names behind them are written out for whoever
   cannot see the stars: screen readers, the text version, reduced motion. */
export let phrases = $$('.ph', howLine);
const nameElements = () => Array.from(behindLine.children);

export function writePhrases(language: Language) {
  howLine.replaceChildren(
    ...howIn(language).map((part, i) => {
      if (!(i % 2)) return part;
      const phrase = document.createElement('span');
      phrase.className = 'ph lit';
      phrase.textContent = part;
      return phrase;
    }),
  );
  phrases = $$('.ph', howLine);
  nameElements().forEach((el, i) => (el.textContent = nameIn(language, names[i])));
  offerPhrases();
}

/* With a mouse or a keyboard each phrase is a control of its own. On a touch screen the sentence stays one plain
   sentence: a phrase is too low for a finger, so a tap anywhere on it goes to the nearest one. */
export function offerPhrases() {
  const each = !noHover.matches && site.clientWidth >= 560 && site.clientHeight >= 560;
  phrases.forEach((phrase, i) => {
    const attributes = {
      role: 'button',
      tabindex: '0',
      'aria-describedby': behind[i].map((name) => `n${names.indexOf(name)}`).join(' '),
    };
    for (const [name, value] of Object.entries(attributes)) {
      if (each) phrase.setAttribute(name, value);
      else phrase.removeAttribute(name);
    }
  });
}

export function touch(phrase: number) {
  if (phrase === state.touched) return;
  state.touched = phrase;
  nameElements().forEach((el, i) => {
    el.classList.toggle('hit', phrase >= 0 && behind[phrase].includes(names[i]));
  });
  effects.touch(phrase);
}

const phraseAt = (event: Event) => phrases.indexOf((event.target as Element).closest<HTMLElement>('.ph')!);

function nearestPhrase({ clientX: x, clientY: y }: MouseEvent) {
  const distances = phrases.map((phrase) => {
    const box = phrase.getBoundingClientRect();
    return Math.hypot(
      Math.max(box.left - x, 0, x - box.right),
      1.6 * Math.max(box.top - y, 0, y - box.bottom),
    );
  });
  return distances.indexOf(Math.min(...distances));
}

export function listenToPhrases() {
  offerPhrases();
  noHover.addEventListener('change', offerPhrases);
  howLine.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'touch') touch(phraseAt(event));
  });
  howLine.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'touch') touch(-1);
  });
  howLine.addEventListener('focusin', (event) => {
    if ((event.target as Element).matches(':focus-visible')) touch(phraseAt(event));
  });
  howLine.addEventListener('focusout', () => touch(-1));
  howLine.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
  });
  howLine.addEventListener('click', (event) => {
    if (state.pointer !== 'touch') return;
    const phrase = nearestPhrase(event);
    touch(phrase === state.touched ? -1 : phrase);
  });
  window.addEventListener(
    'pointerdown',
    (event) => {
      state.pointer = event.pointerType;
      const outside = !howLine.contains(event.target as Node);
      if (state.touched >= 0 && event.pointerType === 'touch' && outside) touch(-1);
    },
    true,
  );
}
