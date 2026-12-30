/* How scrolling answers the hand. At a stop the hand moves the scene itself: so many pixels, so far along the way
   (t, see rail.js).
     x = pixels so far / need            0 at the stop, 1 at the threshold
     how far = reach * x * (ease + (1 - ease) * x)
   Every gesture does something one can see, always, and two ordinary ones always get somewhere: see feed() in
   gestures.js. So the first pixel already moves it, and at the threshold it is under way: the camera goes on from
   there at the speed the hand gave it. A spring stands between the hand and the scene, so that the click of a wheel
   is a short glide and not a jump. Below the threshold the scene waits a moment for more, then springs back: see
   swing.js. */
export const HAND = {
  /* pixels of scrolling to the threshold: three notches of a wheel (100 to 120 each), or one ordinary
     flick on a trackpad */
  need: 260,
  /* for a finger the way to the threshold is this share of the window's height: an ordinary swipe is
     about a fifth */
  finger: 0.155,
  /* and never less or more than so many pixels */
  least: 60,
  most: 150,
  /* a flick: let go faster than this, in pixels a second, it goes on even from below the threshold */
  quick: 420,
  /* the pace at the first pixel, compared with an even one. 1: a straight line. Above 1 it pulls like
     rubber, a little heavier with every pixel. A finger goes a short way, and what it does must show at
     once; first: a finger on the start page, where the large word shows it anyway. */
  ease: { touch: 1.65, first: 1.4, pad: 1.35, wheel: 1.2 },
  /* how far the scene has come at the threshold, onward and back, at the start, the middle page and the
     form */
  reach: { 0: [0.27, 0.08], 2: [0.2, 0.18], 3: [0.17, 0.18] },
  /* how much the words of the middle page and the form grow toward one, and draw away, for so much of t;
     nothing of that is left when a page is arrived at */
  near: 2.4,
  off: 1.7,
  /* a finger that has moved less than this has only touched. What it has moved until then counts. */
  slop: 6,
  /* how closely the scene follows, as the pace of the spring: a finger is held on to, a wheel is
     smoothed */
  touch: 61,
  pad: 34,
  wheel: 17,
  /* no flick throws the scene faster than this, in t a second: a little more than the flight itself
     goes. Only a finger may. */
  top: 1.15,
  /* seconds without a movement before it settles back. A wheel says nothing between two notches, so it
     gets longest. */
  wait: { touch: 0, pad: 0.45, wheel: 1.0 },
  /* the scene settles back, but how far the hand has come is remembered for so many seconds: the next
     gesture goes on from there */
  keep: 1.5,
  /* one click of a wheel is worth at least so many pixels, however small a step the mouse reports: three
     are the threshold */
  click: 88,
  /* an event that stands alone and is at least this large is such a click. A trackpad's stand in a row. */
  tick: 3.9,
  /* how much of the way to the threshold the hand can go in the first moment after landing, see
     TIME.rest: the words stay readable */
  early: { touch: 0.42, pad: 0.3, wheel: 0.3 },
  /* whoever goes on scrolling in the flight makes it faster by up to this share, */
  hurry: 0.9,
  /* a wheel's click by this much, */
  each: 0.32,
  /* and it wears off in about so many seconds */
  lasts: 1.4,
  /* with a half-written message in the form the threshold is this far away, */
  draft: 390,
  /* and one gesture gets no further than this share of it: a stray one never leaves, a second one does */
  share: 0.56,
  /* in a narrow window the words of a page go with the finger, up and down, this many pixels at most,
     and `soon` is how far along the way (t) most of that is done. They hardly grow there: the margins
     are small. */
  along: 110,
  soon: 0.13,
  swell: 0.5,
};
