import type { Stop } from './arrival';
import { sections, site } from './dom';

export interface GoOptions {
  el?: Element;
  by?: 'mouse' | 'touch' | 'key';
  x?: number;
  y?: number;
}

/* The border between the page and the scene. The page works without a scene: at each of these moments it calls what is
   here, and until the scene puts something in its place that is nothing, or the plain version. */
export const effects = {
  /** The scene is there and in charge. */
  on: false,
  /** The words are on their way from one language to the other. */
  burning: false,

  /** The language changes: `apply` puts in the new words. */
  burn(_from: Element, apply: () => void) {
    site.classList.add('swap');
    setTimeout(() => {
      apply();
      site.classList.remove('swap');
    }, 120);
  },
  /** Something was written in the message, or taken out. */
  feed(_event?: InputEvent) {},
  /** A field has the focus, or none. */
  writeFocus(_field: HTMLElement | null) {},
  /** Send was pressed too early. */
  sputter() {},
  /** Another thing is the next one to do. */
  next() {},
  /** The message box has another height. */
  grew() {},
  /** A phrase is touched, or none (-1). */
  touch(_phrase: number) {},
  /** A message is on its way. Done when the words have gone, or, if it could not be sent, are back. */
  async send(_answer: Promise<boolean>) {},
  /** The answer is on the page. */
  said() {},
  /** The address was copied. */
  copied() {},
  /** Go to a part of the page. False: nothing here does that. */
  go(_to: Stop, _options?: GoOptions): boolean {
    return false;
  },
  /** The words are other ones now, so everything stands somewhere else. */
  relayout() {},
  /** The part of the page that is being read. */
  where(): Stop {
    const y = site.clientHeight * 0.45;
    const end = site.scrollTop > 0 && site.scrollTop + site.clientHeight > site.scrollHeight - 4;
    if (end || sections[3].getBoundingClientRect().top < y) return 3;
    return sections[2].getBoundingClientRect().top < y ? 2 : 0;
  },
};
