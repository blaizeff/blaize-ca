"""The sounds that are simply cut out of a recording, in one channel at 44.1 kHz."""

import subprocess
from typing import NamedTuple

import numpy as np
from scipy import signal

RATE = 44100


class Cut(NamedTuple):
    """One piece of a recording. Times are in seconds, low and high cut in Hz."""

    recording: int
    start: float
    end: float
    speed: float  # below 1: lower and longer
    low: float
    high: float  # 0: none
    fade_in: float
    fade_out: float
    room: float  # 0 to 1


# Several cuts under one name are takes of the same thing: the page never plays the same one twice in a row.
PIECES = {
    # burning paper drifts past
    "passing": [Cut(242721, 2.15, 4.75, 1.18, 45, 1500, 0.35, 0.9, 0)],
    # a box burns
    "cardboard": [Cut(412558, 0.22, 1.6, 0.85, 45, 5000, 0.10, 0.8, 0.08)],
    # distant thunder
    "thunder": [Cut(581124, 0.52, 2.6, 0.8, 35, 900, 0.04, 1.2, 0)],
    # a marching drum
    "march": [Cut(154685, 0.118, 0.9, 0.62, 32, 1200, 0.001, 0.5, 0.10)],
    # the draught of a stove behind its door: the rush
    "stove": [Cut(611001, 21.6, 26.4, 1, 50, 700, 0, 0, 0)],
    # a fingernail on a table
    "nail": [Cut(490300, at - 0.01, at + 0.12, 1, 200, 0, 0.003, 0.07, 0) for at in (8.43, 8.62, 8.815)],
}
# These go round and round without a seam.
LOOPS = {"stove"}
# These get overtones, see warm(): how much.
WARMTH = {"thunder": 1.6, "march": 1.6}
# The echo of one small stone chamber.
ROOM = 585740


def load(folder, number):
    decoded = subprocess.run(
        ["ffmpeg", "-v", "error", "-nostdin", "-i", folder / f"{number}.ogg"]
        + ["-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"],
        capture_output=True,
        check=True,
    ).stdout
    return np.frombuffer(decoded, np.float32).astype(float)


def band(x, low, high=0):
    x = signal.sosfilt(signal.butter(2, low, "high", fs=RATE, output="sos"), x)
    return signal.sosfilt(signal.butter(2, high, "low", fs=RATE, output="sos"), x) if high else x


def to_peak(x):
    """Every piece is brought to the same peak, -3 dB."""
    return x * (10 ** (-3 / 20) / np.abs(x).max())


def echo_of(folder):
    x = load(folder, ROOM)[: int(0.42 * RATE)]
    x = x[np.argmax(np.abs(x)) :]
    x = band(x, 220, 4200) * np.linspace(1, 0, len(x)) ** 1.5  # no bass goes into the room
    x /= np.sqrt((x**2).sum())
    return x


def close_loop(x):
    """Its end runs into its beginning at equal power, and it goes on a little beyond both ends for the decoder's sake."""
    n = int(0.8 * RATE)
    window = np.hanning(RATE) / np.hanning(RATE).sum()
    rise = np.sqrt(np.linspace(0, 1, n))
    loudness = np.sqrt(signal.fftconvolve(x * x, window, "same"))
    x = x / (loudness / loudness.mean())
    x = np.concatenate([x[:n] * rise + x[-n:] * rise[::-1], x[n:-n]])
    more = int(0.1 * RATE)
    return np.concatenate([x[-more:], x, x[:more]])


def add_room(x, amount, echo):
    x = np.concatenate([x, np.zeros(len(echo))])
    wet = signal.fftconvolve(x, echo)[: len(x)]
    x = x + wet * amount * np.sqrt((x**2).sum() / (wet**2).sum())
    # it ends where nothing louder than a four hundredth of it follows
    still_to_come = np.maximum.accumulate(np.abs(x[::-1]))[::-1]
    x = x[: np.argmax(still_to_come < still_to_come[0] * 0.0025) or len(x)]
    n = int(0.02 * RATE)
    x[-n:] *= np.linspace(1, 0, n)
    return x


def warm(x, amount):
    """What a loudspeaker does when it is driven: the deepest tones get overtones between 100 and 250 Hz, and are still
    made out on a laptop, which gives nothing of the deep itself."""
    return to_peak(band(np.tanh(amount * x + 0.35) - np.tanh(0.35), 30, 1200))


def make_piece(name, cut, folder, echo):
    x = load(folder, cut.recording)
    x = x[int(cut.start * RATE) : int(cut.end * RATE)]
    if name in LOOPS:
        return to_peak(close_loop(band(x, cut.low, cut.high)))
    if cut.speed != 1:
        x = signal.resample_poly(x, 1000, int(round(1000 * cut.speed)))
    x = band(np.concatenate([x, np.zeros(int(0.03 * RATE))]), cut.low, cut.high)
    n = max(1, int(cut.fade_in * RATE))
    x[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2
    n = max(1, int(cut.fade_out * RATE))
    x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    if cut.room:
        x = add_room(x, cut.room, echo)
    x = to_peak(x)
    return warm(x, WARMTH[name]) if name in WARMTH else x


def make(folder):
    echo = echo_of(folder)
    return {name: [make_piece(name, cut, folder, echo) for cut in cuts] for name, cuts in PIECES.items()}
