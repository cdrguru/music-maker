"""Local speech worker. One JSON request per line on stdin, one JSON answer per line on stdout. Nothing leaves this Mac."""
import base64, io, json, os, sys

os.environ.setdefault("HF_HUB_OFFLINE", "1")  # only models already on disk
out = os.fdopen(os.dup(1), "w")
os.dup2(2, 1)  # libraries that print cannot break the protocol
import numpy as np
import soundfile as sf

STT, VOICE = sys.argv[1], sys.argv[2]
PROMPT = "Upright bass, jazz drummer, strings, half as busy, last two bars, undo that, drop everyone out except me, second chord, restore the groove."
stt = tts = None


def say(o):
    out.write(json.dumps(o) + "\n")
    out.flush()


def load_stt():
    global stt
    from faster_whisper import WhisperModel
    for dev, kind in (("mps", "default"), ("cpu", "int8")):
        try:
            m = WhisperModel(STT, device=dev, compute_type=kind, local_files_only=True, cpu_threads=6)
            list(m.transcribe(np.zeros(16000, "float32"), beam_size=1)[0])
            stt = m
            return dev
        except Exception as e:
            err = e
    raise err


def load_tts():
    global tts
    from mlx_audio.tts import load
    tts = load("mlx-community/ZONOS3-Mini")
    next(tts.generate(text="Ready.", voice=VOICE))


def transcribe(req):
    a, sr = sf.read(io.BytesIO(base64.b64decode(req["wav"])), dtype="float32", always_2d=True)
    a = a.mean(axis=1)
    if sr != 16000:
        import math
        from scipy.signal import resample_poly
        g = math.gcd(sr, 16000)
        a = resample_poly(a, 16000 // g, sr // g).astype("float32")
    segs, _ = stt.transcribe(a, beam_size=1, vad_filter=True, initial_prompt=PROMPT, condition_on_previous_text=False)
    text = " ".join(s.text.strip() for s in segs if s.no_speech_prob < 0.6 and s.avg_logprob > -1.0).strip()
    return {"text": "" if text.lower().rstrip(".") in PROMPT.lower() and len(text) > 60 else text}


def speak(req):
    parts = [np.asarray(r.audio).reshape(-1) for r in tts.generate(text=req["text"], voice=req.get("voice") or VOICE)]
    b = io.BytesIO()
    sf.write(b, np.concatenate(parts), tts.sample_rate, format="WAV", subtype="PCM_16")
    return {"wav": base64.b64encode(b.getvalue()).decode()}


def stretch(x, n, sr):
    """Fit x into n samples at the same pitch (WSOLA)."""
    if n <= 0 or len(x) < 2048 or abs(len(x) - n) < 32:
        return np.interp(np.linspace(0, len(x) - 1, max(n, 1)), np.arange(len(x)), x).astype("float32") if len(x) > 1 else np.zeros(max(n, 1), "float32")
    size, hop, seek = 1024, 512, 300
    win = np.hanning(size + 1)[:size].astype("float32")
    src = np.pad(x, (0, size + seek + hop))
    out = np.zeros(n + size, "float32"); norm = np.zeros(n + size, "float32")
    ratio, want = len(x) / n, None
    for at in range(0, n, hop):
        p = int(at * ratio)
        if want is not None:
            a, b = max(0, p - seek), min(len(src) - size, p + seek)
            if b > a:
                seg = np.lib.stride_tricks.sliding_window_view(src[a:b + size], size)[::4]
                score = seg @ want / (np.linalg.norm(seg, axis=1) + 1e-6)
                p = a + 4 * int(np.argmax(score))
        out[at:at + size] += src[p:p + size] * win; norm[at:at + size] += win
        want = src[p + hop:p + hop + size]
    return (out / np.maximum(norm, 1e-3))[:n]


def rap(req):
    """Say each line, find its words, and pull them onto sixteenths with the rhyme on the last beat."""
    sr = tts.sample_rate
    beat = 60 / req["bpm"]; span = req["bpb"] * req["barsPerLine"]; line_n = int(round(span * beat * sr))
    full = np.zeros(int(round(line_n * len(req["lines"]))), "float32"); onsets = []
    for i, text in enumerate(req["lines"]):
        if not text.strip():
            onsets.append([]); continue
        a = np.concatenate([np.asarray(r.audio).reshape(-1) for r in tts.generate(text=text, voice=req["voice"])]).astype("float32")
        env = np.sqrt(np.convolve(a * a, np.ones(441) / 441, "same")); live = np.flatnonzero(env > max(0.004, env.max() * 0.03))
        a = a[max(0, live[0] - 200):live[-1] + 1200] if len(live) else a
        starts = []
        if stt is not None:
            from scipy.signal import resample_poly
            segs, _ = stt.transcribe(resample_poly(a, 160, 441).astype("float32"), beam_size=1, word_timestamps=True, initial_prompt=text, condition_on_previous_text=False)
            starts = [w.start for s in segs for w in (s.words or [])]
        T = len(a) / sr
        starts = [0.0] + [t for t in starts if 0.08 < t < T - 0.08]
        room = span - 0.5  # leave a breath before the next line
        last = float(span - 1)  # the rhyme lands on the last beat
        if len(starts) < 3 or T < 0.5:
            anchors = [(0.0, 0.0), (T, min(room, max(1.0, T / beat)))]
        else:
            k = starts[-1]; grid = [0.0]; prev = 0.0
            for t in starts[1:-1]:
                g = round(t / k * last * 4) / 4
                if prev < g < last: grid.append(g); prev = g
                else: grid.append(None)
            pts = [(t, g) for t, g in zip(starts[:-1], grid) if g is not None] + [(k, last)]
            anchors = pts + [(T, last + min(room - last if room > last else 0.5, max(0.35, (T - k) / beat)))]
        pos = []
        for (t0, g0), (t1, g1) in zip(anchors, anchors[1:]):
            seg = stretch(a[int(t0 * sr):int(t1 * sr)], int(round((g1 - g0) * beat * sr)), sr)
            f = min(64, len(seg) // 4)
            if f: seg[:f] *= np.linspace(0, 1, f); seg[-f:] *= np.linspace(1, 0, f)
            at = i * line_n + int(round(g0 * beat * sr)); end = min(len(full), at + len(seg))
            full[at:end] += seg[:end - at]; pos.append(round(g0, 3))
        onsets.append(pos)
    peak = float(np.abs(full).max()) or 1.0
    full = np.tanh(full / peak * 1.3) * 0.62
    return {"rate": sr, "onsets": onsets, "pcm": base64.b64encode(full.astype("<f4").tobytes()).decode()}


def boot(name, fn):
    try:
        say({"ready": name, "detail": fn()})
    except Exception as e:
        say({"failed": name, "error": f"{type(e).__name__}: {e}"[:300]})


boot("stt", load_stt)
boot("tts", load_tts)
for line in sys.stdin:
    r = json.loads(line)
    try:
        say({"id": r["id"], **({"stt": transcribe, "tts": speak, "rap": rap}[r["do"]](r))})
    except Exception as e:
        say({"id": r["id"], "error": f"{type(e).__name__}: {e}"[:300]})
