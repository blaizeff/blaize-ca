import { site } from '@/page/dom';
import { state } from '@/page/state';
import { heart } from '@/scene/drawing/outline';
import { camera } from '@/scene/drawing/stage';
import { night, nightUniforms } from '@/scene/drawing/night';
import { starUniforms, stars } from '@/scene/drawing/stars';
import { wordUniforms, wordsLight } from '@/scene/drawing/words';
import { ember, flightSpot } from '@/scene/fire/ember';
import { flame } from '@/scene/fire/flame-life';
import { sparks } from '@/scene/fire/sparks';
import { flamePoint, gate, sky, unitSize } from '@/scene/journey/camera';
import { spots, textRects } from '@/scene/journey/layout';
import { pageOpacity } from '@/scene/journey/page-sync';
import { nextStop, rail } from '@/scene/journey/rail';
import { flights } from '@/scene/journey/speed';
import { stopSwing } from '@/scene/journey/swing';
import { view } from '@/scene/journey/view';
import { played, running } from '@/scene/sound/sound';
import { contact } from '@/scene/stops/contact';
import { handover, middle } from '@/scene/stops/middle';
import { starGroups, starNames } from '@/scene/stops/names';
import { delivery } from '@/scene/stops/send';
import { wake } from './loop';
import { loop, quality } from './runtime';

const told = (uniforms, names) =>
  Object.fromEntries(
    names.split(' ').map((name) => [name, uniforms[name].value.toArray?.() ?? uniforms[name].value]),
  );

export function listenToProbe() {
  /* for the checks: jump along the rail, and read back what is on screen */
  site.addEventListener('em-seek', (e) => {
    const d = e.detail || {};
    rail.ex = null;
    rail.hide = 0;
    rail.hand = false;
    rail.pull = 0;
    rail.t = rail.dest = +d.t;
    rail.v = 0;
    stopSwing();
    rail.landed = 1;
    flame.lit = 1;
    rail.started = d.started !== false;
    if (d.free) {
      rail.dest = nextStop(rail.t, 1);
      rail.dir = 1;
    }
    if (rail.t > 0.5 && ember.born !== 2 && !d.keep) {
      ember.born = 2;
      const A = flightSpot();
      ember.x = A[0];
      ember.y = A[1];
      ember.show = 1;
      ember.snap = 9;
    }
    wake();
  });
  site.addEventListener('em-probe', (e) => {
    const d = e.detail;
    if (!d) return;
    Object.assign(d, {
      pour: wordUniforms.uT.value,
      threads: wordsLight.g.instanceCount,
      clock: loop.clock,
      t: rail.t,
      dest: rail.dest,
      v: rail.v,
      over: rail.over,
      em: [ember.x, ember.y, ember.r, ember.show, ember.food],
      born: ember.born,
      cam: camera.position.toArray(),
      quat: camera.quaternion.toArray(),
      dpr: view.pixelRatio,
      slow: quality.pace,
      frames: quality.frames,
      stalls: loop.stalls,
      faults: loop.faults,
      lost: loop.lost,
      lit: starNames
        .filter((t) => t.label.classList.contains('on'))
        .map((t) => ({ n: t.label.textContent, b: t.box })),
      sky: starGroups.map((L) =>
        L.filter((x) => x.ok).map((x) => ({
          n: x.label.textContent,
          x: x.x0,
          y: x.y0,
          side: x.side,
          b: x.B,
          w: x.w,
        })),
      ),
      turn: flights,
      kind: view.kind,
      wide: view.wide,
      unit: view.unit,
      spot: spots,
      next: state.next,
      landed3: contact.landed,
      waits: delivery.ahead,
      hand: handover.on,
      work: Object.assign({}, middle),
      acc: rail.pull,
      held: rail.hand,
      /* everything that says where a star is and how it looks, see drawing/stars.js and drawing/night.js */
      deep: {
        a: stars.geometry.attributes.aP.array,
        q: stars.geometry.attributes.aQ.array,
        r: stars.geometry.attributes.aR.array,
        n: stars.geometry.instanceCount,
        seen: rail.t > 0.12,
        ...told(
          starUniforms,
          'uFoe uF uS uAsp uTail uPar uTw uCalm uKept uGrow uMany uPast uRush uWin uOpen',
        ),
      },
      night: {
        a: night.geometry.attributes.aP.array,
        q: night.geometry.attributes.aQ.array,
        n: night.geometry.instanceCount,
        seen: sky.seen,
        focal: view.focal,
        ...told(nightUniforms, 'uFoe uGo uTail uBack uSpan uDist uFew uGrow uA'),
      },
      gate: gate && { u: gate.u, x: gate.x, y: gate.y, unit: gate.unit, open: gate.open },
      home: sky.at,
      sound: Object.assign({}, played),
      soundRuns: running(),
      sparks: sparks.map((s) => [s.x, s.y]),
      flame: flamePoint,
      unitNow: unitSize,
      core: heart[0],
      keep: { 0: textRects[0], 2: textRects[2], 3: textRects[3], nav: textRects.nav },
      ops: Object.assign({}, pageOpacity),
    });
  });
}
