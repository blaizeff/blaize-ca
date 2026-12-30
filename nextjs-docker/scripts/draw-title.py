"""Measures the job title, and draws its letters as outlines: content/title.json and scripts/title-outlines.json.

    python3 scripts/draw-title.py

They come from the page's own font, at the weight in scene/drawing/marble/marble.json. Only the letters that the title
needs in either language are kept. "x" says where each one begins, in thousandths of an em. The stone letters are cut
from the outlines: run scripts/cut-letters.mjs afterwards.

Needed: fonttools, brotli, skia-pathops and uharfbuzz, and the font, which `npm run fonts` fetches. Run it again when
the title in content/site.ts changes, or the weight, or the letter-spacing of .role in styles/words.css.
"""

import io
import json
import re
from pathlib import Path

import uharfbuzz
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.removeOverlaps import removeOverlaps
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
SPACING = 0.002  # the letter-spacing of .role, in em


def titles():
    """{language: {"role": ..., "at": ...}}"""
    source = (ROOT / "content" / "site.ts").read_text()
    found = {key: re.findall(rf"^  {key}: '([^']+)'", source, re.M) for key in ("role", "at")}
    return {language: {key: found[key][i] for key in found} for i, language in enumerate(("en", "fr"))}


def main():
    weight = json.loads((ROOT / "scene" / "drawing" / "marble" / "marble.json").read_text())["weight"]
    font = instantiateVariableFont(TTFont(ROOT / "fonts" / "ClashGrotesk-Variable.woff2"), {"wght": weight})
    font.flavor = None
    em, names = font["head"].unitsPerEm, font.getBestCmap()
    texts = titles()
    letters = sorted({c for text in texts.values() for c in text["role"] + text["at"] if c != " "})
    removeOverlaps(font, [names[ord(c)] for c in letters])
    glyphs = font.getGlyphSet()

    def outline(letter):
        pen = SVGPathPen(glyphs, lambda value: str(round(value)))
        glyphs[names[ord(letter)]].draw(TransformPen(pen, (1000 / em, 0, 0, -1000 / em, 0, 0)))  # y down
        return pen.getCommands()

    file = io.BytesIO()
    font.save(file)
    shaper = uharfbuzz.Font(uharfbuzz.Face(file.getvalue()))

    def steps(text):
        """Where each letter begins, kerned, and where the last one ends, in em."""
        buffer = uharfbuzz.Buffer()
        buffer.add_str(text)
        buffer.guess_segment_properties()
        uharfbuzz.shape(shaper, buffer)
        assert len(buffer.glyph_positions) == len(text)
        x = [0]
        for position in buffer.glyph_positions:
            x.append(x[-1] + position.x_advance / em + SPACING)
        return x

    def places(text):
        return " ".join(str(round(1000 * x)) for x in steps(text)[:-1])

    line = font["hhea"]
    table = {
        "base": round(line.ascent / (line.ascent - line.descent), 5),
        "wide": {
            language: [round(steps(part)[-1], 4) for part in (text["role"], f"{text['role']} {text['at']}")]
            for language, text in texts.items()
        },
        "x": {language: {key: places(text[key]) for key in text} for language, text in texts.items()},
    }
    outlines = {letter: outline(letter) for letter in letters}
    for name, content in (("content/title.json", table), ("scripts/title-outlines.json", outlines)):
        (ROOT / name).write_text(json.dumps(content, ensure_ascii=False, indent=1) + "\n")
    print("".join(letters))


if __name__ == "__main__":
    main()
