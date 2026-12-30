import { sections, site } from '@/page/dom';
import { effects } from '@/page/effects';
import { state } from '@/page/state';
import { visitor, waiting } from '@/page/waiting';
import { listenToSound, prepareSound } from '@/scene/sound/sound';
import { listenToMiddle } from '@/scene/stops/middle';
import { listenToContact } from '@/scene/stops/contact';
import { listenToSend } from '@/scene/stops/send';
import { listenToBurn } from '@/scene/fire/burn';
import { listenToInput } from '@/scene/journey/input';
import { listenToWayOn } from '@/scene/journey/way-on';
import '@/scene/drawing/layers';
import { gateMesh, nearSky } from '@/scene/drawing/gate';
import { lights } from '@/scene/drawing/lights';
import { marbleIsThere, marbleUniforms } from '@/scene/drawing/marble/marble';
import { lettersAreThere } from '@/scene/drawing/letters/letters';
import { placeName, startGroup } from '@/scene/drawing/name';
import { camera, renderer, scene } from '@/scene/drawing/stage';
import { stars } from '@/scene/drawing/stars';
import { wordsLight } from '@/scene/drawing/words';
import { ember } from '@/scene/fire/ember';
import { flame } from '@/scene/fire/flame-life';
import { leaps, sparks } from '@/scene/fire/sparks';
import { listenToPageSync, relayout } from '@/scene/journey/page-sync';
import { depart, jump, rail } from '@/scene/journey/rail';
import { listenToLinks } from '@/scene/stops/links';
import { listenToNames, putOut, starNames } from '@/scene/stops/names';
import { lineFont, listenToTrace } from '@/scene/stops/trace';
import { jobs } from './clock';
import { giveWay } from './give-way';
import { draw, listenToLoop, wake } from './loop';
import { listenToMode, modeButton, setMode, standAt } from './mode';
import { listenToProbe } from './probe';
import { loop, quality } from './runtime';

/* until the graphics card has done all that it was asked to do */
async function drawn() {
  const gl = renderer.getContext();
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  while (fence && gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED) {
    await new Promise((done) => setTimeout(done, 10));
  }
  gl.deleteSync(fence);
}

/* Everything there is goes to the graphics card, mesh by mesh, while the page still shows its first picture. */
async function build() {
  const font = document.fonts.load(getComputedStyle(starNames[0].label).font);
  await lettersAreThere;
  placeName();
  await marbleIsThere;
  for (const { value: texture } of Object.values(marbleUniforms)) {
    renderer.initTexture(texture);
    await giveWay();
  }
  await renderer.compileAsync(scene, camera);
  /* A question to a program is only answered when everything before it is drawn. So all of them are asked now, and not
     by three.js between one mesh and the next. */
  for (const program of renderer.info.programs) {
    program.getUniforms();
    program.getAttributes();
    await giveWay();
  }
  const meshes = [];
  scene.traverse((part) => part.isMesh && meshes.push(part));
  for (const mesh of meshes) {
    renderer.render(mesh, camera);
    renderer.clear();
    await giveWay();
  }
  await drawn();
  await Promise.race([font, new Promise((done) => setTimeout(done, 1000))]);
}

/* Every part of the way is drawn once before anyone goes there, at these places on it, so that the first flight does
   not hitch. */
const drawnFirst = [0.5, 0.8, 1.5, 2, 3, 3.3, 3.6, 3.95];

function drawAt(t) {
  loop.warming = true;
  [wordsLight.m, startGroup, nearSky, gateMesh, stars].forEach((part) => (part.visible = true));
  rail.t = rail.dest = t;
  lights.light(-50, -50, -50, -50, 1, 1, 1, 1);
  draw(0);
  wordsLight.m.visible = false;

  /* and as if nothing had happened */
  Object.assign(rail, { over: 0, t: 0, dest: 0, landed: 0, started: false, till: 0, armed: true });
  Object.assign(ember, { born: 0, show: 0, snap: 9, rim: null, drop: 0 });
  ember.trail.length = jobs.length = sparks.length = leaps.length = 0;
  starNames.forEach((name) => putOut(name, false));
  flame.lit = state.reducedMotion ? 1 : 0;
  loop.clock = 1;
  loop.last = 0;
  loop.warming = false;
  quality.frames = 0;
}

async function warmUp() {
  cancelAnimationFrame(loop.request);
  loop.request = 0;
  if (!visitor.at) {
    /* Measuring was one long piece of work, and the first picture is another. In between, the one that stands there
       is shown again, so that nobody sees an empty sky. */
    site.classList.replace('on', 'boot');
    await giveWay();
    site.classList.replace('boot', 'on');
    draw(0);
    await giveWay();
  }
  for (const t of drawnFirst) {
    drawAt(t);
    /* Someone who comes in further on is taken there next, and must not see the start before. */
    if (visitor.at) continue;
    draw(0);
    await giveWay();
    if (rail.dest || rail.hand) return; /* they are on their way already */
  }
}

/* The scene puts its effects in the place of the plain ones. While the text version is shown, those answer. */
function takeOver(listen) {
  const plain = { ...effects };
  listen();
  for (const name of Object.keys(plain)) {
    const own = effects[name];
    if (typeof own !== 'function' || own === plain[name]) continue;
    effects[name] = (...args) => (effects.on ? own : plain[name])(...args);
  }
}

/* What was asked for before the scene was there. */
function catchUpWithVisitor() {
  const to = waiting.asked;
  if (!to) return;
  waiting.asked = 0;
  setTimeout(() => site.classList.remove('soon'), 300);
  if (to === 3) effects.go(3, { by: /mouse|touch/.test(state.pointer) ? state.pointer : 'key' });
  else if (visitor.at || rail.dest) return;
  else if (state.reducedMotion) jump(2);
  else depart(1);
}

export async function begin() {
  takeOver(() => {
    listenToSound();
    listenToMiddle();
    listenToNames();
    listenToContact();
    listenToTrace();
    listenToSend();
    listenToLinks();
    listenToBurn();
    listenToLoop();
    listenToPageSync();
    listenToInput();
    listenToWayOn();
    listenToMode();
    listenToProbe();
  });

  await build();

  clearTimeout(waiting.timer);
  modeButton.hidden = false;

  /* Someone who is already reading the text version is left to it. The button takes them up. */
  const reading = site.scrollTop > 40 || (document.activeElement && document.activeElement !== document.body);
  if (visitor.text || (waiting.tooLate && reading)) {
    flame.lit = 1;
    sections[0].classList.remove('asleep');
    setMode(false);
    return;
  }

  site.classList.remove('boot');
  setMode(true, 0);
  await warmUp();
  if (visitor.at) {
    standAt(visitor.at);
    setTimeout(() => site.classList.remove('reloaded'), 900);
  }
  catchUpWithVisitor();
  prepareSound();

  /* The canvases learn the font now, and not in the middle of a message. */
  const measuredTooSoon = document.fonts.status === 'loading';
  document.fonts.ready.then(() => {
    if (!effects.on) return;
    if (measuredTooSoon) relayout();
    if (!state.reducedMotion) lineFont().fillText('a', 0, 9);
  });
  wake();
}
