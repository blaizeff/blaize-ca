/* Cuts the letters of the name and of the job title: scene/drawing/letters/letters.bin and letters.json.

   Every letter is a slab with a flat face, a narrow slope along the edge, and sides. It is true to its drawing: the
   outline is not touched, and all that is cut lies inside it. The slopes follow the straight skeleton of the letter, so
   every corner has a clean mitre.

   Run it again when the outlines in components/Wordmark.tsx or scripts/title-outlines.json change, or the numbers in
   CUTS. The site is built from the files it writes and needs none of this:

       npm install --no-save earcut@3
       pip install compas_cgal
       node scripts/cut-letters.mjs          (PYTHON=… if python3 is not the one that has compas_cgal) */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import earcut from 'earcut';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const read = (path) => readFileSync(at(path), 'utf8');

/* In the units of each drawing. The capital of the name is 43.4 high, those of the title 670.
     wide    how wide the slope is at most
     share   and how much of half the stroke at most, so that a flat face always stays
     soft    over how long a way its width changes
     deep    from the edge to the back
     fine    how far a point may be from the curve
     scale   whole numbers to one unit
     eye     where the camera looks from at the start: across, down, away */
const CUTS = {
  name: { wide: 0.62, share: 0.6, soft: 1.5, deep: 7, fine: 0.006, scale: 180, eye: [82, -38, 362] },
  title: { wide: 9, share: 0.5, soft: 20, deep: 42, fine: 0.5, scale: 20 },
};
/* where the outline turns by less than this it is a curve, not a corner */
const SMOOTH = Math.cos((18 * Math.PI) / 180);

const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
/* twice the area of a triangle, positive if it turns to the left */
const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const area = (ring) =>
  ring.reduce((sum, p, i) => {
    const q = ring[(i + 1) % ring.length];
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0) / 2;

function isInside(point, ring) {
  let inside = false;
  ring.forEach((a, i) => {
    const b = ring.at(i - 1);
    if (
      a[1] > point[1] !== b[1] > point[1] &&
      point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0]
    ) {
      inside = !inside;
    }
  });
  return inside;
}

/* ---------- the outline ---------- */
/** A path as rings of points, none of them further from the curve than `fine`. */
function ringsOf(path, fine) {
  const tokens = path.match(/[a-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi);
  const rings = [];
  let ring;
  let i = 0;
  let command = '';
  let before = '';
  let [x, y] = [0, 0];
  let first = [0, 0];
  let handle = [0, 0];

  const curve = (a, b, c, d) => {
    const bend = Math.max(
      Math.hypot(a[0] - 2 * b[0] + c[0], a[1] - 2 * b[1] + c[1]),
      Math.hypot(b[0] - 2 * c[0] + d[0], b[1] - 2 * c[1] + d[1]),
    );
    const steps = Math.max(1, Math.ceil(Math.sqrt((0.75 * bend) / fine)));
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const u = 1 - t;
      ring.push(
        [0, 1].map((o) => u * u * u * a[o] + 3 * u * u * t * b[o] + 3 * u * t * t * c[o] + t * t * t * d[o]),
      );
    }
    [x, y] = d;
  };

  while (i < tokens.length) {
    if (/[a-z]/i.test(tokens[i])) command = tokens[i++];
    const kind = command.toUpperCase();
    const relative = kind !== command;
    const across = () => +tokens[i++] + (relative ? x : 0);
    const down = () => +tokens[i++] + (relative ? y : 0);
    const point = () => [across(), down()];
    const mirrored = (kinds) => (kinds.test(before) ? [2 * x - handle[0], 2 * y - handle[1]] : [x, y]);

    if (kind === 'M') {
      first = [x, y] = point();
      rings.push((ring = [first]));
      command = relative ? 'l' : 'L'; /* more points after it are lines */
    } else if (kind === 'Z') {
      [x, y] = first;
    } else if (kind === 'L') {
      ring.push(([x, y] = point()));
    } else if (kind === 'H') {
      x = across();
      ring.push([x, y]);
    } else if (kind === 'V') {
      y = down();
      ring.push([x, y]);
    } else if (kind === 'C' || kind === 'S') {
      const b = kind === 'C' ? point() : mirrored(/[CS]/);
      handle = point();
      curve([x, y], b, handle, point());
    } else if (kind === 'Q' || kind === 'T') {
      const q = kind === 'Q' ? point() : mirrored(/[QT]/);
      const end = point();
      const toward = (p) => [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])];
      curve([x, y], toward([x, y]), toward(end), end);
      handle = q;
    } else {
      throw new Error(`The path command ${command} is not known here`);
    }
    before = kind;
  }

  const grid = 2 ** Math.round(Math.log2(24 / fine));
  return rings
    .map((points) =>
      points
        .map((p) => p.map((v) => Math.round(v * grid) / grid))
        .filter((p, k) => distance(p, points[(k + 1) % points.length]) >= fine * 15),
    )
    .filter((points) => points.length > 2);
}

/** The pieces of a letter, each an outer ring and its holes, turned as the skeleton wants them, with y up. */
function piecesOf(path, fine) {
  const rings = ringsOf(path, fine).map((ring) => ring.map(([x, y]) => [x, -y]));
  const depth = rings.map(
    (ring, i) => rings.filter((other, j) => j !== i && isInside(ring[0], other)).length,
  );
  const turned = (ring, left) => (area(ring) > 0 === left ? ring : ring.slice().reverse());
  return rings.flatMap((ring, i) => {
    if (depth[i] % 2) return [];
    const holes = rings.filter((other, j) => depth[j] === depth[i] + 1 && isInside(other[0], ring));
    return [[turned(ring, true), ...holes.map((hole) => turned(hole, false))]];
  });
}

function skeletonOf(piece) {
  const answer = execFileSync(process.env.PYTHON ?? 'python3', [at('letter-skeleton.py')], {
    input: JSON.stringify(piece),
    maxBuffer: 1e9,
  });
  const { corners, faces } = JSON.parse(answer);

  /* the same place is one node: [x, y, how far from the edge] */
  const nodes = [];
  const known = new Map();
  const nodeOf = corners.map((corner) => {
    const place = corner
      .slice(0, 2)
      .map((v) => Math.round(v * 1e5))
      .join();
    if (!known.has(place)) {
      known.set(place, nodes.length);
      nodes.push(corner);
    }
    return known.get(place);
  });

  /* A slope begins with its side of the outline, and faces away from it. */
  const onEdge = (a, b) => nodes[a][2] < 1e-9 && nodes[b][2] < 1e-9;
  const slopes = faces.map((face) => {
    const ring = face.map((k) => nodeOf[k]).filter((v, i, all) => v !== all[(i + 1) % all.length]);
    const k = ring.findIndex((v, i) => onEdge(v, ring[(i + 1) % ring.length]));
    if (k < 0) throw new Error('A slope has no side of the outline');
    const around = [...ring.slice(k), ...ring.slice(0, k)];
    const [a, b] = around.map((v) => nodes[v]);
    const length = distance(a, b);
    const way = Math.sign(area(around.map((v) => nodes[v])));
    return { ring: around, away: [(way * (b[1] - a[1])) / length, (-way * (b[0] - a[0])) / length] };
  });
  return { nodes, slopes };
}

/* ---------- the cut ---------- */
/* How wide the slope is at every node. It goes by the stroke in which it stands, and swells and narrows softly along
   the outline, up to the next corner. */
function widthsOf(piece, nodes, slopes, touching, { wide, share, soft }) {
  /* Half the stroke at every node. On the way up to the ridge it counts for less the longer the way, so that a wide
     stem next to a hairline does not widen the edge of the hairline. */
  const linked = nodes.map(() => []);
  for (const { ring } of slopes) {
    ring.forEach((v, i) => {
      const next = ring[(i + 1) % ring.length];
      linked[v].push(next);
      linked[next].push(v);
    });
  }
  const half = [];
  for (const v of nodes.map((_, i) => i).sort((a, b) => nodes[b][2] - nodes[a][2])) {
    half[v] = nodes[v][2];
    for (const next of linked[v]) {
      if (nodes[next][2] > nodes[v][2] && half[next] !== undefined) {
        half[v] = Math.max(half[v], half[next] - 0.25 * distance(nodes[v], nodes[next]));
      }
    }
  }
  const eased = (stroke) => (wide ** -12 + (share * stroke) ** -12) ** (-1 / 12);

  const along = new Map(); /* at the nodes of the outline */
  const joints = new Set(); /* where a thin stroke runs into a wide one */
  let from = 0;
  for (const { length: count } of piece) {
    const sides = slopes.slice(from, (from += count));
    const start = sides.map(({ ring }) => ring[0]);
    const lengths = sides.map(({ ring }) => distance(nodes[ring[0]], nodes[ring[1]]));
    const plain = start.map((v) => eased(half[v]));
    const before = (i) => (i + count - 1) % count;
    const sharp = sides.map(({ away }, i) => dot(away, sides[before(i)].away) < SMOOTH);
    sides.forEach(({ away }, i) => {
      const last = sides[before(i)].away;
      if (sharp[i] && last[0] * away[1] - last[1] * away[0] < 0) joints.add(start[i]);
    });

    start.forEach((v, i) => {
      let sum = plain[i];
      let weight = 1;
      if (!sharp[i]) {
        for (const step of [1, -1]) {
          let k = i;
          let far = 0;
          for (let n = 0; n < count; n++) {
            far += lengths[step > 0 ? k : before(k)];
            k = (k + count + step) % count;
            if (far > 3 * soft || joints.has(start[k])) break;
            const share_ =
              (Math.exp(-0.5 * (far / soft) ** 2) * (lengths[k] + lengths[before(k)])) /
              (lengths[i] + lengths[before(i)]);
            sum += plain[k] * share_;
            weight += share_;
            if (sharp[k]) break;
          }
        }
      }
      along.set(v, Math.min(sum / weight, 0.85 * half[v]));
    });
  }

  /* further in: as wide as at the nearest place on the edge */
  const atEnd = (v, other) => (joints.has(v) ? Math.min(along.get(v), along.get(other)) : along.get(v));
  return nodes.map((p, v) => {
    if (along.has(v)) return along.get(v);
    return touching[v].reduce((widest, { ring: [a, b] }) => {
      const [from_, to] = [nodes[a], nodes[b]];
      const length = distance(from_, to);
      const run = (p[0] - from_[0]) * (to[0] - from_[0]) + (p[1] - from_[1]) * (to[1] - from_[1]);
      const k = Math.min(1, Math.max(0, run / length / length));
      return Math.max(widest, atEnd(a, b) * (1 - k) + atEnd(b, a) * k);
    }, 0);
  });
}

/** Cuts one piece and adds its triangles to `solid`. A corner is [x, y, z, the way it faces, as an angle]. */
function cutPiece(piece, cut, solid) {
  const { nodes, slopes } = skeletonOf(piece);
  const touching = nodes.map(() => []);
  for (const slope of slopes) for (const v of slope.ring) touching[v].push(slope);
  const widths = widthsOf(piece, nodes, slopes, touching, cut);

  /* The way a slope faces at a node: that of its neighbours too, where the outline is a curve. */
  const wayAt = ({ away }, v) => {
    let x = 0;
    let y = 0;
    for (const other of touching[v]) {
      if (dot(other.away, away) <= SMOOTH) continue;
      x += other.away[0];
      y += other.away[1];
    }
    return Math.atan2(y, x);
  };
  /* Seen from the start the outline must lie exactly on the flat drawing, which is at z = 0. That of a wide stroke is
     there and that of a thin one a little nearer. So all that is nearer is drawn in toward the eye. */
  const fit = ([x, y, z, way]) => {
    const near = z + cut.wide;
    const k = cut.eye && near > 0 ? near / cut.eye[2] : 0;
    return [x + ((cut.eye?.[0] ?? 0) - x) * k, y + ((cut.eye?.[1] ?? 0) - y) * k, near, way];
  };
  const add = (list, a, b, c) => {
    const twice = turn(a, b, c);
    if (Math.abs(twice) > 1e-9) list.push(...(twice > 0 ? [a, b, c] : [a, c, b]));
  };

  /* Each slope is cut off where the face begins. The places where that happens, one after the other, are the outline
     of the face. */
  const places = new Map();
  const following = new Map();
  const own = solid.slope.length;
  for (const slope of slopes) {
    const { ring: around } = slope;
    const ring = [];
    const crossings = [];
    around.forEach((v, i) => {
      const next = around[(i + 1) % around.length];
      const [p, q] = [nodes[v], nodes[next]];
      const a = p[2] - widths[v];
      const b = q[2] - widths[next];
      if (a <= 0) ring.push([p[0], p[1], a, wayAt(slope, v)]);
      if (a <= 0 === b <= 0) return;
      const k = a / (a - b);
      const line = v < next ? `${v}_${next}` : `${next}_${v}`;
      if (!places.has(line)) places.set(line, [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]);
      ring.push([...places.get(line), 0, wayAt(slope, a <= 0 ? v : next)]);
      crossings.push({ line, leaves: a <= 0 });
    });
    crossings.forEach(({ line, leaves }, i) => {
      if (leaves) following.set(line, crossings[(i + 1) % crossings.length].line);
    });

    const fitted = ring.map(fit);
    const corners = earcut(fitted.flatMap(([x, y]) => [x, y])).map((k) => fitted[k]);
    for (let i = 0; i < corners.length; i += 3) add(solid.slope, ...corners.slice(i, i + 3));

    const [a, b] = fitted;
    const back = ([x, y, , way]) => [x, y, -cut.deep, way];
    solid.side.push(a, back(a), back(b), a, back(b), b);
  }
  lightSlivers(solid.slope, own, 4 * cut.fine);

  const loops = [];
  while (following.size) {
    const [start] = following.keys();
    const loop = [];
    let line = start;
    do {
      loop.push(places.get(line));
      const next = following.get(line);
      following.delete(line);
      line = next;
    } while (line !== start && following.has(line));
    if (line !== start) throw new Error('The outline of a face does not close');
    loops.push(loop.filter((p, i) => distance(p, loop[(i + 1) % loop.length]) > 1e-6));
  }
  const rings = loops.filter((loop) => loop.length > 2);
  const outer = rings.filter(
    (ring) => rings.filter((other) => other !== ring && isInside(ring[0], other)).length % 2 === 0,
  );
  for (const ring of outer) {
    const holes = rings.filter((other) => !outer.includes(other) && isInside(other[0], ring));
    const points = [ring, ...holes].flat();
    let count = ring.length;
    const begins = holes.map((hole) => (count += hole.length) - hole.length);
    const corners = earcut(points.flat(), begins).map((k) => fit([...points[k], 0, 0]));
    for (let i = 0; i < corners.length; i += 3) add(solid.face, ...corners.slice(i, i + 3));
  }
}

/* A sliver, thinner than any pixel, takes the light of the slope beside it. */
function lightSlivers(slope, from, thin) {
  const place = (p) =>
    p
      .slice(0, 3)
      .map((v) => v.toFixed(5))
      .join();
  const slivers = new Map(); /* where it starts, and which of its sides is the long one */
  for (let i = from; i < slope.length; i += 3) {
    const [a, b, c] = slope.slice(i, i + 3);
    const lengths = [distance(a, b), distance(b, c), distance(c, a)];
    const longest = Math.max(...lengths);
    if (Math.abs(turn(a, b, c)) / longest < thin && longest > 8 * thin) {
      slivers.set(i, lengths.indexOf(longest));
    }
  }
  for (const [i, k] of slivers) {
    const ends = [place(slope[i + k]), place(slope[i + ((k + 1) % 3)])];
    for (let j = from; j < slope.length; j += 3) {
      if (slivers.has(j)) continue;
      const places = slope.slice(j, j + 3).map(place);
      const [g, h] = ends.map((end) => places.indexOf(end));
      if (g < 0 || h < 0) continue;
      const [one, other] = [slope[j + g][3], slope[j + h][3]];
      const way = Math.atan2(Math.sin(one) + Math.sin(other), Math.cos(one) + Math.cos(other));
      for (let m = i; m < i + 3; m++) slope[m] = [...slope[m].slice(0, 3), way];
      break;
    }
  }
}

/* ---------- whole numbers ---------- */
/** The corners as whole numbers, each only once: those of the face, then of the slopes, then of the sides. */
function pack(solid, scale) {
  const corners = [];
  const triangles = [];
  const ends = [];
  for (const part of ['face', 'slope', 'side']) {
    const seen = new Map();
    for (const [x, y, z, way] of solid[part]) {
      const angle = part === 'face' ? 0 : (way / Math.PI) * 32767;
      const corner = [x * scale, y * scale, z * scale, angle].map(Math.round);
      const key = corner.join();
      if (!seen.has(key)) {
        seen.set(key, corners.length);
        corners.push(corner);
      }
      triangles.push(seen.get(key));
    }
    ends.push(corners.length);
  }
  if (corners.length > 65535 || corners.flat().some((v) => Math.abs(v) > 32767)) {
    throw new Error('Too large for whole numbers of two bytes');
  }
  return { corners, triangles, ends };
}

function cutLetters(paths, cut) {
  const solid = { face: [], slope: [], side: [] };
  for (const path of paths) for (const piece of piecesOf(path, cut.fine)) cutPiece(piece, cut, solid);
  return pack(solid, cut.scale);
}

/* What is near what went before becomes a small number, whatever its sign, and small numbers can be packed tightly:
   all low bytes, then all high ones. letters.js undoes it. */
const small = (difference) => {
  const v = (difference << 16) >> 16;
  return ((v << 1) ^ (v >> 15)) & 0xffff;
};
const bytesOf = (numbers) => [...numbers.map((v) => v & 255), ...numbers.map((v) => v >> 8)];

/** All that letters.js reads: the four numbers of every corner, each in a row of its own, then the triangles. */
function rowsOf(letters) {
  const rows = [0, 1, 2, 3].map((part) => {
    const row = letters.flatMap(({ corners }) => corners.map((corner) => corner[part]));
    return row.map((v, i) => small(v - (row[i - 1] ?? 0)));
  });
  rows.push(
    letters.flatMap(({ triangles }) => {
      let next = 0; /* the first corner that has not been used yet */
      return triangles.map((k) => {
        const difference = small(next - k);
        next = Math.max(next, k + 1);
        return difference;
      });
    }),
  );
  return Buffer.from(rows.flatMap(bytesOf));
}

const name = [
  ...read('../components/Wordmark.tsx')
    .split('const letters = [')[1]
    .split('];')[0]
    .matchAll(/'(M[^']+)'/g),
].map((match) => match[1]);
const cut = { name: cutLetters(name, CUTS.name) };
for (const [letter, path] of Object.entries(JSON.parse(read('title-outlines.json')))) {
  cut[letter] = cutLetters([path], CUTS.title);
}

const folder = '../scene/drawing/letters/';
const packed = gzipSync(rowsOf(Object.values(cut)), { level: 9 });
writeFileSync(at(`${folder}letters.bin`), packed);

const lines = (table) =>
  Object.entries(table)
    .map(([key, value]) => `    "${key}": ${JSON.stringify(value)}`)
    .join(',\n');
const cuts = Object.fromEntries(Object.entries(CUTS).map(([key, { scale, deep }]) => [key, { scale, deep }]));
const counts = Object.fromEntries(
  Object.entries(cut).map(([key, { ends, triangles }]) => [key, [...ends, triangles.length]]),
);
writeFileSync(
  at(`${folder}letters.json`),
  `{\n  "cuts": {\n${lines(cuts)}\n  },\n  "counts": {\n${lines(counts)}\n  }\n}\n`,
);
console.log(`${Object.keys(cut).length} cuts, ${(packed.length / 1024).toFixed(0)} KB`);
