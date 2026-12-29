"""Measures one recorded pass with the listening room's own analyzer (listen/analyze.py) and prints a short summary."""
import contextlib
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "listen"))
from analyze import analyze  # noqa: E402

# A whole-song recording holds only the stereo mix, so leave out notes whose part was not recorded on its own.
src = Path(sys.argv[1]) / "capture.json"
cap = json.loads(src.read_text())
cap["notes"] = [n for n in cap["notes"] if n["track"] in cap["tracks"]]
src.write_text(json.dumps(cap))
with contextlib.redirect_stdout(sys.stderr):
    m, tracks, stereo = analyze(Path(sys.argv[1]))
db = lambda x: round(float(20 * np.log10(max(1e-6, np.sqrt((x ** 2).mean())))), 1)
bar = int(m["rate"] * m["bpb"] * 60 / m["bpm"])
out = {"mix_peak": round(float(abs(stereo).max()), 2), "clipped_samples": int((abs(stereo) >= 1).sum()), "loudness_by_bar_db": [db(stereo[i * bar:(i + 1) * bar]) for i in range(m["bars"])], "parts": {}}
for k, x in tracks.items():
    p = {"loudness_db": db(x), "by_bar_db": [db(x[i * bar:(i + 1) * bar]) for i in range(m["bars"])]}
    if np.abs(x).max() > 1e-5:
        s = np.abs(np.fft.rfft(x)) ** 2
        f = np.fft.rfftfreq(len(x), 1 / m["rate"])
        t = s.sum() or 1
        p["energy_percent"] = {n: round(float(100 * s[(f >= a) & (f < b)].sum() / t)) for n, a, b in (("low", 0, 200), ("mid", 200, 2000), ("high", 2000, 24000))}
    cents = [abs(n["cents"]) for n in m["notes"] if n["track"] == k and "cents" in n]
    if cents:
        p["median_cents_off"] = round(float(np.median(cents)), 1)
    out["parts"][k] = p
late = [abs(t["ms"]) for t in m["timing"] if "ms" in t]
if late:
    out["drum_timing_ms"] = {"median": float(np.median(late)), "p95": round(float(np.percentile(late, 95)), 1)}
print(json.dumps(out))
