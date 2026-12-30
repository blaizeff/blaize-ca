import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import measures from '@/content/title.json';
import { $, $$ } from '@/page/dom';
import { clamp, smoothstep } from '@/page/math';
import { FAINTER } from '@/page/plain-stone';
import { state } from '@/page/state';
import { flame, hold } from '@/scene/fire/flame-life';
import { sky } from '@/scene/journey/camera';
import { fontSize } from '@/scene/journey/layout';
import { view } from '@/scene/journey/view';
import { isCut, letter } from './letters/letters';
import { lightUniforms, startGroup } from './name';
import { add, material, vec4 } from './stage';
import { STONE, stoneOptions } from './stone';

/* The start page is a place in space: the job title, cut from the same stone as the name, and the night
   behind both. All of it hangs in startGroup with the word and the flame, so whatever shows the start page shows this
   too, at any size. */
/* The job title. The words themselves stay in the page, unseen, for whoever listens to them. Every letter
   here stands exactly where the browser has put it there, so nothing moves when the one takes over from the
   other, in any language and at any width. */
/* The letters are too small for the camera alone to show how thick they are. So each is cut aslant: its back
   lies this far, in ems, toward the flame, and one sees the sides that face it, as one does on the name. x:
   at either end of the line, less toward the middle, y: everywhere. */
const SLANT = { x: 0.02, y: 0.018 };
const titleUniforms = Object.assign({}, lightUniforms, {
  uAmb: { value: 1 },
  uBurn: { value: vec4() },
  uDeep: { value: 0.1 },
  uFlat: { value: 1 },
  uGain: { value: 1.7 },
});
export const title = (() => {
  const roleEl = $('#role');
  const rg = document.createRange();
  const vs = /* glsl */ `
attribute float aT;
uniform float uFlat;
varying vec3 vP;
varying vec3 vN;
varying float vT;
void main() {
  vP = position;
  vN = normal;
  vT = aT;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, position.z * uFlat, 1.);
}
`;
  const slab = (side) => {
    const m = add(
      new Mesh(
        new BufferGeometry(),
        material(
          vs,
          STONE,
          Object.assign({}, titleUniforms, { uSide: { value: side } }),
          Object.assign({ defines: { TITLE: 1 } }, stoneOptions),
        ),
      ),
      11,
      startGroup,
    );
    m.visible = false;
    return m;
  };
  const now = slab(0);
  const old = slab(-1);
  let was = '';
  /* read from the page where each letter stands, and put a stone one there */
  function set() {
    const px = view.distance / view.focal;
    const list = [];
    let key = `${px}`;
    let corners = 0;
    let numbers = 0;
    /* the font says where each letter begins, more finely than a browser does */
    $$('span', roleEl).forEach((s, i) => {
      const f = fontSize(s);
      const nd = s.firstChild;
      const X = measures.x[state.language][s.dataset.text].split(' ');
      if (!nd) return;
      rg.selectNodeContents(nd);
      const b = rg.getClientRects()[0];
      if (!b) return;
      const y = b.top + b.height * measures.base;
      key += `${state.language + b.left.toFixed(2)},${y.toFixed(2)},${f}`;
      X.forEach((x, k) => {
        const c = nd.data[k];
        if (isCut(c)) {
          const g = letter(c);
          corners += g.points.length;
          numbers += g.triangles.length;
          list.push([g, b.left + (x * f) / 1000, y, f * 0.001 * px, i ? FAINTER : 1]);
        }
      });
    });
    if (key === was || !corners) return;
    was = key;
    const points = new Float32Array(corners);
    const normals = new Float32Array(corners);
    const tones = new Float32Array(corners / 3);
    const triangles = new Uint32Array(numbers);
    let o = 0;
    let from = 0;
    const half = Math.max(...list.map((l) => Math.abs(l[1] - view.width / 2)));
    list.forEach(([g, x, y, k, tone]) => {
      const X = (x - view.width / 2) * px;
      const Y = (view.height / 2 - y) * px;
      const em = (k * 1000) / px;
      const q = (k * 1000) / g.deep;
      const slantX =
        -SLANT.x * q * Math.sin(clamp((x + em * 0.3 - view.width / 2) / (half * 0.7), -1, 1) * 1.5708);
      const slantY = SLANT.y * q;
      for (let i = 0; i < g.points.length; i += 3) {
        const z = g.points[i + 2];
        points[o + i] = X + g.points[i] * k - z * slantX;
        points[o + i + 1] = Y - g.points[i + 1] * k - z * slantY;
        points[o + i + 2] = z * k;
        tones[(o + i) / 3] = tone;
      }
      normals.set(g.normals, o);
      triangles.set(
        g.triangles.map((i) => i + o / 3),
        from,
      );
      o += g.points.length;
      from += g.triangles.length;
      titleUniforms.uDeep.value = g.deep * k;
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(points, 3));
    g.setAttribute('normal', new BufferAttribute(normals, 3));
    g.setAttribute('aT', new BufferAttribute(tones, 1));
    g.setIndex(new BufferAttribute(triangles, 1));
    now.geometry.dispose();
    now.geometry = g;
    now.visible = true;
  }
  return {
    now,
    old,
    set,
    /* the words are about to change: what is there now burns away from x, y while the new ones come out
       behind the edge */
    leave(x, y, far) {
      if (!now.visible) return;
      old.geometry.dispose();
      old.geometry = now.geometry;
      now.geometry = new BufferGeometry();
      was = '';
      old.visible = true;
      now.material.uniforms.uSide.value = 1;
      titleUniforms.uBurn.value.set(x, y, far, 0);
    },
    burn(k) {
      titleUniforms.uBurn.value.w = k;
      if (k < 1.1) return true;
      old.visible = false;
      now.material.uniforms.uSide.value = 0;
      return false;
    },
    /* it is never as dark as the word: asleep it can be read already, and held dark it still can. From nearer
       one would see more of its sides, and small letters with broad sides look printed twice: so in
       proportion the sides stay as they are at rest, however near the camera comes. As the flame opens its
       light draws in; the title stands further off than the name and is given more of it, so that both are
       equally white and neither goes dark. */
    light() {
      titleUniforms.uFlat.value = Math.min(1, 1 / sky.s);
      titleUniforms.uGain.value = 1.7 * (1 + 1.9 * smoothstep(0.13, 0.5, sky.at));
      titleUniforms.uAmb.value = Math.min(
        1,
        (lightUniforms.uAmb.value / (0.46 + 0.54 * smoothstep(0.14, 0.75, flame.lit))) * (1 + 0.6 * hold.c),
      );
    },
  };
})();
