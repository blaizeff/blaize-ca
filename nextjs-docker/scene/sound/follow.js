import { clamp } from '@/page/math';
import { atRest, rail } from '@/scene/journey/rail';
import { MOMENTS } from './moments';

/* What nobody calls: the camera passes a flame. It is heard when the camera gets there.
   Whoever changes the way of the camera in scene/journey checks these numbers.
     at     where on the way, in rail.t, the edge of the flame passes the eye
     from   not before here
   The sound begins earlier than that, by the `peak` of its moment, so that its weight falls on the passing however
   fast one goes. */
const GATES = [
  { moment: 'portal', at: 0.7, from: 0.1 },
  { moment: 'home', at: 3.72, from: 3.3 },
];

const camera = {
  t: 0,
  time: 0,
  /* Its speed and how fast it is gaining, measured here: a flight that leaves out a part does not tell its true one. */
  speed: 0,
  gain: 0,
};
/* the flame that is heard coming: { gate, stop, due } */
let coming = null;

function callOff(fade) {
  coming?.stop(fade);
  coming = null;
}

/** While there is no sound the camera is only watched. */
export const keepUp = () => {
  camera.t = rail.t;
};

function passGate(gate, before, now, { play, latency }) {
  const moment = MOMENTS[gate.moment];
  const { t, speed } = camera;
  const steady = (gate.at - t) / speed;
  /* it reaches the ear a little later than it is played */
  const peak = moment.peak + latency;
  /* seconds until it is passed */
  const left =
    speed > 0.05 ? (gate.at - t) / (speed + clamp(camera.gain * steady * 0.4, 0, speed * 0.35)) : Infinity;

  if (coming?.gate === gate) {
    const due = coming.due - now;
    if (t > gate.at) coming = null;
    /* slowed down or turned round before it: it dies away */
    else if (speed < 0 || (due > -0.05 && left - due > 0.2)) callOff(0.04);
  } else if (speed > 0.05 && t < gate.at && t > gate.from) {
    if (left > peak) return;
    const stop = play(gate.moment, [], { into: peak - left });
    if (stop) coming = { gate, stop, due: now + left };
  } else if (before < gate.at && t >= gate.at) {
    /* it came at once */
    play(gate.moment, [], { into: moment.peak - 0.08, gap: 0.5 });
  } else if (before > gate.at && t <= gate.at) {
    /* backward */
    play(gate.moment, [], { into: moment.peak - 0.08, gap: 0.5, level: -7 });
  }
}

/** Once a frame.
 *  @param play  (moment, given, { into, level, gap }) returns a way to end it, or null
 *  @param outputLatency  in seconds, where the browser knows it */
export function followCamera(play, outputLatency = 0) {
  const now = performance.now() / 1000;
  const dt = clamp(now - camera.time, 0.004, 0.1);
  const before = camera.t;
  const step = rail.t - before;
  const cut = Math.abs(step) > 0.5;
  const speedBefore = camera.speed;
  camera.t = rail.t;
  camera.time = now;
  camera.speed += ((cut ? 0 : step / dt) - camera.speed) * Math.min(1, dt / 0.03);
  camera.gain += ((camera.speed - speedBefore) / dt - camera.gain) * Math.min(1, dt / 0.12);

  if (cut) {
    coming = null;
    return;
  }
  if (rail.hand || atRest()) {
    /* the hand only leans: nothing is passed yet */
    callOff(0.12);
    return;
  }
  const latency = Math.min(0.25, outputLatency);
  for (const gate of GATES) passGate(gate, before, now, { play, latency });
}
