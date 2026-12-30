"""Makes the free version of the sounds, sound/free: two files, and ember.json, which says where each sound lies in them.

    python3 scripts/sounds/cut.py <folder with the recordings>

The recordings are not in the repository. licenses/sounds.md lists the page of each. What is needed is the preview that
the page on Freesound plays (Ogg Vorbis, high quality), saved under its number: 412558.ogg. The two notes of the piano
keep their names: Player_vl1_rr1_F2.flac and Player_vl1_rr1_Ds2.flac.

Also needed: numpy, scipy and an ffmpeg with the encoder aac_at, which only exists on a Mac.

Where the sounds come from: pieces.py, flames.py and light.py. How loud and when each one is played is not said here but
in scene/sound/moments.js.
"""

import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from scipy import signal

import flames
import light
import pieces

RATE = 48000
TARGET = Path(__file__).resolve().parent.parent.parent / "sound" / "free"

# What lies in the two files, in the order in which it can first be heard. What lights up answers the Sound button, so it
# comes first and does not wait for the rest. The second file has one channel: the page itself puts those left or right.
FILES = [
    ("ember-1", 2, 2, ["light", "lick", "nail", "lift", "miss"]),
    ("ember-2", 1, 3, ["stove", "flare", "passing", "cardboard", "thunder", "march", "sweep"]),
]

MARK_AT = int(0.04 * RATE)
GAP = int(0.05 * RATE)


def two_channels(x):
    x = signal.resample_poly(x, 160, 147)  # from 44.1 to 48 kHz
    return np.stack([x, x], 1)


def level_out(takes):
    """Takes of the same thing are equally loud, on a loudspeaker and on a laptop, which has no bass."""
    without_bass = signal.butter(2, 150, "high", fs=RATE, output="sos")
    energy = [
        ((x**2).sum() * (signal.sosfilt(without_bass, x, axis=0) ** 2).sum()) ** 0.25 for x in takes
    ]
    least = min(energy)
    return [x * least / own for x, own in zip(takes, energy)]


def encode(samples, channels, quality, name):
    """The file has its fingerprint in its name, so browsers can keep it for good."""
    sound = TARGET / f"{name}.m4a"
    with tempfile.NamedTemporaryFile(suffix=".f32") as raw:
        samples.astype(np.float32).tofile(raw.name)
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", str(channels), "-i", raw.name]
            + ["-c:a", "aac_at", "-aac_at_mode", "vbr", "-q:a", str(quality), "-aac_at_quality", "0"]
            + ["-map_metadata", "-1", "-fflags", "+bitexact", "-movflags", "+faststart", sound],
            check=True,
        )
    sha256 = hashlib.sha256(sound.read_bytes()).hexdigest()
    return sound.rename(TARGET / f"{name}.{sha256[:16]}.m4a"), sha256


def make_file(sounds, name, channels, quality):
    # The mark. Decoders put a little silence in front, each its own: the page looks for the mark and knows how much.
    mark = np.zeros((int(0.12 * RATE), 2))
    mark[MARK_AT : MARK_AT + 40] = 0.8 * np.hanning(40)[:, None]

    parts = [mark]
    length = len(mark)
    table = {}
    for sound, takes in sounds.items():
        table[sound] = []
        for x in level_out(takes) if len(takes) > 1 else takes:
            table[sound].append([round(length / RATE, 6), round(len(x) / RATE, 6)])
            parts += [x, np.zeros((GAP, 2))]
            length += len(x) + GAP

    file, sha256 = encode(np.concatenate(parts)[:, :channels], channels, quality, name)
    print(f"{file.name}: {length / RATE:.1f} s, {file.stat().st_size / 1024:.0f} KB")
    return {"file": file.name, "sha256": sha256, "mark": round((MARK_AT + 20) / RATE, 6), "at": table}


def main(folder):
    sounds = {**pieces.make(folder), **flames.make(folder)}
    sounds = {name: [two_channels(x) for x in takes] for name, takes in sounds.items()}
    sounds |= light.make(folder)

    TARGET.mkdir(parents=True, exist_ok=True)
    for old in TARGET.glob("ember-*.m4a"):
        old.unlink()
    files = [
        make_file({sound: sounds[sound] for sound in names}, name, channels, quality)
        for name, channels, quality, names in FILES
    ]
    (TARGET / "ember.json").write_text(json.dumps(files, separators=(",", ":")))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
