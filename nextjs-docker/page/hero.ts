/* Where the name, the job title and the way on stand on the first screen. The scene draws over exactly the same places,
   so nothing jumps when it takes over.

   Each function here stands on its own and uses nothing from outside: the server also writes them into the page as text
   (see components/FirstFrame.tsx), so that the first picture is right before any file of JavaScript has arrived. */

export interface HeroBox {
  /** Height of the scene's window onto the name, in its own units, halved. */
  need: number;
  /** Width of the name, size of the title, top of the name and of the title, in pixels. */
  width: number;
  size: number;
  top: number;
  titleTop: number;
  /** A phone on its side. */
  low: boolean;
}

/* The title is as wide as the name, less a little, in either language, so that the two read as one piece. On a phone
   held upright it takes two lines, and the first is that wide. `widths`: of the title's first line and of the whole. */
export function heroBox(w: number, h: number, widths: number[]): HeroBox {
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  const aspect = w / h;
  const k = clamp((aspect - 0.7) / 0.8, 0, 1);
  const need = Math.max(2.5, (2.95 + 0.85 * k * k * (3 - 2 * k)) / aspect);
  const width = (4.4 / (2 * need)) * h;
  const low = w >= 560 && h < 560;
  const size =
    w < 700
      ? clamp((width * 0.955) / widths[0], 18, 46)
      : clamp((width * 0.965) / widths[1], low ? 16 : 21, 64);
  const gap = low ? 13 : Math.max(18, width * 0.043);
  return {
    need,
    width,
    size,
    low,
    top: h / 2 - ((0.34 / need) * h) / 2 - (27.67 * width) / 159.42,
    titleTop: h / 2 + ((0.396 / need) * h) / 2 + gap - 0.25 * size,
  };
}

export interface CueBox {
  /** Where the line begins, and the size of its letters. */
  y: number;
  size: number;
}

/* The way on, said in a line under the title. `titleEnd`: where the last line of the title ends. */
export function cueBox(w: number, h: number, hero: HeroBox, titleEnd: number): CueBox {
  const size = Math.min(26, Math.max(16, hero.size * 0.58));
  const y = titleEnd + (hero.low ? 14 : Math.max(40, hero.size * 1.9));
  return { y: Math.min(y, h - 1.5 * size - (hero.low ? 10 : 40)), size };
}

export function placeHero(style: CSSStyleDeclaration, hero: HeroBox) {
  style.setProperty('--mw', `${hero.width.toFixed(1)}px`);
  style.setProperty('--mt', `${hero.top.toFixed(1)}px`);
  style.setProperty('--hy', `${hero.titleTop.toFixed(1)}px`);
  style.setProperty('--ts', `${hero.size.toFixed(2)}px`);
}

export function placeCue(style: CSSStyleDeclaration, cue: CueBox) {
  style.setProperty('--fy', `${cue.y.toFixed(1)}px`);
  style.setProperty('--fc', `${cue.size.toFixed(1)}px`);
}
