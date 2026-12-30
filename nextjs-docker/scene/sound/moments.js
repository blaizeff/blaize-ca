/* What is played when. This is the place to tune it.

   Every sound is a recording, whole and nearly always at its own speed: fire, air, thunder and a drum. They lie one
   after the other in the files that sound/free or SOUND_SOURCE lead to. Who made them: licenses/sounds.md.

     gap     at least this many seconds from one time to the next
     peak    how long after its start the moment has its weight. Only for those that are timed to the camera.
     layers  the recordings: name, level in dB, seconds after the start, and if needed
               speed   below 1: lower and longer
               side    -1 is left, 1 is right. For those with one channel.
               loose   how much speed and level change from one time to the next, 0.4 if not given
               swell   seconds in which it comes up, and goes down before its end
             What the function is given comes from the page: how strongly, how long. */

export const MOMENTS = {
  /* ---------- the two flames one flies through ---------- */
  portal: {
    gap: 0.3,
    peak: 0.56,
    layers: () => [
      ['passing', -10, 0, { speed: 1.6 }],
      ['cardboard', -2, 0.28, { side: -0.3 }],
      ['thunder', -1, 0.53],
    ],
  },
  home: {
    gap: 0.3,
    peak: 0.56,
    layers: () => [
      ['passing', -10, 0, { speed: 1.6 }],
      ['cardboard', -4, 0.28, { speed: 1.1 }],
      ['march', -4, 0.54],
    ],
  },

  /* ---------- the others ---------- */
  /* the flame is let go. Held longer, it is larger: louder and a little lower. */
  flare: {
    gap: 0.2,
    layers: (strength) => [['flare', 2 + 7 * (strength - 1), 0, { speed: 1.12 - 0.12 * strength }]],
  },
  /* the words are poured into the ember, for so many seconds: then it is fullest. It does not say yet whether the
     message has gone, it only runs out. */
  gather: {
    gap: 0.5,
    layers: (seconds) => [['sweep', -5.5, seconds - 0.724]],
  },
  /* the flame is held */
  draw: {
    gap: 0.2,
    layers: () => [['stove', -19.5, 0, { swell: 1.2 }]],
  },
  /* The main button and the flame itself catch fire. This and what follows is played as it was recorded, one take after
     another, and may burn on when the picture is still already. */
  catch: {
    gap: 0.3,
    layers: (strength) => [['light', -4.8 + 12 * (strength - 0.9), 0, { loose: 0 }]],
  },
  /* a phrase is touched: smaller, and once for all its words */
  lit: {
    gap: 0.9,
    layers: () => [['lick', -10.2, 0, { loose: 0 }]],
  },
  /* the ember comes off the flame */
  snap: {
    gap: 0.3,
    layers: () => [['lick', -13.7, 0, { loose: 0 }]],
  },
  /* something is missing in the form */
  sputter: {
    gap: 0.3,
    layers: () => [['miss', -21.5, 0, { loose: 0 }]],
  },
  /* the address is copied: one tick, then only air, fullest while the sparks fly */
  copy: {
    gap: 0.1,
    layers: () => [
      ['nail', -12.5, 0],
      ['lift', -26, 0.01, { loose: 0 }],
    ],
  },
};

/* A press can be the first of a visit, and what it sets off is not there yet. It may be so many seconds late. */
export const PATIENCE = 0.7;

/* The rush that goes with the camera, the draught of a stove behind its closed door: silent at rest, and whoever goes
   faster hears hardly more of it.
     level        how loud at most
     low, high    how bright, in Hz, at rest and at full speed
     half         the speed at which it has half of both */
export const RUSH = { name: 'stove', level: 0.16, low: 210, high: 400, half: 0.22 };
