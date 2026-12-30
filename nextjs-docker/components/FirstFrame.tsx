import title from '@/content/title.json';
import type { Language } from '@/content/site';
import { arrival } from '@/page/arrival';
import { cueBox, heroBox, placeCue, placeHero } from '@/page/hero';

/* The first screen before there is any fire: the same word in the same place, asleep. Where it stands depends on the
   window, so this runs before the first picture. `boot` is the state in which the page waits for its scene. */
function firstFrame(
  widths: number[],
  visitor: typeof arrival,
  hero: typeof heroBox,
  cue: typeof cueBox,
  place: typeof placeHero,
  placeWay: typeof placeCue,
) {
  const site = document.getElementById('site')!;
  const { at, text } = visitor();
  if (text) {
    site.classList.remove('boot');
    return;
  }
  if (at) site.classList.add('reloaded');
  const w = site.clientWidth;
  const h = site.clientHeight;
  const box = hero(w, h, widths);
  place(site.style, box);
  placeWay(site.style, cue(w, h, box, document.getElementById('role')!.getBoundingClientRect().bottom));
  /* If the script of the page never comes, the text version steps in. */
  setTimeout(() => {
    if (!site.dataset.awake) site.classList.remove('boot');
  }, 8000);
}

export function FirstFrame({ language }: { language: Language }) {
  const parts = [arrival, heroBox, cueBox, placeHero, placeCue].join(',');
  const script = `(${firstFrame})(${JSON.stringify(title.wide[language])},${parts})`;
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
