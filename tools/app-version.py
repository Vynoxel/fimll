#!/usr/bin/env python3
"""Cập nhật app/version.json sau khi đưa file mới vào app/ (APK, NRO).

Dùng: python3 tools/app-version.py [--nro-notes "• ...\n• ..."] [--apk-notes "..."]
- size / bytes / updated (mốc ms) của từng file trong app/ — trang Tải ứng dụng hiện giờ cập nhật,
  ứng dụng dùng bytes để hiện % tải
- version / code của APK lấy từ android/app/build.gradle.kts, của NRO lấy từ switch-nro/source/main.c
- updated chỉ đổi khi nội dung file đổi (so sha256)
"""
import argparse, hashlib, json, os, re, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "app")
VJ = os.path.join(APP, "version.json")

ap = argparse.ArgumentParser()
ap.add_argument("--nro-notes")
ap.add_argument("--apk-notes")
a = ap.parse_args()

j = json.load(open(VJ, encoding="utf-8")) if os.path.exists(VJ) else {}
for k in ("size", "bytes", "updated", "sha256"):
    j.setdefault(k, {})
now = int(time.time() * 1000)
for f in sorted(os.listdir(APP)):
    if not f.endswith((".apk", ".nro")):
        continue
    p = os.path.join(APP, f)
    n = os.path.getsize(p)
    h = hashlib.sha256(open(p, "rb").read()).hexdigest()
    if j["sha256"].get(f) != h:
        j["updated"][f] = now
        j["sha256"][f] = h
    j["bytes"][f] = n
    j["size"][f] = (f"{n / 1048576:.1f}".replace(".", ",") + " MB") if n >= 1048576 else f"{n / 1024:.0f} KB"

g = open(os.path.join(ROOT, "android/app/build.gradle.kts"), encoding="utf-8").read()
j["version"] = re.search(r'versionName = "([^"]+)"', g).group(1)
j["code"] = int(re.search(r"versionCode = (\d+)", g).group(1))
if a.apk_notes:
    j["notes"] = a.apk_notes

c = open(os.path.join(ROOT, "switch-nro/source/main.c"), encoding="utf-8").read()
nro = j.get("nro", {})
nro["version"] = re.search(r'#define VERSION "([^"]+)"', c).group(1)
nro["code"] = int(re.search(r"#define VERSION_CODE (\d+)", c).group(1))
nro["bytes"] = j["bytes"].get("NetChill.nro", 0)
if a.nro_notes:
    nro["notes"] = a.nro_notes
j["nro"] = nro

json.dump(j, open(VJ, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps({k: j[k] for k in ("version", "code", "nro", "updated")}, ensure_ascii=False, indent=1))
