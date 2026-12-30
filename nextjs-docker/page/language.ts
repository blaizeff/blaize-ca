import { descriptionIn, pathOf, siteUrl, textIn, type CopyKey, type Language } from '@/content/site';
import { showCopyState } from './copy-address';
import { $, $$, form } from './dom';
import { effects } from './effects';
import { showErrors, showNote } from './form';
import { touch, writePhrases } from './phrases';
import { state } from './state';

export const text = (key: CopyKey) => textIn(state.language, key);

/** The name of a button that has no words on it. */
export function nameTool(button: HTMLElement, label: CopyKey) {
  button.dataset.label = label;
  button.setAttribute('aria-label', text(label));
  if (button.dataset.tip) button.dataset.tip = text(label);
}

const languageLinks = $$<HTMLAnchorElement>('.lg');
const languageAt = (path: string): Language => (path.replace(/\/$/, '') === pathOf.fr ? 'fr' : 'en');

/* All the words on the page, and what the browser and search engines are told about it. */
function writeWords(language: Language) {
  state.language = language;
  document.documentElement.lang = language;
  document.title = text('title');
  $<HTMLMetaElement>('meta[name=description]').content = descriptionIn(language);
  $<HTMLLinkElement>('link[rel=canonical]').href = new URL(pathOf[language], siteUrl).href;
  $$('[data-text]').forEach((el) => (el.textContent = text(el.dataset.text as CopyKey)));
  $$<HTMLInputElement>('[data-example]').forEach(
    (el) => (el.placeholder = text(el.dataset.example as CopyKey)),
  );
  $$('[data-label]').forEach((el) => nameTool(el, el.dataset.label as CopyKey));
  $('#home').setAttribute('aria-label', text('home'));
  $('#nav').setAttribute('aria-label', text('site'));
  $('#lang').setAttribute('aria-label', text('language'));
  $<HTMLInputElement>('[name=language]', form).value = language;
  writePhrases(language);
  showCopyState();
  showNote();
  showErrors();
}

function showWanted() {
  languageLinks.forEach((link) => {
    if (link.dataset.lg === state.wanted) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
}

/* The last press wins. One that comes while the words are still burning waits for them, and hurries them on. */
export function speak() {
  if (state.wanted === state.language || effects.burning) return;
  /* a narrow window only shows the other language, which has just changed places with this one */
  const pressed = languageLinks.find((link) => link.dataset.lg === state.wanted && link.offsetWidth);
  effects.burn(pressed ?? $('#lang'), () => {
    writeWords(state.wanted);
    effects.relayout();
  });
}

function want(language: Language) {
  const pressed = document.activeElement;
  state.wanted = language;
  showWanted();
  /* the link that was pressed may be gone now */
  if (languageLinks.includes(pressed as HTMLAnchorElement) && !(pressed as HTMLElement).offsetWidth) {
    languageLinks.find((link) => link.offsetWidth)?.focus({ preventScroll: true });
  }
  touch(-1);
  speak();
}

/* Each language has an address of its own. Here it changes with the words, and no page is loaded for it. */
export function listenToLanguage() {
  languageLinks.forEach((link) =>
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const language = link.dataset.lg as Language;
      if (language === state.wanted) return;
      history.pushState(null, '', pathOf[language]);
      want(language);
    }),
  );
  window.addEventListener('popstate', () => {
    const language = languageAt(location.pathname);
    if (language !== state.wanted) want(language);
  });
}
