import marble from '@/scene/drawing/marble/marble.json';

/* The stone of the name and the job title as the page draws them before there is a scene: one even tone, a little
   darker than the marble is on average. The scene begins with the same tone (see scene/drawing/stone.js), so nothing
   changes when it takes over. */
type Colour = number[];

const darker = (colour: Colour, by: number) => colour.map((part) => part * by);
export const plainStone = {
  name: darker(marble.mean, marble.asleep),
  title: darker(marble.title, 0.88),
};
/** where one works, next to what one does, is a little fainter */
export const FAINTER = 0.97;

const css = (colour: Colour) => `rgb(${colour.map((part) => Math.round(part * 255)).join(' ')})`;
/* The weight is that of the letters, which scripts/draw-title.py draws. */
export const stoneStyles = `:root{${[
  `--plain-name:${css(plainStone.name)}`,
  `--plain-role:${css(plainStone.title)}`,
  `--plain-at:${css(darker(plainStone.title, FAINTER))}`,
  `--role-weight:${marble.weight}`,
].join(';')}}`;
