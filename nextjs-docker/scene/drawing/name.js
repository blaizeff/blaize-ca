import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three';
import { letter } from './letters/letters';
import { marbleUniforms } from './marble/marble';
import { UNIT, flameOrigin, toWorldX, toWorldY } from './outline';
import { add, material, scene, vec2, vec3 } from './stage';
import { STONE, stoneOptions } from './stone';

/* The start page: the word, and the flame on its i */
export const startGroup = new Group();
scene.add(startGroup);
export const lightUniforms = {
  uL: { value: vec3(flameOrigin.x, flameOrigin.y, 0.42) },
  uCam: { value: vec3(0, 0, 10) },
  uFl: { value: 1 },
  uTight: { value: 0 },
  uIg: { value: 0 },
  uAmb: { value: 1 },
  uFrt: { value: vec2(-9, 0) },
  uFade: { value: 1 },
  /* how much of the stone shows. None before there is a fire: the name begins as the plain one that the page drew. */
  uRel: { value: 1 },
  /* how far the pointer has moved the camera. The reflections move as if it were farther, sideways above all, so that
     one sees that the stone is polished. */
  uPar: { value: vec2() },
  ...marbleUniforms,
};
const stone = material(
  /* glsl */ `
varying vec3 vP;
varying vec3 vN;
void main() {
  vP = position;
  vN = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`,
  STONE,
  lightUniforms,
  stoneOptions,
);

/** The name, all letters in one piece. The unpacked letters have to be there. */
export function placeName() {
  const { points, normals, triangles } = letter('name');
  const toWorld = [toWorldX, toWorldY, (z) => z * UNIT];
  const placed = points.map((v, i) => toWorld[i % 3](v));
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(placed, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setIndex(new BufferAttribute(triangles, 1));
  add(new Mesh(geometry, stone), 10, startGroup);
}
