import { $ } from '@/page/dom';
import { effects } from '@/page/effects';
import { nameTool } from '@/page/language';
import { rememberSound, soundWanted } from '@/page/stash';
import { visitor } from '@/page/waiting';
import { rail } from '@/scene/journey/rail';
import { followCamera, keepUp } from './follow';
import { MOMENTS, PATIENCE, RUSH } from './moments';
import { createMixer, createPlayer } from './player';
import { mayPlay } from './permission';

/* Sound, as far as the page is concerned. It is on unless someone has turned it off, and silent when nothing moves.
   Browsers let a page be heard only after a press of a finger, a button or a key, so the first one opens the way,
   wherever it is. What would have been heard before that is left out. What is played is in moments.js, how in player.js,
   and what goes with the camera in follow.js. */

/* The files with the recordings, in the order in which they are fetched, each with its fingerprint, its mark and the
   table of what lies in it: see next.config.ts. First comes what lights up. */
const files = JSON.parse(process.env.sounds);

const button = $('#snd');
let on = true;
let context = null;
let master = null;
let player = null;
let rush = null;
let loading = false;
/* some browsers let a site be heard at once that is visited often */
let allowed = null;

const lastTime = {};
/** how often each moment has been heard, for the tests */
export const played = {};

/* ---------- playing ---------- */
export const running = () => context?.state === 'running';

function play(name, given = [], { gap = MOMENTS[name].gap, ...how } = {}) {
  if (!on || !effects.on || document.hidden || !running() || !player.has(name, given)) return null;
  const now = context.currentTime;
  if (now - (lastTime[name] ?? -Infinity) < gap) return null;
  lastTime[name] = now;
  played[name] = (played[name] ?? 0) + 1;
  return player.play(name, given, how);
}

/* The press that opens the way may be one that is heard itself. Its sound comes a moment later then, or not at all. */
let late = null;
function answer(name, given, patience = PATIENCE) {
  const by = performance.now() + patience * 1000;
  /* without a context there has been no press yet */
  late = play(name, given) || !context ? null : { name, given, by };
}

/* the breath in, for as long as the flame is held */
let held = false;
let endDraw = null;

/* the first moment at which what has been waiting can be heard */
function catchUp() {
  if (held && !endDraw) endDraw = play('draw');
  if (late && (performance.now() > late.by || play(late.name, late.given))) late = null;
}

export const sfx = {
  draw(holding) {
    endDraw?.(0.05);
    held = holding;
    endDraw = held ? play('draw') : null;
  },
  flare: (strength) => answer('flare', [strength]),
  snap: () => answer('snap'),
  sputter: () => answer('sputter'),
  copy: () => answer('copy'),
  catch_: (strength) => play('catch', [strength]),
  lit: () => play('lit'),
  gather: (seconds) => play('gather', [seconds]),
};

/** Once a frame: what goes with the camera. */
export function audioTick() {
  if (!rush || !on) {
    keepUp();
    return;
  }
  followCamera(play, context.outputLatency);
  const now = context.currentTime;
  const speed = Math.min(3, Math.abs(rail.v));
  const share = speed / (speed + RUSH.half);
  const still = speed < 0.01;
  rush.filter.frequency.setTargetAtTime(RUSH.low + (RUSH.high - RUSH.low) * share, now, 0.5);
  rush.gain.gain.setTargetAtTime(still ? 0 : RUSH.level * share, now, still ? 0.3 : 0.35);
}

/** Opens or shuts the way out: the button, the scene and the browser's tab all have a say. */
export function audioGate() {
  const open = on && effects.on && !document.hidden;
  master?.gain.setTargetAtTime(open ? 1 : 0, context.currentTime, on ? 0.02 : 0.08);
}

/* ---------- fetching ---------- */
/* Each file is fetched once. If one does not come, what lies in it is not heard, nothing breaks, and the next press
   asks for it again. */
const coming = new Map();
function bytesOf(file, priority = 'auto') {
  if (!coming.has(file)) {
    const bytes = fetch(`/sound/${file.file}`, { priority }).then((response) => {
      if (!response.ok) throw new Error(`${file.file}: ${response.status}`);
      return response.arrayBuffer();
    });
    bytes.catch(() => coming.delete(file));
    coming.set(file, bytes);
  }
  return coming.get(file);
}

async function fetchAhead() {
  try {
    for (const file of [...files]) {
      if (on && effects.on) await bytesOf(file, 'low');
    }
  } catch {
    /* the first press asks again */
  }
}

/* whoever saves data, or has a slow connection, gets no file before it can be heard */
const sparing = () => {
  const { connection } = navigator;
  return !!connection && (connection.saveData || /2g/.test(connection.effectiveType));
};

const whenIdle = (task) => {
  if ('requestIdleCallback' in window) requestIdleCallback(task, { timeout: 4000 });
  else setTimeout(task, 1000);
};

/** The scene stands, and the browser may fetch the sounds when it has nothing better to do. */
export function prepareSound() {
  whenIdle(async () => {
    if (!on || !effects.on || context) return;
    const pressed = navigator.userActivation?.hasBeenActive;
    if (sparing() && !pressed) return;
    fetchAhead();
    if (pressed || (await allowed)) openSound();
  });
}

/* ---------- opening the way ---------- */
async function load() {
  if (loading) return;
  loading = true;
  try {
    while (files.length) {
      const [file, next] = files;
      const bytes = bytesOf(file);
      await context.resume();
      const recordings = await bytes;
      if (next) bytesOf(next);
      files.shift();
      coming.delete(file);
      player.add(await context.decodeAudioData(recordings), file);
      if (file.at[RUSH.name]) rush = player.loop(RUSH.name);
      catchUp();
    }
  } catch {
    /* silence */
  } finally {
    loading = false;
  }
}

/** To be called while something is being pressed, or where the page may be heard without. */
export function openSound() {
  if (!on || !effects.on) return;
  /* before the context: opening that can take a moment */
  if (files.length) bytesOf(files[0]);
  if (!context) {
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    player = createPlayer({ context, destination: createMixer(context, master), moments: MOMENTS });
  }
  /* a phone takes the sound away for a call or another app, and here it comes back */
  if (!running()) context.resume();
  if (files.length) load();
  audioGate();
}

/* These may all open the way, but not each in every browser: a finger that has just been put down might be about to
   scroll. The browser knows. */
const presses = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
function onPress(event) {
  if (!on || !effects.on || (running() && (loading || !files.length))) return;
  if (navigator.userActivation && !navigator.userActivation.isActive) return;
  /* that press turns it off */
  if (button.contains(event.target)) return;
  openSound();
}

function showState() {
  button.classList.toggle('off', !on);
  nameTool(button, on ? 'mute' : 'unmute');
}

function toggle() {
  on = !on;
  rememberSound(on);
  showState();
  late = null;
  if (on) {
    openSound();
    answer('catch', [0.7], Infinity); /* a small flame says that it is on */
  }
  audioGate();
}

export function listenToSound() {
  on = soundWanted();
  /* Even a refusal wakes the part of the browser that plays. Otherwise the first press waits for it, up to half a
     second in which nothing moves. */
  if (on && !visitor.text) allowed = mayPlay();
  showState();
  button.addEventListener('click', toggle);
  for (const press of presses) window.addEventListener(press, onPress, { capture: true, passive: true });
}
