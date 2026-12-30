/* What the parts of the scene tell each other about its running. */

export const loop = {
  /** Seconds of the scene. It never jumps further than one frame. */
  clock: 0,
  /** The frame that has been asked for, or the timer that stands in for it. */
  request: 0,
  timer: 0,
  last: 0,
  lastFrame: 0,
  /** Until when frames go on where nothing moves by itself, and when they were last asked for. */
  liveUntil: 0,
  asked: 0,
  /** Slow motion, for the tests. */
  pace: 1,
  /** How fast the stars are passing. */
  speed: 0,
  /** The first pictures are being drawn, which no one sees. */
  warming: false,
  /** The graphics context is gone, for now. */
  lost: false,
  /** The parts of the page have to be placed anew. */
  dirty: true,
  stalls: 0,
  faults: 0,
};

/* How well the machine keeps up: see quality.js. */
export const quality = {
  /** Steps down from the best. */
  tier: 0,
  frames: 0,
  /** Milliseconds from frame to frame, evened out. */
  pace: 16,
  /** The display itself goes no faster than 30 frames a second. */
  capped: false,
  /** What was there before the last step down, until it is known whether that helped. */
  trial: null,
};

export const focus = {
  /** Where the focus was last, and whether a key brought it there. */
  lastIn: null,
  byKey: false,
  /** The stop whose heading takes the focus as soon as it is on the page. */
  landTo: null,
};
