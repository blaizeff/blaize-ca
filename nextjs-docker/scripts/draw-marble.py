"""Draws the marble that the name and the job title are sawn from: scene/drawing/marble/slab.webp, the stone, and
ink.webp, how much of it stands round every point.

    python3 scripts/draw-marble.py

One slab lies under the whole name. Below it, in the same picture, is a strip for the job title. Everything is worked
out here: no photograph and no scan is in it.

Needed: numpy, scipy, pillow and svgpathtools. Run it again when the letters in components/Wordmark.tsx change, or one
of these values in marble.json:

    white    the plain stone                             wisps    how many veins there are
    cloud    a colour, and how strong it is              seed     how they are strewn
    smoke    the same, for the haze round the veins      mean     the middle tone of the name, and
    vein     the same, for the veins themselves          title    that of the strip. This script writes both.

The others are read by the scene and the page, so a change shows at once: light, how bright the night's own light is;
sheen, the reflections; fire, the light of the flame; asleep, how much of its middle tone the name has before there is
a fire; weight, that of the job title. After a change of the weight run scripts/draw-title.py, then
scripts/cut-letters.mjs.
"""

import json
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree
from svgpathtools import parse_path

ROOT = Path(__file__).resolve().parent.parent
MARBLE = ROOT / "scene" / "drawing" / "marble"

# The part of the name's own units that the slab covers, and its points. The same as SLAB in marble.js.
LEFT, TOP, RIGHT, BOTTOM = -7, -7, 167, 60.4
ACROSS, DOWN, STRIP = 2048, 792, 128
DENSITY = ACROSS / (RIGHT - LEFT)  # points to one unit

# The way the veins run, up to the right.
ALONG = np.radians(-27)


def blur(picture, units):
    return ndimage.gaussian_filter(picture, units * DENSITY)


# ---------- the letters ----------
def insides():
    """For each letter how far inside it every point is, in units. 0 is outside."""
    source = (ROOT / "components" / "Wordmark.tsx").read_text()
    outlines = re.findall(r"'(M[^']+)'", source.split("const letters = [")[1].split("];")[0])
    size = (ACROSS * 2, DOWN * 2)
    result = []
    for outline in outlines:
        inside = np.zeros(size[::-1], bool)
        for part in parse_path(outline).continuous_subpaths():
            points = []
            for segment in part:
                straight = type(segment).__name__ == "Line"
                points += [segment.point(t) for t in ([0] if straight else np.linspace(0, 1, 24, endpoint=False))]
            shape = Image.new("1", size)
            corners = [((p.real - LEFT) * DENSITY * 2, (p.imag - TOP) * DENSITY * 2) for p in points]
            ImageDraw.Draw(shape).polygon(corners, fill=1)
            inside ^= np.asarray(shape)
        depth = ndimage.distance_transform_edt(inside) / DENSITY / 2
        result.append(depth[1::2, 1::2].astype(np.float32))
    return np.array(result)


def draw_ink(depth):
    """How much stone stands round a point, which is the shade in the corners."""
    stone = (depth > 0).astype(float)
    around = 0.5 * blur(stone, 2.2) + 0.5 * blur(stone, 5.5)
    picture = Image.fromarray((around.clip(0, 1) * 255 + 0.5).astype(np.uint8))
    picture.resize((ACROSS // 4, DOWN // 4), Image.BOX).save(MARBLE / "ink.webp", quality=90, method=6)


# ---------- chance ----------
def noise(x, y, size, seed, length=1.0):
    """Soft, about -1 to 1, drawn out along the veins."""
    c, s = np.cos(ALONG), np.sin(ALONG)
    grid = np.random.default_rng(seed).random((256, 256)) - 0.5
    at = [(y * c - x * s) / size + 90, (x * c + y * s) / size / length + 60]
    return ndimage.map_coordinates(grid, at, order=3, mode="grid-wrap") * 2


def wander(chance, count, step, *waves):
    """A smooth random line of so many points, made of waves: (how long, how strong)."""
    line = np.zeros(count)
    for length, strength in waves:
        knots = chance.normal(size=int(count * step / length) + 5)
        at = np.arange(count) * step / length + 1 + chance.random()
        line += strength * ndimage.map_coordinates(knots, [at], order=3, mode="nearest")
    return line


# ---------- the veins ----------
class Wisps:
    """Short soft veins: they come up out of the white, get wider and narrower, and are gone again."""

    STEP = 0.22

    def __init__(self, seed):
        self.chance = np.random.default_rng(seed)
        self.lines = []  # (points, width, how much of it there is, whether it is a fine one)

    def grow(self, x, y, turn, length, width, fine):
        chance, step = self.chance, self.STEP
        count = max(12, int(length / step))
        way = ALONG + turn + np.radians(wander(chance, count, step, (22, 13), (6, 9), (1.8, 4)))
        points = np.stack([x + np.cumsum(np.cos(way)) * step, y + np.cumsum(np.sin(way)) * step], 1)
        widths = width * np.exp(wander(chance, count, step, (7, 0.5), (2, 0.3))).clip(0.2, 2.2)
        comes_and_goes = np.sin(np.pi * np.linspace(0, 1, count)) ** 0.8
        amount = comes_and_goes * np.clip(0.62 + wander(chance, count, step, (8, 0.5), (2.4, 0.28)), 0, 1.15)
        self.lines.append((points, widths, amount, fine))
        return points

    def draw(self, x, y):
        """How much vein there is at every point. Soft at the sides, a little darker in the middle."""
        # Stone is made of grains: no line in it is drawn with a pen.
        grainy_x = x + 0.045 * noise(x, y, 0.55, 71) + 0.0315 * noise(x, y, 0.22, 72)
        grainy_y = y + 0.045 * noise(x, y, 0.55, 73) + 0.0315 * noise(x, y, 0.22, 74)
        places = np.stack([grainy_x.ravel(), grainy_y.ravel()], 1)
        strong, fine = np.zeros(x.shape), np.zeros(x.shape)
        for points, widths, amount, is_fine in self.lines:
            between = np.linspace(0, len(points) - 1, len(points) * 6)

            def closer(values):
                return ndimage.map_coordinates(values, [between], order=1)

            width = np.maximum(closer(ndimage.gaussian_filter1d(widths, 3)), 1.1 / DENSITY)
            much = closer(ndimage.gaussian_filter1d(amount, 3))
            tree = cKDTree(np.stack([closer(points[:, 0]), closer(points[:, 1])], 1))
            far, nearest = tree.query(places, distance_upper_bound=3 * width.max())
            hit = np.isfinite(far)
            far, nearest = far[hit], nearest[hit]
            ratio = far / width[nearest]
            body = 0.66 * np.exp(-(ratio**2)) + 0.34 * np.exp(-((far / (0.40 * width[nearest])) ** 2))
            # Where two run together they do not add up.
            layer = (fine if is_fine else strong).ravel()
            layer[hit] = np.maximum(layer[hit], much[nearest] * body)
        uneven = 1 + 0.30 * noise(x, y, 0.72, 75, 2.4) + 0.20 * noise(x, y, 0.225, 76, 1.8)
        return (strong + 0.7 * fine) * uneven.clip(0.3, 1.3)


def draw_veins(seed, wisps, x, y):
    """The veins, and the smoke round them."""
    veins = Wisps(seed)
    chance = veins.chance

    # strewn, never two close together
    apart = 150 / np.sqrt(wisps) / 1.35
    starts = []
    while len(starts) < wisps:
        start = (chance.uniform(LEFT, RIGHT), chance.uniform(TOP, BOTTOM))
        if all(np.hypot(start[0] - other[0], (start[1] - other[1]) * 1.4) > apart for other in starts):
            starts.append(start)

    for i, start in enumerate(starts):
        turn = np.radians(chance.normal(0, 14))
        length = chance.uniform(9, 26)
        points = veins.grow(*start, turn, length, chance.choice([0.26, 0.17, 0.10]), i % 3 == 0)
        if chance.random() < 0.55:
            fork = chance.integers(len(points) // 4, len(points) // 2)
            aside = np.radians(chance.choice((-1, 1)) * chance.uniform(14, 24))
            veins.grow(*points[fork], turn + aside, length * 0.5, 0.12, True)

    line = veins.draw(x, y)
    uneven = (0.55 + 0.75 * noise(x, y, 2.6, seed + 5, 1.8)).clip(0, 1.6)
    smoke = blur(line, 0.9) * 2.4 * uneven + 0.55 * blur(line, 2.6) * 2.6
    return blur(line, 0.17), 0.62 * np.tanh(smoke / 0.62)


# ---------- the stone ----------
def mix(a, b, share):
    return a + (np.array(b) - a) * np.clip(share, 0, 1)[..., None]


def draw_slab(look, x, y):
    clouds = 0.6 * noise(x, y, 17, 3, 1.9) + 0.3 * noise(x, y, 6, 4, 2) + 0.12 * noise(x, y, 2.2, 5, 1.6)
    line, smoke = draw_veins(look["seed"], look["wisps"], x, y)
    (cloud, cloudy), (haze, hazy), (vein, veined) = look["cloud"], look["smoke"], look["vein"]
    stone = mix(np.ones((*x.shape, 3)) * look["white"], cloud, cloudy * (clouds * 0.9 + 0.18))
    return mix(mix(stone, haze, hazy * smoke), vein, veined * line)


def draw_strip(look, x, y):
    """For the title: clouded, without veins."""
    clouds = 0.5 + 0.5 * noise(x[:STRIP], y[:STRIP], 9, 13, 2.2)
    return mix(np.ones((STRIP, ACROSS, 3)) * look["white"], look["cloud"][0], 0.5 * clouds * clouds)


def main():
    table = MARBLE / "marble.json"
    look = json.loads(table.read_text())
    depth = insides().max(0)
    draw_ink(depth)

    y, x = np.mgrid[0:DOWN, 0:ACROSS]
    x, y = x / DENSITY + LEFT, y / DENSITY + TOP
    slab, strip = draw_slab(look, x, y), draw_strip(look, x, y)
    picture = Image.fromarray((np.concatenate([slab, strip]).clip(0, 1) * 255 + 0.5).astype(np.uint8))
    picture.save(MARBLE / "slab.webp", quality=93, method=6, use_sharp_yuv=True)

    look["mean"] = [round(float(part), 3) for part in slab[depth > 0].mean(0)]
    look["title"] = [round(float(part), 3) for part in strip.mean((0, 1))]
    rows = ",\n".join(f'  "{key}": {json.dumps(value)}' for key, value in look.items())
    table.write_text("{\n" + rows + "\n}\n")
    for name in ("slab.webp", "ink.webp"):
        print(f"{name}: {(MARBLE / name).stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
