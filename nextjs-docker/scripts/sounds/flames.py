"""The flare, and the sweep of the words into the ember: made from recordings, not only cut out of them. One channel at
44.1 kHz."""

import numpy as np
from scipy import signal

from pieces import RATE, band, load

# Seconds from its beginning, and how loud the sweep is then, in dB, in each band of frequencies. It begins softly with
# the press of the button, is full after 0.7 s and dies away.
SWEEP_AT = [0, 0.08, 0.20, 0.35, 0.50, 0.60, 0.70, 0.80, 0.95, 1.15, 1.4, 1.7, 2.0, 2.3]
SWEEP = {
    (26, 70): [-60, -27, -18, -10, -5, -1, 3, 2, -1, -5, -8, -13, -21, -41],
    (70, 150): [-60, -30, -20, -11, -8, -5, -3, -4, -8, -15, -19, -24, -34, -54],
    (150, 400): [-60, -29, -19, -8, -6, -4, -3, -4, -8, -14, -18, -23, -34, -54],
    (400, 1200): [-60, -34, -24, -13, -10, -7, -6, -7, -12, -19, -24, -32, -44, -60],
    (1200, 3500): [-70, -46, -38, -29, -25, -21, -18, -20, -25, -31, -38, -46, -58, -70],
    (3500, 12000): [-80, -58, -50, -42, -38, -33, -29, -30, -34, -42, -50, -60, -70, -80],
}


def seconds(x, start, end=None):
    return x[int(start * RATE) : None if end is None else int(end * RATE)]


def fade(x, rise, fall):
    x = x.copy()
    n, m = max(1, int(rise * RATE)), max(1, int(fall * RATE))
    x[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 2
    x[-m:] *= (np.sin(np.linspace(0, np.pi / 2, m)) ** 2)[::-1]
    return x


def loudness(x, window):
    w = np.hanning(int(window * RATE))
    return np.sqrt(np.maximum(signal.fftconvolve(x * x, w / w.sum(), "same"), 1e-12))


def make_even(x, window):
    own = loudness(x, window)
    return x / np.maximum(own, own.max() * 0.05)


def to_peak(x):
    return x * 10 ** (-3 / 20) / np.abs(x).max()


def without(x, noise, much=2.2, floor=0.05):
    """Takes a steady noise out of a recording: in every band as much as the noise alone has there. The gain is smoothed
    in time and pitch, so that no single tones are left over: they are what sounds like water."""
    size, step = 1024, 128

    def spectrum(y):
        return signal.stft(y, RATE, nperseg=size, noverlap=size - step)[2]

    def smooth(y, bands, times):
        window = np.outer(np.hanning(bands), np.hanning(times))
        return signal.convolve2d(y, window / window.sum(), "same", "symm")

    x_spectrum = spectrum(x)
    noise_power = (np.abs(spectrum(noise)) ** 2).mean(1)[:, None]
    power = smooth(np.abs(x_spectrum) ** 2, 5, 7)
    gain = np.sqrt(np.maximum(1 - much * noise_power / (power + 1e-20), floor**2))
    gain = smooth(gain, 9, 9)
    return signal.istft(x_spectrum * gain, RATE, nperseg=size, noverlap=size - step)[1][: len(x)]


def make_flare(folder):
    """A stove lights: from its first moment, and without the gas that streams before and after it."""
    stove = load(folder, 513888)
    x = without(seconds(stove, 2.6, 4.6), noise=seconds(stove, 4.6, 6.0))
    begin = int((3.158 - 2.6) * RATE)
    x = band(x[begin : begin + int(0.95 * RATE)], 35)
    # it closes before the burner stands alone
    t = np.arange(len(x)) / RATE
    x = fade(x * np.where(t < 0.28, 1, np.exp(-(t - 0.28) / 0.17)), 0.006, 0.2)
    # its first knock is less of one
    x = x / np.maximum(loudness(x, 0.014), 0.03 * np.abs(x).max()) ** 0.35
    x = to_peak(fade(band(x, 32), 0.008, 0.2))
    return x * 10 ** (-0.5 / 20)


def make_sweep(folder):
    """A great slow swing through the air, over the breath of a fire."""
    n = int(2.9 * RATE)
    air = make_even(band(seconds(load(folder, 237980), 0.35), 28), 0.3)
    air = np.concatenate([air, air[::-1]])[:n]
    fire = make_even(band(seconds(load(folder, 483318), 14.2, 17.6), 28), 0.3)
    x = air + 0.5 * fire[:n]

    n = int(SWEEP_AT[-1] * RATE)
    t = np.arange(n) / RATE
    drawn = np.zeros(n)
    for limits, levels in SWEEP.items():
        only = signal.butter(2, limits, "band", fs=RATE, output="sos")
        part = signal.sosfiltfilt(only, x[: n + RATE // 2])[:n]
        drawn += part / loudness(part, 0.08) * 10 ** (np.interp(t, SWEEP_AT, levels) / 20)
    return to_peak(fade(drawn, 0.03, 0.4))[int(0.016 * RATE) :] * 10 ** (0.5 / 20)


def make(folder):
    return {"flare": [make_flare(folder)], "sweep": [make_sweep(folder)]}
