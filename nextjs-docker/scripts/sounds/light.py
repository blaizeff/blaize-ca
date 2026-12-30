"""What catches fire, what is missing, and the air of the copying, in two channels at 48 kHz: layers of whole recordings,
each with its own beginning and its own dying away, in one recorded room.

Nothing is played faster or slower, nothing is cut off, no noise is taken out and no limiter is used: only levels, gentle
filters and slow fades. The layers of a take are laid with their loudest moments upon each other."""

import subprocess

import numpy as np
from scipy import signal

RATE = 48000

# A burning torch goes past the microphone, again and again: from, to.
TORCH = [(18.30, 20.1), (22.25, 23.9), (25.15, 26.8), (12.05, 13.5), (7.25, 8.95), (4.62, 6.3)]


def load(folder, file, start=0, end=None):
    decoded = subprocess.run(
        ["ffmpeg", "-v", "error", "-nostdin", "-i", folder / file]
        + ["-ac", "2", "-ar", str(RATE), "-f", "f32le", "-"],
        capture_output=True,
        check=True,
    ).stdout
    x = np.frombuffer(decoded, np.float32).astype(float).reshape(-1, 2)
    return x[int(start * RATE) : None if end is None else int(end * RATE)].copy()


def band(x, low=0, high=0, order=1):
    if low:
        x = signal.sosfilt(signal.butter(order, low, "high", fs=RATE, output="sos"), x, axis=0)
    if high:
        x = signal.sosfilt(signal.butter(order, high, "low", fs=RATE, output="sos"), x, axis=0)
    return x


def loudness(x, window=0.04):
    w = np.hanning(int(window * RATE))
    return np.sqrt(np.maximum(signal.fftconvolve((x * x).sum(1) / 2, w / w.sum(), "same"), 1e-14))


def fade(x, rise, fall):
    """Begins and ends in silence, without a corner."""
    x = x.copy()
    n, m = max(1, int(rise * RATE)), max(1, int(fall * RATE))
    x[:n] *= np.sin(np.linspace(0, np.pi / 2, n))[:, None] ** 2
    x[-m:] *= (np.sin(np.linspace(0, np.pi / 2, m))[:, None] ** 2)[::-1]
    return x


def die_away(x, hold, time):
    """Helps it to: evenly, in dB, from `hold` seconds after its loudest on."""
    t = np.maximum(np.arange(len(x)) / RATE - loudness(x).argmax() / RATE - hold, 0)
    return x * np.exp(-t * t / (t + 0.15) / time)[:, None]


def at_level(x, level):
    return x * (10 ** (level / 20) / loudness(x).max())


def lay(layers, lead, length):
    """Lays them upon each other.
    layers: [(sound, how much later than the others it is loudest), …]. lead: seconds before the loudest moment."""
    out = np.zeros((int(length * RATE), 2))
    for x, later in layers:
        start = int((lead + later) * RATE) - int(loudness(x).argmax())
        if start < 0:
            x = fade(x[-start:], 0.03, 0.01)
            start = 0
        end = min(len(out), start + len(x))
        out[start:end] += x[: end - start]
    return out


def to_peak(x):
    """-3 dB, measured between the samples too."""
    return x * 10 ** (-3 / 20) / np.abs(signal.resample_poly(x, 4, 1, axis=0)).max()


def without_silence(x):
    own = loudness(x)
    return x[: len(x) - int(np.argmax(own[::-1] > own.max() * 10 ** (-66 / 20)))]


def echo_of(folder):
    """A living room as it was recorded, short and warm. What reaches the ear directly is left out: that is the sound
    itself."""
    x = load(folder, "172677.ogg")
    direct = int(np.abs(x).sum(1).argmax())
    x = band(x[direct + int(0.004 * RATE) :], 140, 5200)
    return fade(x, 0.002, 0.06) / np.sqrt((x**2).sum() / 2)


def add_room(x, amount, echo):
    x = np.concatenate([x, np.zeros((len(echo), 2))])
    wet = [signal.fftconvolve(x[:, side], echo[:, side])[: len(x)] for side in (0, 1)]
    return x + amount * np.stack(wet, 1)


def make_fires(folder, echo):
    """light: the main button and the flame itself. lick: a phrase, smaller."""
    burning = fade(band(load(folder, "883878.ogg", 0.50, 2.25), 45), 0.25, 0.7)
    air = band(load(folder, "475879.ogg"), 2600, 0, 2)
    torches = [band(load(folder, "483322.ogg", *part), 70, 6500) for part in TORCH]
    # a bonfire, a fireplace, a grill, each at the moment it catches
    catching = [("186374.ogg", 1.28, 2.5), ("883878.ogg", 0, 1.2), ("883877.ogg",)]
    bodies = [band(load(folder, *part), 32, 420) for part in catching]

    light = []
    for torch, body in zip(torches[:3], bodies):
        layers = [
            (at_level(die_away(torch, 0.12, 0.42), 0), 0.02),
            (at_level(die_away(body, 0.15, 0.35), 2), 0),
            (at_level(burning, -21), 0.55),
            (at_level(air, -25), 0.05),
        ]
        x = add_room(lay(layers, 0.16, 2.3), 0.22, echo)
        light.append(to_peak(without_silence(fade(x, 0.045, 0.9))))

    lick = []
    for torch, body in zip(torches[3:], bodies):
        layers = [
            (at_level(die_away(torch, 0.08, 0.26), 0), 0),
            (at_level(die_away(body, 0.08, 0.2), -7), 0),
            (at_level(burning, -24), 0.45),
            (at_level(die_away(air, 0, 0.2), -24), 0.03),
        ]
        x = add_room(lay(layers, 0.13, 1.35), 0.26, echo)
        lick.append(to_peak(without_silence(fade(x, 0.035, 0.6))))

    return {
        "light": [x * 10 ** (-1.9 / 20) for x in light],
        "lick": [x * 10 ** (-4.3 / 20) for x in lick],
    }


def make_missing(folder, echo):
    """Two muted low notes of an upright piano, felt under the strings."""

    def note(name, length, high):
        x = load(folder, f"Player_vl1_rr1_{name}.flac")
        own = loudness(x, 0.01)
        begin = max(0, int(np.argmax(own > own.max() * 0.1)) - int(0.012 * RATE))
        x = x[begin:][: int(length * RATE)]
        return fade(band(x, 60, high, 2), 0.012, length * 0.62)

    first, second = note("F2", 0.15, 620), note("Ds2", 0.25, 560)
    later = int(0.145 * RATE)
    x = np.zeros((max(len(first), later + len(second)), 2))
    x[: len(first)] += at_level(first, 0)
    x[later : later + len(second)] += at_level(second, -2.5)
    return to_peak(fade(add_room(x, 0.15, echo)[: int(0.395 * RATE)], 0.001, 0.06))


def make_lift(folder):
    """One breath of a pump, whole and wide, with the swing of something larger under it."""
    layers = [
        (band(at_level(load(folder, "701104.ogg", 0.27, 2.0), 0), 240, 3400), 0),
        (at_level(band(load(folder, "742833.ogg"), 90, 1400), -3), -0.02),
    ]
    return to_peak(without_silence(fade(lay(layers, 0.20, 1.3), 0.05, 0.7)))


def make(folder):
    echo = echo_of(folder)
    return {**make_fires(folder, echo), "miss": [make_missing(folder, echo)], "lift": [make_lift(folder)]}
