#!/usr/bin/env python3
"""
Professional offline renderer for EVALORA Live Competition audio.

Consumes the exported note data from src/lib/liveMusic.ts (via
scripts/export-live-music.mjs) — the compositions stay authored in TypeScript
and validated by the existing test suites — and renders them with a real
production chain that the in-browser oscillator engine cannot run:

  · per-role instrument design (band-limited pads, saturated bass,
    FM plucks, produced drum kit from noise/sweeps instead of raw beeps),
  · sidechain ducking of harmony under the kick,
  · stereo width (panned voices, chorus, decorrelated convolution reverb
    with a synthetic impulse response, feedback delay sends),
  · arrangement automation across loop repetitions (brightness/level lift),
  · bus mastering: DC removal, RMS loudness matching, soft-clip limiting,
    -1 dBFS peak ceiling — no clipping, consistent perceived volume.

Everything is generated from scratch by this script: no third-party samples,
no recordings, no licensed material — full commercial rights by construction.
Deterministic (seeded) so re-renders are reproducible.

Outputs MP3 files + manifest.json into public/live-audio/.

Usage:
  /tmp/audioenv/bin/python scripts/render_live_audio.py /tmp/live-music-notes.json
"""
import json
import math
import os
import struct
import sys
import wave

import numpy as np
import lameenc

SR = 44100
SEED = 20261213
OUT_DIR = os.path.join("public", "live-audio")
TAIL = 1.6          # seconds of FX tail rendered after musical content
REPS = 4            # loop repetitions rendered into one seamless block
MUSIC_RMS_DB = -17.5
CUE_RMS_DB = -15.5
PEAK_CEILING = 0.89  # ≈ -1 dBFS

rng = np.random.default_rng(SEED)


# ── DSP primitives ───────────────────────────────────────────────────────

def fir_lowpass(cutoff: float, taps: int = 129) -> np.ndarray:
    n = np.arange(taps) - (taps - 1) / 2
    fc = cutoff / SR
    h = 2 * fc * np.sinc(2 * fc * n)
    h *= np.blackman(taps)
    return h / np.sum(h)


def fir_highpass(cutoff: float, taps: int = 129) -> np.ndarray:
    return np.eye(1, taps, taps // 1)[0] - fir_lowpass(cutoff, taps)


def apply_fir(x: np.ndarray, h: np.ndarray) -> np.ndarray:
    if x.ndim == 1:
        return np.convolve(x, h, mode="same")
    return np.stack([np.convolve(x[:, ch], h, mode="same") for ch in range(x.shape[1])], axis=1)


def band_limited_saw(t: np.ndarray, f: float) -> np.ndarray:
    nh = int(min(40, (SR * 0.45) / max(f, 1.0)))
    y = np.zeros_like(t)
    for k in range(1, max(nh, 1) + 1):
        y += np.sin(2 * np.pi * f * k * t) / k
    return y * (2.0 / math.pi)


def ar_env(n: int, attack: float, release: float) -> np.ndarray:
    """Attack ramp then exponential-ish release across the note length."""
    a = max(1, int(attack * SR))
    r = max(1, int(release * SR))
    env = np.ones(n)
    a = min(a, n)
    env[:a] = np.linspace(0.0, 1.0, a)
    if r < n:
        env[n - r :] *= np.linspace(1.0, 0.0, r) ** 1.6
        # soften the release junction
        env[n - r :] = np.maximum(env[n - r :], 0.0)
    else:
        env *= np.linspace(1.0, 0.0, n) ** 1.2
    return env


def place(buf: np.ndarray, sig: np.ndarray, at_s: float, pan: float = 0.0, gain: float = 1.0) -> None:
    start = int(round(at_s * SR))
    if start >= buf.shape[0] or gain == 0.0:
        return
    end = min(buf.shape[0], start + sig.shape[0])
    seg = sig[: end - start] * gain
    angle = (pan + 1.0) * math.pi / 4.0  # equal-power
    buf[start:end, 0] += seg * math.cos(angle)
    buf[start:end, 1] += seg * math.sin(angle)


# ── Instruments ──────────────────────────────────────────────────────────

def voice_bass(f: float, dur: float, gain: float, wave: str) -> np.ndarray:
    n = int((dur + 0.06) * SR)
    t = np.arange(n) / SR
    if wave == "sine":
        # sub layer: fundamental + a whisper of second harmonic
        y = np.sin(2 * np.pi * f * t) + 0.18 * np.sin(4 * np.pi * f * t)
    else:
        y = band_limited_saw(t, f) + 0.6 * np.sin(2 * np.pi * f * t)
        y = apply_fir(y, fir_lowpass(min(6000.0, max(420.0, f * 6))))
    y *= ar_env(n, 0.006, min(0.08, dur * 0.5))
    y = np.tanh(y * 1.6)  # warm saturation
    return y * gain * 2.4


def voice_chord(freqs, dur: float, gain: float) -> np.ndarray:
    """Detuned band-limited saw pad — returns stereo (n, 2)."""
    n = int((dur + 0.35) * SR)
    t = np.arange(n) / SR
    left = np.zeros(n)
    right = np.zeros(n)
    lp = fir_lowpass(2400.0)
    for i, f in enumerate(freqs):
        for det, pan in ((-7.0, -0.5), (0.0, 0.0), (7.0, 0.5)):
            ff = f * 2 ** (det / 1200.0)
            v = band_limited_saw(t, ff)
            v = apply_fir(v, lp)
            # tiny vibrato movement keeps pads alive
            v *= 1.0 + 0.02 * np.sin(2 * np.pi * (4.6 + i * 0.7) * t)
            angle = (pan + 1.0) * math.pi / 4.0
            left += v * math.cos(angle)
            right += v * math.sin(angle)
    env = ar_env(n, 0.07, 0.30)
    left *= env
    right *= env
    scale = gain * 0.9 / max(len(freqs), 1)
    return np.stack([left * scale, right * scale], axis=1)


def voice_lead(f: float, dur: float, gain: float, wave: str) -> np.ndarray:
    """FM pluck / warm bell — the melodic voice of cues and lead lines."""
    n = int((dur + 0.3) * SR)
    t = np.arange(n) / SR
    if wave == "sine":
        # warm stacked sine (fundamental + octave shimmer)
        y = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) * np.exp(-t * 6)
        y += 0.12 * np.sin(6 * np.pi * f * t) * np.exp(-t * 10)
    else:
        index = 5.5 * np.exp(-t * 9.0) + 0.6
        y = np.sin(2 * np.pi * f * t + index * np.sin(2 * np.pi * 2.0 * f * t))
        if wave in ("square", "saw"):
            # bright edge for the square/saw cues, kept tasteful
            y += 0.22 * np.sin(2 * np.pi * 3.0 * f * t) * np.exp(-t * 14.0)
    y *= ar_env(n, 0.004, min(0.22, dur * 0.6 + 0.08))
    return y * gain * 1.7


def drum_kick(gain: float) -> np.ndarray:
    n = int(0.34 * SR)
    t = np.arange(n) / SR
    f = 120.0 * np.exp(-t * 26.0) + 48.0
    phase = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(phase) * np.exp(-t * 11.0)
    click = rng.standard_normal(n) * np.exp(-t * 420.0) * 0.5
    click = apply_fir(click, fir_highpass(1800.0))
    y = np.tanh((body + click) * 1.5)
    return y * gain * 3.2


def drum_snare(f: float, gain: float) -> np.ndarray:
    n = int(0.24 * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    noise = apply_fir(noise, fir_lowpass(7500.0))
    hp = fir_highpass(1400.0)
    crack = apply_fir(noise, hp) * np.exp(-t * 26.0)
    body = np.sin(2 * np.pi * f * t) * np.exp(-t * 30.0) * 0.7
    clap = np.zeros(n)
    for off in (0.0, 0.010, 0.019):
        s = int(off * SR)
        clap[s:] += apply_fir(rng.standard_normal(n - s), fir_highpass(1200.0)) * np.exp(
            -np.arange(n - s) / SR * 60.0
        ) * 0.6
    y = crack + body + clap * 0.5
    return np.tanh(y * 1.2) * gain * 2.6


def drum_hat(gain: float, ghost: bool) -> np.ndarray:
    n = int((0.055 if not ghost else 0.045) * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    y = apply_fir(noise, fir_highpass(7200.0))
    decay = 55.0 if not ghost else 90.0
    y *= np.exp(-t * decay)
    return y * gain * (1.6 if not ghost else 1.3)


# ── Effects ──────────────────────────────────────────────────────────────

def make_reverb_ir(seconds: float = 1.9) -> np.ndarray:
    n = int(seconds * SR)
    t = np.arange(n) / SR
    ir = rng.standard_normal((n, 2)) * np.exp(-t * 4.4)[:, None]
    # early reflections
    for tap, amp in ((0.012, 0.5), (0.019, -0.38), (0.031, 0.3), (0.047, -0.24)):
        s = int(tap * SR)
        ir[s : s + 64, 0] += amp * np.hanning(64)
        ir[s + 40 : s + 104, 1] += amp * 0.9 * np.hanning(64)
    lp = fir_lowpass(3600.0)
    ir[:, 0] = apply_fir(ir[:, 0], lp)
    ir[:, 1] = apply_fir(ir[:, 1], lp)
    ir[: int(0.02 * SR)] *= np.linspace(0, 1, int(0.02 * SR))[:, None]  # predelay ramp
    ir /= np.max(np.abs(ir)) + 1e-9
    return ir * 0.5


def convolve_stereo(x: np.ndarray, ir: np.ndarray) -> np.ndarray:
    n = x.shape[0] + ir.shape[0] - 1
    nfft = 1 << (n - 1).bit_length()
    out = np.zeros((n, 2))
    for ch in range(2):
        X = np.fft.rfft(x[:, ch], nfft)
        H = np.fft.rfft(ir[:, ch], nfft)
        out[:, ch] = np.fft.irfft(X * H, nfft)[:n]
    return out


def feedback_delay(x: np.ndarray, time_s: float, fb: float = 0.34, taps: int = 7) -> np.ndarray:
    shift = int(time_s * SR)
    y = x.copy()
    for k in range(1, taps + 1):
        s = shift * k
        if s >= x.shape[0]:
            break
        y[s:] += x[: x.shape[0] - s] * (fb ** k)
    return y


def sidechain_env(kick_times, n: int, depth_db: float = 4.5, recover: float = 0.22) -> np.ndarray:
    env_db = np.zeros(n)
    depth = depth_db  # negative gain in dB applied at trigger
    for at in kick_times:
        s = int(at * SR)
        if s >= n:
            continue
        length = min(n - s, int(recover * SR))
        curve = np.linspace(1.0, 0.0, length) ** 1.5
        env_db[s : s + length] = np.minimum(env_db[s : s + length], depth * curve)
    return 10 ** (env_db / 20.0)


# ── Rendering one musical piece ──────────────────────────────────────────

def variant_events(events, variant: str):
    out = []
    for e in events:
        g = e["gain"]
        if variant == "focus":
            if e["role"] == "percussion":
                continue
            g *= 0.8
        elif variant == "celebration":
            g = min(0.18, g * 1.08)
        out.append({**e, "gain": g})
    return out


def render_events(events, total_s: float, rep_gains=None, stereo_width=1.0) -> np.ndarray:
    """Render note events into a stereo buffer of total_s seconds."""
    n = int(total_s * SR)
    buf = np.zeros((n, 2))
    kick_times = []
    # harmony/lead buses kept separate so the kick can duck them
    harm = np.zeros((n, 2))
    lead = np.zeros((n, 2))
    drums = np.zeros((n, 2))

    for e in events:
        f, dur, g, wave, role = e["freq"], e["duration"], e["gain"], e["wave"], e["role"]
        at = e["offset"]
        if role == "percussion":
            if f < 100:
                sig = drum_kick(g)
                place(drums, sig, at, 0.0, 1.0)
                kick_times.append(at)
            elif f < 1200:
                sig = drum_snare(f, g)
                place(drums, sig, at, 0.06, 1.0)
            else:
                sig = drum_hat(g, ghost=(f > 7000))
                place(drums, sig, at, -0.22 if int(at * 100) % 2 == 0 else 0.3, 1.0)
        elif role == "bass":
            sig = voice_bass(f, dur, g, wave)
            place(buf, sig, at, 0.0, 1.0)
        elif role == "chord":
            sig = voice_chord([f], dur, g)  # single note of the voicing; panned by index below
            # spread each chord tone across the field
            pan = ((int(f) % 7) - 3) / 5.0 * stereo_width
            start = int(round(at * SR))
            end = min(n, start + sig.shape[0])
            if start < n:
                angle = (pan + 1.0) * math.pi / 4.0
                harm[start:end, 0] += sig[: end - start, 0] * math.cos(angle) * 1.2
                harm[start:end, 1] += sig[: end - start, 1] * math.sin(angle) * 1.2
        else:  # lead
            sig = voice_lead(f, dur, g, wave)
            place(lead, sig, at, 0.12, 1.0)

    # sidechain: harmony ducks under the kick
    if kick_times:
        sc = sidechain_env(kick_times, n)
        harm *= sc[:, None]
        lead *= sc[:, None] * 0.7 + 0.3

    mix = buf + harm + lead + drums

    # buses → sends
    ir = make_reverb_ir()
    verb_send = harm * 0.30 + lead * 0.34 + drums * 0.10
    wet = convolve_stereo(verb_send, ir)[:n]
    mix += wet * 0.85
    dly = feedback_delay(lead[:, 0] * 0.5 + lead[:, 1] * 0.5, 60.0 / 132.0, fb=0.32)
    dly_st = np.stack([dly, np.roll(dly, int(0.012 * SR))], axis=1)
    mix += dly_st * 0.16
    return mix


def master(x: np.ndarray, rms_db: float) -> tuple[np.ndarray, dict]:
    x = x - np.mean(x, axis=0, keepdims=True)
    rms = np.sqrt(np.mean(x ** 2)) + 1e-12
    target = 10 ** (rms_db / 20.0)
    x *= target / rms
    peak = float(np.max(np.abs(x)))
    if peak > 0.95:
        x = np.tanh(x / 0.95) * 0.95
        peak = float(np.max(np.abs(x)))
    x *= PEAK_CEILING / max(peak, 1e-9)
    final_rms = 20 * math.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)
    final_peak = 20 * math.log10(float(np.max(np.abs(x))) + 1e-12)
    stats = {
        "rms_dbfs": round(final_rms, 2),
        "peak_dbfs": round(final_peak, 2),
        "clipped": bool(np.any(np.abs(x) >= 0.999)),
    }
    return x, stats


def render_track(spec: dict, events: list, variant: str) -> tuple[np.ndarray, dict]:
    bar_s = 60.0 / spec["bpm"] * spec["beatsPerBar"]
    loop_s = bar_s * spec["loopBars"]
    total = loop_s * REPS + TAIL
    # per-rep arrangement automation (brightness/level lift, like a produced mix)
    segs = []
    for rep in range(REPS):
        # Each rep is rendered as an independent segment of loop+tail with
        # LOCAL offsets, then overlap-added — rep tails bleed naturally into
        # the next rep like a real produced loop.
        rep_events = [dict(e) for e in events]
        seg = render_events(rep_events, loop_s + TAIL, stereo_width=0.8 + 0.2 * rep / max(REPS - 1, 1))
        lift = 0.55 + 0.45 * rep / max(REPS - 1, 1)          # brightness opens up
        level = 0.74 + 0.26 * rep / max(REPS - 1, 1)         # energy builds
        lp = apply_fir(seg, fir_lowpass(1500.0))
        seg = lp * (1 - lift) + seg * lift
        seg *= level
        s0 = int(rep * loop_s * SR)
        end = min(seg.shape[0], total * SR - s0)
        segs.append((s0, seg[:end]))
    buf = np.zeros((int(total * SR), 2))
    for s0, seg in segs:
        buf[s0 : s0 + seg.shape[0]] += seg
    # wrap the FX tail onto the head → seamless loop
    loop_n = int(loop_s * REPS * SR)
    tail = buf[loop_n:]
    # final = first loop_n samples with the tail added into the head
    out = buf[:loop_n].copy()
    out[: tail.shape[0]] += tail
    return out, {"loop_seconds": round(loop_s, 3), "block_seconds": round(loop_n / SR, 3)}


def render_cue(events: list) -> tuple[np.ndarray, dict]:
    if not events:
        return np.zeros((int(0.4 * SR), 2)), {"loop_seconds": None}
    last = max(e["offset"] + e["duration"] for e in events)
    total = last + 1.4
    x = render_events(events, total, stereo_width=1.0)
    # trim the silent tail
    mono = np.max(np.abs(x), axis=1)
    idx = np.where(mono > 10 ** (-58 / 20))[0]
    keep = min(x.shape[0], (idx[-1] if len(idx) else 0) + int(0.12 * SR))
    return x[:keep], {"loop_seconds": None}


# ── Encoding ─────────────────────────────────────────────────────────────

def write_wav(path: str, x: np.ndarray) -> None:
    data = np.clip(x, -1.0, 1.0)
    ints = (data * 32767.0).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(ints.tobytes())


def encode_mp3(path: str, x: np.ndarray) -> int:
    data = np.clip(x, -1.0, 1.0)
    ints = (data * 32767.0).astype(np.int16)
    enc = lameenc.Encoder()
    enc.set_bit_rate(160)
    enc.set_in_sample_rate(SR)
    enc.set_channels(2)
    enc.set_quality(2)
    interleaved = ints.reshape(-1)
    mp3 = enc.encode(interleaved.tobytes()) + enc.flush()
    with open(path, "wb") as f:
        f.write(mp3)
    return len(mp3)


def main() -> int:
    src = sys.argv[1] if len(sys.argv) > 1 else "/tmp/live-music-notes.json"
    with open(src) as f:
        data = json.load(f)
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs("/tmp/live-audio-wav", exist_ok=True)

    manifest = {
        "generator": "scripts/render_live_audio.py",
        "source": data.get("source"),
        "seed": SEED,
        "sample_rate": SR,
        "encoding": "mp3-160kbps-stereo",
        "origin": "original compositions from src/lib/liveMusic.ts, rendered offline; no third-party samples",
        "files": {},
    }

    for spec in data["tracks"]:
        for variant in ("evergreen", "focus", "celebration"):
            events = variant_events(spec["events"], variant)
            x, extra = render_track(spec, events, variant)
            x, stats = master(x, MUSIC_RMS_DB)
            name = f"track-{spec['key']}-{variant}.mp3"
            nbytes = encode_mp3(os.path.join(OUT_DIR, name), x)
            write_wav(os.path.join("/tmp/live-audio-wav", name.replace(".mp3", ".wav")), x)
            duration = x.shape[0] / SR
            manifest["files"][f"track:{spec['key']}:{variant}"] = {
                "file": name,
                "bytes": nbytes,
                "duration_s": round(duration, 3),
                **stats,
                **extra,
            }
            print(f"  track {spec['key']}/{variant}: {duration:.1f}s  rms {stats['rms_dbfs']}dB  peak {stats['peak_dbfs']}dB")

    for key, events in data["cues"].items():
        x, extra = render_cue(events)
        x, stats = master(x, CUE_RMS_DB)
        name = f"cue-{key}.mp3"
        nbytes = encode_mp3(os.path.join(OUT_DIR, name), x)
        write_wav(os.path.join("/tmp/live-audio-wav", name.replace(".mp3", ".wav")), x)
        duration = x.shape[0] / SR
        manifest["files"][f"cue:{key}"] = {
            "file": name,
            "bytes": nbytes,
            "duration_s": round(duration, 3),
            **stats,
            **extra,
        }
        print(f"  cue {key}: {duration:.2f}s  rms {stats['rms_dbfs']}dB  peak {stats['peak_dbfs']}dB")

    with open(os.path.join(OUT_DIR, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=1, sort_keys=True)
    total_bytes = sum(v["bytes"] for v in manifest["files"].values())
    print(f"\n{len(manifest['files'])} files, {total_bytes/1e6:.1f} MB → {OUT_DIR}/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
