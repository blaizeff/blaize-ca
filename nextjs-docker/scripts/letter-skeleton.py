"""The straight skeleton of one piece of a letter, for cut-letters.mjs, which calls this.

In, as JSON: rings of points, the outer one first, then the holes. Out: "corners", each [x, y, how far from the edge],
and "faces", one for every side of the outline, as lists of corners. CGAL gives the lines. The faces are found by
walking around them.
"""

import json
import math
import sys

import numpy as np
from compas_cgal._straight_skeleton_2 import create_interior_straight_skeleton_with_holes


def area(points):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, points[1:] + points[:1])) / 2


def main():
    rings = [np.array(ring, float, order="C") for ring in json.load(sys.stdin)]
    points, names, lines, _ = create_interior_straight_skeleton_with_holes(rings[0], rings[1:])

    # The same place is one corner.
    corners, known, corner_of = [], {}, {}
    for name, (x, y, _) in zip(names, points.tolist()):
        place = (round(x * 1e6), round(y * 1e6))
        if place not in known:
            known[place] = len(corners)
            corners.append([x, y, None])
        corner_of[name] = known[place]
    own = [corner_of[name] for name in names]  # the first ones are those of the rings, in their order

    neighbours = {}
    for a, b in lines.tolist():
        a, b = corner_of[a], corner_of[b]
        if a != b:
            neighbours.setdefault(a, set()).add(b)
            neighbours.setdefault(b, set()).add(a)

    def bearing(a, b):
        return math.atan2(corners[b][1] - corners[a][1], corners[b][0] - corners[a][0])

    around = {a: sorted(near, key=lambda b: bearing(a, b)) for a, near in neighbours.items()}

    for i in range(sum(len(ring) for ring in rings)):
        corners[own[i]][2] = 0.0

    faces, start = [], 0
    for ring in rings:
        for i in range(len(ring)):
            first, second = own[start + i], own[start + (i + 1) % len(ring)]
            face, a, b = [first], first, second
            while True:
                # At every corner the first line to the right of the way back: the face lies to the left.
                face.append(b)
                ways = around[b]
                a, b = b, ways[(ways.index(a) - 1) % len(ways)]
                if (a, b) == (first, second):
                    break
                if len(face) > 9999:
                    raise SystemExit("A face does not close")
            face.pop()
            faces.append(face)

            (px, py, _), (qx, qy, _) = corners[first], corners[second]
            length = math.hypot(qx - px, qy - py)
            for corner in (corners[k] for k in face):
                if corner[2] is None:
                    corner[2] = ((qx - px) * (corner[1] - py) - (qy - py) * (corner[0] - px)) / length
        start += len(ring)

    whole = sum(area(ring.tolist()) for ring in rings)
    filled = sum(area([corners[k] for k in face]) for face in faces)
    if abs(whole - filled) > 1e-6 * whole:
        raise SystemExit(f"The faces do not fill the letter: {filled} of {whole}")
    json.dump({"corners": corners, "faces": faces}, sys.stdout)


if __name__ == "__main__":
    main()
