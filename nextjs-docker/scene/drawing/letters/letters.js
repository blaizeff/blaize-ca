import { cuts, counts } from './letters.json';

/* The letters of the name and of the job title, cut from the stone. scripts/cut-letters.mjs cuts them and says how. Here
   they are only unpacked. */

/** The numbers of all letters, one after the other: the four of every corner, and which three make a triangle. */
let rows = null;

/* Every number is kept as the difference to what went before: first all low bytes, then all high ones. The lowest bit is
   the sign. */
function differences(bytes, from, count) {
  const row = new Int16Array(count);
  for (let i = 0; i < count; i++) {
    const v = bytes[from + i] | (bytes[from + count + i] << 8);
    row[i] = (v >> 1) ^ -(v & 1);
  }
  return row;
}

function unpack(bytes) {
  const all = Object.values(counts);
  const corners = all.reduce((sum, [, , count]) => sum + count, 0);
  const numbers = all.reduce((sum, count) => sum + count[3], 0);
  const four = [0, 1, 2, 3].map((k) => {
    const row = differences(bytes, k * corners * 2, corners);
    for (let i = 1; i < corners; i++) row[i] += row[i - 1];
    return row;
  });
  return { four, triangles: differences(bytes, corners * 8, numbers) };
}

/** The file is fetched as soon as this one is there. Without it there is no scene. */
export const lettersAreThere = (async () => {
  const response = await fetch(new URL('./letters.bin', import.meta.url));
  if (!response.ok) throw new Error(`The letters: ${response.status}`);
  const packed = response.body.pipeThrough(new DecompressionStream('gzip'));
  rows = unpack(new Uint8Array(await new Response(packed).arrayBuffer()));
})();
lettersAreThere.catch(() => {}); /* whoever waits for them is told */

const made = {};

/** A letter of the title, or `name` for the whole name: its corners and the way each of them faces, y down, in the units
 *  of the drawing, the outline at z = 0 or just before it, and which three of them make a triangle. */
export function letter(key) {
  return (made[key] ??= (() => {
    const { scale, deep } = cuts[key === 'name' ? 'name' : 'title'];
    const [face, slope, count, numbers] = counts[key];
    let first = 0;
    let from = 0;
    for (const other of Object.keys(counts)) {
      if (other === key) break;
      first += counts[other][2];
      from += counts[other][3];
    }

    const points = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const [x, y, z, way] = rows.four;
    for (let i = 0; i < count; i++) {
      const at = first + i;
      points.set([x[at] / scale, -y[at] / scale, z[at] / scale], i * 3);
      /* the face looks straight ahead, the sides look aside, and the slopes lie halfway between */
      const aside = i < face ? 0 : i < slope ? Math.SQRT1_2 : 1;
      const ahead = i < face ? 1 : i < slope ? Math.SQRT1_2 : 0;
      const angle = (way[at] / 32767) * Math.PI;
      normals.set([Math.cos(angle) * aside, Math.sin(angle) * aside, ahead], i * 3);
    }

    const triangles = new Uint16Array(numbers);
    let next = 0; /* the first corner that has not been used yet */
    for (let i = 0; i < numbers; i++) {
      triangles[i] = next - rows.triangles[from + i];
      next = Math.max(next, triangles[i] + 1);
    }
    return { points, normals, triangles, deep };
  })());
}
export const isCut = (key) => key in counts;
