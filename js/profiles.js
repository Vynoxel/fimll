// Hồ sơ người xem: mỗi hồ sơ có Xem tiếp, Danh sách, lịch sử đã xem và đánh giá riêng,
// lưu trên máy và đồng bộ lên máy chủ (khi đã đăng nhập) để xem tiếp trên thiết bị khác.
// Chưa đăng nhập: dùng dữ liệu cục bộ như trước (không có hồ sơ).
window.Profiles = (() => {
  const LS = {
    get(k, f) { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const KEYS = ["progress", "favs", "watched", "ratings", "tmdb", "marks"];
  const COLORS = ["#e50914", "#2f80ed", "#27ae60", "#f2994a", "#9b51e0", "#eb5757", "#00b8d9", "#f2c94c"];
  let list = [];
  let active = null;
  let online = false;
  let needsChoice = false;

  const lsKey = (k) => (active ? `fimll:p:${active.id}:${k}` : `fimll:${k}`);
  const stampKey = (k) => lsKey(k) + ":t";
  const emit = () => document.dispatchEvent(new CustomEvent("profiles:change"));

  async function api(path, opts = {}) {
    const res = await fetch(path, { credentials: "same-origin", ...opts });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || "Lỗi " + res.status), { status: res.status });
    return data;
  }
  const send = (path, body, method = "POST") =>
    api(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  // ---------- Đọc / ghi ----------
  function get(k, fallback) { return LS.get(lsKey(k), fallback); }
  function set(k, value) {
    LS.set(lsKey(k), value);
    LS.set(stampKey(k), Date.now());
    queue(k);
  }

  // ---------- Đồng bộ ----------
  const pending = new Set();
  let timer;
  function queue(k) {
    if (!online || !active) return;
    pending.add(k);
    clearTimeout(timer);
    timer = setTimeout(flush, 1500);
  }
  async function flush({ keepalive = false } = {}) {
    if (!online || !active) return;
    // Ghi nhớ hồ sơ lúc bắt đầu gửi: đổi hồ sơ giữa chừng vẫn gửi đúng dữ liệu của hồ sơ cũ
    const profile = active;
    const key = (k) => `fimll:p:${profile.id}:${k}`;
    for (const k of [...pending]) {
      pending.delete(k);
      const sentStamp = LS.get(key(k) + ":t", Date.now());
      try {
        const res = await fetch(`/api/profiles/${profile.id}/state`, {
          method: "PUT", credentials: "same-origin", keepalive,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ key: k, value: LS.get(key(k), null), updated: sentStamp }),
        });
        if (!res.ok) throw new Error();
        // Nhận bản đã gộp với thiết bị khác — trừ khi trong lúc gửi người xem vừa đổi tiếp (khi đó lần gửi sau sẽ gộp)
        if (!keepalive && LS.get(key(k) + ":t", 0) === sentStamp) {
          const merged = await res.json();
          LS.set(key(k), merged.value);
        }
      } catch { if (profile === active) pending.add(k); }
    }
  }

  // Kéo dữ liệu của hồ sơ từ máy chủ và gộp với dữ liệu trên máy.
  async function pull() {
    if (!online || !active) return;
    const profile = active;
    let remote;
    try { remote = await api(`/api/profiles/${profile.id}/state`); } catch { return; }
    if (profile !== active) return;
    let changed = false;
    for (const k of KEYS) {
      const r = remote[k];
      const local = get(k, null);
      const localT = LS.get(stampKey(k), 0);
      if (k === "progress" || k === "ratings" || k === "tmdb" || k === "marks") {
        const merged = { ...(r?.value || {}) };
        for (const [id, e] of Object.entries(local || {})) {
          if (!merged[id] || (e.updated || 0) > (merged[id].updated || 0)) merged[id] = e;
        }
        if (JSON.stringify(merged) !== JSON.stringify(local || {})) { LS.set(lsKey(k), merged); changed = true; }
        if (JSON.stringify(merged) !== JSON.stringify(r?.value || {})) queue(k);
      } else if (k === "watched") {
        const merged = [...new Set([...(local || []), ...(r?.value || [])])];
        if (merged.length !== (local || []).length) { LS.set(lsKey(k), merged); changed = true; }
        if (merged.length !== (r?.value || []).length) queue(k);
      } else if (r && r.updated > localT) {
        LS.set(lsKey(k), r.value);
        LS.set(stampKey(k), r.updated);
        changed = true;
      } else if (local && localT > (r?.updated || 0)) queue(k);
    }
    if (changed) emit();
  }

  // ---------- Hồ sơ ----------
  async function load(cloudAuthed) {
    online = !!cloudAuthed;
    if (!online) {
      list = []; active = null; needsChoice = false;
      emit();
      return;
    }
    try { list = window.Cloud?.takeProfiles?.() || await api("/api/profiles"); } catch { list = []; }
    // Tài khoản chưa có hồ sơ → phải tạo hồ sơ mới vào được; đã có hồ sơ → phải chọn hồ sơ
    // (sau khi đăng nhập luôn hỏi lại; tải lại trang thì giữ hồ sơ đang dùng).
    const saved = LS.get("fimll:activeProfile", null);
    active = list.find((p) => p.id === saved) || null;
    needsChoice = !active;
    if (active) LS.set("fimll:activeProfile", active.id);
    emit();
    await pull();
  }

  // Dữ liệu kiểu cũ (trước khi có hồ sơ) → dạng có mốc thời gian cho từng mục.
  function migrate(k, v) {
    if (k === "ratings") return v;
    if (k === "progress") return Object.fromEntries(Object.entries(v).map(([id, e]) => [id, { ...e, updated: e.updated || Date.now() }]));
    return v;
  }

  async function choose(id) {
    await flush();
    active = list.find((p) => p.id === id) || null;
    needsChoice = !active;
    if (active) LS.set("fimll:activeProfile", active.id);
    emit();
    await pull();
  }

  async function create(fields) {
    const first = !list.length;
    const p = await send("/api/profiles", fields);
    list.push(p);
    if (first) {
      // Hồ sơ đầu tiên: vào luôn, và chuyển dữ liệu xem trên máy này (từ trước khi có hồ sơ) sang hồ sơ đó
      const legacy = Object.fromEntries(KEYS.map((k) => [k, LS.get(`fimll:${k}`, null)]));
      await choose(p.id);
      for (const k of KEYS) if (legacy[k]) set(k, migrate(k, legacy[k]));
      return p;
    }
    emit();
    return p;
  }
  async function update(id, fields) {
    await send(`/api/profiles/${id}`, fields, "PATCH");
    Object.assign(list.find((p) => p.id === id), fields);
    emit();
  }
  async function remove(id) {
    await api(`/api/profiles/${id}`, { method: "DELETE" });
    list = list.filter((p) => p.id !== id);
    for (const k of KEYS) { localStorage.removeItem(`fimll:p:${id}:${k}`); localStorage.removeItem(`fimll:p:${id}:${k}:t`); }
    if (active?.id === id) { active = null; needsChoice = true; localStorage.removeItem("fimll:activeProfile"); }
    emit();
  }

  // Ảnh đại diện (máy chủ kiểm duyệt trước khi nhận)
  const avatarUrl = (p) => (p?.avatar ? `/api/profiles/${p.id}/avatar?v=${p.avatar}` : null);
  async function setAvatar(id, blob) {
    const r = await api(`/api/profiles/${id}/avatar`, { method: "PUT", headers: { "content-type": blob.type || "image/jpeg" }, body: blob });
    const p = list.find((x) => x.id === id);
    if (p) p.avatar = r.avatar;
    emit();
  }
  async function removeAvatar(id) {
    await api(`/api/profiles/${id}/avatar`, { method: "DELETE" });
    const p = list.find((x) => x.id === id);
    if (p) p.avatar = null;
    emit();
  }

  function switchAway() {
    flush();
    active = null;
    needsChoice = list.length > 0;
    localStorage.removeItem("fimll:activeProfile");
    emit();
  }

  // Gửi nốt khi rời trang; kéo bản mới khi quay lại (xem tiếp trên thiết bị khác).
  addEventListener("pagehide", () => flush({ keepalive: true }));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush({ keepalive: true });
    else pull();
  });

  return {
    get, set, load, choose, create, update, remove, switchAway, pull, COLORS, avatarUrl, setAvatar, removeAvatar,
    list: () => list,
    active: () => active,
    online: () => online,
    needsChoice: () => needsChoice,
    isKids: () => !!active?.kids,
  };
})();
