"""Render the whole radio kit, or pass clip names without extensions."""
import os
import sys
import tempfile
from pathlib import Path

os.environ.setdefault("NUMBA_CACHE_DIR", str(Path(tempfile.gettempdir()) / "backpunk-numba"))
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt
from earshot import recipe

folder = Path(__file__).resolve().parent
output = folder.parent / "clips"
output.mkdir(exist_ok=True)
rate = 48000
# Voice takes, onset (seconds), receiver bandwidth and noise level.
mixes = {
    "radio_mutter": ("mutter", .15, 325, 1670, .027),
    "radio_clear": ("dispatch", .15, 290, 2270, .014),
    "radio_weak": ("dispatch", .15, 400, 1510, .046),
    "rescue_call": ("rescue", .13, 330, 1950, .021),
    "found_survivor": ("survivor", .34, 315, 1990, .018),
    "creature_warning": ("danger", .12, 340, 1860, .024),
}

def bandpass(x, low, high):
    return sosfilt(butter(3, [low, high], btype="bandpass", fs=rate, output="sos"), x)

def rms(x):
    return np.sqrt(np.mean(x*x))

def mic(stem, low, high):
    x, sr = sf.read(folder / (stem + ".flac"))
    assert sr == rate
    x = bandpass(x, 210, 3300)
    # Short room reflections before mic saturation.
    for delay, gain in [(461, .145), (1013, .09), (1667, .055)]:
        x[delay:] += gain * x[:-delay]
    x = np.tanh(.58 * x / rms(x))
    x = bandpass(x, low, high)
    x += .24 * bandpass(x, 620, 1040)
    return x / rms(x)

def render(name):
    spec = recipe.load(str(folder / (name + ".json")))
    stereo, _ = recipe.render(spec, seed=312)
    bed = stereo.mean(axis=1)
    if name in mixes:
        stem, delay, low, high, noise = mixes[name]
        voice = np.zeros_like(bed)
        offset = round(rate * delay)
        part = mic(stem, low, high)
        voice[offset:offset+len(part)] = part
        time = np.arange(len(voice)) / rate
        if name == "radio_weak":
            for center, width in [(.46,.054),(1.21,.075),(1.94,.085),(2.79,.048)]:
                voice *= 1 - .86 * np.exp(-((time-center)/width)**2)
            voice *= .84 + .15 * np.cos(time * 11.3)
        # Calibrate against the continuous hiss, excluding switching transients.
        reference = bed[round(.16*rate):round(.30*rate)]
        receiver = bed * noise / rms(reference)
        y = .55 * np.tanh((receiver + .101 * voice) / .55)
    else:
        y = bed * (.34 / np.max(np.abs(bed)))
    sf.write(output / (name + ".wav"), y, rate, subtype="PCM_16")

for name in sys.argv[1:] or sorted(p.stem for p in folder.glob("*.json")):
    render(name)
