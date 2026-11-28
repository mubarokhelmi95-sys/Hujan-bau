#!/usr/bin/env python3
"""narasi.wav + naskah.txt -> timing.json ({"chunks":[{"s","e","words":[...]}]}) untuk scene.js.
Pakai: python3 tools/make_timing.py projects/petrichor
Rentang bicara dicari dengan ffmpeg silencedetect. Jumlah rentang = jumlah baris naskah -> dipasangkan 1:1,
kalau beda, waktu bicara dibagi menurut jumlah huruf per baris. Akurasi subtitle sekitar +-0,3 dtk."""
import json, os, re, subprocess, sys
proj = sys.argv[1]
import glob
audio = sorted(sum([glob.glob(os.path.join(proj, "*" + e)) for e in (".wav", ".mp3", ".m4a", ".ogg")], []))[0]
lines = [re.sub(r'[“”"]', "", l).strip() for l in open(os.path.join(proj, "naskah.txt"), encoding="utf-8") if l.strip()]
dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", audio]).decode())
err = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", audio, "-af",
    f"silencedetect=noise={os.environ.get('SILENCE_DB','-35dB')}:d={os.environ.get('SILENCE_MIN','0.12')}", "-f", "null", "-"],
    capture_output=True, text=True).stderr
st = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", err)]
en = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", err)]
sp, cur = [], 0.0
for i, s in enumerate(st):
    if s - cur > 0.10: sp.append([cur, s])
    cur = en[i] if i < len(en) else dur
if dur - cur > 0.10: sp.append([cur, dur])
if len(sp) == len(lines):
    rng = sp; how = "1:1 per rentang bicara"
else:
    a, b = (sp[0][0], sp[-1][1]) if sp else (0, dur)
    w = [max(1, len(re.sub(r"[^A-Za-z]", "", l))) for l in lines]; tot = sum(w); rng = []; t = a
    for x in w: rng.append([t, t + (b - a) * x / tot]); t += (b - a) * x / tot
    how = f"dibagi menurut huruf ({len(sp)} rentang vs {len(lines)} baris)"
out = {"audio_duration": dur, "chunks": [{"s": round(r[0], 3), "e": round(r[1], 3), "words": l.split()} for r, l in zip(rng, lines)]}
json.dump(out, open(os.path.join(proj, "timing.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"timing.json: {len(lines)} baris, {dur:.2f} dtk, {how}")
