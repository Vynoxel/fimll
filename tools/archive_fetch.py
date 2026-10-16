#!/usr/bin/env python3
"""Lấy thông tin phát của các phim trên Internet Archive (archive.org).

Dùng:  python3 tools/archive_fetch.py ID1 ID2 ...  > out.json
In ra JSON gồm: id, title, year, runtime, video (URL mp4 tốt nhất), size_mb, license.
Chỉ dùng cho phim thuộc phạm vi công cộng hoặc có giấy phép tự do.
"""
import json
import sys
import urllib.request

API = "https://archive.org/metadata/"
DL = "https://archive.org/download/"


def pick_mp4(files):
    """Chọn file mp4 phát được trên trình duyệt; ưu tiên bản h.264 dung lượng vừa phải."""
    cands = [f for f in files if f.get("name", "").lower().endswith(".mp4")]
    if not cands:
        return None

    def score(f):
        size = int(f.get("size", 0) or 0)
        fmt = f.get("format", "").lower()
        s = 0
        if "h.264" in fmt or "mpeg4" in fmt:
            s += 2
        if "512kb" in f["name"].lower():
            s -= 1  # bản rất thấp, dùng khi không còn gì khác
        if 150e6 <= size <= 2e9:
            s += 3
        elif size > 2e9:
            s += 1
        return (s, -abs(size - 600e6))

    return max(cands, key=score)


def runtime_of(meta, f):
    for v in (meta.get("runtime"), f.get("length") if f else None):
        if not v:
            continue
        v = str(v)
        try:
            if ":" in v:
                parts = [float(p) for p in v.split(":")]
                secs = sum(p * 60 ** i for i, p in enumerate(reversed(parts)))
            else:
                secs = float(v)
            return round(secs / 60)
        except ValueError:
            continue
    return None


def fetch(ident):
    with urllib.request.urlopen(API + ident, timeout=60) as r:
        data = json.load(r)
    meta = data.get("metadata", {})
    f = pick_mp4(data.get("files", []))
    return {
        "id": ident,
        "title": meta.get("title"),
        "year": meta.get("year") or str(meta.get("date", ""))[:4],
        "runtime_min": runtime_of(meta, f),
        "video": DL + ident + "/" + urllib.request.quote(f["name"]) if f else None,
        "size_mb": round(int(f.get("size", 0)) / 1e6) if f else None,
        "license": meta.get("licenseurl"),
    }


if __name__ == "__main__":
    out = []
    for ident in sys.argv[1:]:
        try:
            out.append(fetch(ident))
        except Exception as e:  # noqa: BLE001
            print(f"lỗi {ident}: {e}", file=sys.stderr)
    json.dump(out, sys.stdout, ensure_ascii=False, indent=2)
