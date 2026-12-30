import { DataTexture, LinearFilter, LinearMipmapLinearFilter, Texture } from 'three';
import marble from './marble.json';

/* The marble that the name and the job title are sawn from, as two pictures. scripts/draw-marble.py makes both, from
   marble.json and the outlines of the letters.

   The slab is the stone. It lies under the whole name, so its veins run on from letter to letter. Below it, in the
   same picture, is a strip for the title.

   The ink says how much stone stands round a point, which is the shade in the corners. */

/** The part of the name's own units that the slab covers, and its points: across, down, and those of the strip. */
export const SLAB = { x: -7, y: -7, width: 174, height: 67.4, across: 2048, down: 792, strip: 128 };

export const marbleUniforms = {
  uSlab: { value: null },
  uInk: { value: null },
};

async function load(address) {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`The marble: ${response.status}`);
  /* decoded away from the page, which can answer meanwhile */
  const picture = await createImageBitmap(await response.blob(), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
  const texture = new Texture(picture);
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  return texture;
}

/* without its picture it is plain stone */
async function put(uniform, address, plain) {
  const texture = await load(address).catch(() => new DataTexture(new Uint8Array(plain), 1, 1));
  texture.magFilter = LinearFilter;
  texture.flipY = false;
  texture.needsUpdate = true;
  uniform.value = texture;
}

/** The pictures are fetched as soon as this file is there. The letters wait for them. */
export const marbleIsThere = Promise.all([
  put(marbleUniforms.uSlab, new URL('./slab.webp', import.meta.url), [
    ...marble.mean.map((part) => part * 255),
    255,
  ]),
  put(marbleUniforms.uInk, new URL('./ink.webp', import.meta.url), [128, 128, 128, 255]),
]);
