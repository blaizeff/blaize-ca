/* Every duration on the site, in seconds. Change them here and nowhere else: the style sheets read the same table,
   var(--t-hover) is TIME.hover. A flight that is given more time goes further, not slower: the stars always pass at
   the same calm pace. */
export const TIME = {
  /* ---------- Whatever answers a hand: 0.1 to 0.2 ---------- */
  /* a pointer or the keyboard comes to something, or leaves it */
  hover: 0.15,
  /* a pointer rests on an icon for this long before a tooltip names it */
  tip: 0.4,
  /* it gives under the finger */
  press: 0.1,
  /* fire spreads over a button that is next */
  light: 0.2,
  /* what has been lit goes back to its own colour */
  cool: 0.8,

  /* ---------- The start ---------- */
  /* the flame catches */
  kindle: 1.1,
  /* the line under the title fades, and takes as long to come back */
  breath: 2.2,

  /* ---------- The start to the middle page ---------- */
  /* from the push until the camera rests */
  flight: 2.6,
  /* the same, once it has been seen */
  later: 1.75,
  /* the words can be read */
  words: 2.15,
  /* and this is how long they take to appear */
  fade: 0.32,
  /* the ember sets out for the button, while the first line is being read, */
  run: 1.8,
  /* and is there: the button catches */
  reach: 0.48,
  /* this soon after landing the hand moves a page, but does not leave it yet: nobody skips one by
     swiping on. A key pressed now is kept until then. */
  rest: 0.6,
  /* a phrase is touched for this long before its first star lights */
  touch: 0.17,

  /* the stars that flew past settle behind the page: the bright ones stay, the others become dust */
  settle: 2.4,
  /* and stir again as one leaves */
  stir: 0.8,

  /* ---------- The middle page to the form ---------- */
  /* the light of the button gathers under the hand */
  gather: 0.1,
  /* the camera's way to the form */
  hand: 1.0,
  /* the ember's way to the message */
  drop: 0.78,
  /* the line under it takes fire */
  line: 0.22,

  /* ---------- The form to the start ---------- */
  /* on into space, and through the flame ahead, until the start page rests */
  beyond: 2.5,

  /* ---------- The other ways round ---------- */
  /* from the start straight to the form */
  toForm: 1.35,
  /* from the form home through the flame, by the logo */
  home: 1.7,

  /* ---------- Sending ---------- */
  /* the words run into the ember */
  pour: 0.72,
  /* what became of the message, at the soonest */
  answer: 0.74,
  /* the answer is there to be read: nothing else moves for this long */
  read: 1.8,
  /* then the ember rises off the line and waits ahead in the open sky, showing the way on */
  rise: 1.1,
  /* whoever writes again has it back at the line */
  back: 0.5,

  /* ---------- Copying the address ---------- */
  /* how long it says "Address copied" */
  done: 2.0,

  /* ---------- English and French ---------- */
  /* the burning edge crosses the window */
  edge: 0.34,
};

/* The ones that the style sheets use. */
const inStyles = ['hover', 'tip', 'press', 'light', 'cool', 'breath', 'fade'] as const;
export const timingStyles = `:root{${inStyles.map((name) => `--t-${name}:${TIME[name]}s`).join(';')}}`;
