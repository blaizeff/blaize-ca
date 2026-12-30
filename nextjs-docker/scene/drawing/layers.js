import { gateMesh, nearSky } from './gate';
import { veil } from './night';
import { FRONT, camera, scene } from './stage';
import { stars } from './stars';

camera.layers.enable(FRONT);
stars.layers.enable(FRONT);
scene.children.forEach((m) => {
  if (m.renderOrder >= 200 || m === nearSky || m === gateMesh || m === veil) m.layers.set(FRONT);
});
