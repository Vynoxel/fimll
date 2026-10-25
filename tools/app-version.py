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
# Cloudflare giới hạn mỗi file tĩnh 25 MB → NRO lớn hơn thì chia thành app/nro/NetChill.nro.0, .1… (máy chủ ghép lại khi tải)
PARTS = os.path.join(APP, "nro")
big = os.path.join(APP, "NetChill.nro")
if os.path.exists(big):
    data = open(big, "rb").read()
    os.makedirs(PARTS, exist_ok=True)
    for f in os.listdir(PARTS):
        os.remove(os.path.join(PARTS, f))
    CH = 20 * 1024 * 1024
    for i in range(0, len(data), CH):
        open(os.path.join(PARTS, f"NetChill.nro.{i // CH}"), "wb").write(data[i:i + CH])
    os.remove(big)
files = {f: open(os.path.join(APP, f), "rb").read() for f in os.listdir(APP) if f.endswith((".apk", ".nro"))}
if os.path.isdir(PARTS):
    names = sorted(os.listdir(PARTS), key=lambda f: int(f.rsplit(".", 1)[1]))
    files["NetChill.nro"] = b"".join(open(os.path.join(PARTS, f), "rb").read() for f in names)
for f in sorted(files):
    n = len(files[f])
    h = hashlib.sha256(files[f]).hexdigest()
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
