"""Compare distinct drum attacks with the scheduled hits on the AudioContext clock."""
import numpy as np
from scipy.signal import find_peaks


def attacks(samples, rate):
    # Positive spectral changes, including new hits over decaying cymbals.
    hop = round(rate * .002)
    size = hop * 5
    padded = np.pad(samples, size//2)
    frames = np.lib.stride_tricks.sliding_window_view(padded, size)[::hop]
    previous = np.zeros(size//2 + 1)
    flux = []
    for i in range(0, len(frames), 512):
        mag = np.abs(np.fft.rfft(frames[i:i+512] * np.hanning(size)))
        diff = np.diff(mag, axis=0, prepend=previous[None,:])
        flux.extend(np.linalg.norm(np.maximum(diff, 0), axis=1))
        previous = mag[-1]
    threshold = max(.001, np.max(flux)*.025)
    peaks = find_peaks(np.r_[0,flux,0], prominence=threshold, distance=10)[0] - 1
    return peaks * hop / rate


def measure(samples, rate, targets):
    # Treat close flams and simultaneous kit hits as a single attack.
    groups = []
    for t in sorted(targets):
        if not groups or t - groups[-1] > .023:
            groups.append(t)
    events = []
    remaining = list(attacks(samples, rate))
    for t in groups:
        event = {'at': t}
        if remaining:
            hit = min(remaining, key=lambda x: abs(t-x))
            if abs(hit-t) <= .04:
                event.update(heard=float(hit), ms=round(float((hit-t)*1000),1))
                remaining.remove(hit)
        events.append(event)
    return events
