(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const app = $("#app");
  const modal = $("#modal");
  const modalCard = modal.querySelector(".modal-card");
  const preview = $("#preview");
  const searchInput = $("#search");
  const searchBox = $("#searchbox");
  const topbar = $("#topbar");

  // ---------- Biểu tượng ----------
  const ICONS = {
    play: '<path d="M6 3.5v17l14-8.5z"/>',
    plus: '<path d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z"/>',
    check: '<path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/>',
    info: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 6h2v8h-2zm0-4h2v2h-2z"/>',
    eye: '<path d="M12 5C6.5 5 2.7 9.1 1.5 12c1.2 2.9 5 7 10.5 7s9.3-4.1 10.5-7C21.3 9.1 17.5 5 12 5zm0 11.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9zm0-7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/>',
    eyeoff: '<path d="M3.3 2 2 3.3l3.3 3.3C3.4 8 2.1 9.9 1.5 12c1.2 2.9 5 7 10.5 7 1.9 0 3.6-.5 5-1.2l3.7 3.7 1.3-1.3zM12 16.5a4.5 4.5 0 0 1-4.5-4.5c0-.7.2-1.4.5-2l1.5 1.5v.5A2.5 2.5 0 0 0 12 14.5h.5l1.5 1.5c-.6.3-1.3.5-2 .5zM12 5c-1.3 0-2.6.2-3.7.7l2 2c.5-.1 1.1-.2 1.7-.2a4.5 4.5 0 0 1 4.5 4.5c0 .6-.1 1.2-.2 1.7l3.1 3.1c1.4-1.2 2.5-2.7 3.1-4.3C21.3 9.1 17.5 5 12 5z"/>',
    phone: '<path d="M7 1.5h10A1.5 1.5 0 0 1 18.5 3v18a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 21V3A1.5 1.5 0 0 1 7 1.5zm.5 2.5v14h9V4zm4.5 15.2a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2z"/>',
    gamepad: '<path d="M6.5 4h3v16h-3A4.5 4.5 0 0 1 2 15.5v-7A4.5 4.5 0 0 1 6.5 4zm1 3.2a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM14.5 4h3A4.5 4.5 0 0 1 22 8.5v7a4.5 4.5 0 0 1-4.5 4.5h-3zm2 8.6a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z"/>',
    down: '<path d="m12 15.6-7-7L6.4 7.2l5.6 5.6 5.6-5.6L19 8.6z"/>',
    pause: '<path d="M6 4h4v16H6zm8 0h4v16h-4z"/>',
    rew: '<path d="M11 6.5v11L3 12zm9 0v11L12 12z"/>',
    replay: '<path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/>',
    fwd: '<path d="M13 6.5v11L21 12zm-9 0v11L12 12z"/>',
    prevEp: '<path d="M6 5h2v14H6zm3 7 10-7v14z"/>',
    nextEp: '<path d="M16 5h2v14h-2zM5 5l10 7-10 7z"/>',
    rotate: '<path d="M7.3 4.3 9.4 2.2l1.4 1.4-1 1A8 8 0 0 1 20 12h-2a6 6 0 0 0-8.3-5.5l1.1 1.1-1.4 1.4zM16.7 19.7l-2.1 2.1-1.4-1.4 1-1A8 8 0 0 1 4 12h2a6 6 0 0 0 8.3 5.5l-1.1-1.1 1.4-1.4zM9 9l6 6-1.5 1.5-6-6z"/>',
    aspect: '<path d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2v10h16V7zm2 5 3-3v2h6V9l3 3-3 3v-2H9v2z"/>',
    speed: '<path d="M12 4a9 9 0 0 0-7.8 13.5l1.7-1A7 7 0 1 1 19 12h2a9 9 0 0 0-9-8zm-2 5v6l5-3z"/>',
    timer: '<path d="M9 1h6v2H9zm3 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 2a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm-1 2v5.4l4 2.4 1-1.7-3-1.8V8z"/>',
    gesture: '<path d="M10 9.5V5a2 2 0 0 1 4 0v4.6l3.9 1a2.5 2.5 0 0 1 1.8 2.9L18.6 20a2 2 0 0 1-2 1.7H11a2 2 0 0 1-1.6-.8L5.3 15a1.6 1.6 0 0 1 2.3-2.2L10 15zM5 3h4v2H6.4l1.3 1.3-1.4 1.4L3 4.4V3zm14 0v1.4l-3.3 3.3-1.4-1.4L15.6 5H15V3z"/>',
    expand: '<path d="M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4z"/>',
    pip: '<path d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2v10h16V7zm8 5h7v4h-7z"/>',
    up: '<path d="m12 8.4 7 7-1.4 1.4-5.6-5.6-5.6 5.6L5 15.4z"/>',
    left: '<path d="M15.4 5.4 14 4l-8 8 8 8 1.4-1.4L8.8 12z"/>',
    right: '<path d="M8.6 5.4 10 4l8 8-8 8-1.4-1.4 6.6-6.6z"/>',
    search: '<path d="M10 2a8 8 0 0 1 6.3 12.9l5.4 5.4-1.4 1.4-5.4-5.4A8 8 0 1 1 10 2zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"/>',
    back: '<path d="M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z"/>',
    close: '<path d="M6.4 5 5 6.4l5.6 5.6L5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6L19 6.4 17.6 5 12 10.6z"/>',
    upload: '<path d="M11 16V7.8l-3.6 3.6L6 10l6-6 6 6-1.4 1.4L13 7.8V16zm-7 4v-4h2v2h12v-2h2v4z"/>',
    link: '<path d="M10.6 13.4a1 1 0 0 1 0-1.4l3-3a1 1 0 1 1 1.4 1.4l-3 3a1 1 0 0 1-1.4 0zM7 17a3 3 0 0 1-2.1-5.1l2.5-2.5 1.4 1.4-2.5 2.5a1 1 0 0 0 1.4 1.4l2.5-2.5 1.4 1.4-2.5 2.5A3 3 0 0 1 7 17zm8.6-2.6-1.4-1.4 2.5-2.5a1 1 0 0 0-1.4-1.4l-2.5 2.5-1.4-1.4 2.5-2.5a3 3 0 1 1 4.2 4.2z"/>',
    gear: '<path d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/>',
    mic: '<path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11z"/>',
    edit: '<path d="M3 17.2V21h3.8l11-11-3.8-3.8zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.8 3.8z"/>',
    trash: '<path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6zM19 4h-3.5l-1-1h-5l-1 1H5v2h14z"/>',
    camera: '<path d="M9 3 7.2 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3zm3 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/>',
    thumbUp: '<path d="M2 21h4V9H2zm20-11a2 2 0 0 0-2-2h-6.3l.9-4.6v-.3c0-.4-.2-.8-.4-1.1L13.2 1 6.6 7.6C6.2 8 6 8.5 6 9v10a2 2 0 0 0 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7.1c.1-.2.2-.5.2-.7z"/>',
    thumbDown: '<g transform="rotate(180 12 12)"><path d="M2 21h4V9H2zm20-11a2 2 0 0 0-2-2h-6.3l.9-4.6v-.3c0-.4-.2-.8-.4-1.1L13.2 1 6.6 7.6C6.2 8 6 8.5 6 9v10a2 2 0 0 0 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7.1c.1-.2.2-.5.2-.7z"/></g>',
    thumbs2: '<g transform="translate(-1 3) scale(.75)"><path d="M2 21h4V9H2zm20-11a2 2 0 0 0-2-2h-6.3l.9-4.6v-.3c0-.4-.2-.8-.4-1.1L13.2 1 6.6 7.6C6.2 8 6 8.5 6 9v10a2 2 0 0 0 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7.1c.1-.2.2-.5.2-.7z"/></g><g transform="translate(7 -1) scale(.75)"><path d="M2 21h4V9H2zm20-11a2 2 0 0 0-2-2h-6.3l.9-4.6v-.3c0-.4-.2-.8-.4-1.1L13.2 1 6.6 7.6C6.2 8 6 8.5 6 9v10a2 2 0 0 0 2 2h9c.8 0 1.5-.5 1.8-1.2l3-7.1c.1-.2.2-.5.2-.7z"/></g>',
    clock: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 5v5.4l4 2.4-1 1.7-5-3V7z"/>',
    lock: '<path d="M17 9V7A5 5 0 0 0 7 7v2H5v13h14V9zM9 7a3 3 0 0 1 6 0v2H9zm3 6a2 2 0 0 1 1 3.7V19h-2v-2.3A2 2 0 0 1 12 13z"/>',
    image: '<path d="M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2zM8.5 13.5l2.5 3 3.5-4.5 4.5 6H5z"/>',
    dice: '<path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm2.5 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM7.5 15a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/>',
    bell: '<path d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6V11c0-3.1-1.6-5.6-4.5-6.3V4a1.5 1.5 0 0 0-3 0v.7C7.6 5.4 6 7.9 6 11v5l-2 2v1h16v-1z"/>',
    film: '<path d="M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V4z"/>',
    more: '<path d="M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>',
    heart: '<path d="M12 21.4 10.6 20C5.4 15.4 2 12.3 2 8.5 2 5.4 4.4 3 7.5 3c1.7 0 3.4.8 4.5 2.1A6 6 0 0 1 16.5 3C19.6 3 22 5.4 22 8.5c0 3.8-3.4 6.9-8.6 11.5z"/>',
    send: '<path d="M2 21 23 12 2 3v7l15 2-15 2z"/>',
    chat: '<path d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 1-2zm3 6v2h10V9zm0 4v2h7v-2z"/>',
    star: '<path d="M12 17.3 18.2 21l-1.6-7L22 9.2l-7.2-.6L12 2 9.2 8.6 2 9.2 7.5 14l-1.7 7z"/>',
    list: '<path d="M3 6h18v2H3zm0 5h12v2H3zm0 5h18v2H3z"/>',
    wallet: '<path d="M4 5h14a2 2 0 0 1 2 2v1h-6a4 4 0 0 0 0 8h6v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm10 5h8v4h-8a2 2 0 0 1 0-4zm0 1.2a.8.8 0 1 0 0 1.6.8.8 0 0 0 0-1.6z"/>',
    bank: '<path d="M12 2 2 7v2h20V7zM4 11v7h3v-7zm6.5 0v7h3v-7zM17 11v7h3v-7zM2 20v2h20v-2z"/>',
    gift: '<path d="M20 7h-2.2A3 3 0 0 0 12 3.8 3 3 0 0 0 6.2 7H4a2 2 0 0 0-2 2v2a1 1 0 0 0 1 1h8V7h2v5h8a1 1 0 0 0 1-1V9a2 2 0 0 0-2-2zM9 7a1 1 0 1 1 1-1v1zm6 0h-1V6a1 1 0 1 1 1 1zM4 13v6a2 2 0 0 0 2 2h5v-8zm9 8h5a2 2 0 0 0 2-2v-6h-7z"/>',
    spark: '<path d="M10 3l1.9 5.1L17 10l-5.1 1.9L10 17l-1.9-5.1L3 10l5.1-1.9zm8 10 .9 2.1L21 16l-2.1.9L18 19l-.9-2.1L15 16l2.1-.9zM18 2l.7 1.3L20 4l-1.3.7L18 6l-.7-1.3L16 4l1.3-.7z"/>',
    home: '<path d="M12 3 2 12h3v8h5v-6h4v6h5v-8h3z"/>',
    users: '<path d="M16 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-2.3 0-7 1.2-7 3.5V19h14v-2.5C15 14.2 10.3 13 8 13zm8 0c-.3 0-.6 0-1 .1 1.2.8 2 2 2 3.4V19h6v-2.5c0-2.3-4.7-3.5-7-3.5z"/>',
    logout: '<path d="M10 17l1.4-1.4-2.6-2.6H20v-2H8.8l2.6-2.6L10 7l-5 5zm-6 4h8v-2H4V5h8V3H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2z"/>',
    sun: '<path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM11 1h2v3h-2zm0 19h2v3h-2zM1 11h3v2H1zm19 0h3v2h-3zM4.2 5.6l1.4-1.4 2.1 2.1-1.4 1.4zm12.1 12.1 1.4-1.4 2.1 2.1-1.4 1.4zM4.2 18.4l2.1-2.1 1.4 1.4-2.1 2.1zM16.3 6.3l2.1-2.1 1.4 1.4-2.1 2.1z"/>',
    download: '<path d="M11 3h2v9.2l3.3-3.3 1.4 1.4L12 16l-5.7-5.7 1.4-1.4 3.3 3.3zM5 18h14v2H5z"/>',
    share: '<path d="M12 2l4 4-1.4 1.4L13 5.8V15h-2V5.8L9.4 7.4 8 6zM5 10h3v2H6v8h12v-8h-2v-2h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V11a1 1 0 0 1 1-1z"/>',
    moon: '<path d="M12.3 2a10 10 0 1 0 9.7 12.6A8 8 0 0 1 12.3 2z"/>',
    volOff: '<path d="M3 9v6h4l5 5V4L7 9zm13.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4z"/>',
    volOn: '<path d="M3 9v6h4l5 5V4L7 9zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/>',
    skip: '<path d="M5 5v14l9-7zm9 7v7h2V5h-2z"/>',
    user: '<path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-4.4 0-9 2.2-9 5v3h18v-3c0-2.8-4.6-5-9-5z"/>',
    cc: '<path d="M19 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm-8 7H9.5v-.5h-2v3h2V13H11v1a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1zm7 0h-1.5v-.5h-2v3h2V13H18v1a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1z"/>',
  };
  const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ""}</svg>`;
  $("#search-toggle").innerHTML = icon("search");

  // ---------- Lưu trữ cục bộ ----------
  const PREF_DEFAULTS = { autoNext: true, previews: true, mobileFullscreen: true, autoSkipIntro: false, dataSaver: "auto" };
  // Tiết kiệm dữ liệu: "auto" = khi đang dùng 4G / mạng di động / máy bật tiết kiệm dữ liệu (Chrome Android báo được; iPhone không báo → chọn "Luôn bật")
  const onCellular = () => { const c = navigator.connection; return !!c && (!!c.saveData || c.type === "cellular" || /(^|-)(2g|3g)$/.test(c.effectiveType || "")); };
  const dataSaver = () => { const v = ({ ...PREF_DEFAULTS, ...store.get("fimll:prefs", {}) }).dataSaver; return v === "on" || (v !== "off" && onCellular()); };
  const getPrefs = () => ({ ...PREF_DEFAULTS, ...store.get("fimll:prefs", {}) });

  // ---------- Phụ đề tự vẽ (thay cho phụ đề mặc định của trình duyệt): chọn cỡ chữ, phông, kiểu như phụ đề phim ----------
  const SUB_SIZES = { auto: ["Tự động", 0], s: ["Nhỏ", 0.8], m: ["Vừa", 1], l: ["Lớn", 1.25], xl: ["Rất lớn", 1.55] };
  const SUB_FONTS = {
    film: ["Kiểu phim (Arial đậm)", 'Arial, "Helvetica Neue", Helvetica, sans-serif'],
    system: ["Mặc định của máy", 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'],
    vietnam: ["Be Vietnam Pro", '"Be Vietnam Pro", system-ui, sans-serif'],
    serif: ["Có chân (cổ điển)", 'Georgia, "Noto Serif", "Times New Roman", serif'],
  };
  const SUB_STYLES = { outline: "Chữ trắng viền đen", box: "Nền đen mờ", yellow: "Chữ vàng viền đen" };
  const subLook = () => {
    const p = getPrefs();
    return { size: SUB_SIZES[p.subSize] ? p.subSize : "auto", font: SUB_FONTS[p.subFont] ? p.subFont : "film", style: SUB_STYLES[p.subStyle] ? p.subStyle : "outline" };
  };
  // Be Vietnam Pro chỉ tải khi được chọn
  const loadSubFont = (font) => {
    if (font !== "vietnam" || document.getElementById("font-bvp")) return;
    const l = document.createElement("link");
    l.id = "font-bvp"; l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@500;600;700&display=swap";
    document.head.appendChild(l);
  };
  // Áp kiểu đang chọn cho mọi lớp phụ đề trên trang (cả dòng xem mẫu trong Cài đặt phát)
  function paintSubLook() {
    const k = subLook();
    loadSubFont(k.font);
    document.querySelectorAll(".cue-layer").forEach((el) => {
      el.classList.remove("cue-outline", "cue-box", "cue-yellow");
      el.classList.add("cue-" + k.style);
      el.style.fontFamily = SUB_FONTS[k.font][1];
      if (k.size === "auto") autoSubScale(el); else el.style.setProperty("--sub-scale", SUB_SIZES[k.size][1]);
    });
  }
  // Cỡ chữ tự động: theo cỡ khung hình (khung nhỏ → chữ to hơn tương đối cho dễ đọc; màn lớn / TV xem xa → nhỉnh hơn),
  // hồ sơ trẻ em to hơn, câu dài thì thu nhỏ để không quá 2 dòng
  function autoSubScale(el) {
    const h = parseFloat(el.style.getPropertyValue("--vh")) || 360, w = parseFloat(el.style.getPropertyValue("--vw")) || el.clientWidth || 640;
    let k = h < 240 ? 1.3 : h < 360 ? 1.15 : h < 560 ? 1.05 : 1;
    if (w >= 1800 && !isTouch) k *= 1.08;                           // TV / màn lớn: thường ngồi xa
    if (P.isKids()) k *= 1.12;
    const longest = Math.max(0, ...el.innerText.split("\n").map((l) => l.length));
    if (longest) {
      const px = Math.max(13, h * 0.052 * k), lineW = longest * px * 0.53, room = w * 0.9 * 2; // ~0,53em mỗi ký tự, tối đa 2 dòng
      if (lineW > room) k *= Math.max(0.78, room / lineW);
    }
    el.style.setProperty("--sub-scale", k.toFixed(3));
  }
  function setSubLook(patch) { store.set("fimll:prefs", { ...getPrefs(), ...patch }); paintSubLook(); }
  // Gắn lớp phụ đề lên một thẻ video: đọc câu đang hiện của track "showing" rồi tự vẽ; chữ mặc định của trình duyệt bị ẩn
  function attachCueLayer(video) {
    if (!video?.parentElement) return null;
    if (video._cueLayer) return video._cueLayer;
    const layer = document.createElement("div");
    layer.className = "cue-layer";
    layer.hidden = true;
    video.insertAdjacentElement("afterend", layer); // nằm ngay trên hình, dưới các nút điều khiển (khung chứa cần position: relative)
    video.classList.add("cue-custom");
    video._cueLayer = layer;
    // Lớp hiệu ứng (fansub "effect"): câu có thẻ <c.fx-omni.mid>…</c> hiện riêng, chữ bay vào + huy hiệu
    const fxLayer = document.createElement("div");
    fxLayer.className = "fx-layer";
    layer.insertAdjacentElement("afterend", fxLayer);
    video._fxLayer = fxLayer;
    const render = () => {
      const t = [...video.textTracks].find((x) => x.mode === "showing");
      const all = t?.activeCues ? [...t.activeCues] : [];
      const fx = [], cues = [];
      for (const c of all) { const f = fxOf(c); if (f) fx.push(f); else cues.push(c); }
      paintFx(fxLayer, fx);
      layer.classList.toggle("above-fx", fx.some((f) => f.pos === "bot")); // hiệu ứng nằm chỗ phụ đề → câu thoại cùng lúc nhích lên trên
      const html = cues.map((c) => esc(String(c.text || "").replace(/<[^>]+>/g, "")).replace(/\n/g, "<br>"))
        .filter(Boolean).map((x) => `<span>${x}</span>`).join("<br>");
      if (layer.innerHTML !== html) {
        layer.innerHTML = html;
        if (html && subLook().size === "auto") autoSubScale(layer);
      }
      layer.hidden = !html;
    };
    const hook = (t) => { if (!t._cueHooked) { t._cueHooked = true; t.addEventListener("cuechange", render); } };
    [...video.textTracks].forEach(hook);
    video.textTracks.addEventListener?.("addtrack", (e) => { hook(e.track); render(); });
    video.textTracks.addEventListener?.("change", render);
    video.addEventListener("seeked", render);
    // Khung xem thử (thanh điều khiển của trình duyệt): đang dừng thì phụ đề nhích lên khỏi thanh
    const raise = () => layer.classList.toggle("raise", video.paused);
    ["play", "pause", "playing", "ended"].forEach((ev) => video.addEventListener(ev, raise));
    raise();
    // Cỡ chữ theo chiều cao khung hình (vd 5% chiều cao × cỡ đã chọn)
    // Phần hình phim thật trong khung (dọc màn hình: hình chỉ là dải giữa, trên dưới là viền đen) → cỡ chữ & vị trí theo phần hình đó
    const fit = () => {
      const H = video.clientHeight || 360, W = video.clientWidth || 640, vw = video.videoWidth, vh = video.videoHeight;
      const contain = !["cover", "fill"].includes(getComputedStyle(video).objectFit);
      const ch = contain && vw && vh ? Math.min(H, (W * vh) / vw) : H, cw = contain && vw && vh ? Math.min(W, (H * vw) / vh) : W;
      for (const el of [layer, fxLayer]) { el.style.setProperty("--vh", ch + "px"); el.style.setProperty("--vw", cw + "px"); el.style.setProperty("--vpad", (H - ch) / 2 + "px"); }
      if (subLook().size === "auto") autoSubScale(layer);
    };
    video.addEventListener("loadedmetadata", fit);
    video._cueFit = fit;
    if (typeof ResizeObserver === "function") new ResizeObserver(fit).observe(video);
    fit(); paintSubLook(); render();
    return layer;
  }
  // ---------- Hiệu ứng phụ đề (kiểu fansub): Omnitrix (Ben biến hình) · Thẻ vàng · Hét / va chạm ----------
  const FX_RE = /<c\.fx-([a-z]+)((?:\.[a-z]+)*)>([\s\S]*?)<\/c>/i;
  const fxOf = (c) => {
    const m = FX_RE.exec(String(c.text || ""));
    if (!m) return null;
    const pos = m[2].split(".").find((x) => ["top", "mid", "bot"].includes(x)) || "bot";
    return { key: `${c.startTime}|${c.text}`, name: m[1].toLowerCase(), pos, text: m[3].replace(/<[^>]+>/g, "").trim() };
  };
  const FX_BADGE = {
    // Omnitrix: vòng xám 2 tông (sáng trên-trái, tối dưới-phải), nền đen, đồng hồ cát xanh chanh có cạnh cong
    omni: `<svg viewBox="0 0 554 554" aria-hidden="true"><circle cx="277" cy="277" r="272" fill="#5b6878" stroke="#000" stroke-width="6"/>
      <path d="M5 277A272 272 0 0 1 469.3 84.7L277 277Z" fill="#c5d1da"/><circle cx="277" cy="277" r="232" fill="#000"/>
      <path class="core" d="M145 135A194 194 0 0 1 410 135L320 277L410 419A194 194 0 0 1 145 419L235 277Z" fill="#9ff23a"/></svg>`,
    // Ultimatrix (biến hình Ultimate): 4 càng chữ X trượt ra sau vòng tròn, đồng hồ cát xanh đậm, tia sáng ở giữa
    ultimate: `<svg viewBox="0 0 400 400" aria-hidden="true"><g transform="translate(200 200) rotate(45)"><rect class="spk" x="-25" y="-198" width="50" height="118" rx="5" fill="#3f434c" stroke="#5f6570" stroke-width="5"/></g><g transform="translate(200 200) rotate(135)"><rect class="spk" x="-25" y="-198" width="50" height="118" rx="5" fill="#3f434c" stroke="#5f6570" stroke-width="5"/></g><g transform="translate(200 200) rotate(225)"><rect class="spk" x="-25" y="-198" width="50" height="118" rx="5" fill="#3f434c" stroke="#5f6570" stroke-width="5"/></g><g transform="translate(200 200) rotate(315)"><rect class="spk" x="-25" y="-198" width="50" height="118" rx="5" fill="#3f434c" stroke="#5f6570" stroke-width="5"/></g>
      <circle cx="200" cy="200" r="128" fill="#7a7f89" stroke="#2a2c31" stroke-width="7"/><circle cx="200" cy="200" r="116" fill="#4a4e57"/>
      <circle cx="200" cy="200" r="106" fill="#000"/>
      <path transform="translate(200 200) scale(.44) translate(-277 -277)" d="M145 135A194 194 0 0 1 410 135L320 277L410 419A194 194 0 0 1 145 419L235 277Z" fill="#568a23"/>
      <path class="spark" d="M200 168L207 193L232 200L207 207L200 232L193 207L168 200L193 193Z" fill="#fff"/></svg>`,
    gold: `<svg viewBox="0 0 80 100" aria-hidden="true"><rect x="5" y="5" width="70" height="90" rx="8" fill="#2a1d00" stroke="#f5c518" stroke-width="6"/>
      <rect x="15" y="15" width="50" height="70" rx="4" fill="none" stroke="#b08000" stroke-width="3"/><path d="M40 28l9 14-9 30-9-30z M24 50l16-6 16 6-16 6z" fill="#ffd84a"/></svg>`,
  };
  function paintFx(box, list) {
    const keep = new Set(list.map((f) => f.key));
    for (const el of [...box.children]) {
      if (keep.has(el.dataset.key) || el.classList.contains("out")) continue;
      el.classList.add("out"); setTimeout(() => el.remove(), 380);
    }
    for (const f of list) {
      if ([...box.children].some((el) => el.dataset.key === f.key)) continue;
      const el = document.createElement("div");
      el.className = `fx fx-${FX_BADGE[f.name] || f.name === "impact" ? f.name : "omni"} fx-${f.pos}`;
      el.dataset.key = f.key;
      // Chữ rơi vào theo làn sóng (lệch lên xuống so le như effect fansub) rồi xếp thẳng hàng; cố định theo vị trí chữ
      const chars = [...f.text], mid = (chars.length - 1) / 2;
      const letters = chars.map((ch, i) => (ch === " " ? `<i class="sp"></i>`
        : `<b style="--i:${i};--dy:${Math.round(Math.sin(i * 1.3) * 130)}%;--dx:${Math.round((i - mid) * 14)}%;--r:${Math.round(Math.cos(i * 1.7) * 25)}deg">${esc(ch)}</b>`)).join("");
      el.style.setProperty("--n", chars.length);
      // Tia sáng bắn ra dọc theo chữ + vòng sóng năng lượng lúc chữ xếp xong
      const sparks = Array.from({ length: 16 }, (_, k) => `<i style="--x:${((k / 15 - 0.5) * chars.length * 0.55).toFixed(2)}em;--a:${Math.round(-90 + Math.sin(k * 2.1) * 75 + (k % 2 ? 180 : 0))}deg;--d:${(1.1 + ((k * 7) % 5) * 0.28).toFixed(2)}em;--k:${k}"></i>`).join("");
      el.innerHTML = `${FX_BADGE[f.name] ? `<span class="fx-badge">${FX_BADGE[f.name]}</span>` : ""}<span class="fx-ring"></span><span class="fx-text">${letters}</span>`
        + `<span class="fx-flash"></span><span class="fx-sparks">${sparks}</span>`;
      box.appendChild(el);
    }
  }
  // Bảng chọn nhanh: cỡ chữ · phông · kiểu (đổi ở đâu cũng áp ngay mọi nơi)
  const subLookHtml = () => {
    const k = subLook();
    const sel = (key, opts, cur, title) => `<select class="select" data-sub-look="${key}" title="${title}" aria-label="${title}">${Object.entries(opts).map(([v, o]) =>
      `<option value="${v}"${v === cur ? " selected" : ""}>${esc(Array.isArray(o) ? o[0] : o)}</option>`).join("")}</select>`;
    return `<div class="sub-look"><b title="Phụ đề">Aa</b>${sel("subSize", SUB_SIZES, k.size, "Cỡ chữ")}${sel("subFont", SUB_FONTS, k.font, "Phông chữ")}${sel("subStyle", SUB_STYLES, k.style, "Kiểu chữ")}</div>`;
  };
  document.addEventListener("change", (e) => {
    const sel = e.target.closest?.("[data-sub-look]");
    if (!sel) return;
    setSubLook({ [sel.dataset.subLook]: sel.value });
    document.querySelectorAll(`[data-sub-look="${sel.dataset.subLook}"]`).forEach((x) => { if (x !== sel) x.value = sel.value; });
  });
  const isTouch = matchMedia("(pointer: coarse)").matches;
  const fmtTime = (t) => {
    t = Math.max(0, Math.floor(t));
    const h = Math.floor(t / 3600), mm = Math.floor((t % 3600) / 60), ss = String(t % 60).padStart(2, "0");
    return h ? `${h}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
  };
  const store = {
    get(key, fallback) {
      try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
    },
  };
  // Dữ liệu người xem (Danh sách, Xem tiếp, đã xem, đánh giá) lưu theo hồ sơ và đồng bộ giữa các thiết bị.
  const P = window.Profiles;
  const getFavs = () => P.get("favs", []);
  const isFav = (id) => getFavs().includes(id);
  const toggleFav = (id) => {
    const favs = getFavs();
    const next = favs.includes(id) ? favs.filter((f) => f !== id) : [id, ...favs];
    P.set("favs", next);
    return next.includes(id);
  };
  // Mục đã xoá được giữ dạng { deleted: true } để thiết bị khác biết mà xoá theo.
  const rawProgress = () => P.get("progress", {});
  const getProgress = () => Object.fromEntries(Object.entries(rawProgress()).filter(([, e]) => e && !e.deleted && e.duration));
  const getWatched = () => P.get("watched", []);
  // Khoảnh khắc đã lưu (ChillX): { [id phim / tập]: { list: [{ t, at }], updated } } — đồng bộ theo hồ sơ
  const getMarks = () => P.get("marks", {});
  function addMoment(id, t) {
    const all = getMarks();
    const list = all[id] && !all[id].deleted ? [...all[id].list] : [];
    if (!list.some((x) => Math.abs(x.t - t) < 3)) list.push({ t, at: Date.now() });
    list.sort((a, b) => a.t - b.t);
    all[id] = { list: list.slice(-50), updated: Date.now() };
    P.set("marks", all);
  }
  function removeMoment(id, t) {
    const all = getMarks();
    const list = (all[id]?.list || []).filter((x) => x.t !== t);
    all[id] = list.length ? { list, updated: Date.now() } : { deleted: true, updated: Date.now() };
    P.set("marks", all);
  }
  // ---------- Từ điển học qua phim (ChillX) ----------
  const SPEECH = { en: "en-GB", ko: "ko-KR", ja: "ja-JP", zh: "zh-CN", th: "th-TH", fr: "fr-FR", es: "es-ES", de: "de-DE", ru: "ru-RU", id: "id-ID" };
  // Phát âm: file đọc thật (giọng Anh / Mỹ) nếu từ điển có, không thì giọng đọc của máy
  function sayWord(d, accent = "uk") {
    const speak = () => {
      if (!window.speechSynthesis) return;
      const u = new SpeechSynthesisUtterance(d.lemma && d.lemma !== d.word ? d.word : d.word);
      u.lang = d.lang === "en" || !d.lang ? (accent === "us" ? "en-US" : "en-GB") : SPEECH[d.lang] || d.lang;
      u.rate = 0.85;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    };
    const url = d.audio?.[accent] || d.audio?.uk || d.audio?.us;
    if (url) new Audio(url).play().catch(speak); else speak();
  }
  // Tách câu thành từ (Intl.Segmenter tách cả tiếng Nhật / Trung không có dấu cách) → [[đoạn, làTừ]]
  function wordTokens(text, lang) {
    let seg = null;
    try { seg = new Intl.Segmenter(lang || "en", { granularity: "word" }); } catch {}
    return seg ? [...seg.segment(String(text))].map((x) => [x.segment, !!x.isWordLike])
      : String(text).split(/([\p{L}\p{N}'’-]+)/u).map((x, i) => [x, i % 2 === 1]);
  }
  // Từ bấm được để tra; từ đã lưu trong sổ (known) được tô sáng
  function wordsHtml(text, lang, known) {
    return wordTokens(text, lang).map(([w, isWord]) => (isWord
      ? `<span class="lr-w${known?.has(w.toLowerCase()) ? " known" : ""}" data-w="${esc(w)}">${esc(w)}</span>` : esc(w))).join("");
  }
  // So câu gốc với câu người học gõ / nói (dãy con chung dài nhất): tô xanh từ đúng, đỏ từ sai / thiếu → điểm 0–100.
  // Tiếng Nhật / Trung / Thái so theo từng chữ vì cách tách từ của người học và AI dễ khác nhau.
  function alignWords(target, said, lang) {
    const cjk = /^(ja|zh|th)/.test(lang || "");
    const norm = (w) => w.toLowerCase().normalize("NFKC").replace(/[’`]/g, "'").replace(/[^\p{L}\p{N}']/gu, "");
    const toks = (t) => cjk ? [...String(t)].filter((ch) => /[\p{L}\p{N}]/u.test(ch)).map((ch) => [ch, norm(ch)])
      : wordTokens(t, lang).filter(([, w]) => w).map(([w, isWord]) => (isWord ? [w, norm(w)] : null)).filter((x) => x && x[1]);
    const A = toks(target), Bs = toks(said);
    const n = A.length, k = Bs.length, dp = Array.from({ length: n + 1 }, () => new Uint16Array(k + 1));
    // Gần đúng (lỗi chính tả 1 chữ cái ở từ dài) vẫn tính là đúng
    const same = (x, y) => x === y || (x.length > 4 && y.length > 4 && Math.abs(x.length - y.length) <= 1 && [...x].filter((ch, i) => ch !== y[i]).length <= 1);
    for (let i = n - 1; i >= 0; i--) for (let j = k - 1; j >= 0; j--) dp[i][j] = same(A[i][1], Bs[j][1]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const ok = new Set();
    for (let i = 0, j = 0; i < n && j < k;) {
      if (same(A[i][1], Bs[j][1])) { ok.add(i); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
    }
    let idx = 0;
    const html = cjk
      ? [...String(target)].map((ch) => (/[\p{L}\p{N}]/u.test(ch) ? `<i class="${ok.has(idx++) ? "ok" : "bad"}">${esc(ch)}</i>` : esc(ch))).join("")
      : wordTokens(target, lang).map(([w, isWord]) => (isWord && norm(w) ? `<i class="${ok.has(idx++) ? "ok" : "bad"}">${esc(w)}</i>` : esc(w))).join("");
    return { html, hit: ok.size, total: n, score: n ? Math.round((ok.size / n) * 100) : 0 };
  }
  // Giọng ghi âm (webm / mp4) → WAV 16 kHz mono base64 cho máy chủ nhận diện; quá lặng → null
  async function blobToWav16(blob) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    let buf;
    try { buf = await ctx.decodeAudioData(await blob.arrayBuffer()); } finally { ctx.close?.(); }
    const RATE = 16000, len = Math.max(1, Math.ceil(buf.duration * RATE));
    const off = new OfflineAudioContext(1, len, RATE), src = off.createBufferSource();
    src.buffer = buf; src.connect(off.destination); src.start();
    const x = (await off.startRendering()).getChannelData(0);
    let peak = 0; for (let i = 0; i < x.length; i += 4) peak = Math.max(peak, Math.abs(x[i]));
    if (peak < 0.01) return null;
    const g = Math.min(4, 0.9 / peak); // chuẩn hoá âm lượng cho dễ nghe
    const out = new ArrayBuffer(44 + x.length * 2), v = new DataView(out);
    const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    str(0, "RIFF"); v.setUint32(4, 36 + x.length * 2, true); str(8, "WAVE"); str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, x.length * 2, true);
    for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i] * g)) * 0x7fff, true);
    const bytes = new Uint8Array(out);
    let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function dictCardHtml(d, { saved = false, close = true } = {}) {
    const en = !d.lang || d.lang === "en";
    const ctxI = (d.context?.sense || 0) - 1;
    const list = (title, arr) => (arr?.length ? `<div class="dict-sec"><b>${title}</b><span>${arr.map((x) => `<i>${esc(x)}</i>`).join("")}</span></div>` : "");
    return `<div class="dict" data-dict-word="${esc(d.word)}">
      <div class="dict-head"><b class="dict-w">${esc(d.word)}</b>${d.lemma && d.lemma.toLowerCase() !== d.word.toLowerCase() ? `<small>← ${esc(d.lemma)}</small>` : ""}
        ${d.level ? `<span class="dict-lv lv-${esc(d.level.replace(/\W/g, "").toLowerCase())}" title="Trình độ (ước lượng)">${esc(d.level)}</span>` : ""}
        ${close ? `<button class="dict-x" data-dict-close aria-label="Đóng">${icon("close")}</button>` : ""}</div>
      <div class="dict-ipa">${en
        ? `${d.ipa?.uk ? `<button data-say="uk">🇬🇧 <span>${esc(d.ipa.uk)}</span> 🔊</button>` : `<button data-say="uk">🇬🇧 🔊</button>`}
           ${d.ipa?.us && d.ipa.us !== d.ipa.uk ? `<button data-say="us">🇺🇸 <span>${esc(d.ipa.us)}</span> 🔊</button>` : `<button data-say="us">🇺🇸 🔊</button>`}`
        : `<button data-say="uk">${d.reading ? `<span>${esc(d.reading)}</span> ` : ""}🔊</button>`}</div>
      ${d.context?.vi ? `<div class="dict-ctx"><b>Trong câu này:</b> ${esc(d.context.vi)}${d.context.note ? `<small>${esc(d.context.note)}</small>` : ""}</div>` : ""}
      <ol class="dict-senses">${(d.senses || []).map((x, i) => `<li class="${i === ctxI ? "on" : ""}"><i class="dict-pos">${esc(x.pos || "")}</i> <b>${esc(x.vi)}</b>
        ${x.en ? `<span class="dict-en">${esc(x.en)}</span>` : ""}${x.ex ? `<span class="dict-ex">“${esc(x.ex)}”${x.exVi ? `<small>${esc(x.exVi)}</small>` : ""}</span>` : ""}</li>`).join("")}</ol>
      ${list(en ? "Collocations" : "Cụm hay gặp", d.collocations)}${list(en ? "Đồng nghĩa · paraphrase" : "Đồng nghĩa", d.synonyms)}${list("Trái nghĩa", d.antonyms)}${list("Họ từ (word family)", d.family)}
      ${d.ielts ? `<div class="dict-tip">${en ? "<b>IELTS</b> " : "💡 "}${esc(d.ielts)}</div>` : ""}
      <div class="dict-foot"><small>${esc(d.source || "AI")} · cấp độ là ước lượng</small>
        <button class="${saved ? "on" : ""}" data-dict-save>${icon("star")} ${saved ? "Đã lưu" : "Lưu từ"}</button></div>
    </div>`;
  }
  function momentsHtml(m) {
    const all = getMarks();
    const eps = m.show ? m.episodes : [m];
    const rows = eps.flatMap((e) => (all[e.id] && !all[e.id].deleted ? all[e.id].list.map((x) => ({ e, ...x })) : []));
    if (!rows.length) return "";
    return `<section class="moments">
      <h2 class="row-title">${icon("star")} Khoảnh khắc đã lưu <span class="chillx-pill">${icon("spark")}ChillX</span></h2>
      <div class="moment-list">${rows.map((r) => `
        <div class="moment">
          <a href="#/watch/${encodeURIComponent(r.e.id)}?t=${r.t}" class="moment-go">${icon("play")}<b>${fmtTime(r.t)}</b>
            <span>${m.show ? `Tập ${r.e.episode ?? "?"}` : esc(m.title)}</span></a>
          <button class="moment-del" data-moment-del="${esc(r.e.id)}" data-t="${r.t}" aria-label="Xoá khoảnh khắc">${icon("close")}</button>
        </div>`).join("")}</div>
    </section>`;
  }
  const markWatched = (id) => {
    const w = getWatched();
    if (!w.includes(id)) P.set("watched", [id, ...w].slice(0, 2000));
  };
  const saveProgress = (id, time, duration) => {
    if (!duration || !Number.isFinite(duration)) return;
    if (time / duration > 0.95) markWatched(id);
    const all = rawProgress();
    if (time / duration > 0.95 || time < 5) {
      if (!all[id] || all[id].deleted) return;
      all[id] = { deleted: true, updated: Date.now() };
    } else all[id] = { time, duration, updated: Date.now() };
    P.set("progress", all);
  };

  // Đánh giá: 1 = Không thích, 2 = Thích, 3 = Rất thích
  const getRatings = () => P.get("ratings", {});
  const ratingOf = (id) => { const e = getRatings()[id]; return e && !e.deleted ? e.v : 0; };
  const setRating = (id, v) => {
    const all = getRatings();
    all[id] = v ? { v, updated: Date.now() } : { deleted: true, updated: Date.now() };
    P.set("ratings", all);
  };
  // Tập nên phát khi bấm "Phát" một bộ phim: tập đang xem dở gần nhất, nếu không thì tập đầu tiên chưa xem.
  function nextEpisodeOf(show) {
    const progress = getProgress();
    const watching = show.episodes.filter((e) => progress[e.id])
      .sort((a, b) => progress[b.id].updated - progress[a.id].updated)[0];
    if (watching) return watching;
    const watched = getWatched();
    const lastSeen = show.episodes.reduce((i, e, idx) => (watched.includes(e.id) ? idx : i), -1);
    return show.episodes[lastSeen + 1] || show.episodes[0];
  }
  const loginHref = (target) => "#/login/" + encodeURIComponent(target);
  const playHref = (m) => {
    const target = "#/watch/" + (m.show ? nextEpisodeOf(m).id : m.id);
    return m.locked || (m.show && m.episodes[0]?.locked) ? loginHref(target) : target;
  };

  const clearProgress = (ids) => {
    const all = rawProgress();
    ids.forEach((id) => { if (all[id]) all[id] = { deleted: true, updated: Date.now() }; });
    P.set("progress", all);
  };

  // Phim đã bị xoá khỏi thư viện → bỏ khỏi Xem tiếp và Danh sách của hồ sơ đang dùng.
  const forget = (ids) => {
    clearProgress(ids);
    if (getFavs().some((f) => ids.includes(f))) P.set("favs", getFavs().filter((f) => !ids.includes(f)));
  };

  const progressPct = (id) => {
    const p = getProgress()[id];
    return p ? Math.min(100, (p.time / p.duration) * 100) : 0;
  };

  // ---------- Tiện ích ----------
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const normalize = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();
  const hueOf = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  // Hồ sơ trẻ em chỉ thấy phim độ tuổi P / K hoặc thể loại hoạt hình, gia đình, thiếu nhi.
  const KIDS_GENRES = /hoạt hình|gia đình|thiếu nhi|trẻ em|animation|family|kids/i;
  const kidsOk = (m) => ["P", "K"].includes(m.age) || m.genres.some((g) => KIDS_GENRES.test(g));
  // Phim 18+ không lẫn vào trang chủ / tìm kiếm / gợi ý — chỉ nằm trong mục "Phim 18+" (tài khoản được cấp quyền)
  const general = () => Cloud.movies().filter((m) => !m.adult);
  // Góc 18+ đang tắt: ẩn khỏi mọi menu (kể cả quản trị viên), chặn luôn đường dẫn #/adult, #/adult-mine, #/people
  const ADULT_ZONE = false;
  const adultOk = () => ADULT_ZONE && !P.isKids() && !!Cloud.user()?.adult;
  const adultList = () => (adultOk() ? Cloud.movies().filter((m) => m.adult) : []);
  // Ảnh diễn viên Góc 18+ (quản trị viên đặt, dùng chung theo tên): { tên: phiên bản ảnh }
  let adultPeople = null, adultPeopleAt = 0;
  const loadAdultPeople = (force = false) => {
    if (!adultOk() || (!force && adultPeople && Date.now() - adultPeopleAt < 300_000)) return;
    adultPeopleAt = Date.now();
    Cloud.call("/api/adult/people").then((r) => {
      const next = Object.fromEntries((r.people || []).map((x) => [x.name, x.v]));
      const changed = JSON.stringify(next) !== JSON.stringify(adultPeople || {});
      adultPeople = next;
      if (changed) rerender();
    }).catch(() => {});
  };
  const personPhoto = (name) => (adultPeople?.[name] ? `/api/adult/people/photo?name=${encodeURIComponent(name)}&v=${adultPeople[name]}` : null);
  const isAdminUser = () => Cloud.user()?.role === "admin";
  // Chọn ảnh → cắt vuông giữa ảnh, thu về 480×480 JPEG → gửi lên (quản trị viên)
  function pickPersonPhoto(name) {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = "image/*";
    inp.onchange = async () => {
      const f = inp.files[0];
      if (!f) return;
      try {
        const img = await createImageBitmap(f);
        const side = Math.min(img.width, img.height), S = Math.min(480, side);
        // ảnh chân dung (cao hơn rộng): lấy phần trên (mặt thường nằm ở 1/3 trên)
        const sx = (img.width - side) / 2, sy = img.height > img.width ? Math.min((img.height - side) * 0.2, img.height - side) : (img.height - side) / 2;
        const cv = Object.assign(document.createElement("canvas"), { width: S, height: S });
        cv.getContext("2d").drawImage(img, sx, sy, side, side, 0, 0, S, S);
        const blob = await new Promise((res) => cv.toBlob(res, "image/jpeg", 0.88));
        const r = await fetch(`/api/adult/people/photo?name=${encodeURIComponent(name)}`, { method: "PUT", credentials: "same-origin", headers: { "content-type": "image/jpeg" }, body: blob });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Lỗi " + r.status);
        adultPeople = { ...(adultPeople || {}), [name]: j.v || Date.now() };
        toast(`Đã đổi ảnh của ${name}`);
        rerender();
      } catch (err) { toast("Không đổi được ảnh: " + err.message, { error: true }); }
    };
    inp.click();
  }
  async function delPersonPhoto(name) {
    if (!confirm(`Xoá ảnh của ${name}?`)) return;
    const r = await fetch(`/api/adult/people/photo?name=${encodeURIComponent(name)}`, { method: "DELETE", credentials: "same-origin" });
    if (!r.ok) { toast("Không xoá được ảnh", { error: true }); return; }
    if (adultPeople) delete adultPeople[name];
    toast(`Đã xoá ảnh của ${name}`);
    rerender();
  }
  const catalog = () => (P.isKids() ? general().filter(kidsOk) : general());
  const byId = (id) => catalog().find((m) => m.id === id) || adultList().find((m) => m.id === id) ||
    Cloud.episodes().find((m) => m.id === id && (!P.isKids() || catalog().some((s) => s.id === m.showId)));

  // % phù hợp: dựa trên thể loại của các phim hồ sơ này đã đánh giá / đã xem.
  const NEUTRAL = ["Phim của tôi", "Phim lẻ", "Phim bộ", "Trailer"];
  function affinity() {
    const aff = {};
    const add = (m, w) => m?.genres.forEach((g) => { if (!NEUTRAL.includes(g)) aff[g] = (aff[g] || 0) + w; });
    for (const [id, e] of Object.entries(getRatings())) {
      if (!e.deleted) add(byId(id), e.v === 3 ? 2 : e.v === 2 ? 1 : -2);
    }
    getWatched().slice(0, 200).forEach((id) => add(byId(id), 0.4));
    return aff;
  }
  function matchOf(m, aff = affinity()) {
    if (!Object.keys(aff).length || m.mine) return null;
    const r = ratingOf(m.id);
    if (r === 1) return 0;
    const gs = m.genres.filter((g) => !NEUTRAL.includes(g));
    const score = gs.reduce((n, g) => n + (aff[g] || 0), 0) / Math.max(1, Math.sqrt(gs.length));
    return Math.round(Math.max(55, Math.min(99, 74 + score * 7 + ((m.rating || 7) - 7) * 4 + (r ? 6 : 0))));
  }

  const bgAttr = (m, cls = "thumb", lazy = false) => m.poster
    ? (lazy ? `class="${cls} lazy" data-bg="${esc(m.poster)}"` : `class="${cls}" style="background-image:url('${esc(m.poster)}')"`)
    : `class="${cls} noimg" data-hue style="--hue:${hueOf(m.title)}"`;

  const metaInline = (m) => {
    const match = matchOf(m);
    return `
    ${match === 0 ? `<span class="muted">Không hợp với bạn</span>`
      : match ? `<span class="score">${match}% phù hợp</span>`
      : m.rating ? `<span class="score">★ ${m.rating.toFixed(1)}</span>` : ""}
    ${m.year ? `<span>${m.year}</span>` : ""}
    ${m.duration ? `<span>${esc(m.duration)}</span>` : ""}
    ${m.countries?.[0] ? `<span class="tag">${esc(m.countries[0])}</span>` : ""}`;
  };
  const genresHtml = (m) => `<div class="genres">${m.genres.map((g) => `<span>${esc(g)}</span>`).join("")}</div>`;

  const RATES = [[1, "thumbDown", "Không thích"], [2, "thumbUp", "Thích"], [3, "thumbs2", "Rất thích!"]];
  const rateGroup = (m) => {
    const cur = ratingOf(m.id);
    return `<div class="rate-group" role="group" aria-label="Đánh giá">${RATES.map(([v, ic, label]) =>
      `<button class="circle-btn${cur === v ? " on" : ""}" data-rate="${m.id}" data-v="${v}" title="${label}" aria-label="${label}"
        aria-pressed="${cur === v}">${icon(ic)}</button>`).join("")}</div>`;
  };
  const favBtn = (m) => {
    const on = isFav(m.id);
    return `<button class="circle-btn" data-fav="${m.id}" aria-label="${on ? "Bỏ khỏi danh sách" : "Thêm vào Danh sách của tôi"}"
      title="${on ? "Bỏ khỏi danh sách" : "Thêm vào Danh sách của tôi"}">${icon(on ? "check" : "plus")}</button>`;
  };

  // Khung chờ (thay cho chữ "Đang tải…")
  const skeleton = (n = 12) => `<div class="page"><div class="sk sk-title"></div>
    <div class="grid">${'<div class="sk sk-card"></div>'.repeat(n)}</div></div>`;

  // Thông báo: thẻ nổi phía trên, biểu tượng theo loại (lỗi / thành công / quà / thông tin), chạm để tắt, tối đa 3 cái
  function toast(message, { error = false, type, duration } = {}) {
    const box = $("#toast");
    const msg = String(message);
    const kind = type || (error ? "error" : /^🎉/u.test(msg) ? "party" : /^🎲/u.test(msg) ? "dice"
      : /^(Đã|Đang|Lưu)/.test(msg) ? "ok" : "info");
    const ic = { error: "info", party: "spark", dice: "dice", ok: "check", info: "info" }[kind];
    const el = document.createElement("div");
    el.className = `toast-item ${kind}`;
    el.setAttribute("role", kind === "error" ? "alert" : "status");
    el.innerHTML = `<span class="toast-ic">${icon(ic)}</span><span class="toast-msg"></span><button class="toast-x" aria-label="Đóng">${icon("close")}</button><i class="toast-bar"></i>`;
    el.querySelector(".toast-msg").textContent = msg.replace(/^(🎉|🎲|✅)\s*/u, "");
    const ms = duration || (kind === "error" ? 5500 : kind === "party" ? 5000 : 3200);
    el.style.setProperty("--ms", ms + "ms");
    let timer;
    const close = () => {
      clearTimeout(timer);
      if (el.classList.contains("out")) return;
      el.classList.add("out");
      setTimeout(() => { el.remove(); if (!box.children.length) box.hidden = true; }, 220);
    };
    el.addEventListener("click", close);
    box.hidden = false;
    box.append(el);
    while (box.children.length > 3) box.firstElementChild.remove();
    timer = setTimeout(close, ms);
  }

  // ---------- Thẻ phim & hàng phim ----------
  // Độc quyền ChillX: tài khoản chưa có ChillX bị khoá (máy chủ cũng chặn file phim)
  const vipLocked = (m) => !!m?.vip && !Cloud.chillx();
  const vipTag = (m) => (m.vip?.admin ? `<span class="card-vip qtv">${icon("lock")}Chỉ QTV</span>`
    : m.vip || m.vipEps ? `<span class="card-vip">${icon(vipLocked(m) || (m.vipEps && !Cloud.chillx()) ? "lock" : "spark")}${m.vip?.until || (!m.vip && m.vipEps) ? "Xem sớm" : "ChillX"}</span>` : "");
  // tall: thẻ dọc dùng poster dọc (như trang phim); phim chưa có poster dọc thì dùng ảnh ngang cắt giữa
  function card(m, { tall = false } = {}) {
    const p = progressPct(m.id);
    const vp = tall && m.vposter;
    return `
      <button class="card${tall ? " tall" : ""}${vp ? " has-vp" : ""}" data-card="${m.id}" aria-label="${esc(m.title)}">
        <div ${bgAttr(vp ? { ...m, poster: m.vposter } : m, "thumb", true)}${vp && m.poster ? ` data-fb="${esc(m.poster)}"` : ""}>
          ${m.badge ? `<span class="card-new">${esc(m.badge)}</span>` : ""}
          ${vipTag(m)}
          ${exclOf(m) && m.adult ? `<span class="card-excl">${icon(adultLocked(m) ? "lock" : "spark")}Độc quyền</span>` : ""}
          ${m.adult ? `<span class="card-18">18+</span>` : ""}
          ${m.show ? `<span class="card-badge">${m.episodes.length} tập</span>` : ""}
          <div class="card-label"${p ? ' style="padding-bottom:14px"' : ""}>${esc(m.label || m.title)}</div>
          ${p ? `<div class="card-progress"><i style="width:${p}%"></i></div>` : ""}
        </div>
      </button>`;
  }
  const top10Card = (m, i) => `
    <button class="card top10" data-card="${m.id}" aria-label="Top ${i + 1}: ${esc(m.title)}">
      <span class="rank" aria-hidden="true">${i + 1}</span>
      <span ${bgAttr({ ...m, poster: m.vposter || m.poster }, "poster", true)}${m.vposter && m.poster ? ` data-fb="${esc(m.poster)}"` : ""}></span>
    </button>`;

  // Hàng phim dùng thẻ dọc (poster); wide: thẻ ngang (Xem tiếp — thấy khung hình tập đang xem và thanh tiến độ)
  function row(title, items, { top10 = false, wide = false, more = "" } = {}) {
    if (!items.length) return "";
    return `
      <section class="row">
        <h2 class="row-title">${esc(title)}${more ? `<a class="row-more" href="${esc(more)}">Xem tất cả ${icon("right")}</a>` : ""}</h2>
        <div class="slider">
          <button class="slider-btn prev disabled" data-slide="-1" aria-label="Xem trước">${icon("left")}</button>
          <div class="slider-track">${items.map((m, i) => (top10 ? top10Card(m, i) : card(m, { tall: !wide }))).join("")}</div>
          <button class="slider-btn next" data-slide="1" aria-label="Xem tiếp">${icon("right")}</button>
        </div>
      </section>`;
  }

  function updateSlider(track) {
    const slider = track.parentElement;
    slider.querySelector(".prev").classList.toggle("disabled", track.scrollLeft <= 2);
    slider.querySelector(".next").classList.toggle("disabled",
      track.scrollLeft + track.clientWidth >= track.scrollWidth - 2);
  }
  const updateSliders = () => document.querySelectorAll(".slider-track").forEach(updateSlider);
  document.addEventListener("scroll", (e) => {
    if (e.target.classList?.contains("slider-track")) updateSlider(e.target);
  }, true);

  // Ảnh thẻ phim chỉ tải khi sắp hiện ra (trang nhẹ và nhanh hơn trên điện thoại)
  const lazyIO = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const el = e.target;
      lazyIO.unobserve(el);
      const img = new Image(), src = smallSrc(el.dataset.bg, el);
      img.onload = () => { el.style.backgroundImage = `url('${src}')`; el.classList.add("loaded"); };
      // Poster dọc lỗi → dùng ảnh ngang thay
      img.onerror = () => { el.style.backgroundImage = `url('${el.dataset.fb || el.dataset.bg}')`; el.classList.add("loaded"); };
      img.src = src;
    }
  }, { rootMargin: "300px 600px" }) : null;
  // Thẻ phim nhỏ (≤ ~560 điểm ảnh thật) → xin ảnh bản nhỏ (?s=1) của ảnh trong kho: nhẹ hơn ảnh gốc nhiều lần trên 4G
  function smallSrc(url, el) {
    if (!/^\/media\/.+[?&]v=/.test(url || "") || /[?&]s=1/.test(url)) return url;
    const px = (el.offsetWidth || 200) * Math.min(3, devicePixelRatio || 1);
    return px <= 560 ? url + "&s=1" : url;
  }
  function lazyScan() {
    document.querySelectorAll(".lazy[data-bg]:not([data-lz])").forEach((el) => {
      el.dataset.lz = "1";
      if (lazyIO) lazyIO.observe(el);
      else { el.style.backgroundImage = `url('${el.dataset.bg}')`; el.classList.add("loaded"); }
    });
  }
  let lazyQueued = false;
  new MutationObserver(() => { if (!lazyQueued) { lazyQueued = true; requestAnimationFrame(() => { lazyQueued = false; lazyScan(); }); } })
    .observe(document.getElementById("app"), { childList: true, subtree: true });

  // ---------- Trang chủ ----------
  let heroId = null;
  // Hàng nút chọn nhanh dưới ảnh lớn trang chủ
  const quickChips = () => P.isKids() ? "" : `<nav class="quick-chips" aria-label="Chọn nhanh">
      <a href="#/series">${icon("film")}Phim bộ</a><a href="#/movies">${icon("play")}Phim lẻ</a><a href="#/browse">${icon("list")}Duyệt phim</a>
      <a href="#/ranking">${icon("star")}Xếp hạng</a>${sched.list?.length ? `<a href="#/schedule">${icon("clock")}Lịch chiếu</a>` : ""}<a href="#/list">${icon("plus")}Danh sách</a>
      ${Cloud.authed() ? `<button type="button" data-ai-pick class="gold">${icon("spark")}AI gợi ý</button>` : ""}</nav>`;

  // ---------- Ảnh lớn đầu trang chủ: nhãn, thông tin nhanh, tự đổi phim ----------
  let heroList = [], heroTimer = null;
  const resLabel = (r) => (r >= 2000 ? "4K" : r >= 1000 ? "Full HD" : r ? "HD" : "");
  function billboardHtml(hero) {
    const rank = heroList.indexOf(hero);
    const res = resLabel(Math.max(hero.res || 0, ...(hero.episodes || []).map((e) => e.res || 0)));
    const score = scoreOf(hero)?.value;
    const chips = [
      score ? `<span class="bb-chip score">★ ${score.toFixed(1)}</span>` : "",
      hero.year ? `<span class="bb-chip">${hero.year}</span>` : "",
      res ? `<span class="bb-chip hd">${res}</span>` : "",
      hero.show ? `<span class="bb-chip">${hero.episodes.length} tập</span>` : hero.duration ? `<span class="bb-chip">${esc(hero.duration)}</span>` : "",
      hero.countries?.[0] ? `<span class="bb-chip">${esc(hero.countries[0])}</span>` : "",
    ].join("");
    const genres = hero.genres.filter((g) => !NEUTRAL.includes(g)).slice(0, 3);
    return `
        <section class="billboard" data-hero="${hero.id}" style="background-image:url('${esc(hero.poster)}')">
          <div class="billboard-info">
            <div class="bb-kicker">${icon("spark")}${hero.show ? "Phim bộ" : "Phim lẻ"}${hero.badge ? ` · ${esc(hero.badge)}` : ""}</div>
            <h1 class="billboard-title">${esc(hero.title)}</h1>
            <div class="bb-chips">${chips}</div>
            ${genres.length ? `<div class="bb-genres">${genres.map(esc).join("<i>•</i>")}</div>` : ""}
            ${hero.description ? `<p class="billboard-desc">${esc(hero.description)}</p>` : ""}
            <div class="btns">
              <a class="btn btn-white" href="${playHref(hero)}">${icon("play")} ${getProgress()[hero.id] ? "Xem tiếp" : "Xem ngay"}</a>
              <button class="btn btn-gray" data-info="${hero.id}">${icon("info")} Chi tiết</button>
              <button class="btn btn-gray btn-icon-only" data-random title="Chọn giúp một phim bạn chưa xem" aria-label="Ngẫu nhiên">${icon("dice")}</button>
              ${Cloud.authed() ? `<button class="btn btn-gray btn-ai-pick" data-ai-pick title="Nói tâm trạng — AI chọn phim trong kho cho bạn">${icon("spark")}<span>Tối nay xem gì?</span></button>` : ""}
            </div>
          </div>
          ${heroList.length > 1 ? `<div class="bb-dots">${heroList.map((m, i) => `<button type="button" data-hero-go="${m.id}" class="${i === rank ? "on" : ""}" aria-label="${esc(m.title)}"></button>`).join("")}</div>` : ""}
          <button class="circle-btn billboard-mute" data-preview-mute hidden aria-label="Bật tiếng xem trước">${icon("volOff")}</button>
        </section>`;
  }
  function showHero(id) {
    const bb = document.querySelector(".billboard"), m = byId(id);
    if (!bb || !m) return;
    heroId = id;
    bb.querySelector(".billboard-video")?.remove();
    const tpl = document.createElement("div");
    tpl.innerHTML = billboardHtml(m).trim();
    const nb = tpl.firstElementChild;
    nb.classList.add("bb-in");
    bb.replaceWith(nb);
    startPreview(m);
  }
  // Tự đổi phim sau 10 giây (dừng khi đang phát xem trước, rê chuột lên ảnh lớn, hoặc đã cuộn xuống)
  setInterval(() => {
    const bb = document.querySelector(".billboard");
    if (!bb || heroList.length < 2 || document.hidden || bb.classList.contains("previewing") || bb.matches(":hover") || scrollY > innerHeight * 0.4) return;
    const i = heroList.findIndex((m) => m.id === bb.dataset.hero);
    showHero(heroList[(i + 1) % heroList.length].id);
  }, 10_000);
  document.addEventListener("click", (e) => { const d = e.target.closest("[data-hero-go]"); if (d) showHero(d.dataset.heroGo); });
  // Trang phim: mở / thu gọn phần giới thiệu
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tp-more]");
    if (!b) return;
    const box = b.closest(".tp-desc"), open = box.classList.toggle("open");
    b.innerHTML = `${open ? "Thu gọn" : "Xem thêm"} ${icon(open ? "up" : "down")}`;
  });

  function renderHome() {
    const all = catalog();
    const aff = affinity();
    const disliked = (m) => ratingOf(m.id) === 1;
    const featured = all.filter((m) => (m.featured || m.mine) && m.poster && !disliked(m));
    if (!heroId || !byId(heroId)) heroId = featured[Math.floor(Math.random() * featured.length)]?.id;
    // Ảnh lớn tự đổi giữa vài phim nổi bật (bắt đầu từ phim đang chọn)
    const fi = featured.findIndex((m) => m.id === heroId);
    heroList = fi < 0 ? featured.slice(0, 6) : [...featured.slice(fi), ...featured.slice(0, fi)].slice(0, 6);
    const hero = byId(heroId);

    const progress = getProgress();
    const continueList = Object.entries(progress)
      .sort((a, b) => b[1].updated - a[1].updated)
      .map(([id]) => byId(id)).filter((m) => m && !m.adult);
    const favs = getFavs().map(byId).filter((m) => m && !m.adult);
    const public_ = all;
    const top = [...all].filter((m) => !disliked(m))
      .sort((a, b) => (likes[b.id] || 0) - (likes[a.id] || 0) || (scoreOf(b)?.value || 0) - (scoreOf(a)?.value || 0)).slice(0, 10);
    const watched = getWatched();
    const fresh = (m) => !disliked(m) && !watched.includes(m.id) && !getProgress()[m.id] && !ratingOf(m.id);
    const forYou = Object.keys(aff).length
      ? public_.filter(fresh).map((m) => [m, matchOf(m, aff)]).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([m]) => m)
      : [];
    const liked = Object.entries(getRatings()).filter(([, e]) => !e.deleted && e.v >= 2)
      .sort((a, b) => b[1].updated - a[1].updated).map(([id]) => byId(id)).find(Boolean);
    const because = liked ? public_.filter((m) => m.id !== liked.id && fresh(m) &&
      m.genres.some((g) => !NEUTRAL.includes(g) && liked.genres.includes(g))).slice(0, 12) : [];
    // Hàng theo quốc gia và thể loại (khi có từ 2 phim trở lên)
    const groupBy = (keyOf) => {
      const map = new Map();
      for (const m of all) for (const k of keyOf(m)) { const key = genreKey(k); if (!map.has(key)) map.set(key, [k, []]); map.get(key)[1].push(m); }
      return [...map.values()].filter(([, l]) => l.length >= 2).sort((a, b) => b[1].length - a[1].length);
    };
    const countryRows = groupBy((m) => m.countries || []).slice(0, 4);
    const genreRows = groupBy((m) => m.genres.filter((g) => !NEUTRAL.includes(g))).slice(0, 6);
    const series = all.filter((m) => m.show), movies = all.filter((m) => !m.show);
    if (!all.length && !Cloud.isReady()) {
      app.innerHTML = skeleton(8);
      Cloud.whenReady().then(() => { if (currentPage === "home") rerender(); }, () => { if (currentPage === "home") rerender(); });
      // Chờ lâu (mạng chậm) → nói rõ đang làm gì, có nút tải lại — không để khung xám im lặng
      setTimeout(() => {
        if (currentPage !== "home" || Cloud.isReady() || app.querySelector(".slow-note")) return;
        app.querySelector(".page")?.insertAdjacentHTML("afterbegin", `<div class="slow-note">${icon("clock")}<span><b>Đang tải danh sách phim…</b>
          <small>Mạng đang chậm nên lâu hơn bình thường. Chờ thêm chút, hoặc tải lại trang.</small></span>
          <button class="btn btn-gray btn-sm" onclick="location.reload()">Tải lại</button></div>`);
      }, 6000);
      return;
    }
    if (!all.length) {
      app.innerHTML = `<div class="page empty-home">
        <h1>Chưa có phim nào</h1>
        ${Explore.available() ? `<a class="btn btn-white" href="#/explore">${icon("search")} Tra cứu phim</a>` : ""}
        ${Cloud.canEdit() ? `<p class="muted">Tải phim đầu tiên lên để bắt đầu.</p><a class="btn btn-red" href="#/mine">${icon("upload")} Tải phim lên</a>`
          : Cloud.unreachable() ? `<p class="muted">Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.</p>
              <button class="btn btn-red" data-cloud-retry>Thử lại</button>`
          : !Cloud.online() ? `<p class="muted">Bản này chỉ có giao diện. Phim nằm ở bản chạy trên Cloudflare Workers.</p>`
          : Cloud.authed() ? `<p class="muted">Chủ trang chưa thêm phim nào. Quay lại sau nhé!</p>`
          : `<p class="muted">Đăng nhập để xem phim.</p><a class="btn btn-red" href="#/login">Đăng nhập</a>`}
      </div>`;
      return;
    }

    app.innerHTML = `
      ${hero ? billboardHtml(hero) : `<div style="height:calc(var(--header-h) + 20px)"></div>`}
      <div class="rows">
        ${quickChips()}
        ${row("Xem tiếp", continueList, { wide: true, more: "#/history" })}
        ${P.isKids() ? "" : row("Mới cập nhật", catalog().slice(0, 20), { more: "#/search" })}
        ${!P.isKids() && sched.list?.length ? `<section class="row"><h2 class="row-title"><a href="#/schedule">Sắp chiếu ${icon("right")}</a></h2>
          <div class="slider">
            <button class="slider-btn prev disabled" data-slide="-1" aria-label="Xem trước">${icon("left")}</button>
            <div class="slider-track">${sched.list.slice(0, 20).map(upcomingCard).join("")}</div>
            <button class="slider-btn next" data-slide="1" aria-label="Xem tiếp">${icon("right")}</button>
          </div></section>` : ""}
        ${row("Top 10 hôm nay", top, { top10: true })}
        ${row("Gợi ý cho bạn", forYou)}
        ${row("Điểm cao — đáng xem", all.filter((x) => (scoreOf(x)?.value || 0) >= 7.5 && !x.showId)
          .sort((a, b) => scoreOf(b).value - scoreOf(a).value).slice(0, 20))}
        ${liked ? row(`Vì bạn đã thích ${liked.title}`, because) : ""}
        ${row("Danh sách của tôi", favs, { more: "#/list" })}
        ${series.length && movies.length ? row("Phim bộ", series.slice(0, 20), { more: "#/series" }) + row("Phim lẻ", movies.slice(0, 20), { more: "#/movies" }) : ""}
        ${countryRows.map(([c, list]) => row(`Phim ${c}`, list.slice(0, 20), { more: "#/browse/c/" + encodeURIComponent(c) })).join("")}
        ${genreRows.map(([g, list]) => row(g, list.slice(0, 20), { more: "#/browse/g/" + encodeURIComponent(g) })).join("")}
      </div>`;
    updateSliders();
    if (hero) startPreview(hero);
    if (sched.list?.length) tickCountdowns();
    // Lịch chiếu tải sau (không chặn trang chủ); có dữ liệu mới thì vẽ lại
    if (Cloud.authed() && !P.isKids() && Date.now() - sched.at > 60_000) {
      const had = JSON.stringify(sched.list || []);
      loadSchedule().then((l) => { if (currentPage === "home" && JSON.stringify(l) !== had) rerender(); });
    }
  }

  // Sau vài giây, phát không tiếng một đoạn của phim ở ảnh lớn đầu trang (tắt được trong Cài đặt phát).
  let previewTimer;
  function startPreview(hero) {
    clearTimeout(previewTimer);
    const prefs = getPrefs();
    const target = hero.show ? hero.episodes[0] : hero;
    if (!prefs.previews || isTouch || !target?.video || target.locked || dataSaver()) return;
    previewTimer = setTimeout(() => {
      const bb = document.querySelector(".billboard");
      if (!bb || scrollY > innerHeight * 0.5) return;
      const v = document.createElement("video");
      v.className = "billboard-video";
      v.setAttribute("controlslist", "nodownload"); v.disablePictureInPicture = true;
      v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = target.video;
      v.addEventListener("loadedmetadata", () => {
        if (v.duration > 180) v.currentTime = v.duration * 0.12;
        v.play().catch(() => v.remove());
      }, { once: true });
      v.addEventListener("playing", () => {
        bb.classList.add("previewing");
        const mute = bb.querySelector("[data-preview-mute]");
        mute.hidden = false;
        mute.onclick = () => {
          v.muted = !v.muted;
          mute.innerHTML = icon(v.muted ? "volOff" : "volOn");
          mute.setAttribute("aria-label", v.muted ? "Bật tiếng xem trước" : "Tắt tiếng xem trước");
        };
      }, { once: true });
      const stop = () => { bb.classList.remove("previewing"); bb.querySelector("[data-preview-mute]").hidden = true; setTimeout(() => v.remove(), 600); };
      v.addEventListener("ended", stop);
      v.addEventListener("error", () => v.remove());
      setTimeout(() => { if (v.isConnected) stop(); }, 45_000);
      bb.prepend(v);
    }, 2500);
  }
  addEventListener("scroll", () => {
    const v = document.querySelector(".billboard-video");
    if (v) scrollY > innerHeight * 0.6 ? v.pause() : v.paused && v.play().catch(() => {});
  }, { passive: true });

  // ---------- Trang lưới ----------

  // ---------- Duyệt phim: lọc theo thể loại, loại, năm; sắp xếp ----------
  const browse = { genre: "Tất cả", country: "Tất cả", type: "all", decade: "all", sort: "new" };
  // Gộp thể loại trùng nhau: "Chính kịch" / "Chính Kịch" / "Phim Chính Kịch" (TMDB)
  const genreKey = (g) => g.toLocaleLowerCase("vi").replace(/^phim\s+(?=\S+\s)/, "");
  let browseKind = null; // null = Duyệt phim, "series" = Phim bộ, "movie" = Phim lẻ
  function renderBrowse(kind = browseKind) {
    browseKind = kind;
    const all = catalog().filter((m) => !kind || (kind === "series" ? m.show : !m.show));
    // Gom nhãn trùng (hoa / thường, "Phim …") và đếm số phim mỗi nhãn
    const labelsOf = (keyOf) => {
      const labels = new Map();
      for (const m of all) for (const g of keyOf(m)) {
        const k = genreKey(g), cur = labels.get(k);
        const label = !cur || (/^Phim /.test(cur[0]) && !/^Phim /.test(g)) || (cur[0] !== cur[0].toLowerCase() && g.slice(1) === g.slice(1).toLowerCase()) ? g : cur[0];
        labels.set(k, [label, (cur?.[1] || 0) + 1]);
      }
      return [...labels.values()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "vi"));
    };
    const genres = labelsOf((m) => m.genres.filter((x) => !NEUTRAL.includes(x)));
    const countries = labelsOf((m) => m.countries || []);
    const decades = [...new Set(all.map((m) => m.year && Math.floor(m.year / 10) * 10).filter(Boolean))].sort((a, b) => b - a);
    if (browse.genre !== "Tất cả" && !genres.some(([g]) => genreKey(g) === genreKey(browse.genre))) browse.genre = "Tất cả";
    if (browse.country !== "Tất cả" && !countries.some(([c]) => genreKey(c) === genreKey(browse.country))) browse.country = "Tất cả";
    const has = (list, v) => list.some((x) => genreKey(x) === genreKey(v));
    const list = all
      .filter((m) => browse.genre === "Tất cả" || has(m.genres, browse.genre))
      .filter((m) => browse.country === "Tất cả" || has(m.countries || [], browse.country))
      .filter((m) => kind || browse.type === "all" || (browse.type === "series" ? m.show : !m.show))
      .filter((m) => browse.decade === "all" || Math.floor((m.year || 0) / 10) * 10 === Number(browse.decade))
      .sort((a, b) => browse.sort === "score" ? (scoreOf(b)?.value || 0) - (scoreOf(a)?.value || 0)
        : browse.sort === "year" ? (b.year || 0) - (a.year || 0)
        : browse.sort === "az" ? a.title.localeCompare(b.title, "vi")
        : browse.sort === "match" ? (matchOf(b) ?? 0) - (matchOf(a) ?? 0)
        : (b.created || 0) - (a.created || 0) || (b.year || 0) - (a.year || 0));
    const sel = (key, opts) => `<select data-browse="${key}" aria-label="${key}">${opts.map(([v, l]) =>
      `<option value="${v}"${String(browse[key]) === String(v) ? " selected" : ""}>${l}</option>`).join("")}</select>`;
    const chips = (key, items) => `<div class="chips scroll-chips">${[["Tất cả", all.length], ...items].map(([g, n]) =>
      `<button class="chip ${genreKey(g) === genreKey(browse[key]) ? "active" : ""}" data-bfilter="${key}" data-v="${esc(g)}">${esc(g)}<small>${n}</small></button>`).join("")}</div>`;
    const title = kind === "series" ? "Phim bộ" : kind === "movie" ? "Phim lẻ" : "Thể loại";
    const pickedGenre = browse.genre !== "Tất cả" ? genres.find(([g]) => genreKey(g) === genreKey(browse.genre))?.[0] || browse.genre : null;
    const accent = pickedGenre ? genreHue(genreKey(pickedGenre)) : kind === "series" ? "#7b2cbf" : kind === "movie" ? "#1e88e5" : "#e50914";
    // Ô thể loại (khi chưa chọn thể loại): màu riêng, ảnh phim tiêu biểu, số phim
    const tiles = !pickedGenre && genres.length ? `<div class="bw-tiles">${genres.slice(0, 12).map(([g, n]) => {
      const m = all.find((x) => has(x.genres, g) && (x.vposter || x.poster));
      return `<button class="sx-genre bw-tile" data-bfilter="genre" data-v="${esc(g)}" style="--c:${genreHue(genreKey(g))}">
        <b>${esc(g)}</b><small>${n} phim</small>${m ? `<i style="background-image:url('${esc(m.vposter || m.poster)}')"></i>` : ""}</button>`;
    }).join("")}</div>` : "";
    const active = [pickedGenre && ["genre", pickedGenre], browse.country !== "Tất cả" && ["country", browse.country],
      browse.decade !== "all" && ["decade", `Thập niên ${browse.decade}`]].filter(Boolean);
    app.innerHTML = `
      <div class="page bw-page" style="--bw:${accent}">
        <div class="bw-hero">
          <span class="bw-kicker">${icon("film")} ${kind ? "Danh mục" : "Khám phá"}</span>
          <h1>${pickedGenre ? esc(pickedGenre) : title}</h1>
          <p class="muted">${pickedGenre ? `${list.length} phim ${esc(pickedGenre.toLowerCase())}${kind ? ` · ${title.toLowerCase()}` : ""}` : kind ? `${all.length} ${title.toLowerCase()} trên Net &amp; Chill` : "Chọn thể loại, quốc gia, thập niên — tìm đúng phim bạn muốn xem tối nay."}</p>
        </div>
        ${tiles}
        <div class="bw-panel">
          ${genres.length ? `<div class="bw-row"><span class="filter-label">Thể loại</span>${chips("genre", genres)}</div>` : ""}
          ${countries.length ? `<div class="bw-row"><span class="filter-label">Quốc gia</span>${chips("country", countries)}</div>` : ""}
          <div class="filters">
            ${kind ? "" : sel("type", [["all", "Phim bộ & phim lẻ"], ["movie", "Phim lẻ"], ["series", "Phim bộ"]])}
            ${sel("decade", [["all", "Mọi năm"], ...decades.map((d) => [d, `Thập niên ${d}`])])}
            ${sel("sort", [["new", "Mới thêm"], ["score", "Điểm cao"], ["match", "Phù hợp với bạn"], ["year", "Năm mới nhất"], ["az", "Tên A → Z"]])}
            <span class="bw-count">${list.length} phim</span>
            ${active.length ? `<button class="btn btn-gray btn-sm" data-bclear>${icon("close")} Bỏ lọc</button>` : ""}
          </div>
        </div>
        ${list.length ? `<div class="grid bw-grid">${list.map(posterCard).join("")}</div>` : `<p class="empty">Không có phim nào khớp bộ lọc.</p>`}
      </div>`;
  }
  // Thẻ poster dọc + tên / năm bên dưới (trang lưới: Thể loại, Phim bộ, Phim lẻ)
  function posterCard(m) {
    const p = progressPct(m.id), sc = scoreOf(m)?.value;
    return `
      <button class="pcard" data-card="${m.id}" aria-label="${esc(m.title)}">
        <span ${bgAttr({ ...m, poster: m.vposter || m.poster }, "pcard-img", true)}${m.vposter && m.poster ? ` data-fb="${esc(m.poster)}"` : ""}>
          ${m.badge ? `<span class="card-new">${esc(m.badge)}</span>` : ""}
          ${vipTag(m)}
          ${m.show ? `<span class="card-badge">${m.episodes.length} tập</span>` : ""}
          ${sc ? `<span class="pcard-score" style="--c:${scoreColor(sc)}">★ ${sc.toFixed(1)}</span>` : ""}
          ${p ? `<span class="card-progress"><i style="width:${p}%"></i></span>` : ""}
          <span class="pcard-play">${icon("play")}</span>
        </span>
        <b class="pcard-name">${esc(m.title)}</b>
        <small class="pcard-meta">${[m.year, m.show ? null : m.duration, m.countries?.[0]].filter(Boolean).map(esc).join(" · ")}</small>
      </button>`;
  }

  // ---------- Bảng xếp hạng ----------
  let rankTab = "score";
  const rankData = { summary: null, recent: null, at: 0 };
  async function loadRankData() {
    if (!Cloud.online() || (!Cloud.authed() && !Cloud.guest())) return;
    if (Date.now() - rankData.at < 60_000) return;
    const base = Cloud.authed() ? "/api/comments" : "/api/public/comments";
    try {
      const [a, b] = await Promise.all([fetch(base + "/summary", { credentials: "same-origin" }), fetch(base + "/recent", { credentials: "same-origin" })]);
      if (a.ok) rankData.summary = await a.json();
      if (b.ok) rankData.recent = await b.json();
    } catch {}
    rankData.at = Date.now();
  }
  // ---------- Bảng xếp hạng: bục Top 3 + danh sách; lọc phim bộ / lẻ ----------
  let rankKind = "all";
  const rankMeta = (m) => [m.year, m.show ? `${m.episodes.length} tập` : m.duration, m.countries?.[0]].filter(Boolean).map(esc).join(" · ");
  const rankGenres = (m) => m.genres.filter((g) => !NEUTRAL.includes(g)).slice(0, 2);
  function rankItem(m, i, right) {
    return `<a class="rank-item" href="#/title/${encodeURIComponent(m.id)}">
      <span class="rank-no${i < 3 ? " top" : ""}">${i + 1}</span>
      <span ${bgAttr({ ...m, poster: m.vposter || m.poster }, "rank-poster")}></span>
      <span class="rank-info"><b>${esc(m.title)}</b>
        <small class="muted">${rankMeta(m)}</small>
        ${rankGenres(m).length ? `<span class="rank-tags">${rankGenres(m).map((g) => `<i>${esc(g)}</i>`).join("")}</span>` : ""}</span>
      <span class="rank-right">${right}</span>
      <span class="rank-go" aria-hidden="true">${icon("play")}</span></a>`;
  }
  // Bục vinh danh: hạng 2 – 1 – 3 (hạng 1 ở giữa, cao nhất)
  function rankPodium(items) {
    const order = [items[1], items[0], items[2]].filter(Boolean);
    return `<div class="podium">${order.map(([m, right, i]) => `
      <a class="pod pod-${i + 1}" href="#/title/${encodeURIComponent(m.id)}">
        <span class="pod-bg" style="background-image:url('${esc(m.poster || m.vposter || "")}')"></span>
        <span class="pod-medal">${i + 1}</span>
        <span ${bgAttr({ ...m, poster: m.vposter || m.poster }, "pod-poster")}></span>
        <span class="pod-info"><b>${esc(m.title)}</b><small>${rankMeta(m)}</small>
          <span class="pod-score">${right}</span></span>
      </a>`).join("")}</div>`;
  }
  function renderRanking() {
    const online = Cloud.online() && (Cloud.authed() || Cloud.guest());
    if (online && !rankData.at) { app.innerHTML = skeleton(); loadRankData().then(() => currentPage === "ranking" && renderRanking()); return; }
    const sum = rankData.summary || {};
    const all = catalog().filter((m) => rankKind === "all" || (rankKind === "series" ? m.show : !m.show));
    const tabs = [["score", "Điểm IMDb / TMDB"], ...(online ? [["community", "Người xem chấm cao"], ["talked", "Bàn luận nhiều"], ["recent", "Bình luận mới"]] : [])];
    if (!tabs.some(([k]) => k === rankTab)) rankTab = "score";
    let items = [], body = "", empty = "";
    const scoreBox = (v, label) => `<span class="rank-score" style="--c:${scoreColor(v)}">${v.toFixed(1)}</span><small>${label}</small>
      <span class="rank-meter"><i style="width:${Math.min(100, v * 10)}%;background:${scoreColor(v)}"></i></span>`;
    if (rankTab === "score") {
      items = all.filter((m) => scoreOf(m)).sort((a, b) => scoreOf(b).value - scoreOf(a).value).slice(0, 50)
        .map((m, i) => { const sc = scoreOf(m); return [m, scoreBox(sc.value, sc.source === "Điểm" ? "★ Net&Chill" : sc.source), i]; });
      empty = "Chưa có phim nào có điểm.";
    } else if (rankTab === "community") {
      items = all.filter((m) => sum[m.id]?.reviews).sort((a, b) => sum[b.id].avg - sum[a.id].avg || sum[b.id].reviews - sum[a.id].reviews).slice(0, 50)
        .map((m, i) => [m, scoreBox(sum[m.id].avg, `${sum[m.id].reviews} đánh giá`), i]);
      empty = "Chưa có ai chấm điểm. Vào trang phim → mục Đánh giá để chấm.";
    } else if (rankTab === "talked") {
      items = all.filter((m) => sum[m.id]?.n).sort((a, b) => sum[b.id].n - sum[a.id].n || sum[b.id].last - sum[a.id].last).slice(0, 50)
        .map((m, i) => [m, `<span class="rank-score plain">${sum[m.id].n}</span><small>bình luận</small>`, i]);
      empty = "Chưa có bình luận nào.";
    } else {
      const feed = (rankData.recent || []).map((c) => [c, byId(c.title)]).filter(([, m]) => m);
      body = feed.length ? `<ul class="c-list feed">${feed.map(([c, m]) => `
        <li class="c-item"><span class="mini-avatar" style="background:hsl(${hueOf(c.author)} 45% 40%)">${esc(c.author[0]?.toUpperCase() || "?")}</span>
          <div class="c-body"><div class="c-head"><b>${esc(c.author)}</b><span class="muted small">· ${ago(c.created)} · về</span>
            <a class="feed-title" href="#/title/${encodeURIComponent(m.id)}">${esc(m.title)}</a></div>
            ${c.kind === "review" ? `<div class="c-stars">${starsHtml(c.stars)}</div>` : ""}
            ${c.spoiler ? `<p class="muted small">⚠ Bình luận có tiết lộ nội dung — mở trang phim để đọc.</p>` : c.text ? `<p class="c-text">${esc(c.text)}</p>` : ""}
          </div></li>`).join("")}</ul>` : `<p class="empty">Chưa có bình luận nào.</p>`;
    }
    if (rankTab !== "recent") body = items.length
      ? (items.length >= 3 ? rankPodium(items) : "") + `<div class="rank-list">${(items.length >= 3 ? items.slice(3) : items).map(([m, right, i]) => rankItem(m, i, right)).join("")}</div>`
      : `<p class="empty">${empty}</p>`;
    const kinds = [["all", "Tất cả"], ["series", "Phim bộ"], ["movie", "Phim lẻ"]];
    app.innerHTML = `
      <div class="page rank-page">
        <div class="rank-hero">
          <span class="rank-kicker">${icon("star")} Cập nhật liên tục</span>
          <h1>Bảng xếp hạng</h1>
          <p class="muted">Phim được chấm điểm cao nhất, được người xem yêu thích và bàn luận nhiều nhất trên Net &amp; Chill.</p>
        </div>
        <div class="rank-bar">
          <div class="seg-tabs" role="tablist">${tabs.map(([k, l]) =>
            `<button role="tab" class="seg-tab${k === rankTab ? " active" : ""}" aria-selected="${k === rankTab}" data-rank-tab="${k}">${l}</button>`).join("")}</div>
          ${rankTab !== "recent" ? `<div class="chips rank-kinds">${kinds.map(([k, l]) => `<button type="button" class="chip${rankKind === k ? " active" : ""}" data-rank-kind="${k}">${l}</button>`).join("")}</div>` : ""}
        </div>
        ${body}
      </div>`;
  }
  document.addEventListener("click", (e) => { const k = e.target.closest("[data-rank-kind]"); if (k) { rankKind = k.dataset.rankKind; renderRanking(); } });

  function renderList() {
    const favs = getFavs().map(byId).filter(Boolean);
    app.innerHTML = `
      <div class="page">
        <div class="page-head"><h1>Danh sách của tôi</h1></div>
        ${favs.length ? `<h2 class="section">Trên Net &amp; Chill</h2><div class="grid">${favs.map(card).join("")}</div>`
          : `<p class="empty">Bạn chưa thêm phim nào. Bấm ${icon("plus")} trên một bộ phim để lưu vào đây.</p>`}
        ${Explore.available() ? `<p class="muted">Phim “Muốn xem” / “Đã xem” từ tra cứu nằm trong mục <a href="#/explore/want"><u>Tra cứu</u></a>.</p>` : ""}
      </div>`;
  }

  // ---------- Tìm kiếm: lọc loại phim, sắp xếp, tìm gần đây, ô thể loại ----------
  const search = { kind: "all", sort: "rel" };
  const RECENT_KEY = "fimll:recent-search";
  const recentSearches = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]").slice(0, 8); } catch { return []; } };
  const addRecent = (q) => {
    q = String(q || "").trim();
    if (q.length < 2) return;
    try { localStorage.setItem(RECENT_KEY, JSON.stringify([q, ...recentSearches().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8))); } catch {}
  };
  const GENRE_COLORS = ["#e50914", "#7b2cbf", "#1e88e5", "#00897b", "#f4511e", "#6d4c41", "#d81b60", "#3949ab", "#43a047", "#fb8c00"];
  const genreHue = (s) => GENRE_COLORS[[...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % GENRE_COLORS.length];
  function renderSearch(q) {
    q = String(q || "");
    const nq = normalize(q.trim());
    const all = catalog();
    let results = all.filter((m) => (search.kind === "all" || (search.kind === "series" ? m.show : !m.show)) && (!nq ||
      normalize([m.title, m.originalTitle || "", m.description, ...m.genres, ...(m.countries || []), ...(m.cast || [])].join(" ")).includes(nq)));
    if (search.sort === "az") results = [...results].sort((a, b) => a.title.localeCompare(b.title, "vi"));
    else if (search.sort === "year") results = [...results].sort((a, b) => (b.year || 0) - (a.year || 0));
    else if (search.sort === "new" || !nq) results = [...results].sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0));
    const kinds = [["all", "Tất cả"], ["series", "Phim bộ"], ["movie", "Phim lẻ"]];
    const sorts = [["rel", "Liên quan nhất"], ["new", "Mới cập nhật"], ["az", "Tên A–Z"], ["year", "Năm phát hành"]];
    const bar = `<div class="sx-bar">
        <div class="chips">${kinds.map(([k, l]) => `<button type="button" class="chip${search.kind === k ? " active" : ""}" data-sx-kind="${k}">${l}</button>`).join("")}</div>
        <label class="sx-sort">${icon("list")}<select data-sx-sort aria-label="Sắp xếp">${sorts.filter(([k]) => nq || k !== "rel")
          .map(([k, l]) => `<option value="${k}"${search.sort === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
      </div>`;
    let body;
    if (!nq) {
      // Chưa gõ gì: tìm gần đây + ô thể loại + gợi ý
      const recent = recentSearches();
      const genres = new Map();
      for (const m of all) for (const g of m.genres.filter((x) => !NEUTRAL.includes(x))) { const k = genreKey(g); if (!genres.has(k)) genres.set(k, { g, n: 0, m }); genres.get(k).n++; }
      const tiles = [...genres.values()].sort((a, b) => b.n - a.n).slice(0, 12);
      body = `
        ${recent.length ? `<section class="sx-sec"><div class="sx-head"><h2>Tìm gần đây</h2><button type="button" class="btn btn-gray btn-sm" data-sx-clear>Xoá</button></div>
          <div class="sx-recent">${recent.map((r) => `<a href="#/search/${encodeURIComponent(r)}">${icon("clock")}<span>${esc(r)}</span></a>`).join("")}</div></section>` : ""}
        ${tiles.length ? `<section class="sx-sec"><h2>Thể loại</h2><div class="sx-genres">${tiles.map(({ g, n, m }) => `
          <a class="sx-genre" href="#/browse/g/${encodeURIComponent(g)}" style="--c:${genreHue(genreKey(g))}">
            <b>${esc(g)}</b><small>${n} phim</small>${m.vposter || m.poster ? `<i style="background-image:url('${esc(m.vposter || m.poster)}')"></i>` : ""}</a>`).join("")}</div></section>` : ""}
        <section class="sx-sec"><h2>${search.kind === "series" ? "Phim bộ" : search.kind === "movie" ? "Phim lẻ" : "Mới cập nhật"}</h2><div class="grid bw-grid">${results.slice(0, search.kind === "all" ? 18 : 60).map(posterCard).join("")}</div></section>`;
    } else {
      body = `<p class="sx-count">${results.length} phim${nq ? ` cho “${esc(q.trim())}”` : ""}</p>
        ${results.length ? `<div class="grid bw-grid">${results.map(posterCard).join("")}</div>`
          : `<p class="empty">Không tìm thấy phim nào${nq ? ` cho “${esc(q.trim())}”` : ""}.<br/>Thử tên khác, tên diễn viên, hoặc bỏ bớt bộ lọc.</p>`}`;
    }
    app.innerHTML = `
      <div class="page sx-page">
        <div class="page-head"><h1>Tìm kiếm</h1></div>
        ${bar}
        ${body}
        ${nq && Explore.available() ? `<p class="x-search-link"><a class="btn btn-gray btn-sm" href="#/explore/search/${encodeURIComponent(q)}">${icon("search")} Tra cứu “${esc(q)}” trên TMDB</a></p>` : ""}
      </div>`;
  }
  document.addEventListener("click", (e) => {
    const k = e.target.closest("[data-sx-kind]");
    if (k) { search.kind = k.dataset.sxKind; renderSearch(searchInput.value); return; }
    if (e.target.closest("[data-sx-clear]")) { try { localStorage.removeItem(RECENT_KEY); } catch {} renderSearch(""); return; }
  });
  // Mở phim từ kết quả tìm → nhớ từ khoá (bắt ở pha đầu: thẻ phim tự xử lý / chặn lan sự kiện)
  document.addEventListener("click", (e) => {
    if (currentPage === "search" && searchInput.value.trim() && e.target.closest("[data-card], [data-info], [href^='#/watch'], [href^='#/title'], [class*='preview'], [class*='hover']"))
      addRecent(searchInput.value);
  }, true);
  document.addEventListener("change", (e) => { if (e.target.matches("[data-sx-sort]")) { search.sort = e.target.value; renderSearch(searchInput.value); } });

  // ---------- Khung xem trước khi rê chuột ----------
  const canHover = matchMedia("(hover: hover) and (pointer: fine)").matches;
  let hoverTimer = null;
  let previewCard = null;

  function showPreview(c) {
    const m = byId(c.dataset.card);
    if (!m || !c.isConnected) return;
    const r = c.getBoundingClientRect();
    const w = Math.max(r.width * 1.45, 320);
    const imgH = (w * 9) / 16;
    const left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), innerWidth - w - 12);
    const top = Math.max(r.top + r.height / 2 - imgH / 2, 8) + scrollY;
    preview.style.cssText = `left:${left + scrollX}px;top:${top}px;width:${w}px;` +
      `transform-origin:${r.left + r.width / 2 - left}px ${r.top + r.height / 2 - (top - scrollY)}px`;
    preview.innerHTML = `
      <div ${bgAttr(m)} data-card-open="${m.id}"></div>
      <div class="preview-body">
        <div class="btns">
          <a class="circle-btn white" href="${playHref(m)}" aria-label="Phát">${icon("play")}</a>
          ${favBtn(m)}
          <button class="circle-btn${ratingOf(m.id) >= 2 ? " on" : ""}" data-rate="${m.id}" data-v="2" data-toggle
            title="Thích" aria-label="Thích">${icon("thumbUp")}</button>
          <button class="circle-btn push" data-info="${m.id}" aria-label="Thông tin khác" title="Thông tin khác">${icon("down")}</button>
        </div>
        <div class="preview-title">${esc(m.title)}</div>
        <div class="meta">${metaInline(m)}</div>
        ${genresHtml(m)}
      </div>`;
    preview.hidden = false;
    previewCard = c;
    requestAnimationFrame(() => preview.classList.add("show"));
  }
  function hidePreview() {
    clearTimeout(hoverTimer);
    if (!previewCard) return;
    previewCard = null;
    preview.classList.remove("show");
    setTimeout(() => { if (!previewCard) preview.hidden = true; }, 250);
  }
  if (canHover) {
    document.addEventListener("mouseover", (e) => {
      const c = e.target.closest(".card[data-card]");
      if (c && c !== previewCard) {
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => showPreview(c), 450);
      }
    });
    document.addEventListener("mouseout", (e) => {
      const c = e.target.closest(".card[data-card]");
      if (c && !c.contains(e.relatedTarget)) clearTimeout(hoverTimer);
    });
    preview.addEventListener("mouseleave", hidePreview);
  }
  window.addEventListener("scroll", () => {
    hidePreview();
    topbar.classList.toggle("solid", scrollY > 10);
  }, { passive: true });

  // ---------- Cửa sổ thông tin phim ----------
  function openModal(html, { narrow = false } = {}) {
    hidePreview();
    modalCard.className = "modal-card" + (narrow ? " narrow" : "");
    modalCard.innerHTML = html;
    modal.hidden = false;
    modal.scrollTop = 0;
    document.body.style.overflow = "hidden";
    modalCard.querySelector("input, .btn-white")?.focus();
  }
  function closeModal() {
    if (modal.hidden) return;
    modal.hidden = true;
    if (modalCard.querySelector("iframe")) modalCard.innerHTML = "";
    document.body.style.overflow = "";
    if (staleBehind) { staleBehind = false; if (["home", "list", "mine", "new", "title", "history"].includes(currentPage)) rerender(); } // dữ liệu đổi khi hộp đang mở
  }
  let staleBehind = false;


  // Thẻ tập: ảnh lớn 16:9, "Tập 01." bên dưới, nút ⋮ chứa các thao tác
  const episodeCard = (ep, current) => {
    const p = progressPct(ep.id);
    const seen = getWatched().includes(ep.id);
    const href = ep.locked ? loginHref("#/watch/" + ep.id) : "#/watch/" + ep.id;
    const extra = ep.title && !new RegExp(`^(tập|tap|ep|e)?\\s*0*${ep.episode ?? "x"}$`, "i").test(ep.title.trim()) ? ep.title : "";
    return `
      <div class="ep-card${current ? " current" : ""}${seen ? " seen" : ""}">
        <a ${bgAttr(ep, "ep-card-thumb")} href="${href}" aria-label="Phát tập ${ep.episode ?? ""}">
          <span class="ep-play">${icon(ep.locked || vipLocked(ep) ? "lock" : "play")}</span>
          ${ep.vip ? `<span class="card-vip${ep.vip.admin ? " qtv" : ""}">${icon(ep.vip.admin ? "lock" : "spark")}${ep.vip.admin ? "Chỉ QTV" : ep.vip.until ? "Xem sớm" : "ChillX"}</span>` : ""}
          ${seen ? `<span class="ep-seen-badge" title="Đã xem">${icon("check")}</span>` : ""}
          ${ep.duration ? `<span class="ep-dur">${esc(ep.duration)}</span>` : ""}
          ${p ? `<i class="ep-bar" style="width:${p}%"></i>` : ""}
        </a>
        <div class="ep-card-info">
          <a href="${href}" class="ep-card-text">
            <b>Tập ${pad2(ep.episode)}.</b>
            ${extra ? `<span class="ep-card-title">${esc(extra)}</span>` : ""}
          </a>
          <div class="ep-more-wrap">
            <button class="ep-more" data-ep-menu aria-label="Tuỳ chọn tập ${ep.episode ?? ""}" aria-haspopup="menu">${icon("more")}</button>
            <div class="dropdown ep-menu" role="menu" hidden>
              <button data-toggle-watched="${ep.id}">${icon("check")} ${seen ? "Đánh dấu chưa xem" : "Đánh dấu đã xem"}</button>
              ${Cloud.canEdit() && !P.isKids() ? `
                <label>${icon("image")} Đổi ảnh tập
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/*" hidden data-ep-thumb="${ep.cloudId}" /></label>
                <button data-ep-autothumb="${ep.id}">${icon("camera")} Lấy ảnh từ phim</button>
                <button data-cloud="edit-video" data-id="${ep.cloudId}">${icon("edit")} Sửa thông tin</button>
                <button data-cloud="delete" data-id="${ep.cloudId}">${icon("trash")} Xoá tập</button>` : ""}
            </div>
          </div>
        </div>
      </div>`;
  };

  const episodeRow = (ep, current) => {
    const p = progressPct(ep.id);
    return `
      <div class="episode${current ? " current" : ""}" data-play-ep="${ep.id}">
        <span class="ep-num">${ep.episode ?? "–"}</span>
        <div ${bgAttr(ep, "ep-thumb")}>
          <span class="ep-play">${icon("play")}</span>
          ${p ? `<div class="card-progress"><i style="width:${p}%"></i></div>` : ""}
        </div>
        <div class="ep-info">
          <div class="ep-title"><b>${esc(ep.title)}</b><span class="muted">${esc(ep.duration || "")}</span></div>
          <p class="muted">${getWatched().includes(ep.id) ? "Đã xem · " : ""}${esc(ep.description)}</p>
        </div>
        <button class="circle-btn ep-seen${getWatched().includes(ep.id) ? " on" : ""}" data-toggle-watched="${ep.id}"
          title="${getWatched().includes(ep.id) ? "Đánh dấu chưa xem" : "Đánh dấu đã xem"}">${icon("check")}</button>
        <div class="ep-actions"${Cloud.canEdit() ? "" : " hidden"}>
          <label class="circle-btn" title="Đổi ảnh tập (chọn từ máy)" aria-label="Đổi ảnh tập">${icon("image")}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/*" hidden data-ep-thumb="${ep.cloudId}" /></label>
          <button class="circle-btn" data-ep-autothumb="${ep.id}" title="Lấy ảnh từ phim" aria-label="Lấy ảnh từ phim">${icon("camera")}</button>
          <button class="circle-btn" data-cloud="edit-video" data-id="${ep.cloudId}" title="Sửa thông tin" aria-label="Sửa thông tin">${icon("edit")}</button>
          <button class="circle-btn" data-cloud="delete" data-id="${ep.cloudId}" title="Xoá tập này" aria-label="Xoá tập này">${icon("trash")}</button>
        </div>
      </div>`;
  };

  // Bấm vào phim → mở trang chi tiết (một tập → trang của cả bộ)
  function openInfo(id) {
    const m = byId(id);
    if (!m) return;
    const target = "#/title/" + encodeURIComponent(m.showId || m.id);
    if (location.hash === target) rerender();
    else location.hash = target;
  }

  // ---------- Trang chi tiết phim ----------
  let titleTab = null;            // tab đang mở trên trang chi tiết
  let epPage = 0;                 // trang tập (mỗi trang 50 tập)
  let likes = {};                 // số hồ sơ đã thích từng phim
  const pad2 = (n) => (n == null ? "?" : String(n).padStart(2, "0"));
  const likeCount = (m) => likes[m.id] || 0;
  const seasonBase = (t) => t.replace(/[\s\-–:]*(mùa|phần|season|ss)\s*\d+\s*$/i, "").trim().toLowerCase();
  const seasonNo = (x) => x.season || Number((x.title.match(/(?:mùa|phần|season|ss)\s*(\d+)\s*$/i) || [])[1]) || 1;
  async function loadLikes() {
    if (!Cloud.authed()) { likes = {}; return; }
    try { likes = await (await fetch("/api/likes", { credentials: "same-origin" })).json(); } catch {}
    document.querySelectorAll("[data-like-count]").forEach((b) => {
      const n = likes[b.dataset.likeCount] || 0;
      b.textContent = "plain" in b.dataset ? n : n ? " · " + n : "";
    });
  }

  // Đề xuất nằm riêng phía trên ("Có thể bạn cũng thích"); phim tải lên không có tab Hình ảnh.
  function titleTabs(m, { eps, next, progress, watched, epInfo }) {
    const gallery = [...new Set([m.vposter, m.poster, ...eps.map((e) => e.poster)].filter(Boolean))];
    const tabs = [
      m.show && ["eps", "Tập phim"],
      !m.mine && ["gallery", "Hình ảnh"],
      ["cast", "Diễn viên"],
    ].filter(Boolean);
    if (!tabs.some(([k]) => k === titleTab)) titleTab = tabs[0][0];
    const panel = {
      eps: () => episodesPanel(m, { eps, next, progress, watched, epInfo }),
      gallery: () => gallery.length
        ? `<div class="gallery">${gallery.map((src, i) => `
            <button class="gal-item${i === 0 && m.vposter ? " tall" : ""}" data-zoom="${esc(src)}" aria-label="Xem ảnh lớn">
              <span style="background-image:url('${esc(src)}')"></span></button>`).join("")}</div>`
        : `<p class="empty">Chưa có hình ảnh.</p>`,
      cast: () => (m.adult && loadAdultPeople(), m.cast?.length)
        ? `<div class="cast-list">${(m.meta?.castInfo?.length ? m.meta.castInfo : m.cast.map((name) => ({ name }))).map((c0) => {
            // Phim 18+: ảnh diễn viên do quản trị viên đặt (dùng chung mọi phim) được ưu tiên
            const c = m.adult ? { ...c0, photo: personPhoto(c0.name) || c0.photo } : c0, admin = m.adult && isAdminUser();
            return `<div class="cast-cell"><button class="cast" data-cast-search="${esc(c.name)}"${m.adult ? " data-cast-adult" : ""}>
              <span class="cast-avatar${c.photo ? " photo" : ""}" style="--hue:${hueOf(c.name)}${c.photo ? `;background-image:url('${esc(c.photo)}')` : ""}">${c.photo ? "" : esc(c.name.trim()[0] || "?")}</span>
              <span class="cast-name">${esc(c.name)}</span>
              ${c.original ? `<small class="muted">${esc(c.original)}</small>` : ""}
              ${c.character ? `<small class="cast-role">vai ${esc(c.character)}</small>` : ""}
            </button>${admin ? `<span class="cast-edit"><button type="button" data-cast-photo="${esc(c.name)}" title="Đổi ảnh diễn viên (dùng cho mọi phim có diễn viên này)">${icon("image")} Đổi ảnh</button>
              ${personPhoto(c.name) ? `<button type="button" data-cast-photo-del="${esc(c.name)}" title="Xoá ảnh">✕</button>` : ""}</span>` : ""}</div>`;
          }).join("")}</div>
           <p class="muted small">Bấm vào tên để tìm các phim khác có diễn viên này.${m.adult && isAdminUser() ? " Quản trị viên: bấm “Đổi ảnh” để đặt ảnh diễn viên — dùng chung cho mọi phim 18+ có diễn viên đó." : ""}</p>`
        : `<p class="empty">Chưa có thông tin diễn viên.${m.mine && Cloud.canEdit() ? " Thêm trong Sửa → Thông tin phim → Diễn viên." : ""}</p>`,
    }[titleTab];
    return `
      <div class="tabs" role="tablist">
        ${tabs.map(([k, label]) => `<button role="tab" class="tab${k === titleTab ? " active" : ""}" data-tab="${k}" aria-selected="${k === titleTab}">${label}</button>`).join("")}
      </div>
      <div class="tab-panel">${panel()}</div>`;
  }

  function episodesPanel(m, { eps, next, progress, watched, epInfo }) {
    const compact = store.get("fimll:epCompact", true);
    const subOn = getPrefs().subtitles !== false;
    const withSub = eps.filter((e) => e.subtitle).length;
    // Các phần (mùa) khác của cùng bộ: tên giống nhau, khác "Mùa / Phần N"
    const seasons = catalog().filter((x) => x.show && seasonBase(x.title) === seasonBase(m.title))
      .sort((a, b) => seasonNo(a) - seasonNo(b));
    const PAGE = 50;
    const pages = Math.ceil(eps.length / PAGE);
    if (epPage >= pages) epPage = 0;
    const shown = pages > 1 ? eps.slice(epPage * PAGE, (epPage + 1) * PAGE) : eps;
    const href = (ep) => (ep.locked ? loginHref("#/watch/" + ep.id) : "#/watch/" + ep.id);
    return `
      <div class="ep-toolbar">
        <div class="season-pick">
          ${icon("list")}
          ${seasons.length > 1 ? `
            <select class="season-select" data-season aria-label="Chọn phần">
              ${seasons.map((x) => `<option value="${x.id}" ${x.id === m.id ? "selected" : ""}>Phần ${seasonNo(x)}</option>`).join("")}
            </select>` : `<b>Phần ${seasonNo(m)}</b>`}
          <span class="muted">${epInfo}</span>
        </div>
        <label class="switch-row">Rút gọn
          <input type="checkbox" data-ep-compact ${compact ? "checked" : ""} /><span class="switch"></span></label>
      </div>
      <div class="ep-chips">
        ${withSub ? `<button class="sub-chip${subOn ? " on" : ""}" data-sub-toggle title="Bật / tắt phụ đề mặc định khi xem">
          ${icon("cc")} Phụ đề ${subOn ? "bật" : "tắt"} (${withSub}/${eps.length} tập)</button>` : ""}
        ${Cloud.canEdit() && !P.isKids() && eps.some((e) => !e.poster) ? `
          <button class="sub-chip" data-bulk-thumbs="${m.id}">${icon("camera")} Tạo ảnh cho ${eps.filter((e) => !e.poster).length} tập chưa có ảnh</button>` : ""}
        ${Cloud.canEdit() && !P.isKids() && eps.length > 1 ? `<button class="sub-chip" data-cloud="check-order" data-item="${m.id}">${icon("list")} Kiểm tra thứ tự tập</button>` : ""}
        ${pages > 1 ? Array.from({ length: pages }, (_, i) => `
          <button class="chip${i === epPage ? " active" : ""}" data-ep-page="${i}">Tập ${i * PAGE + 1}–${Math.min(eps.length, (i + 1) * PAGE)}</button>`).join("") : ""}
      </div>
      ${compact ? `
        <div class="ep-btns">
          ${shown.map((ep) => `
            <a class="ep-btn${ep === next ? " current" : ""}${watched.includes(ep.id) ? " seen" : ""}${ep.vip ? " vip" : ""}" href="${href(ep)}" title="${esc(ep.title)}${ep.vip ? " · ChillX" : ""}">
              ${icon(ep.locked || vipLocked(ep) ? "lock" : "play")}<span>Tập ${pad2(ep.episode)}</span>
              ${progress[ep.id] ? `<i class="ep-bar" style="width:${progressPct(ep.id)}%"></i>` : ""}</a>`).join("")}
        </div>` : `
        <div class="ep-cards">${shown.map((ep) => episodeCard(ep, ep === next)).join("")}</div>`}`;
  }

  // Lightbox xem ảnh lớn
  function zoomImage(src) {
    openModal(`<button class="modal-close" data-close aria-label="Đóng">${icon("close")}</button>
      <img class="zoom-img" src="${esc(src)}" alt="" />`);
    modalCard.classList.add("zoom");
  }
  // ---------- Thang điểm (IMDb / TMDB / ước tính) ----------
  function scoreOf(m) {
    const meta = m.meta || {};
    if (meta.imdbRating) return { value: meta.imdbRating, source: "IMDb", votes: meta.imdbVotes, url: meta.imdbId ? `https://www.imdb.com/title/${meta.imdbId}/` : null };
    if (!m.rating) return null;
    const imdbUrl = meta.imdbId ? `https://www.imdb.com/title/${meta.imdbId}/` : null;
    if (meta.ratingSource === "tmdb" || meta.tmdbId) return { value: m.rating, source: "TMDB", url: meta.tmdbId ? `https://www.themoviedb.org/${meta.tmdbType}/${meta.tmdbId}` : null, imdbUrl };
    return { value: m.rating, source: m.imdb ? "IMDb" : "Điểm", url: imdbUrl };
  }
  // Tất cả điểm có được: IMDb (OMDb), TMDB, hoặc điểm nhập tay / ước tính.
  function scoresOf(m) {
    const meta = m.meta || {}, out = [];
    const imdbUrl = meta.imdbId ? `https://www.imdb.com/title/${meta.imdbId}/` : null;
    if (meta.imdbRating) out.push({ value: meta.imdbRating, source: "IMDb", votes: meta.imdbVotes, url: imdbUrl });
    // Điểm đi kèm liên kết TMDB là điểm TMDB (kể cả dữ liệu cũ chưa ghi nguồn)
    const rating = m.meta ? m.meta.rating : m.rating; // phim tải lên: m.rating có thể đã là điểm IMDb
    if (rating && (meta.ratingSource === "tmdb" || meta.tmdbId)) out.push({ value: rating, source: "TMDB", votes: meta.tmdbVotes, url: meta.tmdbId ? `https://www.themoviedb.org/${meta.tmdbType}/${meta.tmdbId}` : null });
    else if (rating) out.push({ value: rating, source: m.imdb && !meta.imdbRating ? "IMDb" : "Điểm", url: imdbUrl });
    return out;
  }
  const scoreColor = (v) => (v >= 8 ? "#46d369" : v >= 6.5 ? "#f5c518" : v >= 5 ? "#f39c12" : "#e50914");
  const scoreWord = (v) => (v >= 8.5 ? "Xuất sắc" : v >= 7.5 ? "Rất hay" : v >= 6.5 ? "Khá hay" : v >= 5 ? "Trung bình" : "Chưa hay");
  const fmtVotes = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(".0", "") + " triệu" : n >= 1e3 ? Math.round(n / 1e3) + " nghìn" : String(n));
  function gauge(v, color, label) {
    const C = 2 * Math.PI * 26;
    return `<svg class="gauge" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="26" class="gauge-track" />
        <circle cx="32" cy="32" r="26" class="gauge-fill" stroke="${color}" stroke-dasharray="${(C * v / 10).toFixed(1)} ${C.toFixed(1)}" />
      </svg><span class="gauge-num">${label}</span>`;
  }
  const scoreCard = (s) => `
      <${s.url ? `a href="${esc(s.url)}" target="_blank" rel="noopener"` : "div"} class="score-card" title="${s.source === "Điểm" ? "Điểm ước tính" : "Điểm trên " + s.source}">
        <div class="gauge-wrap">${gauge(s.value, scoreColor(s.value), s.value.toFixed(1))}</div>
        <div class="score-text">
          <span class="score-src ${s.source === "IMDb" ? "imdb" : s.source === "TMDB" ? "tmdb" : ""}">${s.source === "Điểm" ? "★ Điểm" : s.source}</span>
          <b>${scoreWord(s.value)}</b>
          <small class="muted">${s.votes ? `${fmtVotes(s.votes)} lượt chấm` : "trên thang 10"}</small>
          <i class="score-bar"><i style="width:${s.value * 10}%;background:${scoreColor(s.value)}"></i></i>
        </div>
      </${s.url ? "a" : "div"}>`;
  function scoreMeter(m) {
    return `<div class="score-meter">${scoresOf(m).map(scoreCard).join("")}
      <div class="score-card community" id="community-score" hidden></div></div>`;
  }

  const QUICK_EMOJI = ["😍", "😂", "🤣", "😭", "😱", "🤯", "😡", "👍", "❤️", "🔥", "👏", "💯"];

  // Thích bình luận (♥): bấm để thích, bấm lại để bỏ.
  function commentReactHtml(c) {
    const on = !!c.myReaction;
    return Cloud.authed()
      ? `<button class="c-heart${on ? " on" : ""}" data-heart="${esc(c.id)}" aria-pressed="${on}" title="${on ? "Bỏ thích" : "Thích"}">${icon("heart")}<span>${c.likes || ""}</span></button>`
      : `<span class="c-heart" title="Lượt thích">${icon("heart")}<span>${c.likes || ""}</span></span>`;
  }
  async function toggleHeart(id) {
    const c = commentsCache[document.getElementById("comments")?.dataset.title]?.list.find((x) => x.id === id);
    if (!c) return;
    try {
      const res = await fetch(`/api/comments/${id}/like`, { method: "POST", credentials: "same-origin",
        headers: { "content-type": "application/json" }, body: JSON.stringify({ emoji: c.myReaction || "like" }) });
      if (!res.ok) throw new Error();
      const r = await res.json();
      Object.assign(c, { myReaction: r.myReaction, reactions: r.reactions, likes: r.likes });
      const btn = document.querySelector(`[data-heart="${CSS.escape(id)}"]`);
      if (btn) btn.outerHTML = commentReactHtml(c);
    } catch { toast("Không thích được, thử lại sau", { error: true }); }
  }

  // ---------- Bình luận & đánh giá ----------
  const commentsCache = {};     // id phim → { list, at }
  let commentKind = "comment";  // tab đang chọn: comment | review
  let commentSort = "new";
  let commentStars = 0;
  const commentsBase = () => (Cloud.authed() ? "/api/comments" : "/api/public/comments");
  async function fetchComments(id, force) {
    const c = commentsCache[id];
    if (c && !force && Date.now() - c.at < 30_000) return c.list;
    const res = await fetch(`${commentsBase()}?title=${encodeURIComponent(id)}`, { credentials: "same-origin" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || "Lỗi " + res.status), { status: res.status });
    commentsCache[id] = { list: data, at: Date.now() };
    return data;
  }
  const starsHtml = (n) => `<span class="stars-mini" aria-label="${n}/10 sao">${"★".repeat(Math.round(n / 2))}${"☆".repeat(5 - Math.round(n / 2))}</span> <b>${n}/10</b>`;
  function commentItem(c, replies = []) {
    const body = c.text ? `<p class="c-text">${esc(c.text).replace(/\n/g, "<br />")}</p>` : "";
    const authed = Cloud.authed();
    return `<li class="c-item${c.kind === "review" ? " review" : ""}${c.parent ? " reply" : ""}${c.cx ? " cx" : ""}" data-cid="${esc(c.id)}">
      <span class="mini-avatar" style="background:hsl(${hueOf(c.author)} 45% 40%)">${esc(c.author[0]?.toUpperCase() || "?")}</span>
      <div class="c-body">
        <div class="c-head"><b class="c-name">${esc(c.author)}</b>${c.cx ? ` <span class="chillx-pill c-cx" title="Thành viên ChillX">${icon("spark")}ChillX</span>` : ""}${c.mine ? ` <span class="c-you">Bạn</span>` : ""}
          <span class="muted small">· ${ago(c.created)}</span>
          ${c.mine || Cloud.canEdit() ? `<button class="c-del" data-del-comment="${esc(c.id)}" aria-label="Xoá" title="Xoá">${icon("close")}</button>` : ""}</div>
        ${c.kind === "review" ? `<div class="c-stars">${starsHtml(c.stars)}</div>` : ""}
        ${c.spoiler ? `<button class="c-spoiler" data-reveal>⚠ Có tiết lộ nội dung — bấm để xem</button><div class="c-hidden" hidden>${body}</div>` : body}
        <div class="c-tools">
          ${commentReactHtml(c)}
          ${authed && !c.parent ? `<button class="c-reply-btn" data-reply="${esc(c.id)}">Trả lời</button>` : ""}
        </div>
        ${replies.length ? `<ul class="c-replies">${replies.map((r) => commentItem(r)).join("")}</ul>` : ""}
        <div class="c-reply-slot"></div>
      </div></li>`;
  }
  function commentsShell(m) {
    return `<section class="comments" id="comments" data-title="${esc(m.id)}">
      <div class="c-top">
        <h2>${icon("chat")} Đánh giá <span id="c-count"></span></h2>
        <div class="seg" role="tablist">
          <button role="tab" data-ckind="comment" aria-selected="${commentKind === "comment"}">Bình luận</button>
          <button role="tab" data-ckind="review" aria-selected="${commentKind === "review"}">Đánh giá</button>
        </div>
      </div>
      <div id="c-content"><p class="muted">Đang tải bình luận…</p></div>
    </section>`;
  }
  function paintComments(m, list) {
    const box = document.getElementById("comments");
    if (!box || box.dataset.title !== m.id) return;
    const reviews = list.filter((c) => c.kind === "review");
    document.getElementById("c-count").textContent = `(${list.filter((c) => !c.parent).length})`;
    const cs = document.getElementById("community-score");
    if (cs) {
      cs.hidden = !reviews.length;
      if (reviews.length) {
        const avg = reviews.reduce((a, c) => a + c.stars, 0) / reviews.length;
        cs.innerHTML = `<div class="gauge-wrap">${gauge(avg, scoreColor(avg), avg.toFixed(1))}</div>
          <div class="score-text"><span class="score-src nc">Net&amp;Chill</span><b>${scoreWord(avg)}</b>
            <small class="muted">${reviews.length} đánh giá</small>
            <i class="score-bar"><i style="width:${avg * 10}%;background:${scoreColor(avg)}"></i></i></div>`;
      }
    }
    const replies = {};
    for (const c of list) if (c.parent) (replies[c.parent] ||= []).unshift(c); // cũ trước
    const shown = list.filter((c) => c.kind === commentKind && !c.parent)
      .sort((a, b) => commentSort === "old" ? a.created - b.created
        : commentSort === "top" ? (b.stars || 0) - (a.stars || 0) || b.created - a.created
        : commentSort === "liked" ? (b.likes || 0) - (a.likes || 0) || b.created - a.created : b.created - a.created);
    const mineReview = reviews.find((c) => c.mine);
    const profileName = P.active()?.name || Cloud.user()?.username || "";
    const form = !Cloud.authed()
      ? `<p class="c-login"><a class="btn btn-red btn-sm" href="${loginHref(location.hash)}">Đăng nhập</a> để viết ${commentKind === "review" ? "đánh giá" : "bình luận"}.</p>`
      : `<form class="c-form" id="comment-form">
          ${commentKind === "review" ? `
            <div class="star-pick" role="radiogroup" aria-label="Chấm điểm">
              ${Array.from({ length: 10 }, (_, i) => `<button type="button" role="radio" data-star="${i + 1}" aria-checked="${commentStars === i + 1}"
                class="${i < commentStars ? "on" : ""}" title="${i + 1}/10">★</button>`).join("")}
              <span class="muted small" id="star-label">${commentStars ? `${commentStars}/10 · ${scoreWord(commentStars)}` : "Chọn số sao"}</span>
            </div>
            ${mineReview ? `<p class="muted small">Bạn đã chấm ${mineReview.stars}/10 — gửi lại sẽ thay đánh giá cũ.</p>` : ""}` : ""}
          <textarea name="text" rows="3" maxlength="2000" placeholder="${commentKind === "review" ? "Cảm nhận của bạn về phim (không bắt buộc)" : "Viết bình luận…"}"></textarea>
          <div class="emoji-row">${QUICK_EMOJI.map((e) => `<button type="button" data-emoji="${e}" aria-label="Chèn ${e}">${e}</button>`).join("")}</div>
          <div class="c-actions">
            <label class="c-check"><input type="checkbox" name="spoiler" /> Có tiết lộ nội dung</label>
            <button class="btn btn-red btn-sm">Gửi</button>
          </div>
          <p class="form-error" id="comment-error"></p>
        </form>`;
    document.getElementById("c-content").innerHTML = `${form}
      ${shown.length > 1 ? `<div class="c-sort"><label class="muted small">Sắp xếp
        <select data-csort>
          <option value="new"${commentSort === "new" ? " selected" : ""}>Mới nhất</option>
          <option value="old"${commentSort === "old" ? " selected" : ""}>Cũ nhất</option>
          <option value="liked"${commentSort === "liked" ? " selected" : ""}>Nhiều lượt thích</option>
          ${commentKind === "review" ? `<option value="top"${commentSort === "top" ? " selected" : ""}>Điểm cao nhất</option>` : ""}
        </select></label></div>` : ""}
      ${shown.length ? `<ul class="c-list">${shown.map((c) => commentItem(c, replies[c.id] || [])).join("")}</ul>`
        : `<p class="muted c-empty">${commentKind === "review" ? "Chưa có đánh giá nào. Hãy là người đầu tiên chấm điểm!" : "Chưa có bình luận nào."}</p>`}`;
  }
  async function loadComments(m, force) {
    const cached = commentsCache[m.id];
    if (cached) paintComments(m, cached.list);
    try { paintComments(m, await fetchComments(m.id, force)); } catch (e) {
      const c = document.getElementById("c-content");
      if (c && document.getElementById("comments")?.dataset.title === m.id) {
        c.innerHTML = e.status === 403 || e.status === 401
          ? `<p class="c-login"><a class="btn btn-red btn-sm" href="${loginHref(location.hash)}">Đăng nhập</a> để xem và viết bình luận.</p>`
          : `<p class="muted">Không tải được bình luận (${esc(e.message)}).</p>`;
      }
    }
  }

  function renderTitle(id) {
    const m = byId(id);
    if (!m) {
      if (/^[us]-/.test(id) && !Cloud.isReady()) { Cloud.whenReady().then(route); app.innerHTML = skeleton(); return; }
      app.innerHTML = `<div class="page"><p class="empty">Không tìm thấy phim. <a href="#/"><u>Về trang chủ</u></a></p></div>`;
      return;
    }
    if (m.showId) return location.replace("#/title/" + encodeURIComponent(m.showId));
    const next = m.show ? nextEpisodeOf(m) : null;
    const progress = getProgress();
    const watched = getWatched();
    const eps = m.show ? m.episodes : [];
    const total = m.totalEpisodes || null;
    const match = matchOf(m);
    const genres = m.genres.filter((g) => !NEUTRAL.includes(g));
    const epInfo = m.show ? (total ? `Tập ${eps.length}/${total}` : `${eps.length} tập`) : null;
    const status = m.show && m.status
      ? `<span class="status-pill ${m.status}">${icon(m.status === "done" ? "check" : "clock")} ${
          m.status === "done" ? "Hoàn tất" : "Đang cập nhật"}${total ? ` (${eps.length}/${total})` : ""}</span>` : "";
    const similar = (m.adult ? adultList() : catalog())
      .filter((x) => x.id !== m.id && x.genres.some((g) => !NEUTRAL.includes(g) && m.genres.includes(g)) && ratingOf(x.id) !== 1)
      .sort((a, b) => (matchOf(b) ?? b.rating ?? 0) - (matchOf(a) ?? a.rating ?? 0)).slice(0, 12);
    // Ít phim cùng thể loại → thêm các phim khác (cùng loại phim bộ / phim lẻ trước, mới nhất trước) cho đủ hàng
    if (similar.length < 12) similar.push(...(m.adult ? adultList() : catalog())
      .filter((x) => x.id !== m.id && !similar.includes(x) && ratingOf(x.id) !== 1)
      .sort((a, b) => (!!b.show === !!m.show) - (!!a.show === !!m.show) || (b.created || 0) - (a.created || 0))
      .slice(0, 12 - similar.length));
    const vposter = m.vposter || m.poster;
    const locked = m.locked || (m.show && eps[0]?.locked);
    const playLabel = locked ? "Đăng nhập để xem"
      : next ? `${progress[next.id] ? "Xem tiếp" : "Phát"} tập ${next.episode ?? ""}`
      : progress[m.id] ? "Xem tiếp" : "Phát";

    const res = (() => { const r = Math.max(m.res || 0, ...eps.map((e) => e.res || 0)); return r >= 2000 ? "4K" : r >= 1000 ? "Full HD" : r ? "HD" : ""; })();
    const resumeEp = next && progress[next.id] ? next : null;
    const info = [
      ["Loại phim", m.show ? "Phim bộ" : "Phim lẻ"],
      m.year && ["Năm phát hành", m.year],
      m.countries?.length && ["Quốc gia", m.countries.join(", ")],
      m.show ? ["Số tập", epInfo] : m.duration && ["Thời lượng", esc(m.duration)],
      m.show && m.status && ["Trạng thái", m.status === "done" ? "Hoàn tất" : "Đang cập nhật"],
      genres.length && ["Thể loại", genres.map(esc).join(", ")],
      m.meta?.director && ["Đạo diễn", esc(m.meta.director)],
      m.cast?.length && ["Diễn viên", m.cast.slice(0, 5).map((c) => `<button class="tp-link" data-cast-search="${esc(c)}"${m.adult ? " data-cast-adult" : ""}>${esc(c)}</button>`).join(", ")],
      m.meta?.studio && ["Hãng phim", esc(m.meta.studio)],
      m.meta?.code && ["Mã phim", esc(m.meta.code)],
      m.meta?.release && ["Phát hành", esc(m.meta.release.split("-").reverse().join("/"))],
      res && ["Chất lượng", res],
    ].filter(Boolean);
    app.innerHTML = `
      <article class="title-page tp">
        <section class="tp-hero">
          <div class="tp-hero-bg" ${m.poster ? `style="background-image:url('${esc(m.poster)}')"` : `data-hue style="--hue:${hueOf(m.title)}"`}></div>
          <div class="tp-hero-in">
            <a class="tp-poster" href="${adultLocked(m) ? "javascript:void 0" : playHref(m)}" aria-label="${esc(playLabel)}">
              <div ${bgAttr({ ...m, poster: vposter }, "title-poster")} role="img" aria-label="Poster ${esc(m.title)}"></div>
              ${adultLocked(m) ? "" : `<span class="tp-poster-play">${icon(locked ? "lock" : "play")}</span>`}
            </a>
            <div class="tp-info">
              <div class="tp-kicker">
                <span class="tp-kind">${m.show ? "Phim bộ" : "Phim lẻ"}</span>${status}
                ${m.season ? `<span class="tp-kind ghost">Phần ${m.season}</span>` : ""}
              </div>
              <h1>${esc(m.title)}</h1>
              ${m.originalTitle ? `<p class="title-original">${esc(m.originalTitle)}</p>` : ""}
              <div class="badges tp-badges">
                ${scoresOf(m).map((sc) => sc.source === "Điểm"
                  ? `<span class="badge-outline">★ ${sc.value.toFixed(1)}</span>`
                  : `<span class="badge-imdb${sc.source === "TMDB" ? " tmdb" : ""}"><b>${sc.source}</b> ${sc.value.toFixed(1)}</span>`).join("")}
                ${match ? `<span class="badge-match">${match}% phù hợp</span>` : ""}
                ${m.age ? `<span class="badge-age">${esc(m.age)}</span>` : ""}
                ${m.year ? `<span class="badge-outline">${m.year}</span>` : ""}
                ${res ? `<span class="badge-hd">${res}</span>` : ""}
                ${epInfo ? `<span class="badge-outline">${epInfo}</span>` : m.duration ? `<span class="badge-outline">${esc(m.duration)}</span>` : ""}
              </div>
              ${genres.length || m.countries?.length ? `<div class="genre-chips">${(m.countries || []).map((c) =>
                `<button class="country" data-goto-filter="country" data-v="${esc(c)}">${esc(c)}</button>`).join("")}${genres.map((g) =>
                `<button data-goto-filter="genre" data-v="${esc(g)}">${esc(g)}</button>`).join("")}</div>` : ""}
              ${m.description ? `<div class="tp-desc"><p>${esc(m.description)}</p>${m.description.length > 220 ? `<button type="button" class="tp-more" data-tp-more>Xem thêm ${icon("down")}</button>` : ""}</div>` : ""}
              ${resumeEp ? `<div class="tp-resume"><span class="tp-resume-bar"><i style="width:${progressPct(resumeEp.id)}%"></i></span>Đang xem tập ${resumeEp.episode ?? ""}</div>` : ""}
              <div class="btns title-actions">
                ${adultLocked(m) ? exclBtns(m) : `<a class="btn btn-red tp-play" href="${playHref(m)}">${icon(locked ? "lock" : "play")} ${playLabel}</a>`}
                ${m.adult && m.hasSub && !unlockOf(m).sub ? subBtn(m) : ""}
                ${m.meta?.trailer ? `<button class="btn btn-gray" data-trailer="${esc(m.meta.trailer)}">${icon("film")} Trailer</button>` : ""}
                ${(m.show ? eps : [m]).some((x) => progress[x.id])
                  ? `<button class="btn btn-gray btn-sm" data-clear-progress="${m.id}">${icon("close")} Xoá khỏi Xem tiếp</button>` : ""}
              </div>
              <div class="action-bar">
                <button class="act${ratingOf(m.id) === 3 ? " on" : ""}" data-love="${m.id}" aria-pressed="${ratingOf(m.id) === 3}">
                  ${icon("heart")}<span>Yêu thích</span></button>
                <button class="act${isFav(m.id) ? " on" : ""}" data-fav-act="${m.id}" aria-pressed="${isFav(m.id)}">
                  ${icon(isFav(m.id) ? "check" : "plus")}<span>${isFav(m.id) ? "Đã thêm" : "Thêm vào"}</span></button>
                ${m.show && Cloud.authed() ? followBtn(m.title, m.title) : ""}
                ${(() => {
                  // Phim / tập chưa có phụ đề → thành viên xin phụ đề (quản trị viên thấy trong Kho sub)
                  const need = (m.show ? eps : [m]).filter((x) => x.cloudId && !x.subtitle && !x.aiSub && !x.subLocked);
                  if (!Cloud.authed() || !need.length) return "";
                  const asked = need.every((x) => store.get("fimll:subreq", []).includes(x.cloudId));
                  return `<button class="act${asked ? " on" : ""}" data-subreq="${need.map((x) => x.cloudId).join(",")}" ${asked ? "disabled" : ""}>
                    ${icon("cc")}<span>${asked ? "Đã xin phụ đề" : "Xin phụ đề"}</span></button>`;
                })()}
                <button class="act" data-share="${m.id}">${icon("send")}<span>Chia sẻ</span></button>
                <button class="like-pill${ratingOf(m.id) >= 2 ? " on" : ""}" data-like="${m.id}" title="Số hồ sơ đã thích phim này — bấm để thích">
                  ${icon("star")}<b data-like-count="${m.id}" data-plain>${likeCount(m)}</b></button>
              </div>
              ${m.publishAt ? `<p class="sched-admin">${icon("clock")} Hẹn công chiếu ${new Date(m.publishAt).toLocaleString("vi-VN")} — người xem chưa thấy phim này</p>` : ""}
            </div>
          </div>
        </section>
        <div class="tp-body">
          <div class="tp-main">
            ${Cloud.chillx() ? momentsHtml(m) : ""}
            <section class="title-tabs-wrap">
              ${titleTabs(m, { eps, next, progress, watched, epInfo })}
            </section>
            ${Cloud.online() ? commentsShell(m) : ""}
          </div>
          <aside class="tp-side">
            <div class="tp-card">
              <h3>Thông tin phim</h3>
              <dl class="tp-info-list">${info.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
              ${m.meta?.tmdbId ? `<p class="muted small">Nguồn thông tin: <a href="https://www.themoviedb.org/${m.meta.tmdbType}/${m.meta.tmdbId}" target="_blank" rel="noopener"><u>TMDB ↗</u></a></p>` : ""}
            </div>
            <div class="tp-card">
              ${scoreMeter(m)}
              <div class="rate-line"><span class="muted">Đánh giá của bạn:</span> ${rateGroup(m)}</div>
            </div>
            ${m.mine && !m.show && Cloud.canEdit() ? `<div class="tp-card title-manage"><h3>Quản lý</h3>${Cloud.manageHtml(m)}</div>` : ""}
            ${(m.show && !P.isKids() && Cloud.canEdit()) || (m.mine && !P.isKids() && Cloud.canEdit()) ? `<div class="tp-card"><h3>Quản lý</h3>
              ${m.show && !P.isKids() && Cloud.canEdit() ? `
                <div class="manage">
                  <button class="btn btn-gray btn-sm" data-cloud="edit-item" data-item="${m.id}">${icon("edit")} Sửa bộ phim</button>
                  ${m.done ? "" : Cloud.addEpisodesBtn(m.title)}
                  <button class="btn btn-gray btn-sm" data-cloud="delete-show" data-item="${m.id}">${icon("trash")} Xoá cả bộ</button>
                </div>` : ""}
              ${m.mine && !P.isKids() && Cloud.canEdit() ? `
                <div class="manage">
                  ${m.meta?.tmdbId
                    ? `<button class="btn btn-gray btn-sm" data-resync="${m.id}" title="Lấy thêm tập mới, trạng thái, điểm, diễn viên">↻ Cập nhật từ TMDB</button>`
                    : `<button class="btn btn-gray btn-sm" data-lookup-title="${m.id}">${icon("search")} Tự tìm thông tin</button>`}
                </div>` : ""}</div>` : ""}
          </aside>
        </div>
        <section class="title-similar row"${similar.length ? "" : " hidden"}>
          <h2 class="row-title">Có thể bạn cũng thích</h2>
          <div class="slider">
            <button class="slider-btn prev disabled" data-slide="-1" aria-label="Xem trước">${icon("left")}</button>
            <div class="slider-track" id="similar-track">${similar.map(card).join("")}</div>
            <button class="slider-btn next" data-slide="1" aria-label="Xem tiếp">${icon("right")}</button>
          </div>
        </section>
      </article>`;
    if (Cloud.online()) loadComments(m);
    updateSliders();
    // Phim đã liên kết TMDB: thêm gợi ý từ TMDB vào hàng "Có thể bạn cũng thích"
    if (m.meta?.tmdbId) Explore.fillSimilar(document.getElementById("similar-track"), m.meta.tmdbType || (m.show ? "tv" : "movie"), m.meta.tmdbId);
  }

  // Sắp bấm xem (rê chuột / chạm vào nút Phát): khởi động trước đường tải phim để bấm là phát ngay
  const warmed = new Set();
  const warm = (m) => {
    if (!m?.video || m.locked || vipLocked(m) || adultLocked(m) || warmed.has(m.id) || dataSaver()) return; // tiết kiệm dữ liệu: không tải trước
    warmed.add(m.id);
    // Dùng thẻ video ẩn (chỉ đọc phần đầu file) thay vì fetch: máy chủ chỉ trả phim cho trình phát (chống tải phim)
    const v = document.createElement("video");
    v.preload = "metadata"; v.muted = true; v.src = m.video;
    setTimeout(() => { v.removeAttribute("src"); v.load(); }, 20000);
  };
  const warmUp = (e) => {
    const a = e.target.closest?.('a[href^="#/watch/"]');
    if (!a) return;
    let id = a.getAttribute("href").slice(8).split("?")[0];
    try { id = decodeURIComponent(id); } catch {}
    warm(byId(id));
  };
  document.addEventListener("pointerover", warmUp, { passive: true });
  document.addEventListener("touchstart", warmUp, { passive: true });

  // Phim / tập độc quyền: mời nâng cấp thay cho trình phát
  function vipWall(m) {
    const show = m.showId ? byId(m.showId) : null;
    app.innerHTML = `
      <div class="page vip-wall">
        <div class="vw-art" ${m.poster || show?.poster ? `style="background-image:url('${esc(m.poster || show.poster)}')"` : ""}></div>
        <div class="vw-card">
          <span class="cx-gift-ic">${icon("lock")}</span>
          <h1>${m.vip.until ? "ChillX xem trước" : "Độc quyền ChillX"}</h1>
          <p><b>${esc(show ? `${show.title} · Tập ${m.episode ?? "?"}` : m.title)}</b></p>
          <p class="muted">${m.vip.until ? `Thành viên ChillX được xem ngay. Mọi người xem được từ <b>${new Date(m.vip.until).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" })}</b>.`
            : "Phim này chỉ dành cho thành viên ChillX."}</p>
          <div class="btns" style="justify-content:center">
            ${Cloud.authed() ? `<a class="cx-agree inline" href="#/chillx">${icon("spark")} Nâng cấp ChillX</a>` : `<a class="cx-agree inline" href="${loginHref("#/watch/" + m.id)}">Đăng nhập</a>`}
            <a class="cx-close inline" href="#/title/${encodeURIComponent(m.showId || m.id)}">Quay lại</a>
          </div>
        </div>
      </div>`;
  }

  // ---------- Góc 18+: giao diện riêng — phim thường xem miễn phí; phim độc quyền mua bằng Coin / chỉ ChillX; gói VIP 18+;
  //            phụ đề Việt mở khoá bằng Coin (phim lẻ / cả bộ) ----------
  const unlockOf = (m) => (m?.show ? m.unlock || m.episodes[0]?.unlock : m?.unlock) || { watch: true, sub: true };
  const adultPrice = (m) => m?.price || m?.episodes?.[0]?.price || { watch: 0, sub: 20_000 };
  const coinFmt = (n) => Number(n || 0).toLocaleString("vi-VN");
  const kShort = (n) => (n >= 1000 && n % 1000 === 0 ? `${n / 1000}K` : coinFmt(n));
  const adultLocked = (m) => !!m?.adult && !unlockOf(m).watch;
  const exclOf = (m) => m?.excl || m?.episodes?.[0]?.excl || (m?.showId ? byId(m.showId)?.excl : null) || null;
  const vipActive = () => Cloud.user()?.role === "admin" || (adultInfo?.vipUntil ?? Cloud.user()?.adultVipUntil ?? 0) > Date.now();
  const subBtn = (m) => {
    const target = m.show ? m.episodes[0] : m, price = adultPrice(m).sub;
    return `<button class="btn az-btn ghost" data-az-unlock="${target.cloudId}" data-kind="sub" data-price="${price}" data-name="${esc(m.showId ? byId(m.showId)?.title || m.title : m.title)}">
      ${icon("cc")} Mở khoá phụ đề${m.show ? " cả bộ" : ""} · ${kShort(price)} Coin</button>`;
  };
  // Nút mở khoá phim độc quyền: mua bằng Coin, hoặc (độc quyền ChillX) nâng cấp ChillX; luôn kèm lời mời VIP 18+
  const exclBtns = (m) => {
    const t = m.showId ? byId(m.showId) || m : m, target = t.show ? t.episodes[0] : t, price = adultPrice(t).watch;
    return exclOf(t) === "chillx"
      ? `<a class="btn az-btn" href="#/chillx">${icon("spark")} Độc quyền ChillX — nâng cấp</a><button class="btn az-btn ghost" data-az-vip>${icon("star")} VIP 18+</button>`
      : `<button class="btn az-btn" data-az-unlock="${target.cloudId}" data-kind="watch" data-price="${price}" data-name="${esc(t.title)}">${icon("lock")} Mở khoá${t.show ? " cả bộ" : ""} · ${kShort(price)} Coin</button>
         <button class="btn az-btn ghost" data-az-vip>${icon("star")} VIP 18+</button>`;
  };
  async function adultUnlock(btn) {
    const price = Number(btn.dataset.price), sub = btn.dataset.kind !== "watch";
    const bal = adultInfo?.balance ?? Cloud.user()?.balance ?? 0;
    if (price > bal && !adultInfo?.free) {
      if (confirm(`Cần ${coinFmt(price)} Coin, ví của bạn còn ${coinFmt(bal)} Coin. Nạp thêm Coin ngay?`)) location.hash = "#/wallet";
      return;
    }
    if (!confirm(`${sub ? "Mở khoá phụ đề Việt" : "Mở khoá phim độc quyền"} “${btn.dataset.name}” với giá ${coinFmt(price)} Coin?\nMở một lần, dùng mãi.`)) return;
    btn.disabled = true;
    try {
      const r = await Cloud.send("/api/account/adult/unlock", { video: btn.dataset.azUnlock, kind: sub ? "sub" : "watch" });
      if (adultInfo && r.balance != null) adultInfo.balance = r.balance;
      toast(r.already ? "Đã mở khoá từ trước" : `🔓 Đã mở khoá ${sub ? "phụ đề" : "phim"}${r.balance != null ? ` — ví còn ${coinFmt(r.balance)} Coin` : ""}`);
      await Cloud.refresh();
      Cloud.refreshMe().catch(() => {});
      rerender();
    } catch (err) {
      toast(err.message, { error: true });
      btn.disabled = false;
    }
  }
  // Gói VIP 18+: xem mọi phim độc quyền + mọi phụ đề, không cần mua lẻ
  async function adultVip() {
    if (!adultInfo?.vipPlans) { try { adultInfo = { ...(await Cloud.call("/api/account/adult")), at: Date.now() }; } catch (e) { toast(e.message, { error: true }); return; } }
    const u = Cloud.user(), until = adultInfo.vipUntil, on = vipActive(), admin = u?.role === "admin";
    const plans = adultInfo.vipPlans || [];
    openModal(`
      <div class="form-pad az-vip">
        <div class="az-vip-top"><span class="az-brand"><span>Chill</span><b>18+</b></span><span class="az-vip-tag">${icon("star")} VIP</span></div>
        <h2>${admin ? "Quản trị viên luôn có VIP 18+" : on ? `VIP 18+ còn hạn đến ${new Date(until).toLocaleDateString("vi-VN")}` : "Nâng cấp VIP 18+"}</h2>
        <ul class="az-priv-list">
          <li>${icon("spark")} <span>Xem <b>mọi phim độc quyền</b> — cả phim mua bằng Coin lẫn phim chỉ dành cho ChillX</span></li>
          <li>${icon("cc")} <span><b>Phụ đề Việt miễn phí</b> cho mọi phim trong Góc 18+</span></li>
          <li>${icon("star")} <span>Huy hiệu VIP trên thanh đầu trang</span></li>
        </ul>
        ${admin || u?.owner ? "" : `<div class="az-plans">${plans.map((p, i) => `
          <button class="az-plan${i === plans.length - 1 ? " best" : ""}" data-az-vip-buy="${p.months}" data-price="${p.price}">
            ${i === plans.length - 1 ? `<em>Tiết kiệm nhất</em>` : ""}<b>${p.months} tháng</b><span>${kShort(p.price)}</span>
            <small>Coin · ${kShort(Math.round(p.price / p.months / 1000) * 1000)}/tháng</small></button>`).join("")}</div>
        <p class="muted small">Ví còn <b>${coinFmt(adultInfo.balance)}</b> Coin · <a href="#/wallet" data-close><u>Nạp Coin</u></a>${on ? " · mua thêm sẽ cộng nối vào hạn hiện tại" : ""}</p>`}
        <div class="btns"><button class="btn btn-gray btn-sm" data-close>Đóng</button></div>
      </div>`, { narrow: true });
  }
  async function adultVipBuy(btn) {
    const months = Number(btn.dataset.azVipBuy), price = Number(btn.dataset.price);
    if (price > (adultInfo?.balance ?? 0)) { if (confirm(`Cần ${coinFmt(price)} Coin, ví còn ${coinFmt(adultInfo?.balance)} Coin. Nạp thêm Coin ngay?`)) { closeModal(); location.hash = "#/wallet"; } return; }
    if (!confirm(`Mua VIP 18+ ${months} tháng với giá ${coinFmt(price)} Coin?`)) return;
    btn.disabled = true;
    try {
      const r = await Cloud.send("/api/account/adult/vip", { months });
      adultInfo = { ...adultInfo, balance: r.balance, vipUntil: r.vipUntil };
      closeModal();
      toast(`⭐ Đã kích hoạt VIP 18+ đến ${new Date(r.vipUntil).toLocaleDateString("vi-VN")}`);
      await Cloud.refresh(); await Cloud.refreshMe().catch(() => {});
      rerender();
    } catch (e) { toast(e.message, { error: true }); btn.disabled = false; }
  }
  function adultExclWall(m) {
    const t = m.showId ? byId(m.showId) || m : m, art = t.poster || m.poster, x = exclOf(t);
    app.innerHTML = `
      <div class="az-page az-wall"${art ? ` style="--art:url('${esc(art)}')"` : ""}>
        <div class="az-wall-card">
          <span class="az-vip-tag">${icon("spark")} Độc quyền ${x === "chillx" ? "ChillX" : "Góc 18+"}</span>
          <h1>${esc(t.title)}</h1>
          <p class="muted">${x === "chillx" ? "Phim chỉ dành cho tài khoản ChillX." : `Mở khoá một lần, xem lại không giới hạn${t.show ? ` — cả ${t.episodes.length} tập` : ""}.`}
            Hoặc mua <b>VIP 18+</b> để xem mọi phim độc quyền.</p>
          <div class="btns">${exclBtns(t)}</div>
          <a class="az-back" href="#/title/${encodeURIComponent(t.id)}">${icon("left")} Trang phim</a>
        </div>
      </div>`;
  }
  // Thanh đầu trang riêng của Góc 18+ (ẩn thanh trên / thanh dưới của trang chính)
  function paintAdultHead(on) {
    let h = document.getElementById("az-head");
    if (!on) { h?.remove(); return; }
    if (!h) { h = document.createElement("header"); h.id = "az-head"; document.body.prepend(h); }
    const u = Cloud.user(), bal = adultInfo?.balance ?? u?.balance ?? 0;
    h.innerHTML = `
      <a class="az-exit" href="#/" title="Về Net &amp; Chill" aria-label="Về Net & Chill">${icon("left")}</a>
      <a class="az-brand" href="#/adult" aria-label="Góc 18+"><span>Chill</span><b>18+</b></a>
      <span class="az-sp"></span>
      ${Cloud.canEdit() ? `<a class="az-icon${currentPage === "adult-mine" ? " on" : ""}" href="#/adult-mine" title="Đăng & quản lý phim 18+" aria-label="Đăng phim 18+">${icon("upload")}</a>` : ""}
      ${currentPage === "adult" ? `<button class="az-icon${adultSearch ? " on" : ""}" data-az-search aria-label="Tìm phim">${icon("search")}</button>` : ""}
      ${u && !u.owner ? `<button class="az-icon" data-az-privacy title="Riêng tư & mã PIN" aria-label="Riêng tư & mã PIN">${icon(adultInfo?.hasPin ? "lock" : "eyeoff")}</button>` : ""}
      ${u && !u.owner ? `<button class="az-vipbtn${vipActive() ? " on" : ""}" data-az-vip title="Gói VIP 18+">${icon("star")}<b>VIP</b></button>` : ""}
      ${u && !u.owner && u.role !== "admin" ? `<a class="az-coin" href="#/wallet" title="Ví Coin">${icon("wallet")}<b>${coinFmt(bal)}</b></a>` : ""}`;
  }
  let adultQ = "", adultSearch = false, adultInfo = null, adultHero = null;
  // ---- Riêng tư: mã PIN (khoá lại khi thoát / không dùng 30 phút), thoát nhanh (nút ← hoặc Esc 2 lần) ----
  const AZ_KEY = "fimll:azok", AZ_IDLE = 30 * 60_000;
  const azMark = (t) => { try { if (t) sessionStorage.setItem(AZ_KEY, String(t)); else sessionStorage.removeItem(AZ_KEY); } catch {} };
  function azUnlocked() {
    if (!adultInfo) return false;
    if (!adultInfo.hasPin) return true;
    let t = 0;
    try { t = Number(sessionStorage.getItem(AZ_KEY)) || 0; } catch {}
    if (Date.now() - t > AZ_IDLE) return false;
    azMark(Date.now());
    return true;
  }
  function azLeave() {
    azMark(0);
    adultSearch = false; adultQ = "";
    closeModal();
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    document.querySelectorAll("video").forEach((v) => v.pause());
    location.replace("#/");
  }
  function renderAdultLock() {
    if (!adultInfo) {
      app.innerHTML = `<div class="az-page"><div class="az-closed"><span class="az-brand big"><span>Chill</span><b>18+</b></span></div></div>`;
      Cloud.call("/api/account/adult").then((r) => { adultInfo = { ...r, at: Date.now() }; }).catch(() => { adultInfo = { hasPin: false, at: Date.now() }; })
        .then(() => { if (document.body.classList.contains("adult-zone")) route(); });
      return;
    }
    app.innerHTML = `
      <div class="az-page"><form class="az-lock" id="az-lock-form" autocomplete="off">
        <span class="az-brand big"><span>Chill</span><b>18+</b></span>
        <p>Nhập mã PIN để vào Góc 18+</p>
        <input class="az-pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" aria-label="Mã PIN" />
        <p class="az-pin-err" id="az-pin-err"></p>
        <button class="btn az-btn" type="submit">${icon("lock")} Mở khoá</button>
        <small>Quên mã? Nhờ Quản trị viên xoá mã PIN cho tài khoản của bạn.</small>
      </form></div>`;
    app.querySelector(".az-pin").focus();
  }
  function adultPrivacy() {
    const has = !!adultInfo?.hasPin;
    const pin = (name, label) => `<label class="field"><span>${label}</span>
      <input name="${name}" type="password" inputmode="numeric" pattern="[0-9]*" minlength="4" maxlength="6" autocomplete="off" required /></label>`;
    openModal(`
      <form class="form-pad az-priv" id="az-pin-form">
        <h2>${icon("eyeoff")} Riêng tư Góc 18+</h2>
        <ul class="az-priv-list">
          <li>${icon("lock")} <span><b>Mã PIN ${has ? "đang bật" : "chưa đặt"}</b> — hỏi mã mỗi lần vào; tự khoá lại khi thoát hoặc 30 phút không dùng.</span></li>
          <li>${icon("left")} <span><b>Thoát nhanh</b>: nút ← trên thanh đầu trang, hoặc bấm <kbd>Esc</kbd> 2 lần — về trang chủ, dừng phim, khoá lại.</span></li>
          <li>${icon("clock")} <span>Phim 18+ không hiện ở <b>Đang xem / Xem tiếp</b> của trang chính.</span></li>
          <li>${icon("bell")} <span>Màn hình khoá điện thoại chỉ hiện <b>“Net & Chill”</b>, không hiện tên / ảnh phim. Không có thông báo đẩy về phim 18+.</span></li>
        </ul>
        <h3>${has ? "Đổi mã PIN" : "Đặt mã PIN (4–6 số)"}</h3>
        ${has ? pin("current", "Mã PIN hiện tại") : ""}
        ${pin("pin", has ? "Mã PIN mới" : "Mã PIN")}
        ${pin("pin2", "Nhập lại mã PIN")}
        <p class="form-error" id="az-pin-form-err"></p>
        <div class="btns">
          <button class="btn az-btn btn-sm" type="submit">${has ? "Đổi mã" : "Bật mã PIN"}</button>
          ${has ? `<button class="btn btn-gray btn-sm" type="button" data-az-pin-off>Tắt mã PIN</button>` : ""}
          <button class="btn btn-gray btn-sm" type="button" data-close>Đóng</button>
        </div>
      </form>`, { narrow: true });
  }
  async function azPinSave(form, off = false) {
    const err = form.querySelector("#az-pin-form-err");
    const v = (n) => form.elements[n]?.value.trim() || "";
    if (off && !v("current")) { err.textContent = "Nhập mã PIN hiện tại để tắt"; form.elements.current.focus(); return; }
    if (!off && !/^\d{4,6}$/.test(v("pin"))) { err.textContent = "Mã PIN gồm 4–6 chữ số"; return; }
    if (!off && v("pin") !== v("pin2")) { err.textContent = "Hai lần nhập không khớp"; return; }
    try {
      const r = await Cloud.send("/api/account/adult/pin", { current: v("current") || undefined, pin: off ? null : v("pin") });
      if (adultInfo) adultInfo.hasPin = r.hasPin;
      azMark(r.hasPin ? Date.now() : 0);
      closeModal(); paintAdultHead(true);
      toast(r.hasPin ? "🔒 Đã bật mã PIN cho Góc 18+" : "Đã tắt mã PIN");
    } catch (e) { err.textContent = e.message; }
  }
  const fold = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  // Góc 18+: bố cục như trang chủ (ảnh lớn đầu trang + các hàng phim trượt ngang), tông đen – vàng, thanh đầu trang riêng
  function renderAdult() {
    if (!adultOk()) {
      app.innerHTML = `<div class="az-page"><div class="az-closed"><span class="az-brand big"><span>Chill</span><b>18+</b></span>
        <p>${icon("lock")} Chỉ dành cho tài khoản được Quản trị viên cấp quyền${P.isKids() ? " — hồ sơ trẻ em không vào được" : ""}.</p>
        <a class="btn az-btn" href="#/">Về trang chủ</a></div></div>`;
      return;
    }
    const all = adultList(), q = fold(adultQ.trim()), prog = getProgress();
    const search = adultSearch ? `<label class="az-search">${icon("search")}<input data-az-q type="search" placeholder="Tìm trong Góc 18+…" value="${esc(adultQ)}" autocomplete="off" /></label>` : "";
    const refocus = () => { if (adultSearch) { const i = app.querySelector("[data-az-q]"); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); } };
    if (q) {
      const found = all.filter((m) => fold(m.title).includes(q) || fold(m.originalTitle).includes(q) || (m.cast || []).some((c) => fold(c).includes(q))
        || (m.show && m.episodes.some((e) => fold(e.title).includes(q))));
      app.innerHTML = `<div class="az-page">${search}
        <section class="az-sec"><h2>Kết quả cho “${esc(adultQ.trim())}” <small>${found.length}</small></h2>
          ${found.length ? `<div class="grid">${found.map((m) => card(m)).join("")}</div>` : `<p class="az-empty">Không có phim nào khớp.</p>`}</section></div>`;
      refocus();
      return;
    }
    if (!all.length) {
      app.innerHTML = `<div class="az-page">${search}<div class="az-closed"><span class="az-brand big"><span>Chill</span><b>18+</b></span><p>Chưa có phim nào.</p>
        ${Cloud.canEdit() ? `<a class="btn az-btn" href="#/adult-mine">${icon("upload")} Đăng phim 18+</a>` : ""}</div></div>`;
      refocus();
      return;
    }
    const withPoster = all.filter((m) => m.poster && ratingOf(m.id) !== 1);
    if (!adultHero || !all.some((m) => m.id === adultHero)) adultHero = (withPoster[Math.floor(Math.random() * withPoster.length)] || all[0]).id;
    const hero = all.find((m) => m.id === adultHero);
    const lastAt = (m) => Math.max(0, ...(m.show ? m.episodes : [m]).map((e) => prog[e.id]?.updated || 0));
    const cont = Object.entries(prog).sort((a, b) => b[1].updated - a[1].updated).map(([id]) => byId(id)).filter((m) => m?.adult);
    const fresh = [...all].sort((a, b) => (b.created || 0) - (a.created || 0));
    const top = [...all].sort((a, b) => (likes[b.id] || 0) - (likes[a.id] || 0) || lastAt(b) - lastAt(a)).slice(0, 10);
    const groupBy = (keyOf) => {
      const map = new Map();
      for (const m of all) for (const k of keyOf(m)) { const key = genreKey(k); if (!map.has(key)) map.set(key, [k, []]); map.get(key)[1].push(m); }
      return [...map.values()].filter(([, l]) => l.length >= 2).sort((x, y) => y[1].length - x[1].length);
    };
    const series = all.filter((m) => m.show), movies = all.filter((m) => !m.show);
    const subbed = all.filter((m) => m.hasSub && unlockOf(m).sub);
    // Diễn viên: xếp theo số phim, ai có ảnh lên trước
    loadAdultPeople();
    const castCount = new Map();
    for (const m of all) for (const c of new Set(m.cast || [])) castCount.set(c, (castCount.get(c) || 0) + 1);
    const people = [...castCount].sort((a, b) => !!personPhoto(b[0]) - !!personPhoto(a[0]) || b[1] - a[1]).slice(0, 24);
    const peopleRow = people.length ? `<section class="row az-people"><h2 class="row-title">Diễn viên</h2><div class="az-people-list">${people.map(([name, n]) => {
      const ph = personPhoto(name);
      return `<div class="az-person"><button class="az-person-btn" data-cast-search="${esc(name)}" data-cast-adult>
        <span class="cast-avatar${ph ? " photo" : ""}" style="--hue:${hueOf(name)}${ph ? `;background-image:url('${esc(ph)}')` : ""}">${ph ? "" : esc(name.trim()[0] || "?")}</span>
        <span class="cast-name">${esc(name)}</span><small class="muted">${n} phim</small></button>
        ${isAdminUser() ? `<button type="button" class="az-person-edit" data-cast-photo="${esc(name)}" title="Đổi ảnh">${icon("image")}</button>` : ""}</div>`;
    }).join("")}</div></section>` : "";
    app.innerHTML = `
      ${search ? `<div class="az-page az-top">${search}</div>` : ""}
      ${hero ? `
        <section class="billboard az-billboard"${hero.poster ? ` style="background-image:url('${esc(hero.poster)}')"` : ""}>
          <div class="billboard-info">
            <span class="az-kicker"><b>18+</b> ${hero.show ? `Phim bộ · ${hero.episodes.length} tập` : "Phim lẻ"}</span>
            <h1 class="billboard-title">${esc(hero.title)}</h1>
            <div class="meta billboard-meta">${metaInline(hero)}</div>
            ${hero.description ? `<p class="billboard-desc">${esc(hero.description)}</p>` : ""}
            <div class="btns">
              <a class="btn btn-white" href="${playHref(hero)}">${icon("play")} Phát</a>
              <button class="btn btn-gray" data-info="${hero.id}">${icon("info")} Thông tin khác</button>
            </div>
          </div>
          <button class="circle-btn billboard-mute" data-preview-mute hidden aria-label="Bật tiếng xem trước">${icon("volOff")}</button>
        </section>` : ""}
      <div class="rows az-rows">
        ${row("Xem tiếp", cont, { wide: true })}
        ${row("Độc quyền Góc 18+", all.filter((m) => exclOf(m)).sort((a, b) => (b.created || 0) - (a.created || 0)).slice(0, 20))}
        ${row("Mới cập nhật", fresh.slice(0, 20))}
        ${peopleRow}
        ${row("Danh sách của tôi", getFavs().map(byId).filter((m) => m?.adult))}
        ${row("Bạn đã thích", all.filter((m) => ratingOf(m.id) >= 2))}
        ${top.length >= 4 ? row("Top 10 Góc 18+", top, { top10: true }) : ""}
        ${series.length && movies.length ? row("Phim bộ", series.slice(0, 20)) + row("Phim lẻ", movies.slice(0, 20)) : ""}
        ${row("Đã có phụ đề Việt", subbed.slice(0, 20))}
        ${groupBy((m) => m.countries || []).slice(0, 3).map(([c, list]) => row(`Phim ${c}`, list.slice(0, 20))).join("")}
        ${groupBy((m) => m.genres.filter((g) => !NEUTRAL.includes(g))).slice(0, 5).map(([g, list]) => row(g, list.slice(0, 20))).join("")}
      </div>`;
    updateSliders();
    if (hero) startPreview(hero);
    refocus();
    // Số dư mới nhất từ máy chủ (không chặn vẽ trang)
    if (!adultInfo || Date.now() - adultInfo.at > 30_000) {
      Cloud.call("/api/account/adult").then((r) => { adultInfo = { ...r, at: Date.now() }; if (document.body.classList.contains("adult-zone")) paintAdultHead(true); }).catch(() => {});
    }
  }

  // Thời gian xem theo ngày (trên thiết bị này, theo hồ sơ) — cho trang Thống kê xem phim
  const daysKey = () => `fimll:p:${P.active()?.id || "local"}:days`;
  const dayOf = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  function logWatch(sec) {
    const days = store.get(daysKey(), {});
    const k = dayOf();
    days[k] = Math.round((days[k] || 0) + sec);
    const keys = Object.keys(days).sort();
    for (const old of keys.slice(0, Math.max(0, keys.length - 120))) delete days[old];
    store.set(daysKey(), days);
  }

  // ---------- Trình phát ----------
  // ---------- Xem chung (Watch Party) ----------
  // Cả phòng phát / dừng / tua / đổi tập đồng bộ (ai cũng điều khiển được), chat và thả cảm xúc bay trên màn hình.
  // Mọi thành viên đã đăng nhập đều tạo phòng được; bạn bè vào bằng liên kết #/party/<mã>.
  const ss = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch {} } };
  const party = { code: ss.get("fimll:party"), since: 0, seq: 0, offset: 0, follow: null, open: true };
  const PARTY_EMOJI = ["😂", "❤️", "😮", "😢", "👏", "🔥", "😱", "🤣"];
  const partyName = () => P.active()?.name || Cloud.user()?.username || "Bạn";
  const partyLink = (code) => `${location.origin}${location.pathname}#/party/${code}`;
  function partySet(code) { Object.assign(party, { code, since: 0, seq: 0, follow: null }); ss.set("fimll:party", code); }
  async function partyJoin(code) {
    code = String(code || "").toUpperCase();
    if (!Cloud.authed()) { location.replace(loginHref("#/party/" + code)); return; }
    app.innerHTML = skeleton();
    try {
      const r = await Cloud.call(`/api/account/party/${code}?name=${encodeURIComponent(partyName())}`);
      partySet(code);
      party.follow = r.video; party.seq = r.state.seq;
      location.replace(`#/watch/u-${r.video}`);
    } catch (e) {
      app.innerHTML = `<div class="page"><div class="nt-empty big">${icon("users")}<b>Không vào được phòng xem chung</b><small>${esc(e.message)}</small>
        <a class="btn btn-red" href="#/">Về trang chủ</a></div></div>`;
    }
  }
  // Gắn phòng xem chung vào trình phát đang mở; trả về hàm gỡ (gọi khi rời trang xem)
  function partyAttach({ page, video, m, flash, showUi }) {
    if (!party.code) return () => {};
    const code = party.code;
    page.insertAdjacentHTML("beforeend", `
      <aside class="party${party.open ? " open" : ""}" aria-label="Xem chung">
        <div class="party-head"><b>${icon("users")} Xem chung</b><span class="party-members muted"></span>
          <button class="vp-ic" data-party-hide aria-label="Thu gọn">${icon("close")}</button></div>
        <div class="party-invite"><small class="muted">Mời bạn: gửi liên kết hoặc mã <b>${code}</b></small>
          <div class="party-invite-btns"><button class="chip" data-party-copy>${icon("link")} Sao chép liên kết</button>
            ${navigator.share ? `<button class="chip" data-party-share>${icon("send")} Gửi</button>` : ""}
            <button class="chip" data-party-leave>${icon("logout")} Rời phòng</button></div></div>
        <div class="party-msgs" aria-live="polite"></div>
        <div class="party-react">${PARTY_EMOJI.map((e) => `<button data-party-react="${e}" aria-label="Thả ${e}">${e}</button>`).join("")}</div>
        <form class="party-form"><input name="text" maxlength="200" placeholder="Nhắn cho cả phòng…" autocomplete="off" />
          <button class="vp-ic" aria-label="Gửi">${icon("send")}</button></form>
      </aside>
      <div class="party-float" aria-hidden="true"></div>`);
    const top = page.querySelector(".vp-top [data-vp-menu]");
    top?.insertAdjacentHTML("beforebegin", `<button class="vp-ic party-btn" data-party-toggle aria-label="Xem chung">${icon("users")}<b class="party-n">1</b></button>`);
    const panel = page.querySelector(".party"), list = panel.querySelector(".party-msgs"), floatBox = page.querySelector(".party-float");
    const setOpen = (o) => { party.open = o; panel.classList.toggle("open", o); page.classList.toggle("party-open", o); };
    setOpen(party.open);
    let applying = true, lastSent = 0, stopped = false, timer, first = true, sendT;
    const expected = (st) => (st.playing ? st.pos + ((Date.now() + party.offset - st.at) / 1000) * st.rate : st.pos);
    const floatEmoji = (e) => {
      const el = document.createElement("span");
      el.textContent = e; el.style.left = 8 + Math.random() * 30 + "%";
      floatBox.append(el); setTimeout(() => el.remove(), 3200);
    };
    const addMsg = (x) => {
      if (x.kind === "react") { floatEmoji(x.text); if (!x.me) return; }
      const row = document.createElement("div");
      row.className = "party-msg " + x.kind + (x.me ? " me" : "");
      row.innerHTML = x.kind === "sys" ? esc(x.text) : x.kind === "react" ? `<b>${esc(x.name)}</b> ${esc(x.text)}` : `<b>${esc(x.name)}</b> ${esc(x.text)}`;
      list.append(row);
      while (list.children.length > 80) list.firstElementChild.remove();
      list.scrollTop = list.scrollHeight;
      if (!party.open && !x.me && x.kind === "chat") flash(`${x.name}: ${x.text}`);
    };
    const apply = (st) => {
      if (Date.now() - lastSent < 1500) return; // vừa tự điều khiển — đợi máy chủ nhận
      const want = expected(st);
      applying = true;
      if (Math.abs(video.currentTime - want) > 2 && Number.isFinite(want)) video.currentTime = want;
      if (st.rate && video.playbackRate !== st.rate) video.playbackRate = st.rate;
      if (st.playing && video.paused) video.play().catch(() => {});
      else if (!st.playing && !video.paused) video.pause();
      setTimeout(() => { applying = false; }, 600);
    };
    const sendState = () => {
      clearTimeout(sendT);
      sendT = setTimeout(() => {
        lastSent = Date.now();
        Cloud.send(`/api/account/party/${code}/state`, { video: m.cloudId, playing: !video.paused, pos: video.currentTime, rate: video.playbackRate, name: partyName() })
          .then((r) => { party.seq = r.seq; }).catch(() => {});
      }, 200);
    };
    const onUser = () => { if (!applying && !stopped) sendState(); };
    const evs = ["play", "pause", "seeked", "ratechange"];
    evs.forEach((ev) => video.addEventListener(ev, onUser));
    const poll = async () => {
      if (stopped) return;
      try {
        const r = await Cloud.call(`/api/account/party/${code}?since=${party.since}&name=${encodeURIComponent(partyName())}`);
        if (stopped) return;
        party.offset = r.now - Date.now();
        r.msgs.forEach(addMsg);
        if (r.msgs.length) party.since = r.msgs[r.msgs.length - 1].id;
        page.querySelector(".party-n").textContent = r.members.length;
        panel.querySelector(".party-members").textContent = r.members.map((x) => x.name + (x.host ? " (chủ phòng)" : "")).join(", ");
        if (r.video !== m.cloudId) {
          if (first && party.follow !== m.cloudId) { first = false; applying = false; sendState(); } // mình vừa đổi tập → báo cả phòng
          else if (r.state.seq !== party.seq || first) { party.seq = r.state.seq; party.follow = r.video; flash(`${r.state.by || "Ai đó"} đã chuyển tập`); location.hash = `#/watch/u-${r.video}`; return; }
        } else {
          if (first || r.state.seq !== party.seq || !r.state.playing !== video.paused) apply(r.state);
          party.seq = r.state.seq;
          if (first) { first = false; party.follow = null; }
        }
      } catch (e) {
        if (e.status === 404) { flash(e.message); partySet(null); detach(); return; }
      }
      timer = setTimeout(poll, document.hidden ? 4000 : 1500);
    };
    panel.addEventListener("click", async (e) => {
      e.stopPropagation();
      const t = e.target;
      if (t.closest("[data-party-hide]")) setOpen(false);
      else if (t.closest("[data-party-copy]")) { await navigator.clipboard?.writeText(partyLink(code)).catch(() => {}); flash("Đã sao chép liên kết phòng"); }
      else if (t.closest("[data-party-share]")) navigator.share({ title: "Xem chung trên Net & Chill", text: `Vào xem “${m.label || m.title}” cùng mình — mã phòng ${code}`, url: partyLink(code) }).catch(() => {});
      else if (t.closest("[data-party-leave]")) {
        Cloud.send(`/api/account/party/${code}/leave`, { name: partyName() }).catch(() => {});
        partySet(null); detach(); flash("Đã rời phòng xem chung");
      } else if (t.closest("[data-party-react]")) {
        const em = t.closest("[data-party-react]").dataset.partyReact;
        floatEmoji(em);
        Cloud.send(`/api/account/party/${code}/msg`, { kind: "react", text: em, name: partyName() }).catch((er) => flash(er.message));
      }
    });
    panel.querySelector(".party-form").addEventListener("submit", (e) => {
      e.preventDefault(); e.stopPropagation();
      const inp = e.target.elements.text, text = inp.value.trim();
      if (!text) return;
      inp.value = "";
      Cloud.send(`/api/account/party/${code}/msg`, { kind: "chat", text, name: partyName() }).then(() => { clearTimeout(timer); poll(); }).catch((er) => flash(er.message));
    });
    ["keydown", "touchstart", "pointerdown"].forEach((ev) => panel.addEventListener(ev, (e) => e.stopPropagation(), { passive: ev !== "keydown" }));
    page.querySelector("[data-party-toggle]")?.addEventListener("click", (e) => { e.stopPropagation(); setOpen(!party.open); showUi?.(); });
    poll();
    const detach = () => {
      stopped = true; clearTimeout(timer); clearTimeout(sendT);
      evs.forEach((ev) => video.removeEventListener(ev, onUser));
      panel.remove(); floatBox.remove(); page.querySelector("[data-party-toggle]")?.remove(); page.classList.remove("party-open");
    };
    return detach;
  }

  let leaveWatch = null;
  // Máy có WebGL2 → có mục "Nâng cấp hình ảnh" trong trình phát
  let upscaleSupport = null;
  const upscaleOk = () => (upscaleSupport ??= (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })());
  function renderWatch(id) {
    // #/watch/<id>?t=<giây>: mở đúng thời điểm (liên kết chia sẻ, khoảnh khắc đã lưu)
    const [rid, tq] = String(id).split("?t=");
    id = rid;
    const startAt = Math.max(0, Math.floor(Number(tq) || 0));
    const m = byId(id);
    if (!m) {
      if (id.startsWith("u-") && !Cloud.isReady()) {
        app.innerHTML = skeleton();
        Cloud.whenReady().then(route);
        return;
      }
      app.innerHTML = `<div class="page"><p class="empty">Không tìm thấy phim. <a href="#/"><u>Về trang chủ</u></a></p></div>`;
      return;
    }
    if (m.locked) { location.replace(loginHref("#/watch/" + m.id)); return; }
    if (vipLocked(m)) { vipWall(m); return; }
    if (adultLocked(m)) { adultExclWall(m); return; }
    if (m.adult && m.subLocked && m.hasSub) setTimeout(() => toast(`Phim có phụ đề Việt — mở khoá ${kShort(adultPrice(m).sub)} Coin ở trang phim`), 1200);
    document.body.classList.add("watching");
    const show = m.showId ? byId(m.showId) : null;
    const epIdx = show ? show.episodes.findIndex((e) => e.id === m.id) : -1;
    const nextEp = show ? show.episodes[epIdx + 1] : null;
    const prevEp = show && epIdx > 0 ? show.episodes[epIdx - 1] : null;
    // Phim nhúng từ web khác: web mình chỉ là khung chiếu, trình phát (tua, phụ đề…) là của trang kia
    if (m.embed) {
      const epLink = (e, ic, label) => (e ? `<a class="vp-bar-btn" href="#/watch/${encodeURIComponent(e.id)}">${icon(ic)}<span>${label}</span></a>` : "");
      app.innerHTML = `
      <div class="player-page vp-embed">
        <div class="vp-top">
          <button class="vp-ic" data-back aria-label="Đóng">${icon("close")}</button>
          <div class="vp-title">${show ? `<b>${esc(show.title)}</b> · Tập ${m.episode ?? "?"}` : `<b>${esc(m.title)}</b>`}</div>
          ${epLink(prevEp, "rew", "Tập trước")}${epLink(nextEp, "fwd", "Tập sau")}
        </div>
        <iframe src="${esc(m.embed)}" title="${esc(m.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowfullscreen referrerpolicy="no-referrer"></iframe>
      </div>`;
      return;
    }
    const pip = document.pictureInPictureEnabled;
    const canRotate = isTouch && !!screen.orientation?.lock;
    const canIntro = show && !P.isKids() && Cloud.canEdit();
    // Toàn màn hình cả trang (không chỉ khung phát): sang tập sau trang được vẽ lại mà không bị thoát toàn màn hình
    const fsRoot = document.documentElement;
    // iPhone / iPad: Safari luôn hiện dòng "Để thoát khỏi chế độ toàn màn hình…" đè lên phim mỗi lần trang xin toàn màn hình
    // (trang không tắt được) → không xin nữa; trình phát vốn đã phủ kín màn hình, xoay ngang là thanh Safari tự thu gọn.
    const IOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    // Mở bằng ứng dụng đã cài (Thêm vào MH chính): vốn đã toàn màn hình → chỉ xoay ngang, không xin toàn màn hình
    // (Chrome / Safari luôn hiện dòng "vuốt xuống để thoát" kèm tên miền khi trang trong tab xin toàn màn hình)
    const installed = appInstalled();
    const canFs = !IOS && !installed && !!fsRoot.requestFullscreen;
    const enterFs = () => fsRoot.requestFullscreen({ navigationUI: "hide" });
    // Xem tiếp: báo trình duyệt tải thẳng từ chỗ đang xem (#t=giây) thay vì tải từ đầu rồi mới tua
    const resumeAt = startAt || (() => { const e = getProgress()[m.id]; return e && e.time > 5 && (!e.duration || e.time < e.duration - 5) ? Math.floor(e.time) : 0; })();
    // Bản 4K (ChillX): nhớ lựa chọn trên thiết bị này
    let hqOn = !!(m.hq && Cloud.chillx() && store.get("fimll:hq", false)) && !dataSaver();
    // Nhãn chất lượng theo độ phân giải thật (phim nén: 720p thường / 1080p gốc…); phim cũ chưa có thông tin: HD / 4K
    const resName = (r) => (r >= 2000 ? "4K" : r >= 1400 ? "2K" : r >= 1000 ? "1080p" : r ? r + "p" : "");
    const qStd = resName(m.res) || "HD", qHq = resName(m.hq?.res) || "4K";
    // Đoạn mở đầu: tự nhận riêng từng tập (so vân tay các tập) hoặc mốc chung của bộ do quản trị viên đặt
    const introRange = m.intro?.length === 2 ? m.intro : show?.introEnd ? [0, show.introEnd] : null;
    // Phụ đề: bản tải lên ("sub") hoặc phụ đề AI tiếng Việt ("ai", ChillX); nhớ lựa chọn trên máy này
    const aiOk = !!(m.aiSub && Cloud.chillx());
    const subPick = store.get("fimll:subPick", "");
    const subStart = getPrefs().subtitles === false || subPick === "off" ? "off"
      : subPick === "ai" && aiOk ? "ai" : m.subtitle ? "sub" : aiOk ? "ai" : "off";
    const baseSrc = mediaSrc(m, hqOn ? m.hq.video : m.video);
    const startSrc = resumeAt ? `${baseSrc}#t=${resumeAt}` : baseSrc;
    const FITS = [["contain", "Vừa màn hình"], ["cover", "Đầy màn hình"], ["fill", "Kéo giãn"]];
    const titleText = show ? `${show.title} · Tập ${m.episode ?? "?"}` : m.title;
    const barBtn = (attr, ic, label, extra = "") => `<button class="vp-bar-btn" ${attr} ${extra}>${icon(ic)}<span>${label}</span></button>`;

    app.innerHTML = `
      <div class="player-page vp" id="player">
        <video controlslist="nodownload" playsinline autoplay preload="auto" src="${esc(startSrc)}" ${m.poster ? `poster="${esc(m.poster)}"` : ""}>
          ${m.subtitle ? `<track kind="subtitles" srclang="vi" label="Tiếng Việt" src="${esc(m.subtitle)}" ${subStart === "sub" ? "default" : ""} />` : ""}
          ${aiOk ? `<track kind="subtitles" srclang="vi" label="Phụ đề AI" src="${esc(m.aiSub.url)}" ${subStart === "ai" ? "default" : ""} />` : ""}
        </video>
        <div class="vp-ui">
          <div class="vp-top">
            <button class="vp-ic" data-back aria-label="Đóng">${icon("close")}</button>
            <div class="vp-title" title="${esc(titleText)}">${show
              ? `<b>${esc(show.title)}</b> · Tập ${m.episode ?? "?"}<span> — ${esc(m.title)}</span>` : `<b>${esc(m.title)}</b>`}</div>
            ${pip ? `<button class="vp-ic" data-pip aria-label="Hình trong hình" title="Hình trong hình (phím P)">${icon("pip")}</button>` : ""}
            <button class="vp-ic" data-vp-menu aria-label="Tuỳ chọn">${icon("more")}</button>
          </div>
          <div class="vp-center">
            <button class="vp-ic vp-skip" data-rew aria-label="Lùi 10 giây">${icon("rew")}</button>
            <button class="vp-ic vp-main" data-toggle aria-label="Phát / dừng">${icon("pause")}</button>
            <button class="vp-ic vp-skip" data-fwd aria-label="Tới 10 giây">${icon("fwd")}</button>
          </div>
          <div class="vp-bottom">
            <div class="vp-seekrow">
              <span class="vp-cur">00:00</span>
              <div class="vp-seek">
                <i class="vp-track"><i class="vp-buf"></i><i class="vp-played"></i></i><i class="vp-knob"></i>
                <span class="vp-tip" hidden><canvas class="vp-tip-img" width="192" height="108" hidden></canvas><b class="vp-tip-t"></b></span>
                <input type="range" min="0" max="1000" step="1" value="0" aria-label="Tua phim" />
              </div>
              <span class="vp-dur">--:--</span>
            </div>
            <div class="vp-bar">
              ${isTouch ? barBtn("data-lock", "lock", "Khoá") : barBtn("data-mute", "volOn", "Âm thanh")}
              ${canRotate ? barBtn("data-rotate", "rotate", "Xoay") : ""}
              ${barBtn("data-fit", "aspect", "Tỷ lệ")}
              ${show ? barBtn("data-ep-drawer", "list", "Tập") : barBtn("data-vp-speed", "speed", "Tốc độ")}
              ${barBtn("data-hq", "gear", "Chất lượng")}
              ${isTouch ? "" : barBtn("data-fs", "expand", "Toàn màn hình")}
            </div>
          </div>
        </div>
        <div class="vp-spin" hidden></div>
        <div class="vp-load" hidden role="status" aria-live="polite"><b data-load-title></b><small data-load-sub></small></div>
        <div class="vp-net" hidden role="status" aria-live="polite">
          <span class="vp-net-ic">${icon("info")}</span>
          <span class="vp-net-txt"><b data-net-title></b><small data-net-sub></small></span>
          <button data-net-retry>Thử lại</button>
          <button data-net-low hidden>Xem bản thường</button>
        </div>
        <div class="vp-menu" hidden role="menu">
          <button data-vp-speed>${icon("speed")}<span>Tốc độ chơi video (<b data-speed-label>1.0x</b>)</span></button>
          <button data-vp-sleep>${icon("timer")}<span>Hẹn giờ tắt<b data-sleep-label></b></span></button>
          <button data-vp-night>${icon("moon")}<span>Chế độ đêm — nghe rõ lời thoại<b data-night-label></b></span></button>
          ${upscaleOk() ? `<button data-vp-up>${icon("spark")}<span>Nâng cấp hình ảnh <small>nét hơn, độ phân giải màn hình</small><b data-up-label></b></span></button>` : ""}
          <button data-vp-gestures>${icon("gesture")}<span>Tùy chỉnh các cử chỉ</span></button>
          <button data-vp-share>${icon("link")}<span>Chia sẻ đúng thời điểm này</span></button>
          ${m.subtitle || m.aiSub ? `<button data-vp-subs>${icon("cc")}<span>Phụ đề<b data-sub-label></b></span></button>` : ""}
          ${Cloud.authed() ? `<button data-vp-party>${icon("users")}<span>Xem chung với bạn bè</span></button>` : ""}
          ${Cloud.authed() ? `<button data-vp-recap>${icon("spark")}<span>Nãy giờ có gì? <small>AI tóm tắt</small>${Cloud.chillx() ? "" : ` <b class="vp-cx">ChillX</b>`}</span></button>` : ""}
          ${m.aiSub && m.aiSub.lang !== "vi" && Cloud.authed() ? `<button data-vp-learn>${icon("cc")}<span>Học ngoại ngữ qua phim <small>song ngữ</small>${Cloud.chillx() ? "" : ` <b class="vp-cx">ChillX</b>`}</span></button>` : ""}
          <button data-vp-moment>${icon("star")}<span>Lưu khoảnh khắc này${Cloud.chillx() ? "" : ` <b class="vp-cx">ChillX</b>`}</span></button>
          ${canIntro ? `<button data-mark-intro>${icon("skip")}<span>Đặt mốc hết phần mở đầu tại đây</span></button>` : ""}
        </div>
        <div class="vp-sheet" hidden role="menu"></div>
        <div class="vp-learn" hidden></div>
        <div class="vp-recap-wrap" hidden><div class="vp-recap" role="dialog" aria-label="Nãy giờ có gì?"></div></div>
        <div class="vp-dialog-wrap" hidden>
          <div class="vp-dialog" role="dialog" aria-label="Tùy chỉnh các cử chỉ">
            <h3>Tùy chỉnh các cử chỉ</h3>
            ${[["h", "Vuốt ngang để tua nhanh"], ["v", "Vuốt dọc để điều chỉnh âm lượng & ánh sáng"], ["hold", "Nhấn giữ để phát nhanh 2x"]]
              .map(([k, l]) => `<label class="vp-switch"><span>${l}</span><input type="checkbox" data-gesture="${k}" /><i></i></label>`).join("")}
            <div class="vp-dialog-btns"><button class="vp-ok" data-gestures-ok>OK</button></div>
          </div>
        </div>
        <div class="vp-dialog-wrap vp-report-wrap" hidden><div class="vp-dialog vp-report" role="dialog" aria-label="Báo lỗi bản dịch"></div></div>
        <div class="osd" hidden></div>
        ${introRange ? `<button class="btn btn-white skip-intro" data-skip-intro hidden>${icon("skip")} Bỏ qua phần mở đầu</button>` : ""}
        <div class="player-msg" hidden></div>
        <div class="up-next" hidden></div>
        <button class="btn btn-white unmute-btn" data-unmute hidden>Bấm để bật tiếng</button>
        <div class="resume-note" hidden></div>
        <div class="sleep-note" hidden></div>
        <div class="gesture-osd" hidden><b class="g-pct"></b><i class="g-bar"><i></i></i><span class="g-icon"></span></div>
        <div class="dbl-tap" hidden><span></span></div>
        <div class="vp-toast" hidden></div>
        <div class="touch-lock" hidden>
          <p class="lock-msg">Đã khóa tương tác. Ấn lại vào biểu tượng nút khóa để mở khóa.</p>
          <button class="lock-btn" data-unlock aria-label="Mở khoá">${icon("lock")}</button>
        </div>
        ${show ? `<aside class="ep-drawer" hidden>
          <div class="ep-drawer-head"><b>${esc(show.title)}</b><span class="muted">${show.episodes.length} tập</span>
            <button class="circle-btn" data-ep-drawer aria-label="Đóng">${icon("close")}</button></div>
          <div class="ep-drawer-list">${show.episodes.map((e) => {
            const pct = progressPct(e.id);
            return `<a class="ep-drawer-item${e.id === m.id ? " current" : ""}${getWatched().includes(e.id) ? " seen" : ""}" href="#/watch/${e.id}">
              <span ${bgAttr(e, "ep-drawer-thumb")}>${pct ? `<i class="card-progress"><i style="width:${pct}%"></i></i>` : ""}</span>
              <span class="ep-drawer-info"><b>Tập ${e.episode ?? "?"}</b><small class="muted">${esc(e.title)}</small></span></a>`;
          }).join("")}</div>
        </aside>` : ""}
      </div>`;

    const page = $("#player");
    const video = page.querySelector("video");
    const $p = (sel) => page.querySelector(sel);
    const prefs = getPrefs();
    attachCueLayer(video); // phụ đề tự vẽ: cỡ chữ / phông / kiểu theo lựa chọn
    // Lệch phụ đề (người xem tự chỉnh khi chữ hiện sớm / muộn hơn tiếng): dời giờ mọi câu, nhớ riêng từng phim trên máy này
    const offKey = "fimll:subOff", subOff = () => Number(store.get(offKey, {})[m.id] || 0);
    // Track nạp xong (cues có sẵn) mới dời được → mỗi track dời một lần theo lệch đã nhớ
    const applyOff = () => { const d = subOff(); for (const t of video.textTracks) if (t.cues?.length && t._off !== d) { const by = d - (t._off || 0); t._off = d; if (by) for (const c of [...t.cues]) { c.startTime = Math.max(0, c.startTime + by); c.endTime = Math.max(c.startTime + 0.1, c.endTime + by); } } };
    page.querySelectorAll("track").forEach((el) => el.addEventListener("load", applyOff));
    video.textTracks.addEventListener?.("change", () => setTimeout(applyOff, 300));
    const setSubOff = (d) => {
      const all = store.get(offKey, {}), v = Math.round((Number(all[m.id] || 0) + d) * 10) / 10;
      if (v) all[m.id] = v; else delete all[m.id];
      store.set(offKey, all); applyOff();
      return v;
    };
    // ---------- Thành viên báo lỗi bản dịch & chấm điểm phụ đề ----------
    const subTrackKey = () => ([...video.textTracks].find((x) => x.mode === "showing")?.label === "Phụ đề AI" ? "ai" : "sub");
    let rateCache = null;
    const paintSubRate = async () => {
      const box = sheet.querySelector(".sub-rate");
      if (!box) return;
      try { rateCache ||= await Cloud.call(`/api/account/subrate?video=${m.cloudId}`); } catch { return; }
      const r = rateCache[subTrackKey()] || { avg: 0, n: 0, mine: 0 };
      box.querySelectorAll("[data-rate-sub]").forEach((b) => { const n = Number(b.dataset.rateSub); b.classList.toggle("on", n <= r.mine); });
      box.querySelector("[data-rate-info]").textContent = r.n ? `${String(r.avg).replace(".", ",")} sao · ${r.n} phiếu` : "chưa ai chấm";
    };
    const rateSub = async (stars) => {
      try { rateCache = await Cloud.send("/api/account/subrate", { video: m.cloudId, track: subTrackKey(), stars }); paintSubRate(); flash(`Cảm ơn bạn đã chấm ${stars} sao cho bản dịch`); }
      catch (err) { flash(err.message); }
    };
    const KINDS = [["meaning", "Sai nghĩa"], ["spelling", "Chính tả / ngữ pháp"], ["name", "Tên, xưng hô"], ["timing", "Lệch giờ"], ["missing", "Thiếu câu"], ["other", "Khác"]];
    const reportBox = $p(".vp-report"), reportWrap = $p(".vp-report-wrap");
    function openSubReport() {
      const tr = [...video.textTracks].find((x) => x.mode === "showing");
      const cues = tr?.cues ? [...tr.cues] : [];
      if (!cues.length) { flash("Chưa có phụ đề đang hiện"); return; }
      const wasPlaying = !video.paused;
      video.pause();
      sheet.hidden = true;
      // Câu đang hiện; giữa 2 câu thì lấy câu vừa qua
      let i = cues.findIndex((c) => video.currentTime >= c.startTime && video.currentTime <= c.endTime);
      if (i < 0) i = Math.max(0, cues.reduce((k, c, j) => (c.startTime <= video.currentTime ? j : k), 0));
      const off = subOff();
      const paint = () => {
        const c = cues[i], txt = String(c.text || "").replace(/<[^>]+>/g, "");
        reportBox.innerHTML = `<h3>Báo lỗi bản dịch</h3>
          <div class="rp-cue"><button data-rp-step="-1" ${i ? "" : "disabled"} aria-label="Câu trước">‹</button>
            <div><small>${fmtTime(c.startTime - off)}</small><q>${esc(txt)}</q></div>
            <button data-rp-step="1" ${i < cues.length - 1 ? "" : "disabled"} aria-label="Câu sau">›</button></div>
          <div class="rp-kinds">${KINDS.map(([k, l], j) => `<label><input type="radio" name="rpk" value="${k}" ${j ? "" : "checked"} /><span>${l}</span></label>`).join("")}</div>
          <label class="rp-field"><span>Nên dịch / sửa thành</span><textarea rows="2" data-rp-fix>${esc(txt)}</textarea></label>
          <label class="rp-field"><span>Ghi chú <small>(không bắt buộc)</small></span><input data-rp-note maxlength="300" placeholder="vd: nhân vật đang nói đùa, không phải mắng" /></label>
          <div class="vp-dialog-btns"><button class="vp-cancel" data-rp-cancel>Huỷ</button><button class="vp-ok" data-rp-send>Gửi báo lỗi</button></div>`;
      };
      paint();
      reportWrap.hidden = false;
      reportWrap.onclick = async (e) => {
        e.stopPropagation();
        const step = e.target.closest("[data-rp-step]");
        if (step) { i = Math.min(cues.length - 1, Math.max(0, i + Number(step.dataset.rpStep))); paint(); return; }
        const done = () => { reportWrap.hidden = true; if (wasPlaying) video.play().catch(() => {}); };
        if (e.target === reportWrap || e.target.closest("[data-rp-cancel]")) { done(); return; }
        if (!e.target.closest("[data-rp-send]")) return;
        const c = cues[i], txt = String(c.text || "").replace(/<[^>]+>/g, ""), fix = reportBox.querySelector("[data-rp-fix]").value.trim();
        const kind = reportBox.querySelector('input[name="rpk"]:checked')?.value || "other";
        try {
          await Cloud.send("/api/account/subreport", { video: m.cloudId, track: subTrackKey(), t: Math.max(0, c.startTime - off), e: c.endTime - off, text: txt,
            kind, fix: fix && fix !== txt ? fix : "", note: reportBox.querySelector("[data-rp-note]").value });
          done(); flash("Đã gửi báo lỗi — cảm ơn bạn giúp bản dịch hay hơn!");
        } catch (err) { flash(err.message); }
      };
    }

    // ---------- Thông báo nhỏ giữa màn hình ----------
    const osd = $p(".osd");
    let osdTimer;
    const flash = (text) => {
      osd.textContent = text;
      osd.hidden = false;
      clearTimeout(osdTimer);
      osdTimer = setTimeout(() => { osd.hidden = true; }, 700);
    };
    const seek = (delta) => {
      video.currentTime = Math.max(0, Math.min(video.duration || 0, video.currentTime + delta));
      flash(delta < 0 ? `Lùi ${-delta} giây` : `Tới ${delta} giây`);
    };
    // Đổi biểu tượng ngay khi bấm (không chờ trình duyệt bắt đầu phát) → bấm là thấy phản hồi
    const togglePlay = () => {
      if (video.paused) { $p("[data-toggle]").innerHTML = icon("pause"); video.play().catch(() => { $p("[data-toggle]").innerHTML = icon("play"); }); }
      else video.pause();
    };

    // ---------- Hiện / ẩn thanh điều khiển ----------
    let idleTimer, kickSeek = () => {};
    const showUi = () => {
      page.classList.remove("idle");
      kickSeek();
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => { if (!video.paused && !openPanel()) page.classList.add("idle"); }, 3500);
    };
    const hideUi = () => { clearTimeout(idleTimer); if (!video.paused) page.classList.add("idle"); };
    const openPanel = () => !$p(".vp-menu").hidden || !$p(".vp-sheet").hidden || [...page.querySelectorAll(".vp-dialog-wrap")].some((w) => !w.hidden);
    // Chạm trên điện thoại còn sinh thêm "di chuột" giả: bỏ qua để chạm ẩn / hiện không bị bật hai lần
    let lastTouch = 0;
    page.addEventListener("touchstart", () => { lastTouch = Date.now(); }, { passive: true, capture: true });
    page.addEventListener("mousemove", () => { if (Date.now() - lastTouch > 1000) showUi(); });
    video.addEventListener("pause", showUi);
    video.addEventListener("play", showUi);
    showUi();

    // ---------- Nút phát / tua ----------
    const mainBtn = $p("[data-toggle]");
    const paintPlay = () => { mainBtn.innerHTML = icon(video.paused ? "play" : "pause"); };
    video.addEventListener("play", paintPlay);
    video.addEventListener("pause", paintPlay);
    mainBtn.addEventListener("click", (e) => { e.stopPropagation(); togglePlay(); showUi(); });
    $p("[data-rew]").addEventListener("click", (e) => { e.stopPropagation(); seek(-10); showUi(); });
    $p("[data-fwd]").addEventListener("click", (e) => { e.stopPropagation(); seek(10); showUi(); });
    const spin = $p(".vp-spin");
    // Chỉ hiện vòng chờ khi khựng quá 250 ms (không nháy mỗi lần tải đoạn tiếp)
    let spinT;
    video.addEventListener("waiting", () => { clearTimeout(spinT); spinT = setTimeout(() => { spin.hidden = false; }, 250); });
    for (const ev of ["playing", "canplay", "pause", "seeked"]) video.addEventListener(ev, () => { clearTimeout(spinT); spin.hidden = true; });

    // ---------- Thông báo theo đúng tình huống ----------
    // Đang chờ tải vì: open (mới mở phim) · seek (vừa tua) · quality (vừa đổi chất lượng) · reconnect (đang kết nối lại) · stall (đang xem thì khựng).
    // Đang mở / tải đoạn vừa tua / đổi chất lượng: chữ nhỏ dưới vòng chờ. Mạng chậm / lỗi / mất mạng: thẻ phía trên có nút.
    // Khựng lâu → tự kết nối lại một lần; mất mạng → báo và tự phát tiếp khi có mạng.
    const net = $p(".vp-net"), netTitle = $p("[data-net-title]"), netSub = $p("[data-net-sub]"), netLow = $p("[data-net-low]"), netRetry = $p("[data-net-retry]");
    const load = $p(".vp-load"), loadTitle = $p("[data-load-title]"), loadSub = $p("[data-load-sub]");
    let stallAt = 0, stallTick = null, autoRetried = false, wasPlaying = false, cause = "", firstFrame = false, seekAt = 0, quality = { at: 0, label: "" };
    const netShow = (title, sub, { low = false, kind = "warn", retry = true } = {}) => {
      load.hidden = true;
      netTitle.textContent = title; netSub.textContent = sub || ""; netLow.hidden = !low; netRetry.hidden = !retry;
      net.className = "vp-net " + kind; net.hidden = false;
    };
    const loadShow = (title, sub) => { net.hidden = true; loadTitle.textContent = title; loadSub.textContent = sub || ""; load.hidden = false; };
    const noticeHide = () => { net.hidden = true; load.hidden = true; };
    const netHide = () => { noticeHide(); stallAt = 0; clearInterval(stallTick); stallTick = null; };
    // " · mạng ~1,2 Mbps · đã tải trước 3 giây" (trình duyệt nào báo được thì hiện)
    const netInfo = () => {
      const mbps = navigator.connection?.downlink;
      let ahead = 0;
      for (let i = 0; i < video.buffered.length; i++) if (video.buffered.start(i) <= video.currentTime + 0.5) ahead = Math.max(ahead, video.buffered.end(i) - video.currentTime);
      return (mbps ? ` · mạng ~${String(mbps).replace(".", ",")} Mbps` : "") + (ahead >= 1 ? ` · đã tải trước ${Math.floor(ahead)} giây` : "");
    };
    const reconnect = () => {
      // Tải lại luồng phim tại đúng chỗ đang xem (kết nối cũ có thể đã treo)
      const t = video.currentTime, src = (video.currentSrc || video.src).split("#")[0];
      if (!src) return;
      cause = "reconnect";
      loadShow("Đang kết nối lại…", "Phim sẽ phát tiếp ngay tại chỗ đang xem");
      video.src = `${src}#t=${Math.floor(t)}`;
      video.addEventListener("loadedmetadata", () => { if (Math.abs(video.currentTime - t) > 2) video.currentTime = t; }, { once: true });
      video.play().catch(() => {});
      startWatch(true);
    };
    const tickNotice = () => {
      if (!stallAt) return;
      if (video.paused && firstFrame && cause !== "reconnect") return netHide();
      if (video.paused && video.readyState >= 3) return netHide(); // đã tải xong, chờ người xem bấm phát (trình duyệt chặn tự phát)
      const ms = Date.now() - stallAt, sec = Math.floor(ms / 1000), info = netInfo();
      if (!navigator.onLine) return netShow("Mất kết nối mạng", "Phim sẽ tự phát tiếp khi có mạng lại", { kind: "offline", retry: false });
      // Khựng quá lâu → tự kết nối lại một lần (đang mở phim chờ lâu hơn)
      if (!autoRetried && cause !== "reconnect" && sec >= (cause === "open" ? 25 : 20)) { autoRetried = true; reconnect(); return; }
      const stall = () => {
        if (sec < 4) return noticeHide();
        if (sec < 12) return netShow("Mạng chậm, đang tải tiếp…", `Đã chờ ${sec} giây${info}`, { low: hqOn });
        netShow("Mạng rất yếu — phim đang dừng", `Đã chờ ${sec} giây${info} · thử chuyển Wi-Fi / 4G`, { low: hqOn });
      };
      if (cause === "open") {
        if (ms < 1500) return;
        if (sec < 6) return loadShow("Đang mở phim…", titleText);
        if (sec < 12) return loadShow("Đang tải phần đầu phim…", `Phim sẽ phát ngay khi tải đủ${info}`);
        return netShow("Máy chủ phản hồi chậm", `Vẫn đang tải — đã chờ ${sec} giây${info}`, { low: hqOn });
      }
      if (cause === "seek") {
        if (ms < 1200) return;
        if (sec < 8) return loadShow(`Đang tải đoạn phim tại ${fmtTime(video.currentTime)}…`, "");
        return stall();
      }
      if (cause === "quality") {
        if (ms < 1200) return;
        if (sec < 10) return loadShow(`Đang chuyển sang bản ${quality.label}…`, "Phim tiếp tục đúng chỗ đang xem");
        return netShow(hqOn ? `Bản ${quality.label} cần mạng mạnh` : "Mạng chậm, đang tải bản thường…", `Đã chờ ${sec} giây${info}`, { low: hqOn });
      }
      if (cause === "reconnect") {
        if (sec < 15) return loadShow("Đang kết nối lại…", "Phim sẽ phát tiếp ngay tại chỗ đang xem");
        return netShow("Vẫn chưa kết nối lại được", `Đã chờ ${sec} giây${info} · bấm Thử lại hoặc đổi mạng`, { low: hqOn });
      }
      stall();
    };
    const startWatch = (keepCause) => {
      if (!keepCause) {
        const now = Date.now();
        cause = !firstFrame ? "open" : now - seekAt < 2500 ? "seek" : now - quality.at < 5000 ? "quality" : "stall";
      }
      stallAt = Date.now();
      clearInterval(stallTick);
      stallTick = setInterval(tickNotice, 500);
    };
    video.addEventListener("waiting", () => { if (stallTick || (video.paused && firstFrame)) return; startWatch(false); });
    // Mới mở phim: chưa có hình thì bắt đầu đếm luôn (không chờ sự kiện waiting)
    if (video.readyState < 3) startWatch(false);
    video.addEventListener("seeking", () => { seekAt = Date.now(); });
    for (const ev of ["playing", "seeked", "pause"]) video.addEventListener(ev, () => {
      if (ev === "playing") {
        const shown = !net.hidden || !load.hidden;
        if (stallAt && cause === "quality") toast(hqOn ? `Đã chuyển sang bản ${quality.label}` : "Đã chuyển về bản thường");
        else if (stallAt && cause === "reconnect") toast("Đã kết nối lại — phim phát tiếp");
        else if (shown && !net.hidden && net.classList.contains("offline")) toast("Đã có mạng lại");
        else if (shown && !net.hidden) toast("Phim đã phát tiếp");
        firstFrame = true; autoRetried = false; cause = "";
      }
      if (ev === "seeked" && stallTick) return; // vừa tua xong nhưng còn đang tải → giữ thông báo "đang tải đoạn phim"
      netHide();
    });
    netRetry.addEventListener("click", (e) => { e.stopPropagation(); reconnect(); });
    netLow.addEventListener("click", (e) => { e.stopPropagation(); netHide(); switchQuality(false, "Đã chuyển về bản thường cho mạng yếu"); });
    const onOffline = () => { wasPlaying = !video.paused; netShow("Mất kết nối mạng", "Phim sẽ tự phát tiếp khi có mạng lại", { kind: "offline", retry: false }); };
    const onOnline = () => {
      if (net.hidden) return;
      toast("Đã có mạng lại");
      if (wasPlaying || stallAt) reconnect(); else netHide();
    };
    addEventListener("offline", onOffline);
    addEventListener("online", onOnline);

    // ---------- Thanh tua ----------
    const range = $p(".vp-seek input"), played = $p(".vp-played"), buf = $p(".vp-buf"), knob = $p(".vp-knob"), tip = $p(".vp-tip");
    const cur = $p(".vp-cur"), dur = $p(".vp-dur");
    const clock2 = (t) => { const x = fmtTime(t); return /^\d:\d\d$/.test(x) ? "0" + x : x; }; // 01:45 như mẫu
    let dragging = false, lastSec = -1;
    const paintSeek = (t = video.currentTime) => {
      const d = video.duration || 0;
      const pct = d ? Math.min(100, (t / d) * 100) : 0;
      played.style.transform = `scaleX(${pct / 100})`; // vẽ bằng GPU, không tính lại bố cục
      knob.style.left = pct + "%";
      const sec = Math.floor(t);
      if (sec !== lastSec) { lastSec = sec; cur.textContent = clock2(t); if (d) dur.textContent = clock2(d); }
      if (!dragging) range.value = d ? Math.round((t / d) * 1000) : 0;
    };
    // Thanh tua chạy mượt theo nhịp màn hình khi đang phát và đang hiện nút (thay vì nhảy 4 lần / giây)
    let raf = 0;
    const tick = () => {
      raf = 0;
      if (!dragging) paintSeek();
      if (!video.paused && !page.classList.contains("idle") && !document.hidden) raf = requestAnimationFrame(tick);
    };
    kickSeek = () => { if (!raf) raf = requestAnimationFrame(tick); };
    video.addEventListener("playing", kickSeek);
    const paintBuf = () => {
      const d = video.duration, b = video.buffered;
      if (!d || !b.length) return;
      let end = 0;
      for (let i = 0; i < b.length; i++) if (b.start(i) <= video.currentTime + 1) end = Math.max(end, b.end(i));
      buf.style.width = (end / d) * 100 + "%";
    };
    video.addEventListener("timeupdate", () => paintSeek());
    video.addEventListener("loadedmetadata", () => paintSeek());
    video.addEventListener("progress", paintBuf);
    // Xem trước khung hình khi kéo / rê chuột trên thanh tua: một <video> ẩn cùng link phim, tua tới giờ đó rồi vẽ ra ảnh nhỏ.
    // Chỉ một lượt tua mỗi lúc (kéo nhanh thì lấy giờ mới nhất); tắt khi bật tiết kiệm dữ liệu / mạng 2G hoặc phim phát qua blob
    const tipT = tip.querySelector(".vp-tip-t"), tipImg = tip.querySelector(".vp-tip-img");
    let pv = null, pvBusy = false, pvWant = null;
    const pvOk = () => !navigator.connection?.saveData && !/2g/.test(navigator.connection?.effectiveType || "") && /^https?:/.test(video.currentSrc || "");
    const pvRun = () => {
      if (pvBusy || pvWant == null) return;
      if (!pv) {
        pv = Object.assign(document.createElement("video"), { muted: true, preload: "metadata", playsInline: true, src: video.currentSrc });
        pv.addEventListener("seeked", () => {
          try { tipImg.getContext("2d").drawImage(pv, 0, 0, tipImg.width, tipImg.height); tipImg.hidden = false; } catch {}
          pvBusy = false; pvRun();
        });
        pv.addEventListener("error", () => { pvBusy = false; tipImg.hidden = true; });
      } else if (pv.src !== video.currentSrc) { pv.src = video.currentSrc; } // đổi tập / đổi chất lượng
      pvBusy = true;
      pv.currentTime = pvWant; pvWant = null;
    };
    const showTip = (frac) => {
      const d = video.duration || 0, t = frac * d;
      tipT.textContent = fmtTime(t);
      const w = range.getBoundingClientRect().width || 1, half = (tipImg.hidden ? 30 : 100) / w * 100;
      tip.style.left = Math.min(100 - half, Math.max(half, frac * 100)) + "%";
      tip.hidden = false;
      if (d && pvOk()) { pvWant = t; pvRun(); }
    };
    const hideTip = () => { tip.hidden = true; pvWant = null; };
    range.addEventListener("input", () => {
      dragging = true;
      const t = (range.value / 1000) * (video.duration || 0);
      paintSeek(t);
      showTip(range.value / 1000);
      showUi();
    });
    range.addEventListener("change", () => {
      video.currentTime = (range.value / 1000) * (video.duration || 0);
      dragging = false;
      hideTip();
    });
    // Máy tính: rê chuột trên thanh tua cũng hiện giờ + khung hình
    range.addEventListener("pointermove", (e) => {
      if (dragging || e.pointerType !== "mouse") return;
      const r = range.getBoundingClientRect();
      showTip(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
    });
    range.addEventListener("pointerleave", () => { if (!dragging) hideTip(); });

    // ---------- Âm lượng & tốc độ: nhớ giữa các lần xem ----------
    const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2, ...(Cloud.chillx() ? [2.5, 3] : [])]; // ChillX: tới 3x
    const speedLabel = $p("[data-speed-label]");
    const setSpeed = (r) => {
      video.playbackRate = r;
      speedLabel.textContent = (r === 1 ? "1.0" : String(r)) + "x";
      store.set("fimll:speed", r);
    };
    const savedVol = store.get("fimll:volume", null);
    if (savedVol) { video.volume = savedVol.volume; video.muted = savedVol.muted; }
    const muteBtn = $p("[data-mute]");
    const paintMute = () => { if (muteBtn) muteBtn.querySelector("svg").outerHTML = icon(video.muted || !video.volume ? "volOff" : "volOn"); };
    video.addEventListener("volumechange", () => { store.set("fimll:volume", { volume: video.volume, muted: video.muted }); paintMute(); });
    paintMute();
    muteBtn?.addEventListener("click", () => { video.muted = !video.muted; flash(video.muted ? "Tắt tiếng" : "Bật tiếng"); });
    video.addEventListener("loadedmetadata", () => setSpeed(store.get("fimll:speed", 1)), { once: true });
    const stepSpeed = (dir) => {
      const i = SPEEDS.indexOf(video.playbackRate);
      const next = SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, (i < 0 ? 2 : i) + dir))];
      setSpeed(next);
      return next;
    };

    // ---------- Menu ⋮ và các bảng chọn ----------
    const menu = $p(".vp-menu"), sheet = $p(".vp-sheet"), dlgWrap = $p(".vp-dialog-wrap");
    const closePanels = () => { menu.hidden = true; sheet.hidden = true; page.querySelectorAll(".vp-dialog-wrap").forEach((w) => { w.hidden = true; }); showUi(); };
    const openSheet = (title, items, current, onPick) => {
      menu.hidden = true;
      sheet.innerHTML = `<div class="vp-sheet-title">${title}</div>` + items.map(([v, l]) =>
        `<button data-v="${v}" class="${String(v) === String(current) ? "on" : ""}">${String(v) === String(current) ? icon("check") : "<i></i>"}<span>${l}</span></button>`).join("");
      sheet.hidden = false;
      sheet.onclick = (e) => { const b = e.target.closest("[data-v]"); if (!b) return; onPick(b.dataset.v); closePanels(); };
    };
    $p("[data-vp-menu]").addEventListener("click", (e) => { e.stopPropagation(); const open = menu.hidden; closePanels(); menu.hidden = !open; });
    const speedSheet = () => openSheet("Tốc độ chơi video", SPEEDS.map((s) => [s, s === 1 ? "Bình thường" : s + "x"]), video.playbackRate,
      (v) => { setSpeed(Number(v)); flash(`Tốc độ ${v}x`); });
    page.querySelectorAll("[data-vp-speed]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); speedSheet(); }));

    // Phụ đề: tắt / bản tải lên / phụ đề AI (ChillX)
    const SUB_NAMES = { off: "Tắt", sub: "Tiếng Việt", ai: "Phụ đề AI" };
    const subNow = () => { const t = [...video.textTracks].find((x) => x.mode === "showing"); return !t ? "off" : t.label === "Phụ đề AI" ? "ai" : "sub"; };
    const setSub = (k) => {
      for (const t of video.textTracks) t.mode = (k === "ai" ? t.label === "Phụ đề AI" : k === "sub" && t.label !== "Phụ đề AI") ? "showing" : "disabled";
      store.set("fimll:subPick", k);
      const l = $p("[data-sub-label]"); if (l) l.textContent = ` (${SUB_NAMES[k]})`;
    };
    if ($p("[data-sub-label]")) $p("[data-sub-label]").textContent = ` (${SUB_NAMES[subStart]})`;
    $p("[data-vp-subs]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const items = [["off", "Tắt"]];
      if (m.subtitle) items.push(["sub", "Tiếng Việt"]);
      if (m.aiSub) items.push(["ai", `Phụ đề AI tiếng Việt${m.aiSub.lang && m.aiSub.lang !== "vi" ? " (dịch tự động)" : ""}${aiOk ? "" : " · ChillX"}`]);
      openSheet("Phụ đề", items, subNow(), (v) => {
        if (v === "ai" && !aiOk) { flash("Phụ đề AI tiếng Việt dành cho tài khoản ChillX — nâng cấp trong Tài khoản"); return; }
        setSub(v);
        flash(v === "off" ? "Đã tắt phụ đề" : `Phụ đề: ${SUB_NAMES[v]}`);
      });
      // Cỡ chữ · phông · kiểu ngay trong bảng phụ đề
      const offTxt = () => { const d = subOff(); return d ? `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1).replace(".", ",")}s` : "0s"; };
      sheet.insertAdjacentHTML("beforeend", `<div class="vp-sheet-look">${subLookHtml()}
        <div class="sub-off"><span>Lệch phụ đề <small>(chữ sớm hơn tiếng → +)</small></span>
          ${[-0.5, -0.1].map((d) => `<button data-off="${d}">${d === -0.5 ? "−0,5" : "−0,1"}</button>`).join("")}<b data-off-val>${offTxt()}</b>
          ${[0.1, 0.5].map((d) => `<button data-off="${d}">+${String(d).replace(".", ",")}</button>`).join("")}<button data-off="reset">Về 0</button></div>
        ${subNow() !== "off" && Cloud.authed() && m.cloudId ? `<div class="sub-fb"><button data-sub-report>Báo lỗi câu đang hiện</button>
          <span class="sub-rate"><span>Bản dịch:</span>${[1, 2, 3, 4, 5].map((n) => `<button data-rate-sub="${n}" aria-label="${n} sao">${icon("star")}</button>`).join("")}<small data-rate-info></small></span></div>` : ""}</div>`);
      paintSubRate();
      sheet.querySelector(".vp-sheet-look").addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (ev.target.closest("[data-sub-report]")) { openSubReport(); return; }
        const rs = ev.target.closest("[data-rate-sub]");
        if (rs) { rateSub(Number(rs.dataset.rateSub)); return; }
        const b = ev.target.closest("[data-off]");
        if (!b) return;
        if (b.dataset.off === "reset") setSubOff(-subOff()); else setSubOff(Number(b.dataset.off));
        sheet.querySelector("[data-off-val]").textContent = offTxt();
        video._cueLayer && video.dispatchEvent(new Event("seeked")); // vẽ lại câu đang hiện
      });
    });

    // ---------- Học ngoại ngữ qua phim (ChillX) ----------
    // Phụ đề song ngữ (4 kiểu hiển thị), bảng lời thoại cả phim, nghe lại / chậm / lặp từng câu, từ đã lưu được tô sáng,
    // tra từ điển, AI giải nghĩa — và 2 chế độ luyện: Nói theo (AI chấm phát âm) và Chép chính tả (tự chấm, không tốn AI)
    const learnBox = $p(".vp-learn");
    const LANGS = { en: "Tiếng Anh", ko: "Tiếng Hàn", ja: "Tiếng Nhật", zh: "Tiếng Trung", th: "Tiếng Thái", fr: "Tiếng Pháp", es: "Tiếng Tây Ban Nha", de: "Tiếng Đức", ru: "Tiếng Nga", id: "Tiếng Indonesia", english: "Tiếng Anh", korean: "Tiếng Hàn", japanese: "Tiếng Nhật", chinese: "Tiếng Trung" };
    const learn = {
      on: false, src: [], vi: [], i: -1, saved: new Set(), words: new Set(), dict: null, dictAt: null, subWas: null,
      pauseEach: store.get("fimll:learnPause", false), show: store.get("fimll:lrShow", "both"), reps: store.get("fimll:lrReps", 1), size: store.get("fimll:lrSize", "m"),
      slowEnd: null, endDone: -1, repLeft: 0, pauseOnce: false, quiet: false, reveal: false,
      dictation: false, dStats: { n: 0, ok: 0 }, dAt: -1, best: new Map(), script: false, scrollHold: 0, rec: null,
    };
    const parseVtt = (text) => {
      const sec = (x) => { const p = x.trim().replace(",", ".").split(":").map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
      return String(text || "").replace(/\r/g, "").split(/\n\n+/).map((b) => {
        const lines = b.split("\n"), k = lines.findIndex((l) => l.includes("-->"));
        if (k < 0) return null;
        const [a, z] = lines[k].split("-->");
        const t = lines.slice(k + 1).join(" ").replace(/<[^>]+>/g, "").trim();
        return t ? { s: sec(a), e: sec(z.split(" ").filter(Boolean)[0]), t } : null;
      }).filter(Boolean).sort((x, y) => x.s - y.s);
    };
    // Câu đang nói (hoặc câu vừa nói xong, trong 1,5 giây) ở thời điểm t
    const cueAt = (list, t) => {
      let lo = 0, hi = list.length - 1, best = -1;
      while (lo <= hi) { const mid = (lo + hi) >> 1; if (list[mid].s <= t + 0.05) { best = mid; lo = mid + 1; } else hi = mid - 1; }
      return best >= 0 && t <= list[best].e + 1.5 ? best : -1;
    };
    const viFor = (c) => { // bản dịch trùng giờ nhiều nhất
      let bestT = "", bestO = 0;
      for (const v of learn.vi) { if (v.s > c.e) break; const o = Math.min(v.e, c.e) - Math.max(v.s, c.s); if (o > bestO) { bestO = o; bestT = v.t; } }
      return bestT;
    };
    const lang = () => m.aiSub?.lang || "en";
    const $l = (sel) => learnBox.querySelector(sel);
    // Che chữ cho chế độ chép chính tả: giữ dấu câu, mỗi chữ cái thành "_" (gợi ý: lộ chữ cái đầu)
    const maskLine = (t, hint) => wordTokens(t, lang()).map(([w, isWord]) => (isWord ? `<i class="lr-blank">${esc(hint ? w[0] + "·".repeat(Math.max(0, [...w].length - 1)) : "_".repeat(Math.min(12, [...w].length)))}</i>` : esc(w))).join("");
    const paintLearn = () => {
      if (!learn.on) return;
      const c = learn.src[learn.i];
      learnBox.className = `vp-learn show-${learn.show} size-${learn.size}${learn.dictation ? " dictating" : ""}${learn.reveal ? " reveal" : ""}`;
      const dHidden = learn.dictation && c && learn.dAt !== learn.i;
      $l(".lr-src").innerHTML = !c ? "" : dHidden ? maskLine(c.t, learn.hint === learn.i) : wordsHtml(c.t, lang(), learn.words);
      $l(".lr-vi").textContent = c && !dHidden ? viFor(c) : "";
      $l(".lr-lines").classList.toggle("empty", !c);
      $l("[data-lr-save]").classList.toggle("on", !!c && learn.saved.has(Math.round(c.s * 10)));
      $l("[data-lr-dictation]").classList.toggle("on", learn.dictation);
      $l("[data-lr-script]").classList.toggle("on", learn.script);
      $l(".lr-score").textContent = learn.dictation && learn.dStats.n ? `Chính tả ${Math.round((learn.dStats.ok / learn.dStats.n) * 100)}%` : learn.reps > 1 ? `Lặp ×${learn.reps}` : "";
      if (!learn.keepPanel) $l(".lr-explain").hidden = true;
      learn.keepPanel = false;
      paintScript();
    };
    // ----- Bảng lời thoại cả phim -----
    const scriptBox = () => page.querySelector(".lr-script");
    const buildScript = () => {
      const box = scriptBox();
      box.innerHTML = `<div class="lr-script-head"><b>${icon("list")} Lời thoại</b><input type="search" placeholder="Tìm trong lời thoại…" data-lr-find />
          <button class="dict-x" data-lr-script aria-label="Đóng">${icon("close")}</button></div>
        <div class="lr-script-list">${learn.src.map((c, i) => `<button class="lr-row" data-row="${i}"><small>${fmtTime(c.s)}</small>
          <span><b>${esc(c.t)}</b><i>${esc(viFor(c))}</i></span><em></em></button>`).join("")}</div>`;
    };
    let lastRow = -2;
    const paintScript = () => {
      const box = scriptBox();
      if (!learn.script || !box || box.hidden) return;
      if (lastRow !== learn.i) {
        box.querySelector(".lr-row.on")?.classList.remove("on");
        const row = box.querySelector(`[data-row="${learn.i}"]`);
        row?.classList.add("on");
        if (row && Date.now() > learn.scrollHold) { const list = box.querySelector(".lr-script-list"); list.scrollTop = row.offsetTop - list.clientHeight / 3; }
        lastRow = learn.i;
      }
      for (const [i, sc] of learn.best) { const em = box.querySelector(`[data-row="${i}"] em`); if (em) { em.textContent = sc; em.className = sc >= 85 ? "g" : sc >= 60 ? "y" : "r"; } }
      box.querySelectorAll(".lr-row").forEach((r) => r.classList.toggle("saved", learn.saved.has(Math.round(learn.src[r.dataset.row].s * 10))));
    };
    const seekTo = (t) => { learn.quiet = true; video.currentTime = Math.max(0, t); };
    const playCue = (i, { rate = null, stop = true } = {}) => {
      const c = learn.src[i];
      if (!c) return;
      learn.i = i; learn.endDone = -1; learn.repLeft = stop ? 0 : learn.reps - 1; learn.pauseOnce = stop; learn.reveal = false;
      if (rate) { learn.slowEnd = learn.slowEnd ?? video.playbackRate; video.playbackRate = rate; }
      seekTo(Math.max(learn.src[i - 1]?.e ?? 0, c.s - 0.15));
      video.play().catch(() => {});
      paintLearn();
    };
    let learnTick = 0;
    const learnLoop = () => {
      learnTick = 0;
      if (!learn.on) return;
      const t = video.currentTime, cur = learn.src[learn.i];
      // Hết câu: trả tốc độ (sau khi phát chậm), lặp lại câu, hoặc dừng (nghe lại / dừng mỗi câu / chép chính tả)
      if (cur && t >= cur.e && learn.endDone !== learn.i) {
        learn.endDone = learn.i;
        const wasSlow = learn.slowEnd != null;
        if (wasSlow) { video.playbackRate = learn.slowEnd; learn.slowEnd = null; }
        if (learn.repLeft > 0 && !learn.pauseOnce) {
          learn.repLeft--; learn.endDone = -1;
          seekTo(Math.max(learn.src[learn.i - 1]?.e ?? 0, cur.s - 0.15));
          learnTick = setTimeout(learnLoop, 80);
          return;
        }
        if (wasSlow || learn.pauseOnce || learn.pauseEach || (learn.dictation && learn.dAt !== learn.i)) {
          learn.pauseOnce = false;
          video.pause();
          if (learn.dictation && learn.dAt !== learn.i) openDictation();
          return;
        }
      }
      const i = cueAt(learn.src, t);
      // Chỉ tiến tới câu sau (tua lùi do người xem đã xử lý ở "seeked"; đoạn lùi 0,15 giây trước câu không tính là câu trước)
      if (i !== learn.i && (i > learn.i || (i < 0 && t > (cur?.e ?? 0) + 1.5))) {
        learn.i = i; learn.endDone = -1; learn.repLeft = learn.reps - 1; learn.reveal = false; paintLearn();
      }
      if (!video.paused) learnTick = setTimeout(learnLoop, 80);
    };
    video.addEventListener("play", () => { if (learn.on && !learnTick) learnLoop(); });
    // Người xem tự tua → theo câu ở chỗ mới; tua do chế độ học (nghe lại / lặp) thì bỏ qua
    video.addEventListener("seeked", () => {
      if (!learn.on) return;
      if (learn.quiet) { learn.quiet = false; return; }
      learn.i = cueAt(learn.src, video.currentTime); learn.endDone = -1; learn.repLeft = learn.reps - 1; learn.pauseOnce = false; paintLearn();
    });
    const stopLearn = () => {
      learn.on = false; clearTimeout(learnTick); learnTick = 0;
      if (learn.slowEnd != null) { video.playbackRate = learn.slowEnd; learn.slowEnd = null; }
      stopRec();
      learnBox.hidden = true; page.classList.remove("learning", "lr-script-open");
      scriptBox()?.remove();
      if (learn.subWas) setSub(learn.subWas);
    };
    const startLearn = async () => {
      if (!Cloud.chillx()) { toastVp("Học ngoại ngữ qua phim là tính năng ChillX — nâng cấp trong Tài khoản"); return; }
      if (!m.aiSub?.src) { toastVp("Phim này chưa có lời gốc — quản trị viên bấm “Tạo lại phụ đề AI” để bật chế độ học"); return; }
      toastVp("Đang tải phụ đề song ngữ…");
      try {
        const get = (u) => fetch(u, { credentials: "same-origin" }).then((r) => { if (!r.ok) throw new Error(r.status === 403 ? "Dành cho tài khoản ChillX" : "Không tải được phụ đề"); return r.text(); });
        const [a, b] = await Promise.all([get(m.aiSub.src), get(m.aiSub.url)]);
        learn.src = parseVtt(a); learn.vi = parseVtt(b);
      } catch (err) { toastVp(err.message); return; }
      if (!learn.src.length) { toastVp("Phim này chưa có lời thoại để học"); return; }
      Cloud.call("/api/account/vocab").then((list) => { for (const w of list || []) learn.words.add(w.word.toLowerCase()); paintLearn(); }).catch(() => {});
      Cloud.call("/api/account/phrases").then((list) => { for (const p of list || []) if (p.video === m.cloudId) learn.saved.add(Math.round(p.t * 10)); paintLearn(); }).catch(() => {});
      learn.subWas = subNow();
      for (const t of video.textTracks) t.mode = "disabled"; // phụ đề song ngữ thay cho phụ đề thường
      learn.on = true; learn.i = cueAt(learn.src, video.currentTime); learn.repLeft = learn.reps - 1;
      const lname = LANGS[String(lang()).toLowerCase()] || "Lời gốc";
      const B = (k, ic, label, title) => `<button data-lr-${k} title="${title}">${ic}<span>${label}</span></button>`;
      learnBox.innerHTML = `
        <div class="lr-lines"><p class="lr-src" lang="${esc(lang())}"></p><p class="lr-vi"></p></div>
        <div class="lr-explain" hidden></div>
        <div class="lr-set" hidden></div>
        <div class="lr-bar">
          <span class="lr-tag">${icon("cc")} ${esc(lname)} · Việt <b class="lr-score"></b></span>
          ${B("prev", icon("rew"), "Câu trước", "Câu trước (phím A)")}${B("again", icon("replay"), "Nghe lại", "Nghe lại câu (phím R)")}
          ${B("slow", icon("speed"), "Chậm", "Phát chậm câu này (phím S)")}${B("next", icon("fwd"), "Câu sau", "Câu sau (phím D)")}
          ${B("save", icon("star"), "Lưu", "Lưu câu vào sổ tay")}${B("explain", icon("spark"), "Giải nghĩa", "AI giải nghĩa câu này")}
          ${B("speak", icon("mic"), "Nói theo", "Đọc theo câu này — AI chấm phát âm (phím V)")}${B("dictation", icon("edit"), "Chính tả", "Nghe rồi gõ lại từng câu")}
          ${B("script", icon("list"), "Lời thoại", "Bảng lời thoại cả phim")}${B("set", icon("gear"), "Tuỳ chỉnh", "Kiểu hiển thị, lặp câu, cỡ chữ")}
          <button data-lr-off aria-label="Tắt chế độ học">${icon("close")}</button>
        </div>`;
      const sb = document.createElement("aside");
      sb.className = "lr-script"; sb.hidden = true;
      page.appendChild(sb);
      sb.addEventListener("click", (e) => {
        e.stopPropagation();
        if (e.target.closest("[data-lr-script]")) { lrAct.script(); return; }
        const r = e.target.closest("[data-row]");
        if (r) { learn.scrollHold = Date.now() + 1500; playCue(Number(r.dataset.row), { stop: false }); }
      });
      sb.addEventListener("input", (e) => {
        if (!e.target.matches("[data-lr-find]")) return;
        const q = e.target.value.trim().toLowerCase();
        sb.querySelectorAll(".lr-row").forEach((r) => { r.hidden = !!q && !r.textContent.toLowerCase().includes(q); });
      });
      sb.addEventListener("scroll", () => { learn.scrollHold = Date.now() + 3000; }, { capture: true, passive: true });
      ["touchstart", "pointerdown", "dblclick", "keydown"].forEach((ev) => sb.addEventListener(ev, (e) => e.stopPropagation(), { passive: ev !== "keydown" }));
      learnBox.hidden = false; page.classList.add("learning");
      paintLearn();
      if (!video.paused) learnLoop();
      toastVp("Chế độ học: bấm vào từ bất kỳ để tra từ điển");
    };
    const curIdx = () => {
      if (learn.i >= 0) return learn.i;
      const k = learn.src.findIndex((c) => c.s > video.currentTime);
      return k < 0 ? learn.src.length - 1 : Math.max(0, k - 1);
    };
    const panel = (html) => { const box = $l(".lr-explain"); box.hidden = false; box.innerHTML = html; $l(".lr-set").hidden = true; return box; };
    const setHtml = () => {
      const seg = (k, cur, opts) => `<div class="lr-seg">${opts.map(([v, l]) => `<button data-set="${k}" data-v="${v}" class="${String(cur) === String(v) ? "on" : ""}">${l}</button>`).join("")}</div>`;
      return `<button class="dict-x" data-set-close aria-label="Đóng">${icon("close")}</button>
        <b>Hiển thị phụ đề</b>${seg("show", learn.show, [["both", "Song ngữ"], ["src", "Chỉ lời gốc"], ["vi", "Chỉ tiếng Việt"], ["hide", "Che nghĩa"]])}
        <small class="muted">Che nghĩa: hiện lời gốc, nghĩa tiếng Việt bị làm mờ — bấm vào để xem khi cần.</small>
        <b>Lặp mỗi câu</b>${seg("reps", learn.reps, [[1, "1 lần"], [2, "2 lần"], [3, "3 lần"], [5, "5 lần"]])}
        <b>Cỡ chữ</b>${seg("size", learn.size, [["s", "Nhỏ"], ["m", "Vừa"], ["l", "Lớn"], ["xl", "Rất lớn"]])}
        <label class="lr-switch"><span>Tự dừng sau mỗi câu</span><input type="checkbox" data-set-pause ${learn.pauseEach ? "checked" : ""} /></label>
        <label class="lr-switch"><span>Tự đọc từ khi tra từ điển</span><input type="checkbox" data-set-say ${store.get("fimll:autoSay", true) ? "checked" : ""} /></label>`;
    };
    // ----- Chép chính tả: nghe hết câu → gõ lại → chấm ngay trên máy (không tốn lượt AI) -----
    const openDictation = () => {
      const c = learn.src[learn.i];
      if (!c) return;
      learn.keepPanel = true; paintLearn();
      const box = panel(`<button class="dict-x" data-dict-close aria-label="Đóng">${icon("close")}</button>
        <form class="lr-dform" data-dform><b>Gõ lại câu bạn vừa nghe</b>
          <input name="a" autocomplete="off" autocapitalize="off" spellcheck="false" lang="${esc(lang())}" placeholder="Gõ những gì bạn nghe được…" />
          <div class="lr-dbtns"><button class="vp-ok">Kiểm tra</button><button type="button" class="vp-ghost" data-d-again>${icon("replay")} Nghe lại</button>
            <button type="button" class="vp-ghost" data-d-slow>Chậm</button><button type="button" class="vp-ghost" data-d-hint>Gợi ý</button>
            <button type="button" class="vp-ghost" data-d-skip>Bỏ qua</button></div></form>`);
      setTimeout(() => box.querySelector("input")?.focus(), 50);
    };
    const checkDictation = (answer) => {
      const c = learn.src[learn.i];
      const r = alignWords(c.t, answer, lang());
      learn.dStats.n += r.total; learn.dStats.ok += r.hit; learn.dAt = learn.i;
      learn.best.set(learn.i, r.score);
      learn.keepPanel = true; paintLearn();
      panel(`<button class="dict-x" data-dict-close aria-label="Đóng">${icon("close")}</button>
        <div class="lr-result"><span class="lr-ring ${r.score >= 85 ? "g" : r.score >= 60 ? "y" : "r"}">${r.score}</span>
          <div><b>${r.score === 100 ? "Chính xác tuyệt đối!" : r.score >= 85 ? "Rất tốt!" : r.score >= 60 ? "Khá ổn — xem lại chỗ đỏ" : "Nghe lại thêm nhé"}</b>
            <p class="lr-marked">${r.html}</p>${answer.trim() ? `<small class="muted">Bạn gõ: ${esc(answer)}</small>` : ""}</div></div>
        <div class="lr-dbtns"><button class="vp-ok" data-d-next>Câu tiếp ${icon("fwd")}</button><button class="vp-ghost" data-d-retry>${icon("replay")} Làm lại câu này</button></div>`);
      $l("[data-d-next]")?.focus();
    };
    // ----- Nói theo: ghi âm giọng người xem → Whisper nghe → so với câu gốc, tô từng từ đúng / sai -----
    const stopRec = () => { try { learn.rec?.stop(); } catch {} };
    const speakPanel = (extra = "") => {
      const c = learn.src[curIdx()];
      return panel(`<button class="dict-x" data-dict-close aria-label="Đóng">${icon("close")}</button>
        <div class="lr-speak"><b>Nói theo</b><p class="lr-target" lang="${esc(lang())}">${esc(c?.t || "")}</p><small class="muted">${esc(c ? viFor(c) : "")}</small>
          ${extra}
          <div class="lr-dbtns"><button class="vp-ghost" data-sp-model>${icon("play")} Nghe mẫu</button>
            <button class="vp-ok lr-mic" data-sp-rec>${extra ? "Thử lại" : "Bắt đầu nói"}</button>
            ${learn.lastBlob ? `<button class="vp-ghost" data-sp-mine>Giọng của bạn</button>` : ""}
            ${extra ? `<button class="vp-ghost" data-sp-next>Câu tiếp ${icon("fwd")}</button>` : ""}</div></div>`);
    };
    const record = async () => {
      const c = learn.src[curIdx()];
      if (!c) return;
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toastVp("Trình duyệt này không ghi âm được — thử Chrome / Safari mới"); return; }
      if (learn.rec) { stopRec(); return; }
      video.pause();
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
      catch { toastVp("Chưa cho phép dùng micro — bật quyền micro cho trang này rồi thử lại"); return; }
      const rec = new MediaRecorder(stream), chunks = [];
      learn.rec = rec;
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      const limit = Math.min(30, Math.max(4, (c.e - c.s) * 2.2 + 2));
      const box = panel(`<div class="lr-speak"><b>Đọc to câu này</b><p class="lr-target" lang="${esc(lang())}">${esc(c.t)}</p>
        <button class="lr-recording" data-sp-rec><i></i><span>Đang nghe bạn nói… bấm để dừng</span><em>${Math.round(limit)}s</em></button></div>`);
      const t0 = Date.now(), timer = setInterval(() => { const em = box.querySelector(".lr-recording em"); if (em) em.textContent = Math.max(0, Math.ceil(limit - (Date.now() - t0) / 1000)) + "s"; }, 250);
      const auto = setTimeout(stopRec, limit * 1000);
      rec.onstop = async () => {
        clearInterval(timer); clearTimeout(auto); stream.getTracks().forEach((t) => t.stop()); learn.rec = null;
        if (!learn.on) return;
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        learn.lastBlob = blob;
        panel(`<div class="lr-speak"><div class="vp-recap-load"><i></i><i></i><i></i><span>AI đang nghe bạn đọc…</span></div></div>`);
        try {
          const audio = await blobToWav16(blob);
          if (!audio) throw new Error("Không nghe thấy tiếng — nói to và gần micro hơn nhé");
          const r = await Cloud.send("/api/account/ai/speak", { audio, lang: lang(), video: m.cloudId });
          const a = alignWords(c.t, r.text || "", lang());
          learn.best.set(learn.i >= 0 ? learn.i : curIdx(), a.score); paintScript();
          speakPanel(`<div class="lr-result"><span class="lr-ring ${a.score >= 85 ? "g" : a.score >= 60 ? "y" : "r"}">${a.score}</span>
            <div><b>${a.score >= 90 ? "Xuất sắc! Phát âm rất rõ" : a.score >= 75 ? "Tốt lắm!" : a.score >= 50 ? "Khá — luyện thêm các từ đỏ" : "Thử lại chậm và rõ hơn nhé"}</b>
              <p class="lr-marked">${a.html}</p><small class="muted">AI nghe được: “${esc(r.text || "…")}”</small></div></div>`);
        } catch (err) { speakPanel(`<p class="vp-recap-err">${esc(err.message)}</p>`); }
      };
      rec.start();
    };
    const lrAct = {
      prev: () => playCue(Math.max(0, (learn.i >= 0 && video.currentTime - learn.src[learn.i].s < 1.2 ? learn.i - 1 : curIdx()))),
      again: () => playCue(curIdx()),
      slow: () => { playCue(curIdx(), { rate: 0.6 }); flash("Chậm 0.6x"); },
      next: () => { const i = learn.src.findIndex((c) => c.s > video.currentTime + 0.2); if (i >= 0) playCue(i, { stop: false }); },
      save: async () => {
        const c = learn.src[curIdx()];
        if (!c) return;
        try {
          await Cloud.send("/api/account/phrases", { video: m.cloudId, t: c.s, e: c.e, src: c.t, vi: viFor(c), lang: lang() });
          learn.saved.add(Math.round(c.s * 10)); paintLearn(); toastVp("Đã lưu câu vào sổ tay");
        } catch (err) { toastVp(err.message); }
      },
      explain: async () => {
        const c = learn.src[curIdx()];
        if (!c) return;
        video.pause();
        const box = panel(`<div class="vp-recap-load"><i></i><i></i><i></i><span>AI đang giải nghĩa…</span></div>`);
        learnBox.querySelectorAll(".lr-w.on").forEach((x) => x.classList.remove("on"));
        try {
          const r = await Cloud.send("/api/account/ai/explain", { video: m.cloudId, src: c.t, vi: viFor(c), lang: lang() });
          box.innerHTML = `<button class="dict-x" data-dict-close aria-label="Đóng">${icon("close")}</button>${r.reading ? `<p class="lr-read">${esc(r.reading)}</p>` : ""}${r.meaning ? `<p><b>Nghĩa:</b> ${esc(r.meaning)}</p>` : ""}
            ${r.words?.length ? `<ul>${r.words.map((w) => `<li><b>${esc(w.w)}</b>${w.r ? ` <i>${esc(w.r)}</i>` : ""} — ${esc(w.m)}</li>`).join("")}</ul>` : ""}
            ${r.note ? `<p class="lr-note">${esc(r.note)}</p>` : ""}`;
        } catch (err) { box.innerHTML = `<p class="vp-recap-err">${esc(err.message)}</p>`; }
      },
      speak: () => { video.pause(); learn.lastBlob = null; speakPanel(); },
      dictation: () => {
        learn.dictation = !learn.dictation; learn.dAt = -1; learn.hint = -1;
        toastVp(learn.dictation ? "Chép chính tả: nghe hết câu, phim tự dừng để bạn gõ lại" : "Đã tắt chép chính tả");
        paintLearn();
        if (learn.dictation && video.paused && learn.i >= 0) playCue(learn.i);
      },
      script: () => {
        learn.script = !learn.script;
        const sb = scriptBox();
        if (learn.script && !sb.innerHTML) buildScript();
        sb.hidden = !learn.script; page.classList.toggle("lr-script-open", learn.script);
        lastRow = -2; paintLearn();
      },
      set: () => { const s = $l(".lr-set"); s.hidden = !s.hidden; if (!s.hidden) { s.innerHTML = setHtml(); $l(".lr-explain").hidden = true; } },
      off: () => { stopLearn(); toastVp("Đã tắt chế độ học"); },
    };
    learnBox.addEventListener("click", (e) => {
      e.stopPropagation();
      const t = e.target, b = t.closest("[data-lr-prev],[data-lr-again],[data-lr-slow],[data-lr-next],[data-lr-save],[data-lr-explain],[data-lr-speak],[data-lr-dictation],[data-lr-script],[data-lr-set],[data-lr-off]");
      if (b) { lrAct[Object.keys(b.dataset).find((k) => k.startsWith("lr")).slice(2).toLowerCase()](); showUi(); return; }
      const set = t.closest("[data-set]");
      if (set) {
        const k = set.dataset.set, v = set.dataset.v;
        if (k === "show") { learn.show = v; store.set("fimll:lrShow", v); learn.reveal = false; }
        if (k === "reps") { learn.reps = Number(v); store.set("fimll:lrReps", learn.reps); learn.repLeft = learn.reps - 1; }
        if (k === "size") { learn.size = v; store.set("fimll:lrSize", v); }
        learn.keepPanel = true; paintLearn(); $l(".lr-set").innerHTML = setHtml();
        return;
      }
      if (t.closest("[data-set-close]")) { $l(".lr-set").hidden = true; return; }
      if (t.closest("[data-dict-close]")) { $l(".lr-explain").hidden = true; stopRec(); return; }
      if (t.closest("[data-say]")) { sayWord(learn.dict, t.closest("[data-say]").dataset.say); return; }
      if (t.closest("[data-dict-save]")) { saveWord(); return; }
      if (t.closest("[data-d-again]")) { playCue(learn.i); return; }
      if (t.closest("[data-d-slow]")) { playCue(learn.i, { rate: 0.6 }); return; }
      if (t.closest("[data-d-hint]")) { learn.hint = learn.i; learn.keepPanel = true; paintLearn(); $l(".lr-dform input")?.focus(); return; }
      if (t.closest("[data-d-skip]")) { checkDictation(""); return; }
      if (t.closest("[data-d-retry]")) { learn.dAt = -1; learn.dStats.n = Math.max(0, learn.dStats.n); playCue(learn.i); return; }
      if (t.closest("[data-d-next]")) { $l(".lr-explain").hidden = true; const i = learn.i + 1; if (learn.src[i]) playCue(i, { stop: false }); else video.play().catch(() => {}); return; }
      if (t.closest("[data-sp-rec]")) { record(); return; }
      if (t.closest("[data-sp-model]")) { playCue(curIdx()); return; }
      if (t.closest("[data-sp-mine]")) { if (learn.lastBlob) new Audio(URL.createObjectURL(learn.lastBlob)).play().catch(() => {}); return; }
      if (t.closest("[data-sp-next]")) { const i = curIdx() + 1; if (learn.src[i]) { playCue(i); learn.lastBlob = null; setTimeout(() => { if (learn.on) speakPanel(); }, 50); } return; }
      if (t.closest(".lr-w")) { lookUp(t.closest(".lr-w").dataset.w); return; }
      if (t.closest(".lr-vi") && learn.show === "hide") { learn.reveal = !learn.reveal; learnBox.classList.toggle("reveal", learn.reveal); return; }
      if (t.closest(".lr-explain") && !t.closest(".dict, .lr-dform, .lr-speak, .lr-result, .lr-dbtns")) $l(".lr-explain").hidden = true;
    });
    learnBox.addEventListener("submit", (e) => {
      if (!e.target.matches("[data-dform]")) return;
      e.preventDefault();
      checkDictation(e.target.a.value);
    });
    // Bấm một từ trong lời gốc → tra từ điển (nghĩa trong câu, phiên âm, IELTS…)
    const lookUp = async (w) => {
      const c = learn.src[curIdx()];
      video.pause();
      learnBox.querySelectorAll(".lr-w.on").forEach((x) => x.classList.remove("on"));
      [...learnBox.querySelectorAll(".lr-w")].find((x) => x.dataset.w === w)?.classList.add("on");
      const box = panel(`<div class="vp-recap-load"><i></i><i></i><i></i><span>Đang tra “${esc(w)}”…</span></div>`);
      try {
        const d = await Cloud.send("/api/account/dict", { word: w, lang: lang(), sentence: c?.t || "" });
        learn.dict = d; learn.dictAt = c;
        box.innerHTML = dictCardHtml(d, { saved: learn.words.has(d.word.toLowerCase()) });
        if (store.get("fimll:autoSay", true)) sayWord(d);
      } catch (err) { box.innerHTML = `<p class="vp-recap-err">${esc(err.message)}</p>`; }
    };
    const saveWord = async () => {
      const d = learn.dict, c = learn.dictAt;
      if (!d) return;
      try {
        await Cloud.send("/api/account/vocab", { word: d.word, lang: d.lang, context: d.context, sentence: c?.t, video: m.cloudId, t: c?.s });
        learn.words.add(d.word.toLowerCase());
        const b = $l("[data-dict-save]"); if (b) { b.classList.add("on"); b.innerHTML = `${icon("star")} Đã lưu`; }
        toastVp(`Đã lưu “${d.word}” vào sổ từ vựng`);
      } catch (err) { toastVp(err.message); }
    };
    learnBox.addEventListener("change", (e) => {
      if (e.target.matches("[data-set-pause]")) { learn.pauseEach = e.target.checked; store.set("fimll:learnPause", learn.pauseEach); }
      if (e.target.matches("[data-set-say]")) store.set("fimll:autoSay", e.target.checked);
    });
    ["touchstart", "pointerdown", "dblclick", "keydown"].forEach((ev) => learnBox.addEventListener(ev, (e) => e.stopPropagation(), { passive: ev !== "keydown" }));
    $p("[data-vp-learn]")?.addEventListener("click", (e) => { e.stopPropagation(); closePanels(); if (learn.on) lrAct.off(); else startLearn(); });

    // "Nãy giờ có gì?" (ChillX): AI tóm tắt đoạn vừa xem / tập trước, chỉ dựa trên phần đã xem — không spoil
    const recapWrap = $p(".vp-recap-wrap"), recapBox = $p(".vp-recap");
    const closeRecap = () => { recapWrap.hidden = true; recapBox.innerHTML = ""; };
    recapWrap.addEventListener("click", (e) => { e.stopPropagation(); if (e.target === recapWrap) closeRecap(); });
    const runRecap = async (kind) => {
      const at = Math.floor(video.currentTime);
      const what = { 5: "5 phút vừa qua", 10: "10 phút vừa qua", all: "Từ đầu tới đây", prev: "Tóm tắt tập trước" }[kind];
      const range = kind === "prev" ? (prevEp ? `Tập ${prevEp.episode ?? "?"}` : "")
        : kind === "all" ? `00:00 – ${fmtTime(at)}` : `${fmtTime(Math.max(0, at - Number(kind) * 60))} – ${fmtTime(at)}`;
      video.pause();
      recapWrap.hidden = false;
      recapBox.innerHTML = `<div class="vp-recap-head">${icon("spark")}<div><b>Nãy giờ có gì?</b><small>${what} · ${range}</small></div>
          <button class="vp-ic" data-recap-close aria-label="Đóng">${icon("close")}</button></div>
        <div class="vp-recap-body"><div class="vp-recap-load"><i></i><i></i><i></i><span>AI đang xem lại lời thoại…</span></div></div>`;
      try {
        const r = await Cloud.send("/api/account/ai/recap", { id: m.cloudId, at, kind });
        if (recapWrap.hidden) return;
        const items = r.text.split(/\n+/).map((x) => x.replace(/^\s*[•\-*]\s*/, "").trim()).filter(Boolean);
        recapBox.querySelector(".vp-recap-body").innerHTML = `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
          <p class="vp-recap-note">Tóm tắt bằng AI từ lời thoại — có thể chưa chính xác hoàn toàn.</p>
          <div class="vp-recap-btns"><button class="vp-ok" data-recap-play>${icon("play")} Xem tiếp</button>
            ${kind !== "prev" && kind !== "all" ? `<button class="vp-ghost" data-recap-rewind>${icon("rew")} Tua lại đoạn này</button>` : ""}</div>`;
      } catch (err) {
        if (recapWrap.hidden) return;
        recapBox.querySelector(".vp-recap-body").innerHTML = `<p class="vp-recap-err">${esc(err.message)}</p>
          <div class="vp-recap-btns"><button class="vp-ok" data-recap-play>${icon("play")} Xem tiếp</button></div>`;
      }
      recapBox.onclick = (e) => {
        if (e.target.closest("[data-recap-close]")) closeRecap();
        else if (e.target.closest("[data-recap-play]")) { closeRecap(); video.play().catch(() => {}); }
        else if (e.target.closest("[data-recap-rewind]")) { closeRecap(); video.currentTime = Math.max(0, at - Number(kind) * 60); video.play().catch(() => {}); }
      };
    };
    let partyDetach = partyAttach({ page, video, m, flash, showUi });
    $p("[data-vp-party]")?.addEventListener("click", async (e) => {
      e.stopPropagation(); closePanels();
      if (party.code) { page.querySelector("[data-party-toggle]")?.click(); return; }
      try {
        const r = await Cloud.send("/api/account/party", { video: m.cloudId, pos: video.currentTime, playing: !video.paused, name: partyName() });
        partySet(r.code); party.open = true;
        partyDetach = partyAttach({ page, video, m, flash, showUi });
        flash(`Đã tạo phòng ${r.code} — gửi liên kết cho bạn bè`);
      } catch (er) { flash(er.message); }
    });
    $p("[data-vp-recap]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!Cloud.chillx()) { closePanels(); flash("“Nãy giờ có gì?” dành cho tài khoản ChillX — nâng cấp trong Tài khoản"); return; }
      const items = [["5", "5 phút vừa qua"], ["10", "10 phút vừa qua"], ["all", "Từ đầu tới chỗ đang xem"]];
      if (prevEp) items.push(["prev", `Tóm tắt tập trước (tập ${prevEp.episode ?? "?"})`]);
      openSheet("Nãy giờ có gì? · AI tóm tắt, không spoil", items, "", (v) => runRecap(v));
    });

    // Chia sẻ liên kết mở đúng thời điểm đang xem
    $p("[data-vp-share]").addEventListener("click", async (e) => {
      e.stopPropagation(); closePanels();
      const t = Math.floor(video.currentTime);
      const url = `${location.origin}${location.pathname}#/watch/${encodeURIComponent(m.id)}?t=${t}`;
      const text = `${titleText} — xem từ ${fmtTime(t)}`;
      try {
        if (navigator.share && isTouch) await navigator.share({ title: titleText, text, url });
        else { await navigator.clipboard.writeText(url); toastVp(`Đã sao chép liên kết (mở từ ${fmtTime(t)})`); }
      } catch {}
    });
    // Lưu khoảnh khắc (ChillX): mốc thời gian hiện ở trang phim để xem lại
    $p("[data-vp-moment]").addEventListener("click", (e) => {
      e.stopPropagation(); closePanels();
      if (!Cloud.chillx()) { toastVp("Lưu khoảnh khắc là tính năng ChillX — nâng cấp trong Tài khoản"); return; }
      const t = Math.floor(video.currentTime);
      addMoment(m.id, t);
      toastVp(`Đã lưu khoảnh khắc ${fmtTime(t)} — xem ở trang phim`);
    });

    // Chất lượng: bản thường / bản 4K (chỉ ChillX) — giữ nguyên chỗ đang xem khi chuyển
    const switchQuality = (hq, note) => {
      const t = video.currentTime, wasPaused = video.paused && video.currentTime > 0;
      hqOn = hq;
      quality = { at: Date.now(), label: hq ? qHq : qStd };
      video.src = `${mediaSrc(m, hq ? m.hq.video : m.video)}#t=${Math.floor(t)}`;
      if (!wasPaused) { video.play().catch(() => {}); cause = "quality"; startWatch(true); }
      $p("[data-hq]")?.classList.toggle("on", hq);
      if (note) flash(note);
    };
    $p("[data-hq]")?.classList.toggle("on", hqOn);
    $p("[data-hq]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!m.hq) { openSheet("Chất lượng", [["std", `${qStd === "HD" ? "Tự động" : qStd} · bản duy nhất của phim này`]], "std", () => {}); return; }
      openSheet("Chất lượng", [["std", `${qStd} · Thường`], ["hq", `${qHq} · Chất lượng cao${Cloud.chillx() ? "" : " · ChillX"}`]], hqOn ? "hq" : "std", (v) => {
        if (v === "hq" && !Cloud.chillx()) { flash(`Bản ${qHq} dành cho tài khoản ChillX — nâng cấp trong Tài khoản`); return; }
        if ((v === "hq") === hqOn) return;
        store.set("fimll:hq", v === "hq");
        switchQuality(v === "hq");
      });
    });

    // Hẹn giờ tắt: dừng phim sau N phút hoặc khi hết tập này
    let sleepMode = "0", sleepTimer, sleepTick;
    const sleepLabel = $p("[data-sleep-label]");
    const showSleepNote = () => {
      video.pause();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      const n = $p(".sleep-note");
      n.innerHTML = `${icon("moon")} Đã tạm dừng theo hẹn giờ. Chúc ngủ ngon!`;
      n.hidden = false;
      sleepMode = "0"; sleepLabel.textContent = "";
    };
    // Chế độ đêm: nén âm (tiếng nói nhỏ to lên, tiếng nổ / nhạc lớn nhỏ lại) + bù âm lượng; nhớ trên máy này
    const nightLabel = $p("[data-night-label]");
    let night = null; // { ctx, src, comp, gain, on }
    const setNight = (on) => {
      try {
        if (!night) {
          if (!on) return;
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return toast("Trình duyệt này chưa hỗ trợ chế độ đêm", { error: true });
          const ctx = new AC(), src = ctx.createMediaElementSource(video), comp = ctx.createDynamicsCompressor(), gain = ctx.createGain();
          comp.threshold.value = -38; comp.knee.value = 28; comp.ratio.value = 7; comp.attack.value = 0.004; comp.release.value = 0.22;
          gain.gain.value = 2.1; // bù lại phần bị nén để thoại to rõ
          comp.connect(gain).connect(ctx.destination);
          night = { ctx, src, comp, gain, on: false };
        }
        night.ctx.resume?.();
        night.src.disconnect();
        night.src.connect(on ? night.comp : night.ctx.destination);
        night.on = on;
        nightLabel.textContent = on ? " · bật" : "";
        store.set("fimll:night", on);
      } catch { toast("Không bật được chế độ đêm cho phim này", { error: true }); }
    };
    if (store.get("fimll:night", false)) video.addEventListener("play", () => setNight(true), { once: true });
    $p("[data-vp-night]").addEventListener("click", (e) => {
      e.stopPropagation();
      setNight(!night?.on);
      flash(night?.on ? "Chế độ đêm: bật — lời thoại rõ, tiếng ồn lớn nhỏ lại" : "Chế độ đêm: tắt");
    });
    // Nâng cấp hình ảnh bằng GPU của máy (phóng to bicubic + làm nét thích ứng) — Tắt / Nhẹ / Vừa / Mạnh, nhớ trên máy này
    // strength: độ nét · denoise: khử nhiễu / vỡ khối · deband: hạt chống sọc màu. "auto": chọn theo độ phân giải phim (mặc định)
    const UP_LEVELS = {
      auto: ["Tự động", null, "Theo độ phân giải phim — nên dùng"],
      off: ["Tắt", null, "Hình gốc"],
      low: ["Nhẹ", { strength: 0.3, denoise: 0, deband: 1 }, "Mịn, hợp phim người đóng đẹp sẵn"],
      mid: ["Vừa", { strength: 0.6, denoise: 0.15, deband: 1 }, "Cân bằng"],
      high: ["Mạnh", { strength: 0.9, denoise: 0.2, deband: 1 }, "Rất nét, hợp hoạt hình"],
      old: ["Phim cũ", { strength: 0.8, denoise: 0.85, deband: 2 }, "Khử nhiễu, vỡ hình rồi làm nét — phim 480p, phim trước 2010"],
    };
    // Tự động: phim đã đủ nét so với màn hình → không cần (đỡ tốn pin); càng thấp càng khử nhiễu & làm nét mạnh
    const autoParams = () => {
      const vh = video.videoHeight, need = (video.clientHeight || 360) * Math.min(window.devicePixelRatio || 1, 3);
      if (!vh || vh >= need * 0.95) return null;
      return vh <= 576 ? { strength: 0.75, denoise: 0.55, deband: 1.5 } : vh <= 800 ? { strength: 0.6, denoise: 0.2, deband: 1 } : { strength: 0.45, denoise: 0, deband: 1 };
    };
    const upParams = () => (upMode === "auto" ? autoParams() : UP_LEVELS[upMode]?.[1] || null);
    let upMode = store.get("fimll:upscale", "auto"), upscaler = null;
    if (!UP_LEVELS[upMode]) upMode = "auto";
    const upLabel = $p("[data-up-label]");
    const niceP = (n) => [480, 540, 576, 720, 1080, 1440, 2160].find((x) => Math.abs(x - n) <= 4) || n; // 1079 → 1080
    const paintUp = () => {
      if (!upLabel) return;
      const i = upscaler?.info(), name = UP_LEVELS[upMode][0];
      // Màn hình nhỏ hơn phim (điện thoại dọc…) thì chỉ làm nét, không phóng to
      upLabel.textContent = upMode === "off" ? "" : !upscaler ? (upMode === "auto" && video.videoHeight ? ` · ${name} (phim đã đủ nét)` : ` · ${name}`)
        : ` · ${name}${i?.from ? i.to > i.from ? ` (${niceP(i.from)}p → ${niceP(i.to)}p)` : " (làm nét)" : ""}`;
    };
    const applyUp = async () => {
      const prm = upParams();
      if (!prm) { stopCompare(); upscaler?.destroy(); upscaler = null; paintUp(); return; }
      if (upscaler) upscaler.set(prm);
      else {
        const U = await import(new URL("js/upscale.js", document.baseURI).href);
        if (upscaler || !upParams()) return;
        upscaler = U.attachUpscaler(video, { ...prm, onFail: (msg) => {
          stopCompare(); upscaler = null; upMode = "off"; store.set("fimll:upscale", "off"); paintUp(); toast(msg, { error: true });
        } });
      }
      paintUp();
    };
    const setUp = (mode) => { upMode = UP_LEVELS[mode] ? mode : "auto"; store.set("fimll:upscale", upMode); return applyUp(); };
    // So sánh trước / sau: kéo vạch ngang màn hình — bên trái hình gốc, bên phải hình đã nâng cấp
    let cmp = null;
    const stopCompare = () => { if (!cmp) return; cmp.remove(); cmp = null; page.classList.remove("cmp-on"); video.classList.remove("vp-cmp"); video.style.removeProperty("--split"); };
    const startCompare = () => {
      if (!upscaler) { flash(upMode === "auto" ? "Phim này đã đủ nét so với màn hình — chọn mức Vừa / Mạnh / Phim cũ để so sánh" : "Bật Nâng cấp hình ảnh trước rồi so sánh"); return; }
      stopCompare();
      cmp = document.createElement("div");
      cmp.className = "vp-compare";
      cmp.innerHTML = `<span class="vp-cmp-tag l">Gốc</span><span class="vp-cmp-tag r">Nâng cấp · ${esc(UP_LEVELS[upMode][0])}</span>
        <i class="vp-cmp-bar"><b>${icon("left")}${icon("right")}</b></i><button type="button" class="vp-cmp-done">Xong</button>`;
      page.append(cmp);
      page.classList.add("cmp-on");
      video.classList.add("vp-cmp");
      const setX = (x) => {
        const r = cmp.getBoundingClientRect(), pct = Math.min(95, Math.max(5, ((x - r.left) / r.width) * 100)) + "%";
        cmp.style.setProperty("--split", pct); video.style.setProperty("--split", pct);
      };
      setX(cmp.getBoundingClientRect().left + cmp.getBoundingClientRect().width / 2);
      cmp.addEventListener("pointerdown", (e) => {
        if (e.target.closest(".vp-cmp-done")) return;
        cmp.setPointerCapture?.(e.pointerId); setX(e.clientX);
        const mv = (ev) => setX(ev.clientX);
        cmp.addEventListener("pointermove", mv);
        cmp.addEventListener("pointerup", () => cmp?.removeEventListener("pointermove", mv), { once: true });
      });
      for (const ev of ["pointerdown", "pointerup", "click", "touchstart", "touchmove", "touchend", "dblclick"]) cmp.addEventListener(ev, (e) => e.stopPropagation());
      cmp.querySelector(".vp-cmp-done").addEventListener("click", stopCompare);
    };
    // Tự động cần biết độ phân giải phim → đợi thông tin phim (đổi bản 4K / bản nhẹ cũng tính lại)
    if (upscaleOk()) { if (video.videoHeight) applyUp(); video.addEventListener("loadedmetadata", () => { applyUp(); }); }
    $p("[data-vp-up]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      openSheet("Nâng cấp hình ảnh", Object.entries(UP_LEVELS).map(([k, [l, , help]]) => [k, `${l} — ${help}`]), upMode, (v) => {
        setUp(v).then(() => {
          const i = upscaler?.info();
          flash(v === "off" ? "Đã tắt nâng cấp hình ảnh" : !upscaler ? `${UP_LEVELS[v][0]}: phim đã đủ nét so với màn hình`
            : `Nâng cấp hình ảnh: ${UP_LEVELS[v][0]}${i?.from && i.to > i.from ? ` · ${niceP(i.from)}p → ${niceP(i.to)}p` : ""}`);
        });
      });
      sheet.insertAdjacentHTML("beforeend", `<button class="vp-sheet-extra" data-up-compare>${icon("aspect")}<span>So sánh trước / sau</span></button>`);
      sheet.querySelector("[data-up-compare]").addEventListener("click", (ev) => { ev.stopPropagation(); closePanels(); startCompare(); });
    });
    $p("[data-vp-sleep]").addEventListener("click", (e) => {
      e.stopPropagation();
      openSheet("Hẹn giờ tắt", [["0", "Tắt"], ["15", "Sau 15 phút"], ["30", "Sau 30 phút"], ["60", "Sau 60 phút"], ["end", "Hết tập / phim này"]], sleepMode, (v) => {
        clearTimeout(sleepTimer); clearInterval(sleepTick);
        sleepMode = v;
        if (v === "0") { sleepLabel.textContent = ""; flash("Đã tắt hẹn giờ"); return; }
        if (v === "end") { sleepLabel.textContent = " · hết tập"; flash("Dừng khi hết tập này"); return; }
        const until = Date.now() + Number(v) * 60_000;
        const paintLeft = () => { sleepLabel.textContent = " · còn " + Math.ceil((until - Date.now()) / 60_000) + " phút"; };
        paintLeft();
        sleepTick = setInterval(paintLeft, 15_000);
        sleepTimer = setTimeout(() => { clearInterval(sleepTick); showSleepNote(); }, until - Date.now());
        flash(`Tắt sau ${v} phút`);
      });
    });

    // Tùy chỉnh các cử chỉ (lưu trên máy)
    const gest = { h: true, v: true, hold: true, ...store.get("fimll:gestures", {}) };
    $p("[data-vp-gestures]").addEventListener("click", (e) => {
      e.stopPropagation();
      menu.hidden = true;
      dlgWrap.querySelectorAll("[data-gesture]").forEach((c) => { c.checked = !!gest[c.dataset.gesture]; });
      dlgWrap.hidden = false;
    });
    dlgWrap.addEventListener("change", (e) => {
      const c = e.target.closest("[data-gesture]");
      if (c) { gest[c.dataset.gesture] = c.checked; store.set("fimll:gestures", gest); }
    });
    $p("[data-gestures-ok]").addEventListener("click", closePanels);
    dlgWrap.addEventListener("click", (e) => { if (e.target === dlgWrap) closePanels(); });

    // Mốc mở đầu (quản trị)
    $p("[data-mark-intro]")?.addEventListener("click", async () => {
      closePanels();
      const t = Math.round(video.currentTime);
      const label = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
      if (!confirm(`Đặt mốc: phần mở đầu của “${show.title}” kết thúc lúc ${label}?\nMọi tập sẽ có nút “Bỏ qua phần mở đầu”.`)) return;
      try { await Cloud.setIntro(show.title, t); } catch (err) { toast(err.message, { error: true }); }
    });

    // Nhãn nhỏ phía trên (Tỷ lệ: …)
    const vpToast = $p(".vp-toast");
    let vpToastT;
    const toastVp = (text) => {
      vpToast.textContent = text; vpToast.hidden = false;
      clearTimeout(vpToastT); vpToastT = setTimeout(() => { vpToast.hidden = true; }, 1800);
    };
    // Đang phát bản nhẹ để tiết kiệm dữ liệu 4G → báo một lần
    if (m.lite && !hqOn && dataSaver()) video.addEventListener("playing", () => toastVp(`Tiết kiệm dữ liệu · bản ${m.lite.res}p (~${Math.round((m.lite.size || 0) / 1e6)} MB)`), { once: true });

    // ---------- Thanh dưới: Khoá, Xoay, Tỷ lệ, Tập, Toàn màn hình ----------
    let fit = store.get("fimll:fit", store.get("fimll:fill", false) ? "cover" : "contain");
    const applyFit = () => { video.style.objectFit = fit; video._cueFit?.(); upscaler?.refit(); }; // phụ đề / hình nâng cấp tính lại theo phần hình mới
    applyFit();
    $p("[data-fit]").addEventListener("click", () => {
      const i = FITS.findIndex(([k]) => k === fit);
      fit = FITS[(i + 1) % FITS.length][0];
      store.set("fimll:fit", fit);
      applyFit();
      toastVp("Tỷ lệ: " + FITS.find(([k]) => k === fit)[1]);
    });
    $p("[data-rotate]")?.addEventListener("click", async () => {
      const land = (screen.orientation.type || "").startsWith("landscape");
      try {
        if (!document.fullscreenElement && canFs) await enterFs();
        await screen.orientation.lock(land ? "portrait" : "landscape");
      } catch { toast("Máy này không cho xoay từ trang web", { error: true }); }
    });
    const toggleFs = () => (document.fullscreenElement ? document.exitFullscreen() : canFs ? enterFs() : null)?.catch?.(() => {});
    $p("[data-fs]")?.addEventListener("click", toggleFs);
    // Khoá tương tác: ẩn mọi nút, chỉ còn nút khoá tròn (chạm màn hình để hiện lại nút)
    const lockBox = $p(".touch-lock");
    let lockT;
    const showLockHint = (msg) => {
      lockBox.classList.add("show"); lockBox.classList.toggle("msg", !!msg);
      clearTimeout(lockT); lockT = setTimeout(() => lockBox.classList.remove("show", "msg"), 3000);
    };
    $p("[data-lock]")?.addEventListener("click", () => {
      lockBox.hidden = false; page.classList.add("locked"); closePanels(); page.classList.add("idle");
      showLockHint(true);
    });
    lockBox.addEventListener("click", (e) => {
      if (e.target.closest("[data-unlock]") && lockBox.classList.contains("show")) {
        lockBox.hidden = true; page.classList.remove("locked"); clearTimeout(lockT); showUi(); return;
      }
      showLockHint(false);
    });
    const drawer = $p(".ep-drawer");
    const toggleDrawer = () => {
      if (!drawer) return;
      drawer.hidden = !drawer.hidden;
      if (!drawer.hidden) drawer.querySelector(".current")?.scrollIntoView({ block: "center" });
    };
    page.querySelectorAll("[data-ep-drawer]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); toggleDrawer(); }));
    const togglePip = async () => {
      closePanels();
      try {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else await video.requestPictureInPicture();
      } catch { toast("Không mở được hình trong hình", { error: true }); }
    };
    $p("[data-pip]")?.addEventListener("click", togglePip);

    // ---------- Bỏ qua phần mở đầu ----------
    const skipBtn = $p("[data-skip-intro]");
    if (skipBtn) {
      video.addEventListener("timeupdate", () => {
        skipBtn.hidden = !(video.currentTime >= Math.max(1, introRange[0]) && video.currentTime < introRange[1] - 1);
      });
      skipBtn.addEventListener("click", () => { video.currentTime = introRange[1]; skipBtn.hidden = true; flash("Đã bỏ qua phần mở đầu"); });
    }
    if (introRange && prefs.autoSkipIntro) {
      let skipped = false;
      video.addEventListener("timeupdate", () => {
        if (skipped || !(video.currentTime >= Math.max(1, introRange[0]) && video.currentTime < introRange[1] - 1)) return;
        skipped = true;
        video.currentTime = introRange[1];
        flash("Đã tự bỏ qua phần mở đầu");
      });
    }

    // ---------- Đoạn quảng cáo được đánh dấu (không cắt khỏi file): tự nhảy qua, vạch vàng trên thanh tua ----------
    const adSkip = (Array.isArray(m.adSkip) ? m.adSkip : []).filter((r) => r?.length === 2 && r[1] > r[0]);
    if (adSkip.length) {
      const track = $p(".vp-track");
      const paintSkip = () => {
        const d = video.duration;
        if (!d || !track || track.querySelector(".vp-adskip")) return;
        track.insertAdjacentHTML("beforeend", adSkip.map(([a, b]) => `<i class="vp-adskip" style="left:${(a / d) * 100}%;width:${(Math.min(b, d) - a) / d * 100}%"></i>`).join(""));
      };
      video.addEventListener("loadedmetadata", paintSkip); paintSkip();
      video.addEventListener("timeupdate", () => {
        const t = video.currentTime, r = adSkip.find(([a, b]) => t >= a && t < b - 0.5);
        if (!r || video.seeking) return;
        video.currentTime = r[1];
        toastVp(`Đã bỏ qua quảng cáo · ${Math.round(r[1] - r[0])} giây`);
      });
    }

    // ---------- Tự động phát ----------
    const saved = startAt ? null : getProgress()[m.id]; // mở đúng giây (?t=) thì không "xem tiếp"
    const unmuteBtn = $p("[data-unmute]");
    const userMuted = video.muted; // người xem tự tắt tiếng từ lần trước → không hiện nút bật tiếng
    let started = false;
    const autoplay = async () => {
      if (started) return;
      started = true;
      try { await video.play(); return; } catch (e) { if (e.name !== "NotAllowedError") { started = false; return; } } // lỗi tạm: thử lại khi canplay
      video.muted = true;
      try {
        await video.play();
        if (!userMuted) unmuteBtn.hidden = false;
      } catch { paintPlay(); showUi(); }
    };
    unmuteBtn.addEventListener("click", () => { video.muted = false; unmuteBtn.hidden = true; });
    video.addEventListener("volumechange", () => { if (!video.muted) unmuteBtn.hidden = true; });

    // Điện thoại: tự vào toàn màn hình và xoay ngang (khi được trình duyệt cho phép)
    const goFullscreen = () => {
      if (!(isTouch && prefs.mobileFullscreen) || document.fullscreenElement) return;
      if (installed) { screen.orientation?.lock?.("landscape").catch(() => {}); return; } // app đã cài: chỉ xoay ngang
      if (!canFs) return;
      enterFs().then(() => screen.orientation?.lock?.("landscape").catch(() => {})).catch(() => {});
    };
    goFullscreen();
    video.addEventListener("play", goFullscreen, { once: true });
    // Đang xem trong tab trình duyệt trên điện thoại: mời cài ứng dụng một lần (xem toàn màn hình, không còn dòng nhắc)
    if (isTouch && !installed && !store.get("fimll:installTip", false)) {
      store.set("fimll:installTip", true);
      setTimeout(() => { if (!document.hidden) installTip(); }, 5000);
    }

    video.addEventListener("loadedmetadata", () => {
      if (saved && saved.time > 5 && saved.time < video.duration - 5) {
        if (Math.abs(video.currentTime - saved.time) > 3) video.currentTime = saved.time;
        const note = $p(".resume-note");
        note.innerHTML = `Đang xem tiếp từ <b>${fmtTime(saved.time)}</b> <button class="btn btn-gray btn-sm" data-restart>Xem từ đầu</button>`;
        note.hidden = false;
        note.querySelector("[data-restart]").onclick = () => { video.currentTime = 0; note.hidden = true; video.play().catch(() => {}); };
        setTimeout(() => { note.hidden = true; }, 7000);
      }
      autoplay();
    }, { once: true });
    video.addEventListener("canplay", autoplay, { once: true });
    // Phát ngay khi vào trang (vẫn trong lượt bấm của người xem nên được phát có tiếng), không chờ tải xong thông tin phim
    autoplay();
    let last = 0, warmedNext = false;
    video.addEventListener("timeupdate", () => {
      const now = Date.now();
      // Xem được 3/4: chuẩn bị sẵn tập / phim tiếp theo để bấm sang là phát ngay
      if (!warmedNext && video.duration && video.currentTime / video.duration > 0.75) { warmedNext = true; warm(nextEp); }
      if (now - last < 3000) return;
      if (last && !video.paused) logWatch(Math.min(6, (now - last) / 1000));
      last = now;
      saveProgress(m.id, video.currentTime, video.duration);
    });
    video.addEventListener("pause", () => saveProgress(m.id, video.currentTime, video.duration));
    // Tiết kiệm dữ liệu: báo service worker chỗ đang xem → nó chỉ cho tải trước ~90 giây phim
    let posAt = 0;
    const postPos = (force) => {
      const now = Date.now();
      if (!force && now - posAt < 2000) return;
      posAt = now;
      const id = /\/media\/([a-z0-9]{12})\//.exec(video.currentSrc || video.src)?.[1];
      if (id) navigator.serviceWorker?.controller?.postMessage({ type: "pos", id, t: video.currentTime, d: video.duration || 0, saver: dataSaver() });
    };
    video.addEventListener("timeupdate", () => postPos(false));
    video.addEventListener("seeking", () => postPos(true));
    video.addEventListener("playing", () => postPos(true));
    let encFallback = false;
    video.addEventListener("error", () => {
      // Phát qua mã hoá không được (máy không cho service worker xử lý video…) → phát cách thường, lần sau máy này không thử nữa nếu lặp lại
      if (encOn() && !encFallback) {
        encFallback = true;
        setEncCookie(false); sessionStorage.setItem("fimll:encOff", "1");
        const t = video.currentTime;
        video.src = `${plainSrc(video.currentSrc || video.src).split("#")[0]}#t=${Math.floor(t)}`;
        video.play().catch(() => {});
        video.addEventListener("playing", () => { const n = Number(ls.get("fimll:encFails") || 0) + 1; ls.set("fimll:encFails", n); if (n >= 2) ls.set("fimll:encFail", "1"); }, { once: true });
        return;
      }
      // Bản 4K không phát được (hết hạn ChillX, trình duyệt không hỗ trợ định dạng…) → tự quay về bản thường
      if (hqOn) { switchQuality(false, `Không phát được bản ${qHq} — đã chuyển về bản thường`); return; }
      spin.hidden = true;
      clearInterval(stallTick); stallTick = null; load.hidden = true;
      // Nói rõ lý do theo loại lỗi: mạng → thẻ có nút Thử lại; định dạng / file lỗi → báo giữa màn hình
      const code = video.error?.code;
      if (!navigator.onLine) { netShow("Mất kết nối mạng", "Phim sẽ tự phát tiếp khi có mạng lại", { kind: "offline", retry: false }); return; }
      if (code === 2) { netShow("Kết nối tới máy chủ phim bị gián đoạn", "Bấm Thử lại — phim tiếp tục đúng chỗ đang xem", { kind: "error" }); return; }
      const msg = $p(".player-msg");
      msg.hidden = false;
      msg.innerHTML = code === 3
        ? `<h2>Trình duyệt chưa phát được phim này</h2><p class="muted">Dữ liệu hình / tiếng không giải mã được — thử trình duyệt khác (Chrome, Edge) hoặc ứng dụng Net &amp; Chill.</p>`
        : `<h2>Không mở được file phim</h2><p class="muted">${m.mine
          ? "Có thể trình duyệt không hỗ trợ định dạng của file (nên dùng MP4 H.264), hoặc nguồn lưu đang lỗi."
          : "Phim có thể đang được cập nhật hoặc máy chủ chứa phim đang bận. Hãy thử lại sau ít phút."}</p>
          <button class="btn btn-white btn-sm" data-msg-retry>Thử lại</button>`;
      msg.querySelector("[data-msg-retry]")?.addEventListener("click", () => { msg.hidden = true; reconnect(); });
    });

    // ---------- Hết phim → gợi ý phim tiếp theo ----------
    let countdown, creditsShown = false;
    // atCredits: vào đoạn kết (đã tự nhận ra) → mời xem tập tiếp theo ngay, không chờ hết phim
    const showUpNext = (atCredits = false) => {
      saveProgress(m.id, atCredits ? video.currentTime : video.duration, video.duration);
      markWatched(m.id);
      const next = show ? nextEp : catalog().find((x) => x.id !== m.id && !x.show && !getProgress()[x.id] &&
        x.genres.some((g) => m.genres.includes(g))) || catalog().find((x) => x.id !== m.id && !x.show);
      if (sleepMode === "end") { showSleepNote(); return; }
      if (!next) return;
      const box = $p(".up-next");
      let left = show ? 5 : 10;
      const paint = () => {
        box.innerHTML = `
          <div ${bgAttr(next)}></div>
          <div class="up-next-body">
            <div class="muted">${show ? "Tập tiếp theo" : "Phim tiếp theo"}${prefs.autoNext ? ` sau ${left} giây` : ""}</div>
            <b>${esc(next.label || next.title)}</b>
            <div class="btns">
              <a class="btn btn-white btn-sm" href="#/watch/${next.id}">${icon("play")} Phát ngay</a>
              <button class="btn btn-gray btn-sm" data-cancel-next>${atCredits ? "Xem đoạn kết" : "Huỷ"}</button>
            </div>
          </div>`;
      };
      paint();
      box.hidden = false;
      box.onclick = (e) => {
        if (e.target.closest("[data-cancel-next]")) { clearInterval(countdown); box.hidden = true; }
      };
      // Xem lại / tua lùi sau khi hết phim: huỷ đếm ngược chuyển tập
      if (!atCredits) video.addEventListener("play", () => { clearInterval(countdown); box.hidden = true; }, { once: true });
      if (!prefs.autoNext) return;
      clearInterval(countdown);
      countdown = setInterval(() => {
        left--;
        if (left <= 0) { clearInterval(countdown); location.hash = "#/watch/" + next.id; } else paint();
      }, 1000);
    };
    video.addEventListener("ended", () => { clearInterval(countdown); showUpNext(); });
    if (m.credits && show && nextEp) video.addEventListener("timeupdate", () => {
      if (creditsShown || video.currentTime < m.credits || video.currentTime > m.credits + 30 || video.paused) return;
      creditsShown = true;
      showUpNext(true);
    });

    // ---------- Chạm / chuột trên vùng phim ----------
    // Máy tính: bấm = phát / dừng, bấm đúp = toàn màn hình.
    // Điện thoại: chạm = hiện / ẩn điều khiển, chạm 2 lần nửa trái / phải = lùi / tới 10 giây,
    // giữ = phát nhanh 2x, vuốt ngang = tua, vuốt dọc phải / trái = âm lượng / độ sáng (bật tắt trong Tùy chỉnh các cử chỉ).
    const surface = $p(".vp-ui");
    const onControl = (t) => t.closest("button, a, input, .vp-bottom, .vp-top");
    if (!isTouch) {
      let clickTimer;
      surface.addEventListener("click", (e) => {
        if (onControl(e.target)) return;
        if (openPanel()) { closePanels(); return; }
        clearTimeout(clickTimer);
        clickTimer = setTimeout(() => { togglePlay(); flash(video.paused ? "Tạm dừng" : "Phát"); }, 200);
      });
      surface.addEventListener("dblclick", (e) => { if (onControl(e.target)) return; clearTimeout(clickTimer); toggleFs(); });
    }
    const gOsd = $p(".gesture-osd");
    // side: "r" (âm lượng, mép phải) / "l" (độ sáng, mép trái) → thanh dọc mảnh có % như mẫu; không có → hộp chữ giữa màn hình
    const showGesture = (iconTxt, v, side) => {
      const ic = gOsd.querySelector(".g-icon");
      if (side) ic.innerHTML = iconTxt; else ic.textContent = iconTxt;
      const bar = gOsd.querySelector(".g-bar");
      bar.hidden = v == null;
      gOsd.querySelector(".g-pct").textContent = v == null ? "" : Math.round(v * 100) + "%";
      if (v != null) bar.firstElementChild.style.height = Math.round(v * 100) + "%";
      gOsd.className = "gesture-osd" + (side ? " side " + side : "");
      gOsd.hidden = false;
    };
    // Chạm đúp nửa trái / phải: tua 10 giây, hiện vệt gợn sóng + "+10" (chạm tiếp khi còn hiện → cộng dồn)
    const dblBox = $p(".dbl-tap");
    let dbl = null;
    const dblSeek = (dir) => {
      if (!dbl || dbl.dir !== dir) dbl = { dir, n: 0 };
      dbl.n += 10;
      video.currentTime = Math.max(0, Math.min(video.duration || 0, video.currentTime + dir * 10));
      dblBox.className = "dbl-tap " + (dir > 0 ? "r" : "l");
      dblBox.firstElementChild.innerHTML = dir > 0 ? `${icon("fwd")} +${dbl.n}` : `${icon("rew")} −${dbl.n}`;
      dblBox.hidden = false;
      dblBox.style.animation = "none"; void dblBox.offsetWidth; dblBox.style.animation = "";
      clearTimeout(dbl.t);
      dbl.t = setTimeout(() => { dblBox.hidden = true; dbl = null; }, 750);
    };
    let bright = store.get("fimll:bright", 1);
    const applyBright = () => { video.style.filter = bright === 1 ? "" : `brightness(${bright})`; };
    applyBright();
    let g = null, holdTimer = null, holding = false, holdRate = 1, lastTap = 0, tapTimer;
    surface.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1 || onControl(e.target)) { g = null; return; }
      const t = e.touches[0], r = page.getBoundingClientRect();
      g = { x: t.clientX, y: t.clientY, w: r.width, h: r.height, right: t.clientX > r.left + r.width / 2,
        mode: null, vol: video.volume, br: bright, t0: video.currentTime, moved: false };
      clearTimeout(holdTimer);
      if (gest.hold) holdTimer = setTimeout(() => {
        if (!g || g.mode || video.paused) return;
        holding = true; holdRate = video.playbackRate;
        video.playbackRate = 2;
        showGesture("Tốc độ 2x");
      }, 550);
    }, { passive: true });
    surface.addEventListener("touchmove", (e) => {
      if (!g) return;
      const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
      if (!g.mode) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
        clearTimeout(holdTimer);
        if (holding) return;
        if (Math.abs(dx) > Math.abs(dy)) { if (!gest.h || !video.duration) return; g.mode = "seek"; }
        else { if (!gest.v) return; g.mode = g.right ? "vol" : "br"; }
      }
      e.preventDefault();
      g.moved = true;
      if (g.mode === "seek") {
        const delta = (dx / g.w) * 120; // vuốt hết chiều ngang = 2 phút
        g.target = Math.max(0, Math.min(video.duration, g.t0 + delta));
        showGesture(`${delta < 0 ? "Lùi " : "Tới "}${fmtTime(Math.abs(g.target - g.t0))}  (${fmtTime(g.target)})`);
        paintSeek(g.target);
        return;
      }
      const delta = -dy / (g.h * 0.6);
      if (g.mode === "vol") {
        video.volume = Math.max(0, Math.min(1, g.vol + delta));
        video.muted = video.volume === 0;
        showGesture(icon(video.volume === 0 ? "volOff" : "volOn"), video.volume, "r");
      } else {
        bright = Math.max(0.3, Math.min(1.5, g.br + delta));
        applyBright();
        showGesture(icon("sun"), (bright - 0.3) / 1.2, "l");
      }
    }, { passive: false });
    const endGesture = (e) => {
      clearTimeout(holdTimer);
      const wasHold = holding;
      if (holding) { holding = false; video.playbackRate = holdRate; }
      if (g?.mode === "seek" && g.target != null) video.currentTime = g.target;
      if (g?.mode === "br") store.set("fimll:bright", bright);
      const tap = g && !g.moved && !g.mode && !wasHold && e.type === "touchend";
      const x = g ? g.x / g.w : 0.5;
      g = null;
      setTimeout(() => { gOsd.hidden = true; }, 400);
      if (!tap) return;
      // Chạm 1 lần: hiện / ẩn điều khiển; chạm 2 lần nửa trái / phải: tua 10 giây
      const now = Date.now();
      if (dbl && (x < 0.4 || x > 0.6) && (x > 0.6 ? 1 : -1) === dbl.dir) { clearTimeout(tapTimer); dblSeek(dbl.dir); lastTap = 0; return; }
      if (now - lastTap < 300 && (x < 0.4 || x > 0.6)) {
        clearTimeout(tapTimer);
        dblSeek(x < 0.4 ? -1 : 1);
        lastTap = 0;
        return;
      }
      lastTap = now;
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => {
        if (openPanel()) { closePanels(); return; }
        page.classList.contains("idle") ? showUi() : hideUi();
      }, 260);
    };
    surface.addEventListener("touchend", endGesture);
    surface.addEventListener("touchcancel", endGesture);
    page.addEventListener("contextmenu", (e) => { if (isTouch) e.preventDefault(); });
    // Bấm ra ngoài menu thì đóng menu
    page.addEventListener("click", (e) => { if (!e.target.closest(".vp-menu, .vp-sheet, .vp-dialog, [data-vp-menu]") && openPanel()) closePanels(); });

    // ---------- Điều khiển ở màn hình khoá / thông báo / tai nghe (Media Session) ----------
    const ms = navigator.mediaSession;
    if (ms && window.MediaMetadata) {
      const abs = (u) => (u ? new URL(u, location.href).href : null);
      const art = abs(m.poster || show?.vposter || show?.poster);
      // Phim 18+: màn hình khoá / thông báo chỉ hiện "Net & Chill", không lộ tên / ảnh phim
      ms.metadata = new MediaMetadata(m.adult ? { title: "Net & Chill", artist: "", album: "", artwork: [] } : {
        title: show ? `Tập ${m.episode ?? "?"} — ${m.title}` : m.title,
        artist: show ? show.title : "Net & Chill", album: "Net & Chill",
        artwork: art ? [{ src: art, sizes: "512x512" }] : [],
      });
      const handlers = {
        play: () => video.play(), pause: () => video.pause(),
        seekbackward: () => seek(-10), seekforward: () => seek(10),
        seekto: (d) => { video.currentTime = d.seekTime; },
        previoustrack: prevEp ? () => { location.hash = "#/watch/" + prevEp.id; } : null,
        nexttrack: nextEp ? () => { location.hash = "#/watch/" + nextEp.id; } : null,
      };
      for (const [k, f] of Object.entries(handlers)) { try { ms.setActionHandler(k, f); } catch {} }
      let posT = 0;
      video.addEventListener("timeupdate", () => {
        if (Date.now() - posT < 5000 || !video.duration) return;
        posT = Date.now();
        try { ms.setPositionState({ duration: video.duration, playbackRate: video.playbackRate, position: Math.min(video.currentTime, video.duration) }); } catch {}
      });
    }

    // ---------- Phím tắt ----------
    // Space/K phát-dừng, ←/J lùi 10s, →/L tới 10s, ↑↓ âm lượng, F toàn màn hình, M tắt tiếng, N tập tiếp, B tập trước,
    // E danh sách tập, P hình trong hình, Z tỷ lệ khung hình, < > tốc độ
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
      const k = e.key.toLowerCase();
      const handled = {
        " ": () => { togglePlay(); flash(video.paused ? "Tạm dừng" : "Phát"); },
        k: () => { togglePlay(); flash(video.paused ? "Tạm dừng" : "Phát"); },
        arrowleft: () => seek(-10), j: () => seek(-10),
        arrowright: () => seek(10), l: () => seek(10),
        arrowup: () => { video.volume = Math.min(1, video.volume + 0.1); video.muted = false; flash(`Âm lượng ${Math.round(video.volume * 100)}%`); },
        arrowdown: () => { video.volume = Math.max(0, video.volume - 0.1); flash(`Âm lượng ${Math.round(video.volume * 100)}%`); },
        m: () => { video.muted = !video.muted; flash(video.muted ? "Tắt tiếng" : "Bật tiếng"); },
        f: toggleFs,
        n: () => { if (nextEp) location.hash = "#/watch/" + nextEp.id; },
        b: () => { if (prevEp) location.hash = "#/watch/" + prevEp.id; },
        e: toggleDrawer,
        p: () => { if (pip) togglePip(); },
        z: () => $p("[data-fit]").click(),
        r: () => (learn.on ? lrAct.again() : false), s: () => (learn.on ? lrAct.slow() : false),
        a: () => (learn.on ? lrAct.prev() : false), d: () => (learn.on ? lrAct.next() : false), v: () => (learn.on ? lrAct.speak() : false),
        escape: () => { if (openPanel()) closePanels(); else return false; },
        ">": () => flash(`Tốc độ ${stepSpeed(1)}x`), ".": () => flash(`Tốc độ ${stepSpeed(1)}x`),
        "<": () => flash(`Tốc độ ${stepSpeed(-1)}x`), ",": () => flash(`Tốc độ ${stepSpeed(-1)}x`),
      }[k];
      if (!handled) return;
      if (handled() === false) return;
      e.preventDefault();
      e.stopPropagation();
      showUi();
    };
    window.addEventListener("keydown", onKey, true);

    // stay = sang tập / phim khác ngay trong trình phát: giữ toàn màn hình và hướng xoay
    leaveWatch = (stay = false) => {
      cancelAnimationFrame(raf); clearTimeout(spinT); clearTimeout(learnTick); if (learn.on) stopLearn();
      clearInterval(stallTick); removeEventListener("offline", onOffline); removeEventListener("online", onOnline);
      night?.ctx.close?.().catch?.(() => {});
      stopCompare(); upscaler?.destroy();
      if (pv) { pv.removeAttribute("src"); pv.load(); pv = null; } // video xem trước khung hình: dừng tải
      if (ms) {
        ms.metadata = null;
        for (const k of ["play", "pause", "seekbackward", "seekforward", "seekto", "previoustrack", "nexttrack"]) { try { ms.setActionHandler(k, null); } catch {} }
      }
      if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
      clearTimeout(sleepTimer); clearInterval(sleepTick);
      if (!stay) {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        try { screen.orientation?.unlock?.(); } catch {}
      }
      window.removeEventListener("keydown", onKey, true);
      partyDetach?.();
      clearTimeout(osdTimer);
      clearInterval(countdown);
      clearTimeout(idleTimer);
      saveProgress(m.id, video.currentTime, video.duration);
      video.removeAttribute("src");
      video.load();
    };
  }

  // ---------- Hồ sơ ----------
  // Ảnh đại diện: ảnh đã tải lên, hoặc chữ cái đầu trên nền màu của hồ sơ
  const pfp = (p, cls, extra = "") => {
    const u = P.avatarUrl(p);
    return `<span class="${cls}${u ? " pic" : ""}" style="background-color:${p.color}${u ? `;background-image:url('${u}')` : ""}">${u ? "" : esc(p.name[0].toUpperCase())}${extra}</span>`;
  };
  function renderWho(manage = false) {
    const list = P.list();
    if (!list.length) { // tài khoản mới: phải tạo hồ sơ đầu tiên mới vào được
      app.innerHTML = `
        <div class="who who-first">
          <h1>Chào mừng đến Net &amp; Chill</h1>
          <p class="muted">Tạo hồ sơ đầu tiên để bắt đầu xem. Mỗi hồ sơ có danh sách, lịch sử xem và gợi ý riêng.</p>
          <div class="who-list">
            <button class="who-item" data-profile-new aria-label="Tạo hồ sơ">
              <span class="who-avatar add">${icon("plus")}</span><span class="who-name">Tạo hồ sơ</span>
            </button>
          </div>
          <button class="btn who-manage" data-action="logout">Đăng xuất</button>
        </div>`;
      if (modal.hidden) profileForm(null);
      return;
    }
    app.innerHTML = `
      <div class="who${manage ? " manage" : ""}">
        <h1>${manage ? "Quản lý hồ sơ" : "Ai đang xem?"}</h1>
        <div class="who-list">
          ${list.map((p) => `
            <button class="who-item" data-profile="${p.id}" aria-label="${manage ? "Sửa" : "Chọn"} hồ sơ ${esc(p.name)}">
              ${pfp(p, "who-avatar", manage ? `<span class="who-edit">${icon("edit")}</span>` : "")}
              <span class="who-name">${esc(p.name)}</span>
              ${p.kids ? `<span class="kids-pill">Trẻ em</span>` : ""}
            </button>`).join("")}
          ${list.length < (Cloud.chillx() ? 8 : 5) ? `
            <button class="who-item" data-profile-new aria-label="Thêm hồ sơ">
              <span class="who-avatar add">${icon("plus")}</span><span class="who-name">Thêm hồ sơ</span>
            </button>` : ""}
        </div>
        <button class="btn who-manage" data-who-manage="${manage ? "" : "1"}">${manage ? "Xong" : "Quản lý hồ sơ"}</button>
      </div>`;
  }

  function profileForm(p) {
    const colors = P.COLORS;
    const cur = p?.color || colors[P.list().length % colors.length];
    openModal(`
      <form class="form-pad" id="profile-form" ${p ? `data-id="${p.id}"` : ""}>
        <h2>${p ? "Sửa hồ sơ" : P.list().length ? "Thêm hồ sơ" : "Tạo hồ sơ đầu tiên"}</h2>
        ${P.online() ? `
        <div class="pf-avatar">
          ${p ? pfp(p, "pf-pic") : `<span class="pf-pic" style="background-color:${cur}">${icon("user")}</span>`}
          <div class="pf-avatar-side">
            <div class="btns">
              <label class="btn btn-gray btn-sm">${icon("camera")} ${p?.avatar ? "Đổi ảnh" : "Tải ảnh lên"}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/*" data-avatar-file hidden /></label>
              <button class="btn btn-gray btn-sm" type="button" data-avatar-remove ${p?.avatar ? "" : "hidden"}>Xoá ảnh</button>
            </div>
            <small class="muted">Ảnh được kiểm duyệt tự động — ảnh khoả thân, gợi dục, bạo lực, máu me, thù ghét, ma tuý… sẽ bị từ chối.</small>
            <p class="pf-avatar-msg" aria-live="polite"></p>
          </div>
        </div>` : ""}
        <label class="field"><span>Tên</span><input name="name" required maxlength="30" value="${esc(p?.name || "")}" placeholder="Ví dụ: Bố, Mẹ, Bé Na" /></label>
        <div class="field"><span>Màu</span>
          <div class="swatches">${colors.map((c) => `
            <label class="swatch" style="--c:${c}"><input type="radio" name="color" value="${c}" ${c === cur ? "checked" : ""} /><i></i></label>`).join("")}
          </div></div>
        <label class="check"><input type="checkbox" name="kids" ${p?.kids ? "checked" : ""} /> Hồ sơ trẻ em — chỉ hiện phim hoạt hình và phim gia đình</label>
        <p class="form-error" id="profile-error"></p>
        <div class="btns">
          <button class="btn btn-red btn-sm" type="submit">Lưu</button>
          ${p && P.list().length > 1 ? `<button class="btn btn-gray btn-sm" type="button" data-profile-delete="${p.id}">Xoá hồ sơ</button>` : ""}
          <button class="btn btn-gray btn-sm" type="button" data-close>Huỷ</button>
        </div>
      </form>`, { narrow: true });
  }

  // Ảnh đại diện + menu trên thanh đầu trang theo hồ sơ đang dùng
  function paintProfileChrome() {
    applyAccent();
    const a = P.active();
    const avatar = $("#avatar");
    const pic = P.avatarUrl(a);
    avatar.textContent = pic ? "" : a ? a.name[0].toUpperCase() : "F";
    avatar.style.backgroundColor = a ? a.color : "";
    avatar.style.backgroundImage = pic ? `url('${pic}')` : a ? "none" : "";
    avatar.classList.toggle("pic", !!pic);
    document.body.classList.toggle("kids", P.isKids());
    const others = P.list().filter((p) => p.id !== a?.id);
    // Menu ảnh đại diện: gọn — hồ sơ, ô nhanh, quản trị, vài mục chính; mọi thứ khác ở trang Tài khoản
    const authed = Cloud.authed(), kids = P.isKids(), admin = authed && !kids && Cloud.canEdit(), u = Cloud.user();
    const tile = (href, ic, tone, label, extra = "") => `<a class="pm-tile" href="${href}" role="menuitem"><i class="ac-ic ${tone}">${icon(ic)}</i><span>${label}</span>${extra}</a>`;
    const it = (href, ic, label, extra = "") => `<a href="${href}" role="menuitem">${icon(ic)}<span>${label}</span>${extra}</a>`;
    $("#profile-menu").innerHTML = `
      <a class="pm-head" href="#/account" role="menuitem">${a ? pfp(a, "pm-pic") : ""}<span><b>${esc(a?.name || u?.username || "Khách")}</b>
        <small>${esc(u?.username || "")}${Cloud.chillx() ? ` · <em>ChillX</em>` : ""}</small></span>${icon("right")}</a>
      ${others.length ? `<div class="pm-profiles">${others.map((p) => `<button data-switch-profile="${p.id}" title="Đổi sang ${esc(p.name)}">${pfp(p, "mini-avatar")}<span>${esc(p.name)}</span></button>`).join("")}</div>` : ""}
      <div class="pm-tiles">
        ${tile("#/history", "clock", "red", "Đang xem")}
        ${tile("#/list", "list", "blue", "Danh sách")}
        ${tile("#/liked", "heart", "pink", "Yêu thích")}
        ${kids ? tile("#/playback", "play", "teal", "Cài đặt phát") : tile("#/notices", "bell", "amber", "Thông báo")}
        ${authed && !kids ? tile("#/schedule", "clock", "purple", "Lịch chiếu") : ""}
        ${authed && !kids ? tile("#/chillx", "spark", "gold", Cloud.chillx() ? "ChillX" : "Nâng cấp") : ""}
        ${authed && !kids && adultOk() ? tile("#/adult", "lock", "red", "Góc 18+") : ""}
      </div>
      ${admin ? `<a class="pm-admin" href="#/admin" role="menuitem">${icon("lock")}<span>Trang quản trị</span><em class="rp-badge" data-rp-badge hidden></em>${icon("right")}</a>` : ""}
      <div class="pm-list">
        ${it("#/account", "user", "Tài khoản & tất cả tiện ích")}
        ${authed && !kids && !u?.owner ? it("#/wallet", "wallet", "Ví Coin", `<em>${Number(u?.balance || 0).toLocaleString("vi-VN")} C</em>`) : ""}
        ${kids ? "" : it("#/playback", "play", "Cài đặt phát")}
        ${it("#/download", "download", "Tải ứng dụng")}
        ${authed ? `<button data-action="logout" role="menuitem">${icon("close")}<span>Đăng xuất</span></button>` : ""}
      </div>`;
    setTimeout(paintBadges, 0);
    if (P.isKids()) $("#profile-menu").insertAdjacentHTML("afterbegin", `<div class="menu-note">Đang dùng hồ sơ trẻ em</div>`);
  }

  // ---------- Lịch sử xem ----------
  const ago = (t) => {
    const s = (Date.now() - t) / 1000;
    if (s < 60) return "vừa xong";
    if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
    if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
    if (s < 86400 * 30) return `${Math.floor(s / 86400)} ngày trước`;
    return new Date(t).toLocaleDateString("vi-VN");
  };
  function renderHistory() {
    const prog = Object.entries(getProgress()).sort((a, b) => b[1].updated - a[1].updated)
      .map(([id, e]) => [byId(id), e]).filter(([m]) => m && !m.adult); // phim 18+ không hiện ở lịch sử trang chính
    const inProg = new Set(prog.map(([m]) => m.id));
    const done = getWatched().map(byId).filter((m) => m && !m.adult && !inProg.has(m.id));
    const row = (m, e) => `
      <div class="hist-row">
        <a ${bgAttr(m, "hist-thumb")} href="${playHref(m)}" aria-label="Phát ${esc(m.label || m.title)}">
          <span class="ep-play">${icon("play")}</span>
          ${e ? `<i class="card-progress"><i style="width:${progressPct(m.id)}%"></i></i>` : ""}</a>
        <div class="hist-info">
          <a href="#/title/${encodeURIComponent(m.showId || m.id)}"><b>${esc(m.label || m.title)}</b></a>
          <div class="muted">${e ? `Đang xem · còn ${fmtTime(e.duration - e.time)} · ${ago(e.updated)}` : "Đã xem hết"}</div>
        </div>
        <button class="circle-btn" data-hist-remove="${m.id}" title="Xoá khỏi lịch sử" aria-label="Xoá khỏi lịch sử">${icon("close")}</button>
      </div>`;
    app.innerHTML = `
      <div class="page history">
        <div class="page-head"><h1>Lịch sử xem</h1>
          ${prog.length || done.length ? `<button class="btn btn-gray btn-sm" data-hist-clear>${icon("trash")} Xoá toàn bộ lịch sử</button>` : ""}</div>
        ${prog.length ? `<h2 class="section">Đang xem</h2><div class="hist-list">${prog.map(([m, e]) => row(m, e)).join("")}</div>` : ""}
        ${done.length ? `<h2 class="section" style="margin-top:28px">Đã xem</h2><div class="hist-list">${done.map((m) => row(m)).join("")}</div>` : ""}
        ${prog.length || done.length ? "" : `<p class="empty">Chưa có lịch sử xem.</p>`}
      </div>`;
  }

  // ---------- Xem ngẫu nhiên ----------
  function playRandom() {
    const watched = getWatched();
    const pool = catalog().filter((m) => ratingOf(m.id) !== 1 && !watched.includes(m.id) &&
      !(m.show && m.episodes.every((e) => watched.includes(e.id))) && !(m.show ? m.episodes[0]?.locked : m.locked));
    if (!pool.length) return toast("Bạn đã xem hết rồi!");
    const aff = affinity();
    const ranked = pool.map((m) => [m, (matchOf(m, aff) ?? (m.rating || 6) * 10) + Math.random() * 25]).sort((a, b) => b[1] - a[1]);
    const pick = ranked[Math.floor(Math.random() * Math.min(5, ranked.length))][0];
    toast(`🎲 Xem ngẫu nhiên: ${pick.title}`);
    location.hash = playHref(pick);
  }

  // ---------- Thông báo tập mới ----------
  // Theo dõi các bộ phim trong Danh sách hoặc đã xem ít nhất một tập; ghi nhớ số tập đã biết theo từng hồ sơ.
  const seenKey = () => `fimll:p:${P.active()?.id || "local"}:seenEps`;
  function newEpisodeNotices() {
    const seen = store.get(seenKey(), {});
    const watched = getWatched(), favs = getFavs(), prog = getProgress();
    let changed = false;
    const notices = [];
    for (const m of catalog().filter((x) => x.show)) {
      const follows = favs.includes(m.id) || m.episodes.some((e) => watched.includes(e.id) || prog[e.id]);
      if (!follows) continue;
      if (seen[m.id] == null) { seen[m.id] = m.episodes.length; changed = true; continue; }
      const fresh = m.episodes.length - seen[m.id];
      if (fresh > 0) notices.push([m, fresh]);
    }
    if (changed) store.set(seenKey(), seen);
    return notices;
  }
  function markShowSeen(m) {
    if (!m?.show) return;
    const seen = store.get(seenKey(), {});
    if (seen[m.id] !== m.episodes.length) { seen[m.id] = m.episodes.length; store.set(seenKey(), seen); }
  }
  // ---------- Trung tâm thông báo ----------
  // Gộp: tập mới của phim đang theo dõi, giao dịch ví, đơn nạp đang chờ, ChillX sắp hết hạn, việc của quản trị viên.
  const readKey = () => `fimll:p:${P.active()?.id || "local"}:noticeRead`;
  function noticeItems() {
    const items = [];
    if (P.isKids()) return items;
    for (const [m, k] of Cloud.movies().length ? newEpisodeNotices() : []) {
      items.push({ id: `ep:${m.id}`, kind: "ep", t: Math.max(0, ...m.episodes.map((e) => e.created || 0)), always: true,
        title: m.title, sub: `${k} tập mới · đã có ${m.episodes.length} tập`, href: `#/title/${encodeURIComponent(m.id)}`, m });
    }
    const u = Cloud.authed() ? Cloud.user() : null;
    if (u && u.chillxUntil && !u.chillxLife && u.role !== "admin") {
      const d = daysLeft(u.chillxUntil);
      if (d <= 3) items.push({ id: `cx:${u.chillxUntil}`, kind: "warn", t: u.chillxUntil - 3 * 86_400_000, always: true,
        title: "ChillX sắp hết hạn", sub: `Còn ${d} ngày (hết hạn ${dateVi(u.chillxUntil)}) — gia hạn để giữ phụ đề AI, “Nãy giờ có gì?”, tốc độ 3x…`, href: "#/chillx" });
    }
    const w = u && !u.owner ? cxCached("wallet") : null;
    if (w) {
      for (const o of w.orders.filter((o) => o.status === "pending" && o.qr)) items.push({ id: `ord:${o.id}`, kind: "wait", t: o.created, always: true,
        title: `Đơn nạp ${kfmt(o.amount)} Coin đang chờ thanh toán`, sub: `Nội dung chuyển khoản ${o.content} — mở để xem mã QR`, href: "#/wallet" });
      for (const x of w.tx.slice(0, 12)) items.push({ id: `tx:${x.created}`, kind: x.amount > 0 ? "coin" : "buy", t: x.created,
        title: `${x.amount > 0 ? "+" : "−"}${Math.abs(x.amount).toLocaleString("vi-VN")} Coin`, sub: x.note || "", href: "#/wallet/history" });
    }
    const a = Cloud.alerts?.() || {};
    if (a.pending) items.push({ id: "adm:pending", kind: "upload", t: Date.now(), always: true,
      title: `${a.pending} phim đang tải dở`, sub: "Chọn lại file để tải nốt phần còn lại", href: "#/mine" });
    if (a.bad) items.push({ id: "adm:bad", kind: "bad", t: Date.now(), always: true,
      title: `${a.bad} tập thiếu / lỗi cần bổ sung`, sub: "Mở Dò tập lỗi để tải bổ sung", href: "#/check" });
    return items.sort((x, y) => (y.always - x.always) || y.t - x.t);
  }
  const NOTICE_ICON = { ep: "film", warn: "spark", wait: "clock", coin: "wallet", buy: "spark", upload: "upload", bad: "info" };
  function noticeHtml(n, read) {
    const unread = n.always || n.t > read;
    return `<a href="${n.href}" class="nt-item k-${n.kind}${unread ? " unread" : ""}">
      ${n.m ? `<span ${bgAttr(n.m, "nt-thumb")}></span>` : `<span class="nt-ic">${icon(NOTICE_ICON[n.kind] || "bell")}</span>`}
      <span class="nt-body"><b>${esc(n.title)}</b><small>${esc(n.sub)}</small>${n.always && n.kind !== "ep" ? "" : `<em>${ago(n.t)}</em>`}</span>
      ${unread ? `<i class="nt-dot"></i>` : ""}</a>`;
  }
  function paintBell() {
    const bell = $("#bell");
    if (!bell) return;
    const items = noticeItems();
    const read = store.get(readKey(), 0);
    const unread = items.filter((n) => n.always || n.t > read).length;
    bell.hidden = P.isKids() || (!Cloud.authed() && !Cloud.movies().length);
    bell.querySelector(".bell-count").textContent = unread > 9 ? "9+" : unread || "";
    bell.querySelector(".bell-count").hidden = !unread;
    bell.setAttribute("aria-label", unread ? `Thông báo (${unread} chưa đọc)` : "Thông báo");
    $("#bell-menu").innerHTML = `
      <div class="nt-head"><b>Thông báo</b>${items.some((n) => !n.always && n.t > read) ? `<button class="nt-read" data-nt-read>Đánh dấu đã đọc</button>` : ""}</div>
      ${items.length ? `<div class="nt-list">${items.slice(0, 8).map((n) => noticeHtml(n, read)).join("")}</div>`
        : `<div class="nt-empty">${icon("bell")}<b>Chưa có thông báo</b><small>Thêm bộ phim vào Danh sách để được báo khi có tập mới.</small></div>`}
      <a class="nt-all" href="#/notices">Xem tất cả thông báo</a>`;
  }
  const markNoticesRead = () => { store.set(readKey(), Date.now()); paintBell(); };
  // Giao dịch ví mới (nạp Coin qua chuyển khoản…) → cập nhật chuông; kiểm tra lại khi quay lại trang
  let noticeAt = 0;
  function refreshNotices(force = false) {
    if (!Cloud.authed() || Cloud.user()?.owner || P.isKids() || (!force && Date.now() - noticeAt < 120_000)) return;
    noticeAt = Date.now();
    cxFetch("wallet").then(paintBell).catch(() => {});
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") refreshNotices(); });

  // ---------- Thanh điều hướng dưới (điện thoại) + trang Tài khoản ----------
  function paintBottomNav(page) {
    const xl = document.querySelector('[data-nav="explore"]');
    if (xl) xl.hidden = P.isKids();
    const items = [
      ["home", "#/", "home", "Trang chủ"],
      Explore.available() && !P.isKids() ? ["explore", "#/explore", "film", "Tra cứu"] : ["series", "#/series", "film", "Phim bộ"],
      ["search", null, "search", "Tìm kiếm"],
      ["account", "#/account", "user", "Tài khoản"],
    ];
    $("#bottom-nav").innerHTML = items.map(([k, href, ic, label]) => {
      const active = k === page || (k === "home" && page === "home") || (k === "search" && page === "search");
      return href
        ? `<a href="${href}" class="${active ? "active" : ""}">${icon(ic)}<span>${label}</span></a>`
        : `<button data-bottom-search class="${active ? "active" : ""}">${icon(ic)}<span>${label}</span></button>`;
    }).join("");
  }

  // Chạm vào mục ChillX / Nạp Coin / Giftcode: tải dữ liệu ngay từ lúc chạm (trước khi trang mở)
  document.addEventListener("pointerdown", (e) => {
    if (e.target.closest?.('a[href="#/chillx"], a[href^="#/wallet"], a[href="#/giftcode"], .cx-nap')) prefetchCx();
  }, { passive: true });

  // ---------- Quản trị: mọi chức năng chỉ quản trị viên thấy, gom một chỗ ----------
  function renderAdmin() {
    if (!Cloud.authed() || !Cloud.canEdit() || P.isKids()) { location.replace("#/account"); return; }
    const items = Cloud.movies(), eps = items.flatMap((m) => (m.show ? m.episodes : [m]));
    const bytes = eps.reduce((t, m) => t + (m.size || 0), 0);
    const size = bytes > 1e12 ? (bytes / 1e12).toFixed(2) + " TB" : bytes > 1e9 ? (bytes / 1e9).toFixed(1) + " GB" : Math.round(bytes / 1e6) + " MB";
    const tile = (href, ic, title, sub, extra = "") =>
      `<a class="adm-tile" href="${href}" title="${sub}">${icon(ic)}<span><b>${title}${extra}</b><small>${sub}</small></span>${icon("right")}</a>`;
    const sec = (name, tiles) => `<section class="adm-sec"><h2>${name}</h2><div class="adm-grid">${tiles}</div></section>`;
    // Ô bấm mở hộp công cụ (không chuyển trang) — xử lý chung với Phim của tôi → Công cụ (data-cloud)
    const act = (action, ic, title, sub) => `<button type="button" class="adm-tile" data-cloud="${action}" title="${sub}">${icon(ic)}<span><b>${title}</b><small>${sub}</small></span>${icon("right")}</button>`;
    const ad = Cloud.adTools?.() || {};
    app.innerHTML = `
      <div class="page admin-hub">
        <div class="adm-head">
          <span class="adm-badge">${icon("lock")} Chỉ quản trị viên</span>
          <h1>Quản trị</h1>
          <p class="muted">Phim, quảng cáo, thành viên, doanh thu và hệ thống — chỉ quản trị viên thấy trang này.</p>
          <div class="adm-stats">
            <div><b>${items.filter((m) => m.show).length}</b><small>bộ phim</small></div>
            <div><b>${eps.length}</b><small>tập & phim lẻ</small></div>
            <div><b>${size}</b><small>dung lượng phim</small></div>
            <div><b data-rp-num>…</b><small>báo lỗi mới</small></div>
          </div>
        </div>
        ${sec("Phim", `
          ${tile("#/mine", "upload", "Phim của tôi", "Tải lên, sửa thông tin, gộp bộ")}
          ${tile("#/premiere", "clock", "Công chiếu hẹn giờ", "Lên lịch tập mới, cho xem trước")}
          ${tile("#/subs", "cc", "Kho phụ đề", "Phụ đề AI, studio, xuất / tải về")}
          ${tile("#/check", "search", "Dò tập lỗi", "Tập hỏng, thiếu ảnh, thiếu phụ đề")}
          ${ad.canSqueeze ? act("squeeze-pick", "film", "Nén phim", "Giảm dung lượng, giữ bản gốc") : ""}
          ${tile("#/shares", "link", "Link chia sẻ", "Link xem không cần tài khoản")}
          ${ADULT_ZONE ? tile("#/adult-mine", "lock", "Phim 18+", "Đăng & quản lý riêng Góc 18+") : ""}
          ${ADULT_ZONE ? tile("#/people", "users", "Diễn viên 18+", "Ảnh, đổi tên, gộp tên trùng") : ""}`)}
        ${sec("Quảng cáo & Switch", `
          ${act("adscan-pick", "search", "Dò quảng cáo", "Theo từ khoá (9922.com…) hoặc AI")}
          ${act("cuts-review", "check", "Đã cắt quảng cáo", ad.cutsNote || "Xem lại, soát mép, khôi phục")}
          ${act("cut-log", "clock", "Lịch sử cắt", "Mọi lần cắt, ai cắt, khôi phục")}
          ${act("adclean", "check", "Tập sạch quảng cáo", ad.adClean ? `${ad.adClean} tập — bỏ qua khi dò` : "Đánh dấu để khỏi dò lại")}
          ${act("probe-pick", "search", "Kiểm tra định dạng", ad.nx ? `${ad.nx} tập đã có bản Switch 720p` : "Tạo bản Switch 720p khi cần")}
          ${act("nx-cut", ad.nxNeed ? "film" : "check", "Cắt bản Switch", ad.nxNeed ? `${ad.nxNeed} tập chờ cắt cho khớp` : "Không có tập nào chờ")}`)}
        ${sec("Thành viên & doanh thu", `
          ${tile("#/users", "users", "Tài khoản", "Tạo, khoá, duyệt xin cấp tài khoản", ` <em class="rp-badge" data-acr-badge hidden></em>`)}
          ${tile("#/chillx-admin", "spark", "ChillX & thanh toán", "Duyệt nâng cấp, nạp Coin, SePay")}
          ${tile("#/giftcode-admin", "gift", "Giftcode", "Tạo mã tặng Coin / ChillX")}`)}
        ${sec("Hệ thống", `
          ${tile("#/reports", "info", "Báo lỗi ứng dụng", "Văng app, phim không phát", ` <em class="rp-badge" data-rp-badge hidden></em>`)}
          ${tile("#/settings", "gear", "Cài đặt & nguồn lưu", "R2, Drive, B2 · khoá AI · chống tải")}
          ${tile("#/download", "download", "Ứng dụng & phiên bản", "Android, LineageOS, Switch (.nro)")}`)}
      </div>`;
    Cloud.crashUnseen?.().then((n) => { const el = app.querySelector("[data-rp-num]"); if (el) el.textContent = n; }).catch(() => {});
    Cloud.accReqCount?.().then((n) => { const el = app.querySelector("[data-acr-badge]"); if (el) { el.hidden = !n; el.textContent = n ? `${n} chờ duyệt` : ""; } }).catch(() => {});
    paintBadges();
  }

  // ---------- Quản trị → Diễn viên 18+: ảnh, đổi tên / gộp, phim của từng người ----------
  let ppQ = "", ppFilter = "all";
  // Diễn viên trong mọi phim 18+ (kể cả từng tập của phim bộ) → [{ name, films: [phim] }]; thêm cả tên chỉ còn ảnh (không còn phim nào)
  const peopleIndex = () => {
    const map = new Map();
    for (const m of Cloud.movies().filter((x) => x.adult)) {
      const names = new Set([...(m.cast || []), ...(m.show ? m.episodes.flatMap((e) => e.cast || []) : [])]);
      for (const n of names) { if (!map.has(n)) map.set(n, []); map.get(n).push(m); }
    }
    for (const n of Object.keys(adultPeople || {})) if (!map.has(n)) map.set(n, []);
    return [...map].map(([name, films]) => ({ name, films })).sort((a, b) => b.films.length - a.films.length || a.name.localeCompare(b.name, "vi"));
  };
  function renderPeople() {
    if (!Cloud.authed() || !isAdminUser()) { location.replace("#/account"); return; }
    loadAdultPeople();
    const all = peopleIndex(), withPhoto = all.filter((p) => personPhoto(p.name)).length;
    app.innerHTML = `<div class="page pp-page">
      <div class="page-head"><h1>Diễn viên 18+</h1><a class="btn btn-gray btn-sm" href="#/admin">← Quản trị</a></div>
      <p class="muted">${all.length} diễn viên · ${withPhoto} đã có ảnh. Ảnh đặt theo tên, dùng chung cho mọi phim 18+ có diễn viên đó.
        Cùng một người mà viết tên khác nhau (vd “Marina Yuzuki” / “Yuzuki Marina”) → bấm <b>Đổi tên / gộp</b> để gộp lại.</p>
      <div class="pp-tools"><input class="input" data-pp-q type="search" placeholder="Tìm diễn viên…" value="${esc(ppQ)}" autocomplete="off" />
        <div class="seg">${[["all", "Tất cả"], ["nophoto", "Chưa có ảnh"], ["photo", "Có ảnh"]].map(([k, l]) => `<button aria-selected="${ppFilter === k}" data-pp-filter="${k}">${l}</button>`).join("")}</div></div>
      <div class="pp-list" data-pp-list></div></div>`;
    paintPeople();
  }
  function paintPeople() {
    const box = app.querySelector("[data-pp-list]");
    if (!box) return;
    const q = fold(ppQ.trim());
    const list = peopleIndex().filter((p) => (!q || fold(p.name).includes(q))
      && (ppFilter === "all" || (ppFilter === "photo") === !!personPhoto(p.name)));
    box.innerHTML = list.length ? list.map((p) => {
      const ph = personPhoto(p.name);
      return `<div class="pp-card">
        <button class="pp-avatar cast-avatar${ph ? " photo" : ""}" data-cast-photo="${esc(p.name)}" title="Đổi ảnh" style="--hue:${hueOf(p.name)}${ph ? `;background-image:url('${esc(ph)}')` : ""}">${ph ? "" : esc(p.name.trim()[0] || "?")}</button>
        <div class="pp-info"><b>${esc(p.name)}</b>
          <small class="muted">${p.films.length ? `${p.films.length} phim: ${p.films.slice(0, 3).map((m) => esc(m.title)).join(", ")}${p.films.length > 3 ? "…" : ""}` : "Không còn phim nào (chỉ còn ảnh)"}</small>
          <span class="pp-btns"><button type="button" class="btn btn-white btn-sm" data-cast-photo="${esc(p.name)}">${icon("image")} ${ph ? "Đổi ảnh" : "Thêm ảnh"}</button>
            ${ph ? `<button type="button" class="btn btn-gray btn-sm" data-cast-photo-del="${esc(p.name)}">Xoá ảnh</button>` : ""}
            ${p.films.length ? `<button type="button" class="btn btn-gray btn-sm" data-pp-rename="${esc(p.name)}">Đổi tên / gộp</button>
              <button type="button" class="btn btn-gray btn-sm" data-cast-search="${esc(p.name)}" data-cast-adult>Xem phim</button>` : ""}</span></div></div>`;
    }).join("") : `<p class="empty">${ppQ ? "Không tìm thấy diễn viên nào." : ppFilter === "nophoto" ? "Diễn viên nào cũng có ảnh rồi." : "Chưa có diễn viên nào — thêm tên diễn viên ở Sửa → Thông tin phim của phim 18+."}</p>`;
  }
  document.addEventListener("input", (e) => { if (e.target.matches?.("[data-pp-q]")) { ppQ = e.target.value; paintPeople(); } });
  document.addEventListener("click", async (e) => {
    if (!e.target.closest?.(".pp-page")) return;
    const f = e.target.closest("[data-pp-filter]"), rn = e.target.closest("[data-pp-rename]");
    if (f) { ppFilter = f.dataset.ppFilter; renderPeople(); return; }
    if (rn) {
      const from = rn.dataset.ppRename, names = peopleIndex().map((p) => p.name);
      const to = (prompt(`Đổi tên “${from}” thành (gõ đúng tên người khác để gộp vào người đó):`, from) || "").trim();
      if (!to || to === from) return;
      const merge = names.includes(to);
      if (merge && !confirm(`“${to}” đã có trong danh sách — gộp “${from}” vào “${to}”? Mọi phim của “${from}” sẽ ghi là “${to}”.`)) return;
      try {
        const r = await Cloud.send("/api/adult/people/rename", { from, to });
        await Cloud.refresh(); loadAdultPeople(true);
        toast(`${merge ? "Đã gộp" : "Đã đổi tên"} “${from}” → “${to}” trong ${r.films} phim`);
        renderPeople();
      } catch (err) { toast(err.message, { error: true }); }
    }
  });

  // ---------- Của tôi: mọi tiện ích của thành viên gom một chỗ (giống trang Quản trị) ----------
  // Chia sẻ phim (quản trị viên): link trang phim (người nhận cần tài khoản) hoặc link xem không cần tài khoản (tự hết hạn, thu hồi được)
  // — thành viên bấm Chia sẻ chỉ gửi link trang phim
  function shareSheet(m, pageUrl) {
    const eps = (m.show ? m.episodes : [m]).filter((x) => x.cloudId);
    const admin = Cloud.canEdit();
    const durs = [[3, "3 giờ"], [24, "1 ngày"], [72, "3 ngày"], [168, "7 ngày"], ...(admin ? [[720, "30 ngày"]] : [])];
    const last = eps.find((x) => getProgress()[x.id]) || eps[0];
    openModal(`<div class="form-pad" id="sh-sheet">
      <h2>${icon("send")} Chia sẻ “${esc(m.title)}”</h2>
      <button type="button" class="adm-tile" data-sh-page>${icon("link")}<span><b>Link trang phim</b><small>Cho người đã có tài khoản Net &amp; Chill</small></span>${icon("right")}</button>
      <h3 class="sh-h">Link xem không cần tài khoản</h3>
      <p class="muted small">Người nhận mở là xem được ngay đúng ${m.show ? "tập" : "phim"} này. Link tự khoá khi hết hạn, thu hồi được bất cứ lúc nào.</p>
      ${m.show ? `<label class="field"><span>Tập</span><select class="select" name="ep" style="width:100%">${eps.map((x) =>
        `<option value="${esc(x.cloudId)}"${x === last ? " selected" : ""}>Tập ${esc(x.episode ?? "?")}${x.title && !/^Tập \d+$/.test(x.title) ? " · " + esc(x.title) : ""}</option>`).join("")}</select></label>` : ""}
      <div class="field"><span>Hiệu lực</span><div class="chips">${durs.map(([h, l]) => `<button type="button" class="chip" data-sh-new="${h}">${l}</button>`).join("")}</div></div>
      <div id="sh-out"></div>
      <div class="btns"><a class="btn btn-gray btn-sm" href="#/shares" data-close>Link đã chia sẻ</a>
        <button type="button" class="btn btn-gray btn-sm" data-close>Đóng</button></div></div>`, { narrow: true });
    const box = document.getElementById("sh-sheet");
    const vid = () => box.querySelector("[name=ep]")?.value || eps[0].cloudId;
    const copy = (u, msg) => navigator.clipboard?.writeText(u).then(() => toast(msg), () => prompt("Sao chép liên kết:", u));
    box.addEventListener("click", async (e) => {
      if (e.target.closest("[data-sh-page]")) {
        if (navigator.share && matchMedia("(pointer: coarse)").matches) navigator.share({ title: m.title, text: `Xem “${m.title}” trên Net & Chill`, url: pageUrl }).catch(() => {});
        else copy(pageUrl, "Đã sao chép link trang phim");
        return;
      }
      const nw = e.target.closest("[data-sh-new]");
      const cp = e.target.closest("[data-sh-copy]"), sd = e.target.closest("[data-sh-send]");
      if (cp) { copy(cp.dataset.shCopy, "Đã sao chép link"); return; }
      if (sd) { navigator.share({ title: `Xem “${m.title}” trên Net & Chill`, url: sd.dataset.shSend }).catch(() => {}); return; }
      if (!nw) return;
      nw.disabled = true;
      try {
        const r = await Cloud.send("/api/account/shares", { video: vid(), hours: Number(nw.dataset.shNew) });
        document.getElementById("sh-out").innerHTML = `<div class="share-row"><code class="share-url">${esc(r.url)}</code>
          <small class="muted">Hết hạn ${new Date(r.expires).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}</small>
          <div class="btns"><button type="button" class="btn btn-white btn-sm" data-sh-copy="${esc(r.url)}">${icon("link")} Sao chép</button>
          ${navigator.share ? `<button type="button" class="btn btn-gray btn-sm" data-sh-send="${esc(r.url)}">Gửi…</button>` : ""}</div></div>`;
        copy(r.url, "Đã tạo link và sao chép — dán gửi cho bạn bè");
      } catch (err) { toast(err.message, { error: true }); }
      nw.disabled = false;
    });
  }
  // #/shares (Quản trị) — link xem không cần tài khoản đang còn hạn: của tôi / của mọi quản trị viên
  async function renderShares() {
    if (!Cloud.canEdit()) { location.replace("#/account"); return; }
    const admin = true, all = store.get("fimll:sharesAll", false);
    app.innerHTML = `<div class="page"><div class="page-head"><h1>Link chia sẻ</h1></div><p class="empty">Đang tải…</p></div>`;
    let rows = [];
    try { rows = await Cloud.call("/api/account/shares" + (all ? "?all=1" : "")); }
    catch (err) { app.innerHTML = `<div class="page"><div class="page-head"><h1>Link chia sẻ</h1></div><p class="empty">${esc(err.message)}</p></div>`; return; }
    if (location.hash !== "#/shares") return;
    const when = (t) => new Date(t).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
    app.innerHTML = `<div class="page sh-page">
      <div class="page-head"><h1>Link chia sẻ</h1>
        ${admin ? `<div class="seg"><button aria-selected="${!all}" data-sh-all="0">Của tôi</button><button aria-selected="${all}" data-sh-all="1">Mọi quản trị viên</button></div>` : ""}</div>
      <p class="muted">Link xem không cần tài khoản đang còn hạn. Tạo link mới: mở phim → <b>Chia sẻ</b>.</p>
      ${rows.length ? rows.map((r) => `<div class="share-row">
        <b>${esc(r.series ? `${r.series} · Tập ${r.episode ?? "?"}` : r.title || "Phim đã xoá")}</b>
        <code class="share-url">${esc(r.url)}</code>
        <small class="muted">Hết hạn ${when(r.expires)} · ${r.views} lượt mở${all ? ` · tạo bởi ${esc(r.by_user || "?")}` : ""}</small>
        <div class="btns"><button type="button" class="btn btn-white btn-sm" data-sh-copy="${esc(r.url)}">${icon("link")} Sao chép</button>
          <button type="button" class="btn btn-gray btn-sm" data-sh-revoke="${esc(r.token)}">Thu hồi</button></div></div>`).join("")
        : `<p class="empty">Chưa có link chia sẻ nào còn hạn.</p>`}</div>`;
  }
  document.addEventListener("click", async (e) => {
    if (!e.target.closest?.(".sh-page")) return;
    {
      const a = e.target.closest("[data-sh-all]"), cp = e.target.closest("[data-sh-copy]"), rv = e.target.closest("[data-sh-revoke]");
      if (a) { store.set("fimll:sharesAll", a.dataset.shAll === "1"); renderShares(); }
      else if (cp) navigator.clipboard?.writeText(cp.dataset.shCopy).then(() => toast("Đã sao chép link"), () => prompt("Sao chép liên kết:", cp.dataset.shCopy));
      else if (rv) {
        if (!confirm("Thu hồi link này? Người đang giữ link sẽ không xem được nữa.")) return;
        try { await Cloud.call("/api/account/shares?t=" + encodeURIComponent(rv.dataset.shRevoke), { method: "DELETE" }); toast("Đã thu hồi link"); renderShares(); }
        catch (err) { toast(err.message, { error: true }); }
      }
    }
  });

  // Số báo lỗi ứng dụng mới (quản trị viên) → huy hiệu ở Tài khoản, menu tài khoản, ảnh đại diện
  function paintBadges() {
    if (!Cloud.authed() || !Cloud.canEdit()) return;
    Cloud.crashUnseen?.().then((n) => {
      document.querySelectorAll("[data-rp-badge]").forEach((el) => { el.hidden = !n; el.textContent = n ? `${n} mới` : ""; });
      document.getElementById("avatar")?.classList.toggle("has-alert", n > 0);
    }).catch(() => {});
  }
  function renderAccount() {
    setTimeout(paintBadges, 0);
    prefetchCx();
    // Quản trị viên: tải sẵn danh sách tài khoản / ChillX để bấm vào là hiện ngay
    if (Cloud.authed() && Cloud.canEdit() && !P.isKids()) setTimeout(() => { Cloud.prefetchUsers?.(); prefetchCxAdmin(); }, 300);
    const a = P.active(), u = Cloud.user();
    const authed = Cloud.authed(), kids = P.isKids(), owner = !!u?.owner;
    const admin = authed && !kids && Cloud.canEdit();
    const notices = (() => { const read = store.get(readKey(), 0); return noticeItems().filter((n) => n.always || n.t > read).length; })();
    const showLogin = !authed && Cloud.isReady() && document.getElementById("login-btn") && !document.getElementById("login-btn").hidden;
    const cx = Cloud.chillx();
    const cxState = cx ? (u?.chillxLife || Cloud.canEdit() ? "Trọn đời" : u?.chillxUntil ? `Còn ${daysLeft(u.chillxUntil)} ngày` : "Đang bật") : u?.chillxReq ? "Chờ duyệt" : "Chưa có";
    const others = P.online() ? P.list().filter((p) => p.id !== a?.id) : [];
    // Một ô chức năng: biểu tượng màu + tên + mô tả ngắn (máy tính: lưới 2 cột; điện thoại: danh sách)
    const item = (href, ic, tone, title, sub, extra = "") =>
      `<a class="ac-item" href="${href}"><i class="ac-ic ${tone}">${icon(ic)}</i><span><b>${title}${extra}</b><small>${sub}</small></span>${icon("right")}</a>`;
    const btn = (attr, ic, tone, title, sub) =>
      `<button class="ac-item" ${attr}><i class="ac-ic ${tone}">${icon(ic)}</i><span><b>${title}</b><small>${sub}</small></span>${icon("right")}</button>`;
    const sec = (name, body) => (body.trim() ? `<section class="ac-sec"><h2>${name}</h2><div class="ac-grid">${body}</div></section>` : "");
    const stat = (href, n, label, cls = "") => `<a class="ac-stat${cls}" href="${href}"><b>${n}</b><small>${label}</small></a>`;
    const contact = window.NETCHILL_CONFIG?.contactEmail;
    // Đang xem gần đây (3 phim) — vào trang Tài khoản là xem tiếp được ngay
    const recent = Object.entries(getProgress()).sort((x, y) => (y[1].updated || 0) - (x[1].updated || 0))
      .map(([id]) => byId(id)).filter((m) => m && !m.adult).slice(0, 3);
    const pc = a?.color || "#e50914";
    app.innerHTML = `
      <div class="page ac ac2" style="--pc:${esc(pc)}">
        <section class="ac-banner${cx ? " gold" : ""}">
          <div class="ac-banner-top">
            <div class="ac-who">
              ${a ? pfp(a, "ac-pic" + (cx ? " gold" : "")) : `<span class="ac-pic empty">${icon("user")}</span>`}
              <div class="ac-id">
                <small class="ac-hello">${a ? "Xin chào," : ""}</small>
                <b>${a ? esc(a.name) : authed ? "Đã đăng nhập" : "Khách"}</b>
                <span>${authed ? `@${esc(u?.username || "")} · ${Cloud.canEdit() ? "Quản trị viên" : "Thành viên"}` : "Đăng nhập để lưu phim đang xem trên mọi máy"}</span>
                ${cx || a?.kids ? `<div class="acc-tags">${cx ? `<span class="chillx-pill">${icon("spark")}ChillX</span>` : ""}${a?.kids ? `<span class="kids-pill">Trẻ em</span>` : ""}</div>` : ""}
              </div>
            </div>
            <div class="ac-actions">
              ${a ? `<button class="acc-pill accent" data-edit-profile>${icon("edit")} Sửa hồ sơ</button>` : ""}
              ${authed ? `<button class="acc-pill" data-action="logout">${icon("logout")} Đăng xuất</button>` : showLogin || !Cloud.isReady() ? `<a class="acc-pill accent" href="#/login">Đăng nhập</a>` : ""}
            </div>
          </div>
          ${others.length ? `<div class="ac-profiles"><small>Đổi hồ sơ</small><div>${others.map((p) =>
            `<button data-switch-profile="${p.id}" title="Đổi sang ${esc(p.name)}">${pfp(p, "mini-avatar")}<span>${esc(p.name)}</span></button>`).join("")}</div></div>` : ""}
          ${authed ? `<div class="ac-stats">
            ${stat("#/history", Object.keys(getProgress()).length, "đang xem")}
            ${stat("#/list", getFavs().length, "trong danh sách")}
            ${!kids && !owner ? stat("#/wallet", kfmt(u?.balance || 0) + " C", "số dư Coin") : stat("#/notices", notices, "thông báo mới")}
            ${!kids ? stat("#/chillx", esc(cxState), "ChillX", cx ? " gold" : "") : stat("#/profiles", P.list().length, "hồ sơ")}
          </div>` : ""}
        </section>
        ${admin ? `<a class="acc-alert ac-admin" href="#/admin">${icon("lock")}<span><b>Quản trị</b><small>Phim, thành viên, ChillX, nguồn lưu, báo lỗi ứng dụng</small></span><em class="rp-badge" data-rp-badge hidden></em>${icon("right")}</a>` : ""}
        ${recent.length ? `<section class="ac-recent"><div class="ac-recent-head"><h2>Xem tiếp</h2><a href="#/history">Tất cả ${icon("right")}</a></div>
          <div class="ac-recent-list">${recent.map((m) => `<a class="ac-rc" href="${playHref(m)}">
            <span ${bgAttr(m, "ac-rc-img")}><span class="card-progress"><i style="width:${progressPct(m.id) || 0}%"></i></span><span class="ac-rc-play">${icon("play")}</span></span>
            <b>${esc(m.label || m.title)}</b></a>`).join("")}</div></section>` : ""}
        <div class="ac-main">
          ${sec("Xem phim", `
            ${item("#/history", "clock", "red", "Đang xem", "Xem tiếp đúng chỗ đã dừng")}
            ${item("#/list", "list", "blue", "Danh sách của tôi", "Phim đã lưu để xem sau")}
            ${item("#/liked", "heart", "pink", "Yêu thích", "Phim bạn đã thả tim")}
            ${kids ? "" : item("#/notices", "bell", "amber", "Thông báo", "Tập mới, tin từ Net & Chill", notices ? ` <em class="rp-badge">${notices} mới</em>` : "")}
            ${authed && !kids ? item("#/schedule", "clock", "purple", "Lịch chiếu", "Tập mới sắp lên sóng") : ""}
            ${authed && !kids && adultOk() ? item("#/adult", "lock", "red", "Góc 18+", "Phòng chiếu riêng · mở khoá bằng Coin") : ""}
            ${authed && !kids ? item("#/stats", "star", "teal", "Thống kê xem phim", "Giờ xem, thể loại, chuỗi ngày xem") : ""}
            ${authed && !kids ? item("#/notebook", "cc", "green", "Sổ tay ngoại ngữ", "Từ, câu thoại đã lưu khi học qua phim") : ""}
            ${Explore.available() && !kids ? item("#/explore/want", "film", "gray", "Muốn xem", "Phim đánh dấu từ Tra cứu") : ""}`)}
          ${authed && !kids ? sec("ChillX & ví", `
            ${item("#/chillx", "spark", "gold", cx ? "ChillX của bạn" : "Nâng cấp ChillX", cx ? `${esc(cxState)} · 4K, phụ đề AI, phim độc quyền` : "4K, phụ đề AI, phim độc quyền, học ngoại ngữ")}
            ${owner ? "" : item("#/wallet", "wallet", "green", "Nạp Coin", `Số dư ${kfmt(u?.balance || 0)} C · chuyển khoản tự cộng`)}
            ${owner ? "" : item("#/giftcode", "gift", "pink", "Giftcode", "Nhập mã quà tặng Coin / ChillX")}`) : ""}
          ${sec("Cài đặt & ứng dụng", `
            ${P.online() ? item("#/profiles", "edit", "blue", "Quản lý hồ sơ", "Thêm / sửa hồ sơ, ảnh đại diện, hồ sơ trẻ em") : ""}
            ${item("#/playback", "play", "red", "Cài đặt phát", "Chất lượng, phụ đề, tự phát tập tiếp")}
            ${item("#/download", "download", "teal", "Tải ứng dụng", "Android, Nintendo Switch, ứng dụng web")}
            ${authed ? btn('data-cloud="change-password"', "lock", "gray", "Đổi mật khẩu", "Đặt mật khẩu mới cho tài khoản") : ""}
            ${authed ? btn('data-cloud="logout-all"', "close", "gray", "Đăng xuất mọi thiết bị", "Khi nghi bị lộ mật khẩu") : ""}
            ${contact ? item("mailto:" + esc(contact), "send", "amber", "Liên hệ & hỗ trợ", esc(contact)) : ""}`)}
        </div>
      </div>`;
  }

  // ---------- ChillX: gói nâng cấp ----------
  // Quản trị viên luôn có ChillX; thành viên gửi yêu cầu, quản trị viên bật trong Quản lý tài khoản.
  const ACCENTS = [["#e50914", "Đỏ Net & Chill"], ["#f5b301", "Vàng ChillX"], ["#9b51e0", "Tím"], ["#2f80ed", "Xanh dương"], ["#00b894", "Xanh ngọc"], ["#ff4fa3", "Hồng"]];
  const accentKey = () => `fimll:p:${P.active()?.id || "local"}:accent`;
  function applyAccent() {
    const c = Cloud.chillx() ? store.get(accentKey(), null) : null;
    const ok = ACCENTS.some(([x]) => x === c) ? c : null;
    const st = document.documentElement.style;
    if (ok) { st.setProperty("--accent", ok); st.setProperty("--accent-hover", `color-mix(in srgb, ${ok} 85%, #fff)`); }
    else { st.removeProperty("--accent"); st.removeProperty("--accent-hover"); }
  }
  // ---------- Mã hoá dữ liệu phim khi phát ----------
  // Service worker giải mã phim (máy chủ gửi dữ liệu đã mã hoá). Cookie fimll_enc=1 báo máy chủ: máy này phát bằng mã hoá →
  // đường lấy file thô bị khoá (bộ tải bắt link không lấy được gì). Máy không chạy được (iPhone cũ…) → tự quay về cách phát cũ.
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
  const setEncCookie = (on) => {
    document.cookie = `fimll_enc=${on ? "1" : ""}; path=/; max-age=${on ? 31536000 : 0}; samesite=strict${location.protocol === "https:" ? "; secure" : ""}`;
  };
  const encOn = () => document.cookie.split(/;\s*/).includes("fimll_enc=1");
  const encWanted = () => ls.get("fimll:enc") !== "0" && ls.get("fimll:encFail") !== "1" && !sessionStorage.getItem("fimll:encOff");
  function encSetup() {
    if (!navigator.serviceWorker?.controller || !encWanted()) { setEncCookie(false); return; }
    fetch("/__sw/enc", { cache: "no-store" }).then((r) => setEncCookie(r.headers.get("x-sw-enc") === "1")).catch(() => setEncCookie(false));
  }
  encSetup();
  // Phim liên kết ngoài không đi qua máy chủ → phát thẳng, không mã hoá
  const mediaSrc = (m, url) => (m.storageName === "Liên kết" ? url + (url.includes("?") ? "&" : "?") + "plain=1"
    : m.lite && url === m.video && dataSaver() ? url + (url.includes("?") ? "&" : "?") + "lite=1" : url); // tiết kiệm dữ liệu: bản 720p
  const plainSrc = (url) => (url.includes("plain=1") ? url : url.replace(/(#.*)?$/, (h) => (url.split("#")[0].includes("?") ? "&" : "?") + "plain=1" + (h || "")));

  // Chống tải phim: không cho menu nhấn giữ / chuột phải trên video (có mục "Tải video xuống", "Lưu video")
  document.addEventListener("contextmenu", (e) => { if (e.target.closest?.("video, .vp, .billboard")) e.preventDefault(); });
  document.addEventListener("dragstart", (e) => { if (e.target.closest?.("video")) e.preventDefault(); });
  document.addEventListener("change", (e) => {
    if (!e.target.matches?.("[data-follow-all]")) return;
    if (e.target.checked !== isFollowing("*")) toggleFollow("*", "mọi phim mới").finally(paintPushCard);
  });

  // Trang đăng nhập: nút hiện / ẩn mật khẩu
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-login-eye]");
    if (!b) return;
    const inp = b.parentElement.querySelector("input");
    const show = inp.type === "password";
    inp.type = show ? "text" : "password";
    b.innerHTML = icon(show ? "eyeoff" : "eye");
    b.setAttribute("aria-label", show ? "Ẩn mật khẩu" : "Hiện mật khẩu");
    inp.focus();
  });

  // ---------- Cài ứng dụng (PWA) ----------
  const appInstalled = () => !!navigator.standalone || matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches;
  let installEvt = null;
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; });
  addEventListener("appinstalled", () => { installEvt = null; toast("Đã cài Net & Chill — mở từ biểu tượng trên màn hình chính để xem toàn màn hình", { type: "party" }); });
  const isIOS = () => /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  // ---------- Trang Tải ứng dụng ----------
  // Phiên bản + dung lượng lấy từ app/version.json (cập nhật cùng lúc với app/NetChill*.apk; ứng dụng cũng đọc file này để báo bản mới)
  let appInfo = null;
  const loadAppInfo = () => appInfo ? Promise.resolve(appInfo) : fetch("app/version.json", { cache: "no-cache" }).then((r) => r.json()).then((j) => (appInfo = j)).catch(() => null);
  const isSwitch = () => /Nintendo|Switch|icosa|\bnx\b/i.test(navigator.userAgent);
  function renderDownload() {
    const ua = navigator.userAgent;
    // Trình duyệt gốc của Switch (Atmosphère / NetChill.nro) → gợi ý bản .nro; Switch chạy Android → bản APK Switch
    const pick = /NintendoBrowser|NetChillNX/i.test(ua) ? "nro" : isSwitch() ? "switch" : /Android/i.test(ua) ? "android" : "web";
    const installed = appInstalled();
    const card = (id, ic, name, sub, feats, action) => `
      <article class="dl-card${pick === id ? " pick" : ""}" data-dl="${id}">
        ${pick === id ? `<span class="dl-pick">${icon("star")} Gợi ý cho máy này</span>` : ""}
        <div class="dl-ico">${icon(ic)}</div>
        <h2>${name}</h2>
        <p class="muted">${sub}</p>
        <ul>${feats.map((f) => `<li>${icon("check")}<span>${f}</span></li>`).join("")}</ul>
        ${action}
      </article>`;
    // Phiên bản + giờ cập nhật của từng file (app/version.json: updated = mốc ms lúc đưa file lên)
    const when = (ms) => { const d = new Date(ms), p2 = (n) => String(n).padStart(2, "0"); return `${p2(d.getHours())}:${p2(d.getMinutes())} · ${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`; };
    const fileMeta = (file) => {
      const ver = file.endsWith(".nro") ? appInfo?.nro?.version : appInfo?.version, at = appInfo?.updated?.[file];
      return ver || at ? `<p class="dl-meta">${ver ? `Bản <b>${ver}</b>` : ""}${ver && at ? " · " : ""}${at ? `cập nhật ${when(at)}` : ""}</p>` : "";
    };
    const apk = (file, label = "Tải APK") => `<a class="btn btn-red dl-btn" href="app/${file}" download>${icon("download")} ${label}<small data-dl-size="${file}">${appInfo?.size?.[file] ? ` · ${appInfo.size[file]}` : ""}</small></a>${fileMeta(file)}`;
    app.innerHTML = `
      <div class="page dl-page">
        <section class="dl-hero">
          <img src="icons/icon-192.png" alt="" width="84" height="84" />
          <h1>Net & Chill trên mọi màn hình</h1>
          <p class="muted">Xem phim mượt hơn, toàn màn hình, nhận thông báo tập mới — chọn bản hợp với máy của bạn.</p>
          <span class="dl-ver"${appInfo ? "" : " hidden"}>Ứng dụng Android ${appInfo?.version || ""} · Switch ${appInfo?.nro?.version || ""}</span>
        </section>
        <div class="dl-grid">
          ${card("android", "phone", "Android", "Điện thoại · máy tính bảng · TV box", [
            "Tải phim về xem khi không có mạng", "Thông báo tập mới kể cả khi đóng app",
            "Điều khiển bằng remote Android TV", "Chế độ đêm, hình trong hình"], apk("NetChill.apk"))}
          ${card("switch", "gamepad", "Switch · LineageOS", "Switch chạy Android (LineageOS)", [
            "Joy‑Con: A phát/dừng · L/R tua 30s · ZR tập tiếp", "Luôn màn ngang, cầm tay hay cắm dock đều không gián đoạn",
            "Nhẹ RAM, tối đa 1080p — mát máy, ít giật", "Văng app tự gửi báo lỗi để sửa nhanh"],
            apk("NetChill-Switch.apk") + `<button class="dl-link" data-dl-copy="app/NetChill-Switch.apk">${icon("link")} Sao chép link mở trên Switch</button>`)}
          ${card("nro", "gamepad", "Switch · Atmosphère", "Hệ điều hành gốc của Switch · Homebrew Menu", [
            "Giao diện kiểu TV với poster thật: Xem tiếp, Mới cập nhật, Phim bộ, Phim lẻ", "Đăng nhập một lần trong app, mở phim không phải gõ lại",
            "Không cần cài Android, không cần khoá Nintendo", "Tự cập nhật ngay trong app (nút +) — chỉ chép file lần đầu",
            "Chép vào thẻ nhớ: <b>/switch/NetChill.nro</b>",
            "Mở Homebrew Menu bằng cách <b>giữ R khi mở một game</b> (trình duyệt cần chế độ này)"], apk("NetChill.nro", "Tải .nro"))}
          ${card("web", "expand", "Ứng dụng web", "iPhone · iPad · máy tính · mọi trình duyệt", [
            "Không cần tải file, cài trong 1 chạm", "Toàn màn hình, không còn thanh trình duyệt",
            "Luôn là bản mới nhất"],
            installed ? `<button class="btn btn-gray dl-btn" disabled>${icon("check")} Đã cài trên máy này</button>`
              : `<button class="btn btn-red dl-btn" data-install-app>${icon("plus")} Cài ngay</button>`)}
        </div>
        <section class="dl-steps">
          <h2>Cài file APK</h2>
          <ol>
            <li><b>Tải file</b><span class="muted">Bấm “Tải APK” ở bản bạn chọn.</span></li>
            <li><b>Mở file vừa tải</b><span class="muted">Nếu máy hỏi, cho phép “Cài ứng dụng không rõ nguồn”.</span></li>
            <li><b>Cài đè lên bản cũ</b><span class="muted">Không cần gỡ — đăng nhập và phim đã tải vẫn giữ nguyên.</span></li>
          </ol>
        </section>
      </div>`;
    if (!appInfo) loadAppInfo().then((j) => { if (j && currentPage === "download") renderDownload(); });
    app.querySelector("[data-dl-copy]")?.addEventListener("click", (e) => {
      const url = new URL(e.currentTarget.dataset.dlCopy, location.href).href;
      navigator.clipboard?.writeText(url).then(() => toast("Đã sao chép đường dẫn"), () => prompt("Sao chép đường dẫn:", url));
    });
  }

  async function installApp() {
    if (appInstalled()) { toast("Bạn đang dùng ứng dụng Net & Chill rồi"); return; }
    if (installEvt) {
      installEvt.prompt();
      const r = await installEvt.userChoice.catch(() => null);
      if (r?.outcome === "accepted") installEvt = null;
      return;
    }
    openModal(`<div class="form-pad install-help">
      <h2>${icon("download")} Cài ứng dụng Net & Chill</h2>
      <p class="muted">Mở từ biểu tượng trên màn hình chính: xem phim toàn màn hình, tự xoay ngang, không còn thanh trình duyệt và dòng
        “vuốt xuống để thoát chế độ toàn màn hình”.</p>
      ${isIOS() ? `<ol><li>Mở trang này bằng <b>Safari</b></li><li>Bấm nút <b>Chia sẻ</b> ${icon("share")} ở thanh dưới</li>
          <li>Chọn <b>Thêm vào MH chính</b> → <b>Thêm</b></li></ol>`
        : `<ol><li>Mở trang này bằng <b>Chrome</b></li><li>Bấm <b>⋮</b> ở góc trên bên phải</li>
          <li>Chọn <b>Cài đặt ứng dụng</b> (hoặc <b>Thêm vào màn hình chính</b>)</li></ol>`}
      <div class="btns"><button class="btn btn-gray btn-sm" data-close>Đã hiểu</button></div></div>`, { narrow: true });
  }
  // Mời cài trong trình phát: một băng nhỏ có nút Cài
  function installTip() {
    const page = document.getElementById("player");
    if (!page || page.querySelector(".install-tip")) return;
    page.insertAdjacentHTML("beforeend", `<div class="install-tip">${icon("download")}<span>Cài ứng dụng để xem toàn màn hình, không còn dòng
      “vuốt xuống để thoát”</span><button class="btn btn-white btn-sm" data-install>Cài</button><button class="vp-ic" data-install-close aria-label="Đóng">${icon("close")}</button></div>`);
    const tip = page.querySelector(".install-tip");
    tip.addEventListener("click", (e) => {
      e.stopPropagation();
      if (e.target.closest("[data-install]")) installApp();
      tip.remove();
    });
    setTimeout(() => tip.remove(), 15000);
  }

  // ---------- "Tối nay xem gì?" — AI chọn phim trong kho ----------
  const PICK_CHIPS = ["Vui vẻ, nhẹ nhàng", "Gay cấn, hồi hộp", "Xem cùng gia đình", "Lãng mạn", "Trinh thám phá án", "Khóc cạn nước mắt", "Ngắn, xem nhanh", "Phim Hàn hay"];
  function aiPickDialog() {
    openModal(`
      <form class="form-pad ai-pick" id="ai-pick-form">
        <h2>${icon("spark")} Tối nay xem gì?</h2>
        <p class="muted small">Nói tâm trạng hoặc điều bạn muốn — AI chọn 3 phim hợp nhất trong kho Net & Chill.</p>
        <div class="ai-pick-row"><input name="q" maxlength="300" placeholder="vd: muốn xem gì vui vui, không quá dài" autocomplete="off" />
          <button class="btn btn-red btn-sm">${icon("search")} Chọn</button></div>
        <div class="ai-chips">${PICK_CHIPS.map((c) => `<button type="button" class="chip" data-pick-chip="${esc(c)}">${esc(c)}</button>`).join("")}</div>
        <div class="ai-pick-out" aria-live="polite"></div>
      </form>`, { narrow: true });
    setTimeout(() => document.querySelector("#ai-pick-form input")?.focus(), 50);
  }
  async function runAiPick(q) {
    const out = document.querySelector(".ai-pick-out");
    if (!out) return;
    out.innerHTML = `<div class="vp-recap-load"><i></i><i></i><i></i><span>AI đang lục kho phim…</span></div>`;
    try {
      const r = await Cloud.send("/api/account/ai/pick", { q, kids: P.isKids() });
      const picks = r.picks.map((p) => ({ ...p, m: p.series ? catalog().find((x) => x.show && x.title.toLowerCase() === p.series.toLowerCase()) : byId("u-" + p.id) })).filter((p) => p.m);
      out.innerHTML = picks.length ? picks.map(({ m, reason }) => `
        <div class="ai-pick-item">
          <div ${bgAttr({ ...m, poster: m.vposter || m.poster }, "ai-pick-poster")}></div>
          <div class="ai-pick-info"><b>${esc(m.title)}</b><small class="muted">${[m.year, m.genres?.filter((g) => !NEUTRAL.includes(g)).slice(0, 2).join(", ")].filter(Boolean).join(" · ")}</small>
            <p>${esc(reason)}</p>
            <div class="btns"><a class="btn btn-white btn-sm" href="${playHref(m)}" data-close>${icon("play")} Xem</a>
              <a class="btn btn-gray btn-sm" href="#/title/${encodeURIComponent(m.id)}" data-close>${icon("info")} Thông tin</a></div></div>
        </div>`).join("") : `<p class="muted">Chưa tìm được phim hợp — thử nói khác đi nhé.</p>`;
    } catch (e) { out.innerHTML = `<p class="form-error">${esc(e.message)}</p>`; }
  }
  document.addEventListener("submit", async (e) => {
    if (e.target.id === "az-pin-form") { e.preventDefault(); azPinSave(e.target); return; }
    if (e.target.id === "az-lock-form") {
      e.preventDefault();
      const f = e.target, btn = f.querySelector("button"), pin = f.elements.pin.value.trim();
      if (!pin) return;
      btn.disabled = true;
      try { await Cloud.send("/api/account/adult/verify", { pin }); azMark(Date.now()); route(); }
      catch (err) {
        f.querySelector("#az-pin-err").textContent = err.message;
        f.classList.remove("shake"); void f.offsetWidth; f.classList.add("shake");
        f.elements.pin.value = ""; f.elements.pin.focus(); btn.disabled = false;
      }
      return;
    }
    if (e.target.id !== "ai-pick-form") return;
    e.preventDefault();
    const q = e.target.elements.q.value.trim();
    if (q) runAiPick(q);
  });

  // ---------- Theo dõi phim & thông báo đẩy ----------
  let follows = null; // Set (chữ thường): tên bộ phim, "*" = mọi phim mới, "v:<id>" = phim lẻ sắp chiếu
  const fkey = (k) => String(k).toLowerCase();
  async function loadFollows(force = false) {
    if (!Cloud.authed()) return (follows = new Set());
    if (follows && !force) return follows;
    try { follows = new Set((await Cloud.call("/api/account/follows")).map(fkey)); } catch { follows ||= new Set(); }
    paintFollowBtns();
    return follows;
  }
  const isFollowing = (k) => !!follows?.has(fkey(k));
  const followBtn = (k, label, cls = "act") => `<button class="${cls}${isFollowing(k) ? " on" : ""}" data-follow="${esc(k)}" data-follow-label="${esc(label)}"
      aria-pressed="${isFollowing(k)}">${icon("bell")}<span>${isFollowing(k) ? "Đang theo dõi" : cls === "act" ? "Theo dõi" : "Nhắc tôi"}</span></button>`;
  function paintFollowBtns() {
    document.querySelectorAll("[data-follow]").forEach((b) => {
      const on = isFollowing(b.dataset.follow);
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
      const sp = b.querySelector("span"); if (sp) sp.textContent = on ? "Đang theo dõi" : b.classList.contains("act") ? "Theo dõi" : "Nhắc tôi";
    });
  }
  const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const b64uToU8 = (x) => { x = x.replace(/-/g, "+").replace(/_/g, "/"); return Uint8Array.from(atob(x + "===".slice((x.length + 3) % 4)), (c) => c.charCodeAt(0)); };
  async function pushState() {
    if (!pushSupported()) return isIOS() && !appInstalled() ? "ios-tab" : "unsupported";
    if (Notification.permission === "denied") return "denied";
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    return sub && Notification.permission === "granted" ? "on" : "off";
  }
  async function enablePush() {
    if (!pushSupported()) throw new Error(isIOS() && !appInstalled() ? "Trên iPhone: cài ứng dụng (Chia sẻ → Thêm vào MH chính) rồi bật thông báo trong ứng dụng." : "Trình duyệt này không hỗ trợ thông báo đẩy.");
    if (await Notification.requestPermission() !== "granted") throw new Error("Bạn chưa cho phép thông báo — bật lại trong cài đặt trình duyệt.");
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToU8((await Cloud.call("/api/account/push/key")).key) });
    await Cloud.send("/api/account/push", { endpoint: sub.endpoint });
  }
  async function disablePush() {
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    if (!sub) return;
    await Cloud.send("/api/account/push/remove", { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  async function toggleFollow(k, label) {
    await loadFollows();
    const on = !isFollowing(k);
    await Cloud.send("/api/account/follows", { series: k, on });
    on ? follows.add(fkey(k)) : follows.delete(fkey(k));
    paintFollowBtns();
    if (!on) { toast(`Đã bỏ theo dõi “${label}”`); return; }
    try {
      if (await pushState() !== "on") await enablePush();
      toast(`Đã theo dõi “${label}” — có tập mới sẽ báo về máy này`, { type: "party" });
    } catch (e) { toast(`Đã theo dõi “${label}” (báo trong mục Thông báo). ${e.message}`); }
  }

  // ---------- Lịch chiếu (phim / tập hẹn giờ công chiếu) ----------
  const sched = { list: null, at: 0 };
  async function loadSchedule(force = false) {
    if (!Cloud.authed()) return [];
    if (!force && sched.list && Date.now() - sched.at < 60_000) return sched.list;
    try { sched.list = await Cloud.call("/api/account/schedule"); sched.at = Date.now(); } catch { sched.list ||= []; }
    return sched.list;
  }
  const countdown = (t) => {
    const s = Math.max(0, Math.floor((t - Date.now()) / 1000)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    return s <= 0 ? "Đang lên sóng" : d ? `Còn ${d} ngày ${h} giờ` : h ? `Còn ${h} giờ ${m} phút` : `Còn ${m} phút ${s % 60} giây`;
  };
  const schedName = (it) => (it.series ? `${it.series} · Tập ${it.episode ?? "?"}` : it.title);
  const schedKey = (it) => (it.series ? it.series : "v:" + it.id);
  function upcomingCard(it) {
    return `<a class="card tall upcoming" href="#/schedule" aria-label="${esc(schedName(it))}">
      <div class="thumb${it.thumb ? " lazy" : " noimg"}" ${it.thumb ? `data-bg="${esc(it.thumb)}"` : `data-hue style="--hue:${hueOf(schedName(it))}"`}>
        <span class="card-new soon">${icon("clock")} ${new Date(it.at).toLocaleString("vi-VN", { weekday: "short", hour: "2-digit", minute: "2-digit" })}</span>
        <div class="card-label">${esc(schedName(it))}<small data-countdown="${it.at}">${countdown(it.at)}</small></div>
      </div></a>`;
  }
  let schedTick;
  function tickCountdowns() {
    clearInterval(schedTick);
    schedTick = setInterval(() => {
      const els = document.querySelectorAll("[data-countdown]");
      if (!els.length) { clearInterval(schedTick); return; }
      let due = false;
      els.forEach((el) => { const t = Number(el.dataset.countdown); el.textContent = countdown(t); if (t <= Date.now()) due = true; });
      // Vừa tới giờ công chiếu → tải lại danh sách phim để tập mới hiện ra
      if (due) { clearInterval(schedTick); setTimeout(() => Cloud.refresh().then(() => { sched.at = 0; rerender(); }).catch(() => {}), 4000); }
    }, 1000);
  }
  // Sổ tay ngoại ngữ (ChillX): câu thoại & từ vựng đã lưu khi học qua phim, tra từ điển bất kỳ, chế độ ôn tập che nghĩa
  let nbTab = "words", nbLevel = "all";
  async function renderNotebook() {
    if (!Cloud.authed()) { location.replace("#/login/" + encodeURIComponent("#/notebook")); return; }
    // Hiện ngay bằng dữ liệu lần trước, tải bản mới ngầm và chỉ vẽ lại khi có thay đổi
    const mine = nbData?.user === Cloud.user()?.username ? nbData : null;
    if (mine) paintNotebook(); else app.innerHTML = skeleton(3);
    const shown = mine ? JSON.stringify([mine.list, mine.words]) : null;
    let list = [], words = [];
    try { [list, words] = await Promise.all([Cloud.call("/api/account/phrases"), Cloud.call("/api/account/vocab")]); }
    catch (err) { if (!shown && currentPage === "notebook") app.innerHTML = `<div class="page"><p class="muted">${esc(err.message)}</p></div>`; return; }
    nbData = { user: Cloud.user()?.username, list, words };
    if (currentPage !== "notebook") return;
    const busy = typing() || app.querySelector(".nb-result:not([hidden]), .nb-card:not([hidden])");
    if (JSON.stringify([list, words]) !== shown && !(shown && busy)) paintNotebook();
  }
  let nbData = null;
  function paintNotebook() {
    const { list, words } = nbData;
    const quiz = store.get("fimll:nbQuiz", false);
    const band = (lv) => { const x = String(lv || "").toUpperCase(); return /^A/.test(x) ? "a" : /^B1/.test(x) ? "b1" : /^B2/.test(x) ? "b2" : /^C/.test(x) ? "c" : "x"; };
    const LV = [["all", "Tất cả"], ["a", "A1–A2"], ["b1", "B1"], ["b2", "B2"], ["c", "C1–C2 · IELTS 7+"]];
    const shown = () => words.filter((w) => nbLevel === "all" || band(w.data.level) === nbLevel);
    const wordRow = (w) => `
      <div class="nb-item nb-word" data-vid="${esc(w.id)}">
        <button class="nb-say" data-say-id="${esc(w.id)}" aria-label="Nghe phát âm">🔊</button>
        <div class="nb-text"><span class="nb-wline"><b lang="${esc(w.lang)}">${esc(w.word)}</b>
          ${w.data.ipa?.uk ? `<small class="muted">${esc(w.data.ipa.uk)}</small>` : w.data.reading ? `<small class="muted">${esc(w.data.reading)}</small>` : ""}
          ${w.data.level ? `<span class="dict-lv lv-${esc(String(w.data.level).replace(/\W/g, "").toLowerCase())}">${esc(w.data.level)}</span>` : ""}</span>
          <span class="nb-vi">${esc(w.data.context?.vi || w.data.senses?.[0]?.vi || "")}</span>
          ${w.sentence ? `<small class="muted nb-sent">“${esc(w.sentence)}”${w.video ? ` <a href="#/watch/u-${esc(w.video)}?t=${Math.max(0, Math.floor((w.t || 0) - 1))}">${icon("play")} xem câu này</a>` : ""}</small>` : ""}
          <div class="nb-card" hidden></div></div>
        <button class="moment-del" data-vocab-del="${esc(w.id)}" aria-label="Xoá từ">${icon("close")}</button>
      </div>`;
    app.innerHTML = `
      <div class="page nb-page${quiz ? " quiz" : ""}">
        <div class="page-head"><h1>Sổ tay ngoại ngữ</h1>
          <label class="toggle-row nb-quiz"><span>Ôn tập (che nghĩa)</span><input type="checkbox" data-nb-quiz ${quiz ? "checked" : ""} /></label></div>
        <p class="muted" style="max-width:760px">Học ngoại ngữ qua phim <span class="chillx-pill">${icon("spark")}ChillX</span> — trong trình phát, mở <b>⋮ › Học ngoại ngữ qua phim</b>:
          phụ đề song ngữ, bấm vào <b>từ bất kỳ</b> để tra từ điển (phiên âm Anh–Mỹ, nghĩa trong câu, collocation, từ đồng nghĩa để paraphrase IELTS), lưu từ & câu hay.</p>
        <div class="seg nb-tabs">
          <button data-nb-tab="words" aria-selected="${nbTab === "words"}">Từ vựng <small>${words.length}</small></button>
          <button data-nb-tab="lines" aria-selected="${nbTab === "lines"}">Câu thoại <small>${list.length}</small></button>
        </div>
        ${nbTab === "words" ? `
          <form class="nb-search" data-nb-search>
            <input name="q" placeholder="Tra từ điển: nhập một từ tiếng Anh, Hàn, Nhật, Trung…" autocomplete="off" maxlength="40" />
            <select name="lang">${[["en", "Anh"], ["ko", "Hàn"], ["ja", "Nhật"], ["zh", "Trung"], ["th", "Thái"], ["fr", "Pháp"]].map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select>
            <button class="btn btn-red btn-sm">Tra</button>
          </form>
          <div class="nb-result" hidden></div>
          ${words.length ? `<div class="chips nb-levels">${LV.map(([k, l]) => `<button class="chip${nbLevel === k ? " active" : ""}" data-nb-level="${k}">${l}</button>`).join("")}</div>
            <div class="nb-list">${shown().map(wordRow).join("") || `<p class="muted">Chưa có từ ở cấp độ này.</p>`}</div>`
          : `<div class="nt-empty big">${icon("cc")}<b>Chưa có từ nào</b><small>Bấm vào một từ khi xem phim ở chế độ học, hoặc tra ở ô trên, rồi bấm “Lưu từ”.</small></div>`}`
        : list.length ? `<div class="nb-list">${list.map((p) => `
          <div class="nb-item" data-nb="${esc(p.id)}">
            <a class="nb-play" href="#/watch/u-${esc(p.video)}?t=${Math.max(0, Math.floor(p.t - 1))}" aria-label="Xem lại câu này">${icon("play")}</a>
            <div class="nb-text"><b lang="${esc(p.lang || "")}">${esc(p.src)}</b>${p.vi ? `<span class="nb-vi">${esc(p.vi)}</span>` : ""}
              <small class="muted">${esc(p.title || "")} · ${fmtTime(p.t)}</small></div>
            <button class="moment-del" data-nb-del="${esc(p.id)}" aria-label="Xoá câu">${icon("close")}</button>
          </div>`).join("")}</div>`
          : `<div class="nt-empty big">${icon("cc")}<b>Chưa có câu nào</b><small>Lưu câu thoại hay khi xem phim ở chế độ học ngoại ngữ.</small></div>`}
      </div>`;
    const pg = app.querySelector(".nb-page");
    let found = null;
    pg.addEventListener("change", (e) => { if (e.target.matches("[data-nb-quiz]")) { store.set("fimll:nbQuiz", e.target.checked); pg.classList.toggle("quiz", e.target.checked); } });
    pg.querySelector("[data-nb-search]")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target, q = f.q.value.trim(), box = pg.querySelector(".nb-result");
      if (!q) return;
      box.hidden = false;
      box.innerHTML = `<div class="vp-recap-load"><i></i><i></i><i></i><span>Đang tra “${esc(q)}”…</span></div>`;
      try {
        found = await Cloud.send("/api/account/dict", { word: q, lang: f.lang.value });
        box.innerHTML = dictCardHtml(found, { saved: words.some((w) => w.word === found.word && w.lang === found.lang) });
      } catch (err) { box.innerHTML = `<p class="vp-recap-err">${esc(err.message)}</p>`; }
    });
    pg.addEventListener("click", async (e) => {
      const t = e.target;
      if (t.closest("[data-nb-tab]")) { nbTab = t.closest("[data-nb-tab]").dataset.nbTab; paintNotebook(); return; }
      if (t.closest("[data-nb-level]")) { nbLevel = t.closest("[data-nb-level]").dataset.nbLevel; paintNotebook(); return; }
      const del = t.closest("[data-nb-del], [data-vocab-del]");
      if (del) {
        const path = del.dataset.nbDel ? `/api/account/phrases/${del.dataset.nbDel}` : `/api/account/vocab/${del.dataset.vocabDel}`;
        try {
          await Cloud.send(path, {}, "DELETE"); del.closest(".nb-item").remove();
          if (del.dataset.nbDel) nbData.list = nbData.list.filter((x) => x.id !== del.dataset.nbDel);
          else nbData.words = nbData.words.filter((x) => x.id !== del.dataset.vocabDel);
        } catch (err) { toast(err.message); }
        return;
      }
      const sayId = t.closest("[data-say-id]");
      if (sayId) { const w = words.find((x) => x.id === sayId.dataset.sayId); if (w) sayWord({ ...w.data, word: w.word, lang: w.lang }); return; }
      const say = t.closest("[data-say]");
      if (say) {
        const card = say.closest(".dict"), w = words.find((x) => x.word === card?.dataset.dictWord);
        sayWord(card?.closest(".nb-result") ? found : w ? { ...w.data, word: w.word, lang: w.lang } : found, say.dataset.say);
        return;
      }
      if (t.closest("[data-dict-close]")) { const c = t.closest(".nb-result, .nb-card"); c.hidden = true; return; }
      if (t.closest("[data-dict-save]") && found) {
        try {
          await Cloud.send("/api/account/vocab", { word: found.word, lang: found.lang });
          toast(`Đã lưu “${found.word}” vào sổ từ vựng`); renderNotebook();
        } catch (err) { toast(err.message, { error: true }); }
        return;
      }
      const vi = t.closest(".nb-vi");
      if (vi && pg.classList.contains("quiz")) { vi.classList.toggle("show"); return; }
      // Bấm vào từ đã lưu → mở mục từ đầy đủ
      const row = t.closest(".nb-word");
      if (row && !t.closest("a, .nb-card")) {
        const w = words.find((x) => x.id === row.dataset.vid), card = row.querySelector(".nb-card");
        if (card.hidden) card.innerHTML = dictCardHtml({ ...w.data, word: w.word, lang: w.lang }, { saved: true });
        card.hidden = !card.hidden;
      }
    });
  }
  async function renderSchedule() {
    if (!Cloud.authed()) { location.replace("#/login/" + encodeURIComponent("#/schedule")); return; }
    if (!sched.list) app.innerHTML = skeleton(4);
    const [list] = await Promise.all([loadSchedule(true), loadFollows()]);
    if (currentPage !== "schedule") return;
    const dayKey = (t) => new Date(t).toDateString();
    const label = (t) => {
      const d = new Date(t), today = new Date(), tm = new Date(Date.now() + 86_400_000);
      return d.toDateString() === today.toDateString() ? "Hôm nay" : d.toDateString() === tm.toDateString() ? "Ngày mai"
        : d.toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit" });
    };
    const groups = [];
    for (const it of list) { const k = dayKey(it.at); if (groups[groups.length - 1]?.k !== k) groups.push({ k, t: it.at, items: [] }); groups[groups.length - 1].items.push(it); }
    app.innerHTML = `
      <div class="page sched-page">
        <div class="page-head"><h1>Lịch chiếu</h1><div class="btns">${Cloud.canEdit() && !P.isKids() ? `<a class="btn btn-red btn-sm" href="#/premiere">${icon("plus")} Đăng phim hẹn giờ</a>` : ""}<a class="btn btn-gray btn-sm" href="#/notices">${icon("bell")} Cài đặt thông báo</a></div></div>
        <p class="muted" style="max-width:720px">Tập mới và phim sắp công chiếu. Bấm <b>Nhắc tôi</b> để được báo về máy ngay khi lên sóng.</p>
        ${groups.length ? groups.map((g) => `
          <h2 class="section">${esc(label(g.t))}</h2>
          <div class="sched-list">${g.items.map((it) => `
            <div class="sched-item">
              <div class="sched-thumb${it.thumb ? " lazy" : " noimg"}" ${it.thumb ? `data-bg="${esc(it.thumb)}"` : `data-hue style="--hue:${hueOf(schedName(it))}"`}></div>
              <div class="sched-info">
                <span class="sched-time">${icon("clock")} ${new Date(it.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}${it.vip ? ` <b class="vp-cx">ChillX</b>` : ""}</span>
                <b>${esc(schedName(it))}</b>${it.series && it.title && it.title !== `Tập ${it.episode}` ? `<small class="muted">${esc(it.title)}</small>` : ""}
                <small class="sched-cd" data-countdown="${it.at}">${countdown(it.at)}</small>
              </div>
              ${followBtn(schedKey(it), it.series || it.title, "btn btn-gray btn-sm sched-follow")}
            </div>`).join("")}</div>`).join("")
          : `<div class="nt-empty big">${icon("clock")}<b>Chưa có lịch chiếu</b><small>Khi có tập mới được hẹn giờ công chiếu, lịch sẽ hiện ở đây.</small></div>`}
      </div>`;
    tickCountdowns();
  }

  // Bảng thông báo đẩy (đầu trang Thông báo)
  async function paintPushCard() {
    const box = document.getElementById("push-card");
    if (!box) return;
    const [st] = await Promise.all([pushState(), loadFollows()]);
    const list = [...(follows || [])].filter((k) => k !== "*" && !k.startsWith("v:"));
    const shows = list.map((k) => catalog().find((m) => m.show && fkey(m.title) === k)?.title || k);
    const txt = { on: "Đang bật trên máy này", off: "Chưa bật trên máy này", denied: "Trình duyệt đang chặn thông báo — bật lại trong cài đặt trình duyệt",
      unsupported: "Trình duyệt này không hỗ trợ thông báo đẩy", "ios-tab": "Trên iPhone: cài ứng dụng (Chia sẻ → Thêm vào MH chính) rồi mở từ đó để nhận thông báo" }[st];
    box.innerHTML = `
      <div class="push-head">${icon("bell")}<div><b>Thông báo về máy</b><small class="muted">${txt}</small></div>
        ${st === "on" ? `<button class="btn btn-gray btn-sm" data-push-test>Gửi thử</button><button class="btn btn-gray btn-sm" data-push-off>Tắt</button>`
          : st === "off" ? `<button class="btn btn-red btn-sm" data-push-on>Bật thông báo</button>` : st === "ios-tab" ? `<button class="btn btn-gray btn-sm" data-install-app>Cài ứng dụng</button>` : ""}</div>
      <label class="switch-row push-all"><span>Báo cả khi có <b>phim mới</b> bất kỳ (không chỉ bộ đang theo dõi)</span>
        <input type="checkbox" data-follow-all ${isFollowing("*") ? "checked" : ""} /><span class="switch"></span></label>
      <div class="push-follows"><small class="muted">Đang theo dõi:</small> ${shows.length ? shows.map((n) => `<button class="chip on" data-follow="${esc(n)}" data-follow-label="${esc(n)}" title="Bấm để bỏ theo dõi">${esc(n)} ×</button>`).join("")
        : `<small class="muted">chưa có — bấm <b>Theo dõi</b> ở trang bộ phim</small>`}</div>`;
  }

  const PERKS = [
    ["spark", "Nãy giờ có gì? — AI tóm tắt", "Lỡ ngủ gật hay lướt điện thoại? Bấm một nút, AI kể lại 5 / 10 phút vừa qua hoặc tóm tắt tập trước — tuyệt đối không spoil phần sau. Chỉ có ở Net & Chill."],
    ["cc", "Học ngoại ngữ qua phim", "Phụ đề song ngữ 4 kiểu (có che nghĩa để tự kiểm tra), bảng lời thoại cả phim, nghe lại / chậm / lặp từng câu, bấm từ bất kỳ để tra từ điển chuẩn IELTS, lưu từ & câu vào sổ tay. Chỉ có ở Net & Chill."],
    ["chat", "Nói theo — AI chấm phát âm", "Đọc to câu thoại của diễn viên, AI nghe và chấm điểm từng từ: xanh là chuẩn, đỏ là cần luyện. Nghe lại giọng mình so với bản gốc."],
    ["list", "Chép chính tả qua phim", "Phim tự dừng sau mỗi câu để bạn gõ lại những gì nghe được, chấm ngay từng từ và tính độ chính xác cả buổi học."],
    ["cc", "Phụ đề AI tiếng Việt", "Phim chưa có phụ đề? AI tự nghe lời thoại và dịch sang tiếng Việt (Hàn, Trung, Anh, Nhật…)."],
    ["lock", "Phim & tập độc quyền", "Xem phim độc quyền ChillX và xem sớm tập mới trước mọi người."],
    ["chat", "Huy hiệu trong bình luận", "Tên vàng và huy hiệu ChillX bên cạnh mọi bình luận của bạn."],
    ["star", "Lưu khoảnh khắc & thống kê", "Lưu mốc thời gian yêu thích trong phim để xem lại; thống kê thời gian xem, thể loại, chuỗi ngày xem."],
    ["speed", "Tốc độ phát tới 3x", "Thêm mức 2.5x và 3x trong trình phát để xem nhanh."],
    ["user", "Tối đa 8 hồ sơ", "Thêm hồ sơ cho cả nhà — tài khoản thường tối đa 5 hồ sơ."],
    ["image", "Màu giao diện riêng", "Đổi màu chủ đạo của web cho từng hồ sơ: vàng, tím, xanh, hồng…"],
    ["spark", "Huy hiệu ChillX", "Huy hiệu và viền vàng quanh ảnh đại diện ở trang Tài khoản."],
  ];
  const vnd = (n) => Number(n).toLocaleString("vi-VN") + "đ";
  const dateVi = (t) => new Date(t).toLocaleDateString("vi-VN");
  const daysLeft = (t) => Math.max(0, Math.ceil((t - Date.now()) / 86_400_000));
  const ORDER_ST = { pending: "Chờ thanh toán", paid: "Đã thanh toán", cancelled: "Đã huỷ" };
  let cxInfo = null, cxPoll = null;
  const stopCxPoll = () => { clearTimeout(cxPoll); cxPoll = null; };

  // Coin: 1 Coin = 1đ; hiện gọn kiểu 29K
  const kfmt = (n) => (n >= 1000 && n % 1000 === 0 ? (n / 1000).toLocaleString("vi-VN") + "K" : Number(n).toLocaleString("vi-VN"));
  const coin = `<i class="coin" aria-label="Coin">C</i>`;
  // Thẻ người dùng: ảnh, tên, trạng thái ChillX, số dư Coin
  function cxUserCard(i, { history = false } = {}) {
    const a = P.active();
    const status = Cloud.canEdit() ? "Quản Trị Viên — luôn có ChillX" : i.chillxLife ? "Bạn đang là thành viên ChillX vĩnh viễn"
      : i.chillxUntil ? `ChillX còn hạn đến ${dateVi(i.chillxUntil)} · còn ${daysLeft(i.chillxUntil)} ngày` : "Bạn đang là thành viên miễn phí";
    return `
      <section class="cx-user">
        ${a ? pfp(a, "cx-avatar" + (i.chillx ? " gold" : "")) : `<span class="cx-avatar">${icon("user")}</span>`}
        <div class="cx-user-info">
          <b>${esc(a?.name || Cloud.user()?.username || "")}${i.chillx ? ` <span class="chillx-pill">${icon("spark")}ChillX</span>` : ""}</b>
          <span class="muted">${status}</span>
          ${i.wallet !== false ? `<span class="cx-bal">${icon("wallet")} Số dư <b>${Number(i.balance || 0).toLocaleString("vi-VN")}</b> ${coin}
            ${history ? `<a href="#/wallet/history" class="cx-link">Xem lịch sử nạp ${icon("right")}</a>` : `<a href="#/wallet" class="cx-nap">${icon("plus")} Nạp</a>`}</span>` : ""}
        </div>
      </section>`;
  }

  // Dữ liệu ChillX / ví: nhớ trên máy (theo tài khoản) để bấm vào là hiện ngay, rồi cập nhật ngầm từ máy chủ
  const cxKey = (k) => `fimll:cx:${Cloud.user()?.username || "?"}:${k}`;
  const cxMem = {}, cxLoading = {};
  const cxCached = (k) => (cxMem[cxKey(k)] ??= store.get(cxKey(k), null));
  function cxFetch(k) {
    const key = cxKey(k);
    return (cxLoading[key] ||= Cloud.call(k === "info" ? "/api/account/chillx" : "/api/account/wallet")
      .then((v) => { cxMem[key] = v; store.set(key, v); if (k === "wallet") queueMicrotask(paintBell); return v; })
      .finally(() => { cxLoading[key] = null; }));
  }
  // Tải trước khi mở trang Tài khoản / chạm vào mục ChillX, Nạp Coin
  function prefetchCx() {
    if (!Cloud.authed() || P.isKids()) return;
    cxFetch("info").catch(() => {});
    if (!Cloud.user()?.owner) cxFetch("wallet").catch(() => {});
  }
  // Trạng thái mới nhất của tài khoản (sau khi nạp / mua) đè lên dữ liệu đã nhớ
  const withMe = (i) => {
    const u = Cloud.user();
    return i && u ? { ...i, chillx: u.chillx, chillxLife: u.chillxLife, chillxUntil: u.chillxUntil, balance: u.balance ?? i.balance } : i;
  };
  const typing = () => { const a = document.activeElement; return !!(a && app.contains(a) && a.matches("input, textarea") && a.value); };
  const cxSkeleton = () => `<div class="page account chillx-page"><div class="cx-skel"></div><div class="cx-skel tall"></div><div class="cx-skel tall"></div></div>`;
  // Vẽ ngay bằng dữ liệu đã nhớ, tải bản mới ngầm và chỉ vẽ lại khi có thay đổi
  async function cxShow(page, keys, paint) {
    stopCxPoll();
    const pick = () => { if (keys.includes("info")) cxInfo = withMe(cxCached("info")); if (keys.includes("wallet")) walletInfo = cxCached("wallet"); };
    pick();
    const ready = keys.every((k) => cxCached(k));
    let shown = null;
    if (ready) { paint(); shown = JSON.stringify([cxInfo, walletInfo]); } else app.innerHTML = cxSkeleton();
    try { await Promise.all(keys.map(cxFetch)); }
    catch (err) { if (!ready && currentPage === page) app.innerHTML = `<div class="page account"><p class="empty">${esc(err.message)}</p></div>`; return; }
    if (currentPage !== page) return;
    pick();
    if (JSON.stringify([cxInfo, walletInfo]) !== shown && !(shown && typing())) paint();
  }

  function renderChillx() {
    if (!Cloud.authed()) { location.replace("#/login/" + encodeURIComponent("#/chillx")); return; }
    cxShow("chillx", ["info"], paintChillx);
  }
  function paintChillx() {
    const i = cxInfo, on = i.chillx, admin = Cloud.canEdit();
    const cur = store.get(accentKey(), ACCENTS[0][0]);
    const canBuy = !admin && !i.chillxLife && i.wallet;
    app.innerHTML = `
      <div class="page account chillx-page">
        <h1 class="cx-title">Tài khoản Chill<b>X</b></h1>
        <p class="cx-sub">Sở hữu tài khoản ChillX để nhận nhiều quyền lợi và tăng trải nghiệm xem phim.</p>
        ${cxUserCard(i)}
        ${canBuy && i.plans.length ? `
        <h2 class="cx-big">${on ? "Gia hạn tài khoản ChillX" : "Nâng cấp tài khoản ChillX ngay bây giờ"}</h2>
        <div class="cx-plans">${i.plans.map((p) => `
          <div class="cx-plan">
            <b class="cx-pm">${p.months} tháng</b>
            <div class="cx-price">${p.original ? `<s>${kfmt(p.original)}</s>` : ""}<strong>${kfmt(p.price)}</strong>${coin}${p.off ? `<em>Giảm ${p.off}%</em>` : ""}</div>
            <ul>${PERKS.map(([, t]) => `<li>${icon("check")}${t}</li>`).join("")}</ul>
            <button class="cx-choose" data-cx-choose="${p.months}">Chọn ${icon("up")}</button>
          </div>`).join("")}
        </div>` : ""}
        ${i.wallet ? `<a class="cx-gift-link" href="#/giftcode">${icon("gift")} Có giftcode? Đổi quà tại đây ${icon("right")}</a>` : ""}
        ${!on && !i.plans.length ? (i.chillxReq ? `<div class="cx-wait"><b>Đã gửi yêu cầu</b> — chờ Quản Trị Viên duyệt (${dateVi(i.chillxReq)}).
            <button class="acc-pill" data-chillx-req="0">Huỷ yêu cầu</button></div>`
          : `<p class="muted">Chưa mở bán gói. Bạn có thể <button class="link-btn" data-chillx-req="1">gửi yêu cầu nâng cấp</button> tới Quản Trị Viên.</p>`) : ""}
        <h2 class="section">Quyền lợi ChillX</h2>
        <div class="acc-list cx-perks">
          ${PERKS.map(([ic, t, d]) => `<div class="acc-item">${icon(ic)}<span><b>${t}</b><small>${d}</small></span>${on ? `<i class="cx-ok">${icon("check")}</i>` : `<i class="cx-lock">${icon("lock")}</i>`}</div>`).join("")}
        </div>
        ${on && P.active() ? `
        <h2 class="section">Màu giao diện <small class="muted">· hồ sơ ${esc(P.active().name)}, trên thiết bị này</small></h2>
        <div class="cx-colors">${ACCENTS.map(([c, n]) => `
          <button class="cx-color${c === cur ? " on" : ""}" style="--c:${c}" data-accent="${c}" aria-pressed="${c === cur}"><i></i><span>${n}</span></button>`).join("")}
        </div>` : ""}
        ${admin ? `<p style="margin-top:20px"><a class="btn btn-gold btn-sm" href="#/chillx-admin">${icon("gear")} Cài đặt nạp Coin, giá gói, đơn hàng &amp; giftcode</a></p>` : ""}
      </div>`;
  }

  // Ô nhập giftcode (ChillX hoặc Coin) — mục riêng #/giftcode
  const redeemBox = () => `
    <section class="cx-gift">
      <span class="cx-gift-ic">${icon("gift")}</span>
      <p class="cx-gift-label">Nhập giftcode của bạn</p>
      <form class="cx-redeem" id="cx-redeem">
        <input name="code" required maxlength="20" placeholder="CHX-XXXX-XXXX" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-label="Giftcode" />
        <button class="acc-pill gold">Đổi quà</button>
      </form>
      <p class="form-error" id="cx-redeem-error"></p>
      <ul class="cx-gift-how">
        <li>${icon("spark")}<span><b>Giftcode ChillX</b> — cộng thêm tháng sử dụng ChillX, nối tiếp hạn đang có.</span></li>
        <li>${icon("wallet")}<span><b>Giftcode Coin</b> — cộng Coin vào ví để mua / gia hạn gói.</span></li>
        <li>${icon("gift")}<span><b>Phiếu trải nghiệm</b> — dùng thử ChillX miễn phí vài ngày (mỗi tài khoản một phiếu, dùng khi chưa có ChillX).</span></li>
        <li>${icon("lock")}<span>Mỗi giftcode dùng được một lần. Nhập sai 10 lần sẽ tạm khoá 15 phút.</span></li>
      </ul>
    </section>`;
  function renderRedeem() {
    if (!Cloud.authed()) { location.replace("#/login/" + encodeURIComponent("#/giftcode")); return; }
    if (Cloud.user()?.owner) { location.replace("#/chillx"); return; }
    cxInfo = withMe(cxCached("info"));
    paintRedeem();
    cxFetch("info").then(() => { if (currentPage === "giftcode" && !typing()) { cxInfo = withMe(cxCached("info")); paintRedeem(); } }).catch(() => {});
  }
  // Tính năng ChillX để dùng thử bằng phiếu trải nghiệm
  const TRIAL_PERKS = [["spark", "Nãy giờ có gì? — AI tóm tắt đoạn vừa xem"], ["cc", "Phụ đề AI tiếng Việt"], ["lock", "Phim độc quyền & xem sớm tập mới"], ["star", "Lưu khoảnh khắc & thống kê xem phim"],
    ["speed", "Tốc độ phát tới 3x"], ["chat", "Huy hiệu vàng trong bình luận"], ["image", "Màu giao diện riêng"]];
  let giftHistory = null;
  function paintRedeem() {
    app.innerHTML = `
      <div class="page account chillx-page">
        <h1 class="cx-title">Gift<b>code</b></h1>
        <p class="cx-sub">Nhận giftcode từ Quản Trị Viên (quà tặng, sự kiện, mua ngoài…) rồi nhập vào đây để đổi quà.</p>
        ${cxInfo ? cxUserCard(cxInfo) : ""}
        ${redeemBox()}
        <div id="gift-history">${giftHistoryHtml()}</div>
      </div>`;
    if (!giftHistory) Cloud.call("/api/account/giftcodes").then((h) => {
      giftHistory = h;
      const box = document.getElementById("gift-history");
      if (box) box.innerHTML = giftHistoryHtml();
    }).catch(() => {});
  }
  const giftHistoryHtml = () => (giftHistory?.length ? `
    <h2 class="section">Giftcode đã đổi</h2>
    <div class="acc-list cx-orders">${giftHistory.map((g) => `
      <div class="acc-item">${icon("gift")}<span><b class="cx-code">${esc(g.code)}</b><small>${new Date(g.at).toLocaleString("vi-VN")}</small></span>
          <em class="cx-amt in">${g.kind === "trial" ? `Phiếu trải nghiệm ${g.days} ngày` : [g.months ? `+${g.months} tháng ChillX` : "", g.days ? `+${g.days} ngày ChillX` : "", g.coins ? `+${kfmt(g.coins)} Coin` : ""].filter(Boolean).join(" · ")}</em></div>`).join("")}
    </div>` : "");
  // Đổi quà thành công: hộp chúc mừng kèm phần thưởng
  function giftWon(r) {
    if (r.kind === "trial") {
      openModal(`
        <div class="form-pad gift-won">
          <div class="gw-burst">${Array.from({ length: 14 }, (_, i) => `<i style="--a:${i * 26}deg;--d:${(i % 4) * 60}ms"></i>`).join("")}<span class="cx-gift-ic">${icon("gift")}</span></div>
          <h2>Đã kích hoạt phiếu trải nghiệm!</h2>
          <section class="voucher">
            <div class="voucher-left">
              <span class="voucher-tag">PHIẾU TRẢI NGHIỆM · <span class="nowrap">${esc(r.code)}</span></span>
              <b class="voucher-title">ChillX <em>${r.days} ngày</em></b>
              <ul>${TRIAL_PERKS.map(([ic, txt]) => `<li>${icon(ic)}${txt}</li>`).join("")}</ul>
            </div>
            <div class="voucher-right"><strong>${r.days}</strong><small>ngày<br />dùng thử</small></div>
          </section>
          <p class="muted small">Hết hạn ${dateVi(r.chillxUntil)}. Thích thì gia hạn bằng Coin ở trang ChillX.</p>
          <div class="btns" style="justify-content:center"><a class="cx-agree inline" href="#/chillx">${icon("spark")} Khám phá ChillX</a>
            <button class="cx-close inline" data-close>Đóng</button></div>
        </div>`, { narrow: true });
      return;
    }
    const rows = [
      r.months || r.days ? `<div class="gw-row">${icon("spark")}<span><b>+${[r.months ? `${r.months} tháng` : "", r.days ? `${r.days} ngày` : ""].filter(Boolean).join(" ")} ChillX</b><small>Hết hạn ${dateVi(r.chillxUntil)}</small></span></div>` : "",
      r.coins ? `<div class="gw-row">${icon("wallet")}<span><b>+${r.coins.toLocaleString("vi-VN")} Coin</b><small>Số dư: ${(r.balance ?? 0).toLocaleString("vi-VN")} Coin</small></span></div>` : "",
    ].join("");
    openModal(`
      <div class="form-pad gift-won">
        <div class="gw-burst">${Array.from({ length: 14 }, (_, i) => `<i style="--a:${i * 26}deg;--d:${(i % 4) * 60}ms"></i>`).join("")}<span class="cx-gift-ic">${icon("gift")}</span></div>
        <h2>Đổi quà thành công!</h2>
        <p class="muted">Giftcode <b class="cx-code">${esc(r.code)}</b></p>
        ${rows}
        <div class="btns" style="justify-content:center;margin-top:16px">
          ${r.months || r.days ? `<a class="cx-agree inline" href="#/chillx">${icon("spark")} Xem quyền lợi ChillX</a>` : `<a class="cx-agree inline" href="#/chillx">Dùng Coin mua ChillX</a>`}
          <button class="cx-close inline" data-close>Đóng</button></div>
      </div>`, { narrow: true });
  }

  // Chọn gói → xác nhận (ngày bắt đầu / hết hạn) → trừ Coin; thiếu Coin → mời đi nạp
  async function cxChoose(months) {
    let p = cxInfo?.plans.find((x) => x.months === months);
    if (!p) return;
    // Số dư trên máy có thể cũ (vừa nạp xong): thấy thiếu thì hỏi lại máy chủ trước khi báo "Coin không đủ"
    if ((cxInfo.balance || 0) < p.price) {
      try { await Promise.all([cxFetch("info"), Cloud.refreshMe()]); } catch {}
      cxInfo = withMe(cxCached("info"));
      p = cxInfo?.plans.find((x) => x.months === months) || p;
      if ((cxInfo.balance || 0) < p.price) return cxNoCoin(p.price - (cxInfo.balance || 0));
    }
    const start = Math.max(Date.now(), cxInfo.chillxUntil || 0);
    openModal(`
      <div class="form-pad cx-confirm">
        <h2>Xác nhận</h2>
        <p>Bạn đang chọn gói <b>${months} tháng</b> (${kfmt(p.price)} ${coin})</p>
        <p class="muted">Bắt đầu: ${dateVi(start)} · Hết hạn: ${dateVi(start + months * 30 * 86_400_000)}</p>
        <p class="muted small">Số dư sau khi mua: ${(cxInfo.balance - p.price).toLocaleString("vi-VN")} ${coin}</p>
        <button class="cx-agree" data-cx-agree="${months}">${icon("check")} Đồng ý</button>
        <button class="cx-close" data-close>Đóng</button>
      </div>`, { narrow: true });
  }
  function cxNoCoin(missing) {
    openModal(`
      <div class="form-pad cx-confirm">
        <span class="cx-coin-big">C</span>
        <h2>Coin không đủ</h2>
        <p class="muted">Nạp thêm Coin vào ví để nâng cấp / gia hạn tài khoản${missing ? ` (còn thiếu ${missing.toLocaleString("vi-VN")} Coin)` : ""}.</p>
        <div class="btns" style="justify-content:center"><a class="cx-agree inline" href="#/wallet">Đi đến trang nạp ${icon("right")}</a>
          <button class="cx-close inline" data-close>Đóng</button></div>
      </div>`, { narrow: true });
  }

  // ----- Nạp Coin -----
  let walletInfo = null, walletPack = null;
  const ORDER_KIND = (o) => (o.kind === "topup" ? `Nạp ${kfmt(o.amount)} Coin` : `ChillX ${o.months} tháng`);
  function renderWallet(sub) {
    if (!Cloud.authed()) { location.replace("#/login/" + encodeURIComponent("#/wallet")); return; }
    if (Cloud.user()?.owner) { location.replace("#/chillx"); return; }
    cxShow("wallet", ["wallet", "info"], () => paintWallet(sub));
  }
  function paintWallet(sub) {
    const w = { ...walletInfo, balance: Cloud.user()?.balance ?? walletInfo.balance };
    if (sub === "history") {
      app.innerHTML = `
        <div class="page account chillx-page">
          <h1 class="cx-title">Lịch sử ví</h1>
          ${cxUserCard({ ...cxInfo, balance: w.balance })}
          <h2 class="section">Giao dịch Coin</h2>
          ${w.tx.length ? `<div class="acc-list cx-orders">${w.tx.map((t) => `
            <div class="acc-item"><span><b>${esc(t.note || t.kind)}</b><small>${new Date(t.created).toLocaleString("vi-VN")} · số dư ${t.balance.toLocaleString("vi-VN")}</small></span>
              <em class="cx-amt ${t.amount > 0 ? "in" : "out"}">${t.amount > 0 ? "+" : "−"}${Math.abs(t.amount).toLocaleString("vi-VN")}</em></div>`).join("")}</div>`
            : `<p class="muted">Chưa có giao dịch nào.</p>`}
          ${w.orders.length ? `<h2 class="section">Đơn nạp</h2><div class="acc-list cx-orders">${w.orders.map((o) => `
            <div class="acc-item"><span><b>${ORDER_KIND(o)} · ${vnd(o.amount)}</b><small>${new Date(o.created).toLocaleString("vi-VN")} · mã ${o.code}</small></span>
              <em class="cx-st ${o.status}">${ORDER_ST[o.status] || o.status}</em></div>`).join("")}</div>` : ""}
          <p style="margin-top:18px"><a class="acc-pill" href="#/wallet">${icon("back")} Về trang nạp</a></p>
        </div>`;
      return;
    }
    const pending = w.orders.find((o) => o.status === "pending" && o.qr);
    if (!w.packs.includes(walletPack)) walletPack = w.packs[0] ?? null;
    app.innerHTML = `
      <div class="page account chillx-page">
        <h1 class="cx-title">Nạp Coin vào tài khoản</h1>
        ${cxUserCard({ ...cxInfo, balance: w.balance }, { history: true })}
        ${pending ? payBox(pending) : !w.pay ? `<p class="empty">Quản Trị Viên chưa bật nạp Coin.</p>` : `
        <h2 class="cx-step"><span>Bước 1:</span> Chọn gói Coin thích hợp</h2>
        <div class="cx-packs">${w.packs.map((n) => `
          <button class="cx-pack${n === walletPack ? " on" : ""}" data-cx-pack="${n}" aria-pressed="${n === walletPack}">
            <b>Gói ${kfmt(n)} ${coin}</b><small>${n.toLocaleString("vi-VN")} vnđ</small><i class="cx-radio">${n === walletPack ? icon("check") : ""}</i>
          </button>`).join("")}
        </div>
        ${walletPack ? `<p class="cx-chosen">Bạn đang chọn gói <b>Gói ${kfmt(walletPack)}</b> ${coin} với giá <b>${walletPack.toLocaleString("vi-VN")} vnđ</b>.</p>` : ""}
        <h2 class="cx-step"><span>Bước 2:</span> Chọn phương thức thanh toán</h2>
        <div class="cx-method">
          <div class="cx-method-head">${icon("bank")}<span><b>Chuyển khoản ngân hàng (VietQR)</b>
            <small>${esc(w.pay.bank)} · ${w.pay.auto ? "Coin được cộng tự động sau vài giây" : "Quản Trị Viên xác nhận rồi cộng Coin"}</small></span></div>
          <button class="cx-method-btn" data-cx-topup ${walletPack ? "" : "disabled"}>Chọn</button>
        </div>`}
        <a class="cx-gift-link" href="#/giftcode">${icon("gift")} Có giftcode? Đổi quà tại đây ${icon("right")}</a>
        <section class="cx-what">
          ${icon("spark")}
          <div><b>Coin là gì?</b>
            <p>Với Coin, bạn có thể nâng cấp tài khoản lên ChillX để dùng phụ đề AI tiếng Việt, “Nãy giờ có gì?” (AI tóm tắt đoạn vừa xem), phát nhanh tới 3x, thêm hồ sơ và đổi màu giao diện.
              1 Coin = 1đ. Coin chỉ dùng trong Net &amp; Chill và không đổi lại thành tiền. Chúc bạn xem phim vui vẻ!</p></div>
        </section>
      </div>`;
    if (pending) pollOrder(pending.id);
  }

  // Hộp thanh toán: mã VietQR + thông tin chuyển khoản; tự kiểm tra trạng thái đơn
  function payBox(o) {
    const copy = (v, label) => `<button class="cx-copy" data-copy="${esc(String(v))}" title="Sao chép">${esc(label ?? String(v))} ${icon("link")}</button>`;
    return `
      <section class="cx-pay" data-order="${o.id}">
        <h2>${o.kind === "topup" ? `Nạp ${kfmt(o.amount)} Coin` : `Thanh toán ChillX ${o.months} tháng`}</h2>
        <div class="cx-pay-body">
          <img class="cx-qr" src="${esc(o.qr)}" alt="Mã VietQR chuyển khoản ${vnd(o.amount)}" width="280" height="280" />
          <dl>
            <dt>Ngân hàng</dt><dd>${esc(o.bank)}</dd>
            <dt>Số tài khoản</dt><dd>${copy(o.account)}</dd>
            <dt>Chủ tài khoản</dt><dd>${esc(o.name)}</dd>
            <dt>Số tiền</dt><dd>${copy(o.amount, vnd(o.amount))}</dd>
            <dt>Nội dung</dt><dd>${copy(o.content)}</dd>
          </dl>
        </div>
        <p class="cx-pay-note">Quét mã bằng ứng dụng ngân hàng — số tiền và nội dung đã điền sẵn. <b>Giữ nguyên nội dung “${esc(o.content)}”</b> để hệ thống nhận ra đơn.</p>
        <p class="cx-pay-status"><span class="cx-dot"></span>${o.auto ? "Đang chờ tiền về… trang sẽ tự cập nhật khi thanh toán xong." : "Đang chờ Quản Trị Viên xác nhận đã nhận tiền…"}</p>
        <button class="acc-pill" data-cx-cancel="${o.id}">Huỷ đơn</button>
      </section>`;
  }
  function pollOrder(id) {
    stopCxPoll();
    const page = currentPage;
    const tick = async () => {
      if (currentPage !== page) return;
      if (document.hidden) { cxPoll = setTimeout(tick, 5000); return; }
      try {
        const o = await Cloud.call(`/api/account/chillx/order/${id}`);
        if (o.status === "paid") {
          await Cloud.refreshMe().catch(() => {});
          toast(o.kind === "topup" ? `🎉 Đã nạp ${(o.credited || o.amount).toLocaleString("vi-VN")} Coin vào ví` : `🎉 Đã kích hoạt ChillX ${o.months} tháng`);
          return page === "wallet" ? renderWallet() : renderChillx();
        }
        if (o.status !== "pending") return page === "wallet" ? renderWallet() : renderChillx();
      } catch {}
      cxPoll = setTimeout(tick, 4000);
    };
    cxPoll = setTimeout(tick, 4000);
  }

  // ----- Quản trị: thanh toán, đơn hàng, mã kích hoạt -----
  // Trang quản trị: "chillx-admin" = thanh toán + đơn hàng; "giftcode-admin" = Giftcode
  async function renderChillxAdmin() {
    if (!Cloud.canEdit()) { location.replace("#/chillx"); return; }
    const page = currentPage, gift = page === "giftcode-admin";
    // Vẽ ngay bằng dữ liệu lần trước (bấm vào là hiện), tải bản mới ngầm rồi chỉ vẽ lại khi có thay đổi
    let shown = null;
    if (cxAdminCache) { paintCxAdmin(cxAdminCache, gift); shown = JSON.stringify(cxAdminCache); }
    else if (!document.querySelector(".cx-admin")) app.innerHTML = cxSkeleton();
    let a;
    try { a = await (cxAdminLoading ||= Cloud.call("/api/chillx").finally(() => { cxAdminLoading = null; })); }
    catch (err) { if (!shown && currentPage === page) app.innerHTML = `<div class="page"><p class="empty">${esc(err.message)}</p></div>`; return; }
    cxAdminCache = a;
    if (currentPage !== page) return;
    if (JSON.stringify(a) !== shown && !(shown && typing())) paintCxAdmin(a, gift);
  }
  let cxAdminCache = null, cxAdminLoading = null;
  const prefetchCxAdmin = () => { if (Cloud.canEdit() && !cxAdminLoading) cxAdminLoading = Cloud.call("/api/chillx").then((a) => (cxAdminCache = a)).finally(() => { cxAdminLoading = null; }); };
  function paintCxAdmin(a, gift) {
    const p = a.pay;
    const pend = a.orders.filter((o) => o.status === "pending");
    const tabs = `<div class="chips cx-tabs"><a class="chip${gift ? "" : " active"}" href="#/chillx-admin">${icon("wallet")} Thanh toán &amp; đơn hàng${pend.length ? ` (${pend.length})` : ""}</a>
      <a class="chip${gift ? " active" : ""}" href="#/giftcode-admin">${icon("gift")} Giftcode</a></div>`;
    if (gift) return giftAdmin(a, tabs);
    app.innerHTML = `
      <div class="page cx-admin">
        <div class="page-head"><h1>ChillX &amp; thanh toán</h1><a class="btn btn-gray btn-sm" href="#/users">Quản lý tài khoản</a></div>
        ${tabs}
        <section class="cx-card">
          <h2>Nạp Coin qua chuyển khoản (VietQR) ${p.enabled ? `<span class="role-pill chillx">Đang bật</span>` : `<span class="role-pill locked">Chưa bật</span>`}</h2>
          <form id="cx-pay-form" class="cx-pay-form">
            <label class="field"><span>Ngân hàng</span><select name="bank" class="select">
              <option value="">— Chọn ngân hàng —</option>
              ${a.banks.map(([b, n]) => `<option value="${b}"${b === p.bank ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
            <label class="field"><span>Số tài khoản</span><input name="account" value="${esc(p.account)}" maxlength="30" inputmode="numeric" /></label>
            <label class="field"><span>Tên chủ tài khoản</span><input name="name" value="${esc(p.name)}" maxlength="60" placeholder="NGUYEN VAN A" /></label>
            <label class="field"><span>Gói nạp Coin (đồng, cách nhau dấu phẩy · 1 Coin = 1đ)</span>
              <input name="packs" value="${p.packs.join(", ")}" placeholder="20000, 50000, 100000, 200000, 500000" /></label>
            <div class="field"><span>Giá gói ChillX bằng Coin (để trống = không bán gói đó)</span>
              <div class="cx-price-grid">${a.plans.map((m) => `<label><small>${m} tháng</small>
                <input name="price${m}" type="number" min="0" step="1000" value="${p.prices[m] || ""}" placeholder="0" /></label>`).join("")}</div></div>
            <label class="field"><span>Tự kích hoạt khi tiền về — khoá API webhook SePay ${p.sepaySecret ? `<span class="role-pill chillx">Cố định (Secret SEPAY_KEY)</span>` : p.sepay ? `<span class="role-pill chillx">Đã có</span>` : ""}</span>
              <input name="sepayKey" type="password" autocomplete="off" placeholder="${p.sepaySecret ? "Đang dùng khoá cố định trên Cloudflare — không cần nhập" : p.sepay ? "Để trống = giữ khoá cũ · gõ - để xoá" : "Không bắt buộc"}" />
              <small>Đăng ký <a href="https://sepay.vn" target="_blank" rel="noopener"><u>SePay</u></a> (miễn phí), liên kết tài khoản ngân hàng ở trên →
                Tích hợp WebHooks → URL <code class="cx-code">${esc(a.webhook)}</code>, kiểu chứng thực <b>API Key</b>, rồi dán khoá vào đây.
                Không dùng SePay thì bạn xác nhận đơn bằng tay ở danh sách bên dưới.</small></label>
            <p class="form-error" id="cx-pay-error"></p>
            <div class="btns"><button class="btn btn-red btn-sm">Lưu cài đặt thanh toán</button></div>
          </form>
        </section>
        <section class="cx-card">
          <h2>Đơn hàng ${pend.length ? `<span class="acc-badge gold">${pend.length} chờ</span>` : ""}</h2>
          ${a.orders.length ? `<div class="cx-table">${a.orders.map((o) => `
            <div class="cx-row">
              <span><b>${esc(o.username)}</b><small>${new Date(o.created).toLocaleString("vi-VN")} · ${o.code}${o.via ? ` · ${o.via === "sepay" ? "tự động" : "xác nhận tay"}` : ""}</small></span>
              <span>${ORDER_KIND(o)}<small>${vnd(o.amount)}${o.credited && o.credited !== o.amount ? ` · nhận ${vnd(o.credited)}` : ""}</small></span>
              <em class="cx-st ${o.status}">${ORDER_ST[o.status] || o.status}</em>
              <span class="btns">${o.status !== "paid" ? `<button class="btn btn-gold btn-sm" data-cx-confirm="${o.id}">Đã nhận tiền</button>` : ""}
                ${o.status === "pending" ? `<button class="btn btn-gray btn-sm" data-cx-admin-cancel="${o.id}">Huỷ</button>` : ""}</span>
            </div>`).join("")}</div>` : `<p class="muted">Chưa có đơn nào.</p>`}
        </section>
        </section>
      </div>`;
  }

  // ----- Giftcode (quản trị) -----
  let giftFilter = "all", giftType = "all";
  const giftTypeOf = (c) => (c.kind === "trial" ? "trial" : c.months || c.days ? "chillx" : "coin");
  const giftState = (c) => !c.active ? "off" : c.expires && c.expires < Date.now() ? "expired" : c.uses >= c.max ? "used" : "live";
  const GIFT_ST = { live: ["pending", "Đang hoạt động"], used: ["paid", "Đã dùng hết"], expired: ["cancelled", "Hết hạn"], off: ["cancelled", "Đã tắt"] };
  const giftReward = (c) => (c.kind === "trial" ? `Phiếu trải nghiệm · dùng thử ChillX ${c.days} ngày`
    : [c.months ? `ChillX ${c.months} tháng` : "", c.days ? `ChillX ${c.days} ngày` : "", c.coins ? `${kfmt(c.coins)} Coin` : ""].filter(Boolean).join(" + "));
  const giftTarget = (c) => (c.target === "new" ? "Chỉ tài khoản chưa từng có ChillX" : c.target === "user" ? `Riêng @${c.forUser || "?"}` : "Mọi người");
  function giftAdmin(a, tabs) {
    const counts = { all: a.codes.length, live: 0, used: 0, expired: 0, off: 0 };
    for (const c of a.codes) counts[giftState(c)]++;
    const list = a.codes.filter((c) => (giftFilter === "all" || giftState(c) === giftFilter) && (giftType === "all" || giftTypeOf(c) === giftType));
    const redeemed = a.codes.reduce((n, c) => n + c.uses, 0);
    app.innerHTML = `
      <div class="page cx-admin">
        <div class="page-head"><h1>Giftcode</h1><a class="btn btn-gray btn-sm" href="#/users">Quản lý tài khoản</a></div>
        ${tabs}
        <div class="ck-summary">
          <div><b>${a.codes.length}</b><small>giftcode</small></div>
          <div class="ok"><b>${counts.live}</b><small>đang hoạt động</small></div>
          <div><b>${redeemed}</b><small>lượt đã đổi</small></div>
          <div class="warn"><b>${counts.used + counts.expired}</b><small>hết lượt / hết hạn</small></div>
        </div>
        <section class="cx-card">
          <h2>${icon("gift")} Tạo giftcode</h2>
          <form id="cx-code-form" class="gift-form" data-kind="chillx">
            <div class="field gift-kinds"><span>Loại giftcode</span>
              <div class="seg">
                <label><input type="radio" name="gkind" value="chillx" checked /><b>${icon("spark")} ChillX</b></label>
                <label><input type="radio" name="gkind" value="coin" /><b>${icon("wallet")} Coin</b></label>
                <label><input type="radio" name="gkind" value="trial" /><b>${icon("gift")} Phiếu trải nghiệm</b></label>
              </div>
              <small data-for="trial">Dùng thử ChillX miễn phí. Mỗi tài khoản chỉ dùng được <b>một</b> phiếu trải nghiệm, và chỉ khi chưa có ChillX.</small></div>
            <label class="field"><span>Mã</span>
              <input name="code" maxlength="24" placeholder="Để trống = tạo ngẫu nhiên (CHX-… / phiếu trải nghiệm: TRY-…) · hoặc tự đặt, vd TET2027" autocapitalize="characters" autocomplete="off" /></label>
            <label class="field"><span>Số lượng mã (khi tạo ngẫu nhiên)</span><input name="count" type="number" min="1" max="50" value="1" /></label>
            <label class="field" data-for="chillx"><span>Thời hạn ChillX</span>
              <select name="months" class="select">
                ${[1, 3, 7, 14].map((n) => `<option value="d${n}">+ ${n} ngày ChillX</option>`).join("")}
                ${[1, 3, 6, 12].map((m) => `<option value="${m}"${m === 1 ? " selected" : ""}>+ ${m} tháng ChillX</option>`).join("")}</select></label>
            <label class="field" data-for="chillx coin"><span><span data-for="chillx">Tặng kèm Coin (không bắt buộc)</span><span data-for="coin">Số Coin</span></span>
              <input name="coins" type="number" min="0" step="1000" placeholder="vd 50000" /></label>
            <label class="field" data-for="trial"><span>Thời gian dùng thử</span>
              <select name="trialDays" class="select">${[1, 3, 7, 14, 30].map((n) => `<option value="${n}"${n === 3 ? " selected" : ""}>Dùng thử ${n} ngày</option>`).join("")}</select></label>
            <label class="field"><span>Số lượt dùng (mỗi tài khoản 1 lần)</span><input name="max" type="number" min="1" max="100000" value="1" /></label>
            <label class="field"><span>Hết hạn (không bắt buộc)</span><input name="expires" type="date" min="${new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)}" /></label>
            <label class="field"><span>Ai được dùng</span>
              <select name="target" class="select"><option value="all">Mọi người</option><option value="new">Chỉ tài khoản chưa từng có ChillX</option>
                <option value="user">Riêng một tài khoản…</option></select></label>
            <label class="field" data-gift-user hidden><span>Tên đăng nhập được tặng</span><input name="username" maxlength="32" autocapitalize="none" placeholder="vd: me" /></label>
            <label class="field"><span>Ghi chú</span><input name="note" maxlength="80" placeholder="vd: Sự kiện Tết, tặng bạn A…" /></label>
            <p class="form-error" id="gift-error"></p>
            <div class="btns"><button class="btn btn-red btn-sm">${icon("plus")} Tạo giftcode</button></div>
          </form>
        </section>
        <div class="chips gift-filter">${[["all", "Mọi loại"], ["chillx", "ChillX"], ["coin", "Coin"], ["trial", "Phiếu trải nghiệm"]]
          .map(([k, l]) => `<button class="chip${giftType === k ? " active" : ""}" data-gift-type="${k}">${l} (${k === "all" ? a.codes.length : a.codes.filter((c) => giftTypeOf(c) === k).length})</button>`).join("")}</div>
        <div class="chips gift-filter">${[["all", "Tất cả"], ["live", "Đang hoạt động"], ["used", "Đã dùng hết"], ["expired", "Hết hạn"], ["off", "Đã tắt"]]
          .map(([k, l]) => `<button class="chip${giftFilter === k ? " active" : ""}" data-gift-filter="${k}">${l} (${counts[k]})</button>`).join("")}
          ${counts.live ? `<button class="chip" data-copy="${esc(a.codes.filter((c) => giftState(c) === "live").map((c) => c.code).join("\n"))}">${icon("link")} Sao chép mã đang hoạt động</button>` : ""}</div>
        ${list.length ? `<div class="gift-list">${list.map((c) => {
          const [cls, label] = GIFT_ST[giftState(c)];
          return `
          <div class="gift-card ${giftState(c)}${c.kind === "trial" ? " trial" : ""}">
            <div class="gift-top">
              <button class="gift-code" data-copy="${esc(c.code)}" title="Sao chép">${esc(c.code)} ${icon("link")}</button>
              <em class="cx-st ${cls}">${label}</em>
            </div>
            <div class="gift-meta">
              <span>${icon("gift")} ${giftReward(c)}</span>
              <span>${icon("user")} ${esc(giftTarget(c))}</span>
              <span>${icon("check")} ${c.uses}/${c.max} lượt</span>
              ${c.expires ? `<span>${icon("clock")} Hết hạn ${dateVi(c.expires)}</span>` : ""}
            </div>
            ${c.max > 1 ? `<div class="upload-bar"><i style="width:${Math.min(100, (c.uses / c.max) * 100)}%"></i></div>` : ""}
            ${c.note ? `<p class="muted small">${esc(c.note)}</p>` : ""}
            ${c.by.length ? `<details class="gift-by"><summary>${c.by.length} người đã dùng</summary>
              <ul>${c.by.slice(0, 50).map((x) => `<li><b>@${esc(x.name)}</b> · ${new Date(x.at).toLocaleString("vi-VN")}</li>`).join("")}</ul></details>` : ""}
            <div class="btns">
              <button class="btn btn-gray btn-sm" data-gift-toggle="${c.key}" data-on="${c.active ? 0 : 1}">${c.active ? "Tắt" : "Bật lại"}</button>
              <button class="btn btn-gray btn-sm" data-cx-del-code="${c.key}">${icon("trash")} Xoá</button>
            </div>
          </div>`;
        }).join("")}</div>` : `<p class="empty">${a.codes.length ? "Không có giftcode nào trong mục này." : "Chưa có giftcode nào. Giftcode dùng để tặng / bán ngoài, tổ chức sự kiện…: người nhận đổi ở Tài khoản → Giftcode."}</p>`}
      </div>`;
  }

  // ---------- Thống kê xem phim (độc quyền ChillX) ----------
  const fmtHours = (sec) => { if (sec > 0 && sec < 60) return "dưới 1 phút"; const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60); return h ? `${h} giờ ${m} phút` : `${m} phút`; };
  function renderStats() {
    const prog = getProgress(), watched = getWatched();
    const ids = [...new Set([...watched, ...Object.keys(prog)])];
    const items = ids.map((id) => [id, byId(id)]).filter(([, m]) => m);
    let total = 0;
    const genres = {}, countries = {}, shows = {};
    const SKIP = new Set(["Phim của tôi", "Phim bộ", "Phim lẻ"]);
    for (const [id, m] of items) {
      const e = prog[id];
      total += e ? Math.min(e.time, e.duration) : (watched.includes(id) ? m.seconds || 0 : 0);
      for (const g of m.genres || []) if (!SKIP.has(g)) genres[g] = (genres[g] || 0) + 1;
      for (const c of m.countries || []) countries[c] = (countries[c] || 0) + 1;
      if (m.showId) shows[m.showId] = (shows[m.showId] || 0) + 1;
    }
    const days = store.get(daysKey(), {});
    const last14 = Array.from({ length: 14 }, (_, i) => { const t = Date.now() - (13 - i) * 86_400_000; return [dayOf(t), new Date(t)]; });
    const peak = Math.max(60, ...last14.map(([k]) => days[k] || 0));
    // Chuỗi ngày xem: các ngày liền nhau xem ít nhất 1 phút (hôm nay chưa xem thì tính từ hôm qua)
    let streak = 0;
    for (let i = (days[dayOf()] || 0) >= 60 ? 0 : 1; i < 400 && (days[dayOf(Date.now() - i * 86_400_000)] || 0) >= 60; i++) streak++;
    const best = Object.entries(days).sort((a, b) => b[1] - a[1])[0];
    const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
    const hbars = (list) => { const max = Math.max(1, ...list.map(([, v]) => v)); return list.map(([k, v]) => `
      <div class="st-hrow" title="${esc(k)}: ${v}"><span>${esc(k)}</span><i><b style="width:${(v / max) * 100}%"></b></i><em>${v}</em></div>`).join(""); };
    const loves = Object.values(P.get("ratings", {})).filter((r) => r && !r.deleted && r.v >= 2).length;
    const locked = !Cloud.chillx();
    app.innerHTML = `
      <div class="page account st-page${locked ? " st-locked" : ""}">
        <h1 class="cx-title">Thống kê <b>xem phim</b></h1>
        <p class="cx-sub">Của hồ sơ ${esc(P.active()?.name || "này")} · <span class="chillx-pill">${icon("spark")}ChillX</span></p>
        <div class="st-body">
          <div class="ck-summary st-tiles">
            <div><b>${fmtHours(total)}</b><small>tổng thời gian xem</small></div>
            <div><b>${watched.filter((id) => byId(id)).length}</b><small>tập / phim đã xem hết</small></div>
            <div><b>${streak} ngày</b><small>chuỗi ngày xem liên tiếp</small></div>
            <div><b>${loves}</b><small>phim đã thích</small></div>
          </div>
          <section class="st-card">
            <h2>Thời gian xem 14 ngày qua <small class="muted">· trên thiết bị này</small></h2>
            <div class="st-bars" role="img" aria-label="Biểu đồ số phút xem mỗi ngày trong 14 ngày qua">
              ${last14.map(([k, d]) => { const v = days[k] || 0; return `
                <div class="st-bar" title="${d.toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" })}: ${Math.round(v / 60)} phút">
                  <i style="height:${v ? Math.max(4, (v / peak) * 100) : 0}%"></i><span>${d.getDate()}</span></div>`; }).join("")}
            </div>
            <p class="muted small">${best ? `Ngày xem nhiều nhất: ${new Date(best[0]).toLocaleDateString("vi-VN")} — ${fmtHours(best[1])}.` : "Bắt đầu xem phim để có số liệu theo ngày."}</p>
          </section>
          <div class="st-grid">
            <section class="st-card"><h2>Thể loại xem nhiều</h2>${Object.keys(genres).length ? hbars(top(genres, 6)) : `<p class="muted small">Chưa đủ dữ liệu.</p>`}</section>
            <section class="st-card"><h2>Quốc gia</h2>${Object.keys(countries).length ? hbars(top(countries, 5)) : `<p class="muted small">Chưa đủ dữ liệu.</p>`}</section>
          </div>
          <section class="st-card"><h2>Bộ phim cày nhiều nhất</h2>
            ${Object.keys(shows).length ? `<div class="st-shows">${top(shows, 5).map(([sid, n]) => { const sh = byId(sid); return sh ? `
              <a class="st-show" href="#/title/${encodeURIComponent(sid)}"><span ${bgAttr(sh, "st-thumb")}></span>
                <span><b>${esc(sh.title)}</b><small>${n}/${sh.episodes?.length || n} tập đã xem</small></span></a>` : ""; }).join("")}</div>`
              : `<p class="muted small">Chưa xem bộ phim nào.</p>`}
          </section>
        </div>
        ${locked ? `<div class="st-lock"><span class="cx-gift-ic">${icon("lock")}</span><h2>Tính năng độc quyền ChillX</h2>
          <p class="muted">Xem thời gian xem phim, thể loại yêu thích, chuỗi ngày xem và bộ phim bạn cày nhiều nhất.</p>
          <a class="cx-agree inline" href="#/chillx">${icon("spark")} Nâng cấp ChillX</a></div>` : ""}
      </div>`;
  }

  // Thông báo tập mới (trang riêng, mở từ Tài khoản)
  function renderNotices() {
    refreshNotices(true);
    const items = noticeItems();
    const read = store.get(readKey(), 0);
    const fresh = items.filter((n) => n.always || n.t > read), old = items.filter((n) => !(n.always || n.t > read));
    app.innerHTML = `
      <div class="page account nt-page">
        <div class="page-head"><h1>Thông báo</h1>${fresh.some((n) => !n.always) ? `<button class="btn btn-gray btn-sm" data-nt-read>${icon("check")} Đánh dấu đã đọc</button>` : ""}</div>
        ${Cloud.authed() && !P.isKids() ? `<section class="push-card" id="push-card"><p class="muted small">Đang tải…</p></section>` : ""}
        ${items.length ? `
          ${fresh.length ? `<h2 class="section">Mới</h2><div class="nt-list card">${fresh.map((n) => noticeHtml(n, read)).join("")}</div>` : ""}
          ${old.length ? `<h2 class="section">Trước đó</h2><div class="nt-list card">${old.map((n) => noticeHtml(n, read)).join("")}</div>` : ""}`
          : `<div class="nt-empty big">${icon("bell")}<b>Chưa có thông báo</b><small>Thêm bộ phim vào Danh sách để được báo khi có tập mới. Nạp Coin, mua gói hay giftcode cũng sẽ hiện ở đây.</small></div>`}
      </div>`;
  }

  // Phim đã bấm Thích / Rất thích
  function renderLiked() {
    const liked = catalog().filter((m) => ratingOf(m.id) >= 2).sort((x, y) => ratingOf(y.id) - ratingOf(x.id));
    app.innerHTML = `
      <div class="page">
        <div class="page-head"><h1>Yêu thích</h1></div>
        ${liked.length ? `<div class="grid">${liked.map(card).join("")}</div>`
          : `<p class="empty">Chưa có phim yêu thích. Bấm ${icon("thumbUp")} trên một bộ phim để thêm vào đây.</p>`}
      </div>`;
  }

  function renderPlayback() {
    const p = getPrefs();
    const row = (key, title, desc) => `
      <label class="toggle-row">
        <input type="checkbox" data-pref="${key}" ${p[key] ? "checked" : ""} />
        <span><b>${title}</b><br /><small class="muted">${desc}</small></span>
      </label>`;
    app.innerHTML = `
      <div class="page">
        <div class="page-head"><h1>Cài đặt phát</h1></div>
        <p class="muted" style="margin-top:-8px">Lưu riêng trên thiết bị này.</p>
        <div class="pref-list">
          ${row("autoNext", "Tự phát tập / phim tiếp theo", "Hết tập sẽ tự chuyển sang tập sau (5 giây) hoặc phim gợi ý (10 giây).")}
          ${row("previews", "Tự phát xem trước ở trang chủ", "Ảnh lớn đầu trang tự chạy một đoạn phim không tiếng sau vài giây (chỉ trên máy tính).")}
          ${row("mobileFullscreen", "Toàn màn hình khi xem trên điện thoại", "Vào xem là tự mở toàn màn hình và xoay ngang.")}
          ${row("autoSkipIntro", "Tự bỏ qua phần mở đầu", "Bộ phim đã đánh dấu mốc mở đầu sẽ tự nhảy qua, không cần bấm nút.")}
          <label class="toggle-row"><span><b>Tiết kiệm dữ liệu di động</b><br /><small class="muted">Phát bản 720p nhẹ (phim nào có), không tải trước phim,
            không tự phát xem trước. “Tự động” bật khi đang dùng 4G (Chrome Android); iPhone không báo được loại mạng → chọn “Luôn bật” khi ra ngoài.${dataSaver() ? " <b>Đang bật.</b>" : ""}</small></span>
            <select data-pref-select="dataSaver" class="select">${[["auto", "Tự động (4G)"], ["on", "Luôn bật"], ["off", "Tắt"]].map(([v, l]) =>
              `<option value="${v}"${(p.dataSaver || "auto") === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>
          <div class="toggle-row sub-look-row"><span><b>Phụ đề: cỡ chữ · phông · kiểu</b><br /><small class="muted">Áp dụng cho mọi phụ đề khi xem phim
            (đổi được cả trong trình phát và khung xem thử ở Kho sub).</small></span>${subLookHtml()}
            <div class="sub-sample"><div class="cue-layer" style="--vh:200px"><span>Câu lộ tẩy rồi nhé.</span></div></div></div>
        </div>
        <p class="muted" style="margin-top:24px">Phím tắt khi xem: Space phát/dừng · ← → tua 10 giây · ↑ ↓ âm lượng · F toàn màn hình ·
          M tắt tiếng · N tập tiếp · B tập trước · E danh sách tập · P hình trong hình · &lt; &gt; tốc độ.
          Z lấp đầy màn hình.<br />Điện thoại: chạm 2 lần vào nửa trái / phải để lùi / tới 10 giây · giữ ngón tay để xem nhanh 2x ·
          vuốt dọc bên phải chỉnh âm lượng, bên trái chỉnh độ sáng · nút 🔒 khoá cảm ứng.</p>
      </div>`;
    paintSubLook();
  }
  // Ảnh đại diện: cắt vuông 320px ngay trên máy (bỏ luôn thông tin vị trí trong ảnh), rồi gửi lên để kiểm duyệt
  async function squareAvatar(file) {
    if (file.size > 25 * 1024 * 1024) throw new Error("Ảnh quá lớn (tối đa 25 MB)");
    let bmp;
    try { bmp = await createImageBitmap(file); } catch { throw new Error("Không đọc được ảnh này, hãy chọn ảnh JPEG hoặc PNG"); }
    const side = Math.min(bmp.width, bmp.height), size = Math.min(320, side);
    const c = document.createElement("canvas");
    c.width = c.height = size;
    c.getContext("2d").drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
    bmp.close?.();
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Không xử lý được ảnh"))), "image/jpeg", 0.86));
  }
  const pfMsg = (f, text, error = false) => {
    const m = f.querySelector(".pf-avatar-msg");
    if (m) { m.textContent = text; m.classList.toggle("error", error); }
  };
  function showPfPic(f, url) {
    const pic = f.querySelector(".pf-pic");
    pic.classList.add("pic"); pic.innerHTML = ""; pic.style.backgroundImage = `url('${url}')`;
    f.querySelector("[data-avatar-remove]").hidden = false;
  }
  function resetPfPic(f) {
    const p = P.list().find((x) => x.id === f.dataset.id);
    const pic = f.querySelector(".pf-pic");
    if (p?.avatar) { pic.style.backgroundImage = `url('${P.avatarUrl(p)}')`; return; }
    pic.classList.remove("pic"); pic.style.backgroundImage = "";
    pic.innerHTML = p ? esc(p.name[0].toUpperCase()) : icon("user");
    f.querySelector("[data-avatar-remove]").hidden = true;
  }
  document.addEventListener("change", async (e) => {
    if (e.target.matches?.('#cx-code-form [name="gkind"]')) { e.target.form.dataset.kind = e.target.value; return; }
    if (e.target.matches?.('#cx-code-form [name="target"]')) { document.querySelector("[data-gift-user]").hidden = e.target.value !== "user"; return; }
    if (e.target.matches("[data-avatar-file]")) {
      const input = e.target, f = input.closest("form"), file = input.files[0];
      input.value = "";
      if (!file) return;
      let blob;
      try { blob = await squareAvatar(file); } catch (err) { pfMsg(f, err.message, true); return; }
      const preview = URL.createObjectURL(blob);
      showPfPic(f, preview);
      if (!f.dataset.id) { f._avatar = blob; pfMsg(f, "Ảnh sẽ được kiểm duyệt khi lưu hồ sơ"); return; }
      pfMsg(f, "Đang kiểm tra ảnh…");
      f.classList.add("busy");
      try { await P.setAvatar(f.dataset.id, blob); resetPfPic(f); pfMsg(f, "Đã cập nhật ảnh đại diện"); }
      catch (err) { resetPfPic(f); pfMsg(f, err.message, true); }
      finally { f.classList.remove("busy"); URL.revokeObjectURL(preview); }
      return;
    }
    if (e.target.matches("[data-ep-thumb]") && e.target.files[0]) {
      toast("Đang tải ảnh lên…");
      Cloud.setEpisodeThumb(e.target.dataset.epThumb, e.target.files[0]).catch((err) => toast(err.message, { error: true }));
      return;
    }
    if (e.target.matches("[data-ep-compact]")) { store.set("fimll:epCompact", e.target.checked); rerender(); return; }
    if (e.target.matches("[data-season]")) { location.hash = "#/title/" + encodeURIComponent(e.target.value); return; }
    if (e.target.matches("[data-pref-select]")) { store.set("fimll:prefs", { ...getPrefs(), [e.target.dataset.prefSelect]: e.target.value }); toast("Đã lưu"); return; }
    if (!e.target.matches("[data-pref]")) return;
    store.set("fimll:prefs", { ...getPrefs(), [e.target.dataset.pref]: e.target.checked });
    toast("Đã lưu");
  });

  // Chạm vào một mục là sáng lên ngay và tải trước dữ liệu của trang đó (trước cả khi nhấc tay)
  document.addEventListener("pointerdown", (e) => {
    const a = e.target.closest?.("a.acc-item[href], a.ua-link[href]");
    if (!a) return;
    a.classList.add("going");
    setTimeout(() => a.classList.remove("going"), 1500);
    const h = a.getAttribute("href");
    if (h === "#/users") Cloud.prefetchUsers?.();
    else if (h === "#/chillx-admin" || h === "#/giftcode-admin") prefetchCxAdmin();
    else if (h === "#/chillx" || h === "#/wallet" || h === "#/giftcode") prefetchCx();
  }, { passive: true });

  // ---------- Điều hướng ----------
  let navDepth = 0;
  let lastTitle = null;
  let currentPage = "";
  function route() {
    closeModal();
    hidePreview();
    if (leaveWatch) { leaveWatch(/^#\/?watch\//.test(location.hash)); leaveWatch = null; }
    document.body.classList.remove("watching");
    $("#nav").classList.remove("open");

    const hash = location.hash.replace(/^#\/?/, "");
    const [page, ...rest] = hash.split("/");
    let arg = rest.join("/");
    if (currentPage === "search" && (hash.startsWith("title") || hash.startsWith("watch")) && searchInput.value.trim()) addRecent(searchInput.value);
    try { arg = decodeURIComponent(arg); } catch {} // địa chỉ gõ tay sai mã hoá (vd "50%") vẫn mở được
    currentPage = page || "home";
    const azOn = page === "adult" || page === "adult-mine" || ((page === "title" || page === "watch") && !!byId(arg.split("?t=")[0])?.adult);
    document.body.classList.toggle("adult-zone", azOn);
    paintAdultHead(azOn);
    const ADMIN_PAGES = ["admin", "people", "mine", "adult-mine", "premiere", "subs", "check", "users", "settings", "reports", "shares", "chillx-admin", "giftcode-admin"];
    // Khu quản trị: áp chung kiểu chữ (viết hoa đầu mỗi từ cho tiêu đề / nút / nhãn) và độ rộng trang cho đồng bộ
    document.body.classList.toggle("adm-area", ADMIN_PAGES.includes(currentPage) && !!Cloud.canEdit?.());
    document.body.classList.toggle("on-login", currentPage === "login"); // trang đăng nhập: ẩn nút Đăng nhập trên đầu trang (thừa, làm chật thanh trên điện thoại)
    document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === currentPage || (a.dataset.nav === "admin" && ADMIN_PAGES.includes(currentPage))));
    topbar.classList.toggle("solid", scrollY > 10);

    if (page !== "search" && searchInput.value) {
      searchInput.value = "";
      searchBox.classList.remove("open");
    }
    document.body.classList.toggle("choosing", (P.needsChoice() && page !== "profiles") || page === "profiles");
    paintBottomNav(page || "home");
    paintBell();
    if (P.needsChoice() && page !== "profiles") { currentPage = "who"; renderWho(); return; }
    if (P.isKids() && ["mine", "settings", "new", "users", "premiere", "subs", "explore", "t", "check", "chillx-admin", "giftcode-admin", "admin", "reports", "shares", "adult", "adult-mine"].includes(page)) { location.replace("#/"); return; }
    if (!ADULT_ZONE && ["adult", "adult-mine", "people"].includes(page)) { location.replace("#/"); return; }
    if (azOn && adultOk() && !azUnlocked()) { renderAdultLock(); return; }
    if (page === "login") Cloud.renderLoginPage(app, arg);
    else if (page === "playback") renderPlayback();
    else if (page === "account") renderAccount();
    else if (page === "history") renderHistory();
    else if (page === "download") renderDownload();
    else if (page === "notices") { renderNotices(); paintPushCard(); }
    else if (page === "schedule") renderSchedule();
    else if (page === "notebook") renderNotebook();
    else if (page === "party") partyJoin(arg);
    else if (page === "stats") renderStats();
    else if (page === "liked") renderLiked();
    else if (page === "users") Cloud.renderUsers(app, arg);
    else if (page === "premiere") Cloud.renderPremiere(app);
    else if (page === "subs") Cloud.renderSubs(app, arg);
    else if (page === "chillx") renderChillx();
    else if (page === "chillx-admin") renderChillxAdmin();
    else if (page === "wallet") renderWallet(arg);
    else if (page === "giftcode") renderRedeem();
    else if (page === "redeem") location.replace("#/giftcode");
    else if (page === "giftcode-admin") renderChillxAdmin();
    else if (page === "profiles") renderWho(true);
    else if (page === "title") {
      if (lastTitle !== arg) { titleTab = null; epPage = 0; lastTitle = arg; loadLikes(); }
      if (!follows && Cloud.authed()) loadFollows();
      renderTitle(arg);
      markShowSeen(byId(arg));
    }
    else if (page === "watch") renderWatch(arg);
    else if (page === "classics") location.replace("#/browse");
    else if (page === "browse") {
      // #/browse/g/<thể loại> · #/browse/c/<quốc gia> ("Xem tất cả" ở trang chủ)
      const [k2, ...v2] = arg.split("/"), val = v2.join("/");
      if (k2 === "g" && val) { browse.genre = val; browse.country = "Tất cả"; }
      if (k2 === "c" && val) { browse.country = val; browse.genre = "Tất cả"; }
      renderBrowse(null);
    }
    else if (page === "explore") Explore.renderExplore(app, arg);
    else if (page === "hhpanda") HHPanda.render(app, arg);
    else if (page === "t") Explore.renderTitle(app, arg);
    else if (page === "series") renderBrowse("series");
    else if (page === "movies") renderBrowse("movie");
    else if (page === "adult") renderAdult();
    else if (page === "ranking") { if (Date.now() - rankData.at > 60_000) rankData.at = 0; renderRanking(); }
    else if (page === "list") renderList();
    else if (page === "search") {
      if (!searchInput.value) { searchInput.value = arg; searchBox.classList.add("open"); }
      renderSearch(arg);
    } else if (page === "mine") Cloud.renderMine(app);
    else if (page === "adult-mine") Cloud.renderMine(app, { adult: true });
    else if (page === "check") Cloud.renderCheck(app);
    else if (page === "new") Cloud.renderNew(app);
    else if (page === "settings" && arg === "crashes") location.replace("#/reports");
    else if (page === "settings") Cloud.renderSettings(app);
    else if (page === "reports") Cloud.renderReports(app);
    else if (page === "admin") renderAdmin();
    else if (page === "people") renderPeople();
    else if (page === "member") location.replace("#/account"); // đã gộp vào trang Tài khoản
    else if (page === "shares") { if (Cloud.authed()) renderShares(); else location.replace("#/login"); }
    else renderHome();
  }

  function rerender() {
    const y = scrollY;
    route();
    scrollTo(0, y);
  }

  // Nhớ vị trí cuộn của từng trang trong lịch sử: bấm Quay lại sẽ về đúng chỗ đang xem.
  let saveT = null;
  addEventListener("scroll", () => {
    clearTimeout(saveT);
    saveT = setTimeout(() => { try { history.replaceState({ ...(history.state || {}), y: scrollY }, ""); } catch {} }, 150);
  }, { passive: true });
  window.addEventListener("hashchange", () => {
    clearTimeout(saveT);
    navDepth++;
    closeModal(); // chuyển trang (kể cả nút Back) thì đóng hộp thoại đang mở
    route();
    const y = history.state?.y;
    if (location.hash.startsWith("#/watch")) return;
    if (y) requestAnimationFrame(() => scrollTo(0, y)); // quay lại trang cũ
    else {
      scrollTo(0, 0);
      app.classList.remove("enter"); void app.offsetWidth; app.classList.add("enter");
    }
  });
  // Nút lên đầu trang
  const topBtn = document.createElement("button");
  topBtn.className = "to-top"; topBtn.hidden = true; topBtn.setAttribute("aria-label", "Lên đầu trang");
  topBtn.innerHTML = icon("up");
  topBtn.addEventListener("click", () => scrollTo({ top: 0, behavior: "smooth" }));
  document.body.append(topBtn);
  addEventListener("scroll", () => { topBtn.hidden = scrollY < 1400 || document.body.classList.contains("watching"); }, { passive: true });

  // Phim của tôi thay đổi → vẽ lại trang đang mở (giữ vị trí cuộn)
  document.addEventListener("cloud:change", () => {
    applyAccent();
    paintBell();
    if (["home", "list", "mine", "new", "title", "history"].includes(currentPage)) { if (modal.hidden) rerender(); else staleBehind = true; }
  });

  // ---------- Sự kiện ----------
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (t === modal || t.closest("[data-close]")) { closeModal(); return; }
    const retry = t.closest("[data-cloud-retry]");
    if (retry) { retry.disabled = true; retry.textContent = "Đang kết nối…"; app.innerHTML = skeleton(8); Cloud.retry(); return; }

    // Bình luận & đánh giá
    const ck = t.closest("[data-ckind]");
    if (ck) { commentKind = ck.dataset.ckind; if (commentKind !== "review" && commentSort === "top") commentSort = "new";
      document.querySelectorAll("[data-ckind]").forEach((b) => b.setAttribute("aria-selected", b === ck));
      const m = byId(document.getElementById("comments")?.dataset.title); if (m) loadComments(m); return; }
    const st = t.closest("[data-star]");
    if (st) { commentStars = Number(st.dataset.star);
      document.querySelectorAll("[data-star]").forEach((b) => { const n = Number(b.dataset.star);
        b.classList.toggle("on", n <= commentStars); b.setAttribute("aria-checked", n === commentStars); });
      document.getElementById("star-label").textContent = `${commentStars}/10 · ${scoreWord(commentStars)}`; return; }
    const heart = t.closest("[data-heart]");
    if (heart) { toggleHeart(heart.dataset.heart); return; }
    const em = t.closest("[data-emoji]");
    if (em) {
      const ta = em.closest("form").querySelector("textarea");
      const a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a;
      ta.value = ta.value.slice(0, a) + em.dataset.emoji + ta.value.slice(b);
      ta.focus(); ta.selectionStart = ta.selectionEnd = a + em.dataset.emoji.length;
      return;
    }
    const rb = t.closest("[data-reply]");
    if (rb) {
      const slot = rb.closest(".c-body").querySelector(":scope > .c-reply-slot");
      if (slot.firstChild) { slot.innerHTML = ""; return; }
      document.querySelectorAll(".c-reply-slot").forEach((x) => { x.innerHTML = ""; });
      slot.innerHTML = `<form class="c-form c-reply-form" data-parent="${esc(rb.dataset.reply)}">
          <textarea name="text" rows="2" maxlength="2000" placeholder="Trả lời ${esc(rb.closest(".c-body").querySelector("b").textContent)}…"></textarea>
          <div class="emoji-row">${QUICK_EMOJI.map((e) => `<button type="button" data-emoji="${e}" aria-label="Chèn ${e}">${e}</button>`).join("")}</div>
          <div class="c-actions"><label class="c-check"><input type="checkbox" name="spoiler" /> Có tiết lộ nội dung</label>
            <span><button type="button" class="btn btn-gray btn-sm" data-reply="${esc(rb.dataset.reply)}">Huỷ</button>
            <button class="btn btn-red btn-sm">Gửi</button></span></div>
          <p class="form-error"></p></form>`;
      slot.querySelector("textarea").focus();
      return;
    }
    const rv = t.closest("[data-reveal]");
    if (rv) { rv.nextElementSibling.hidden = false; rv.remove(); return; }
    const dc = t.closest("[data-del-comment]");
    if (dc) {
      if (!confirm("Xoá bình luận này?")) return;
      const m = byId(document.getElementById("comments")?.dataset.title);
      fetch("/api/comments/" + dc.dataset.delComment, { method: "DELETE", credentials: "same-origin" })
        .then(async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Lỗi " + r.status);
          toast("Đã xoá"); if (m) loadComments(m, true); })
        .catch((err) => toast(err.message));
      return;
    }

    const fav = t.closest("[data-fav]");
    if (fav) {
      const id = fav.dataset.fav;
      const on = toggleFav(id);
      document.querySelectorAll(`[data-fav="${CSS.escape(id)}"]`).forEach((b) => {
        b.innerHTML = icon(on ? "check" : "plus");
        b.setAttribute("aria-label", on ? "Bỏ khỏi danh sách" : "Thêm vào Danh sách của tôi");
        b.title = b.getAttribute("aria-label");
      });
      toast(on ? "Đã thêm vào Danh sách của tôi" : "Đã bỏ khỏi Danh sách của tôi");
      if (currentPage === "list" && modal.hidden) rerender();
      return;
    }

    const info = t.closest("[data-info], [data-card-open]");
    if (info) { openInfo(info.dataset.info || info.dataset.cardOpen); return; }
    if (t.closest("[data-random]")) { playRandom(); return; }
    if (t.closest("[data-install-app]")) { installApp(); return; }
    if (t.closest("[data-ai-pick]")) { aiPickDialog(); return; }
    const chip = t.closest("[data-pick-chip]");
    if (chip) { const inp = document.querySelector("#ai-pick-form input"); if (inp) inp.value = chip.dataset.pickChip; runAiPick(chip.dataset.pickChip); return; }
    const fol = t.closest("[data-follow]");
    if (fol) {
      fol.disabled = true;
      toggleFollow(fol.dataset.follow, fol.dataset.followLabel || fol.dataset.follow)
        .catch((e) => toast(e.message, { error: true })).finally(() => { fol.disabled = false; if (currentPage === "notices") paintPushCard(); });
      return;
    }
    if (t.closest("[data-push-on]")) { enablePush().then(() => toast("Đã bật thông báo về máy này", { type: "party" }), (e) => toast(e.message, { error: true })).finally(paintPushCard); return; }
    if (t.closest("[data-push-off]")) { disablePush().then(() => toast("Đã tắt thông báo trên máy này")).finally(paintPushCard); return; }
    if (t.closest("[data-push-test]")) { Cloud.send("/api/account/push/test").then((r) => toast(`Đã gửi thử tới ${r.sent} thiết bị — chờ vài giây`), (e) => toast(e.message, { error: true })); return; }
    const tr = t.closest("[data-trailer]");
    if (tr) {
      openModal(`<button class="modal-close" data-close aria-label="Đóng">${icon("close")}</button>
        <div class="trailer-wrap"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(tr.dataset.trailer)}?autoplay=1&rel=0"
          title="Trailer" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`);
      modalCard.classList.add("zoom");
      return;
    }
    const rs = t.closest("[data-resync]");
    if (rs) {
      rs.disabled = true; rs.textContent = "Đang cập nhật…";
      Cloud.resync(byId(rs.dataset.resync)).catch((err) => { toast(err.message, { error: true }); rs.disabled = false; rs.textContent = "↻ Cập nhật từ TMDB"; });
      return;
    }
    const lt = t.closest("[data-lookup-title]");
    if (lt) {
      const m = byId(lt.dataset.lookupTitle);
      Cloud.lookup(m.show ? { kind: "series", name: m.title, season: m.season } : { kind: "video", id: m.cloudId, title: m.title });
      return;
    }
    if (t.closest("#bell")) {
      const menu = $("#bell-menu");
      if (menu.hidden) { refreshNotices(); paintBell(); }
      menu.hidden = !menu.hidden;
      // Mở chuông = đã xem: lần sau mới tính là chưa đọc (chấm xanh vẫn hiện trong lần mở này)
      if (!menu.hidden) { clearTimeout(markNoticesRead.t); markNoticesRead.t = setTimeout(() => store.set(readKey(), Date.now()), 1500); }
      else paintBell();
      return;
    }
    if (t.closest("[data-nt-read]")) { markNoticesRead(); if (currentPage === "notices") renderNotices(); return; }
    if (!t.closest("#bell-menu")) $("#bell-menu").hidden = true;
    const hr = t.closest("[data-hist-remove]");
    if (hr) {
      const id = hr.dataset.histRemove;
      clearProgress([id]);
      P.set("watched", getWatched().filter((x) => x !== id));
      rerender();
      return;
    }
    if (t.closest("[data-hist-clear]")) {
      if (!confirm("Xoá toàn bộ lịch sử xem của hồ sơ này (Xem tiếp và Đã xem)?")) return;
      clearProgress(Object.keys(getProgress()));
      P.set("watched", []);
      toast("Đã xoá lịch sử xem");
      rerender();
      return;
    }
    const auto = t.closest("[data-ep-autothumb]");
    if (auto) {
      const ep = byId(auto.dataset.epAutothumb);
      auto.disabled = true;
      toast("Đang lấy ảnh từ phim…");
      Cloud.autoThumb(ep).catch((err) => toast(err.message, { error: true })).finally(() => { auto.disabled = false; });
      return;
    }
    const bulk = t.closest("[data-bulk-thumbs]");
    if (bulk) {
      const show = byId(bulk.dataset.bulkThumbs);
      const todo = show.episodes.filter((e) => !e.poster);
      bulk.disabled = true;
      (async () => {
        let ok = 0;
        for (const [i, ep] of todo.entries()) {
          toast(`Đang tạo ảnh ${i + 1}/${todo.length}…`);
          try { await Cloud.autoThumb(ep, { quiet: true }); ok++; } catch (err) { toast(`Tập ${ep.episode ?? "?"}: ${err.message}`, { error: true }); }
        }
        await Cloud.reload();
        toast(`Đã tạo ảnh cho ${ok}/${todo.length} tập`);
      })();
      return;
    }
    const tab = t.closest("[data-tab]");
    if (tab) { titleTab = tab.dataset.tab; rerender(); return; }
    const pg = t.closest("[data-ep-page]");
    if (pg) { epPage = Number(pg.dataset.epPage); rerender(); return; }
    const zoom = t.closest("[data-zoom]");
    if (zoom) { zoomImage(zoom.dataset.zoom); return; }
    const cph = t.closest("[data-cast-photo]"), cdel = t.closest("[data-cast-photo-del]");
    if (cph) { pickPersonPhoto(cph.dataset.castPhoto); return; }
    if (cdel) { delPersonPhoto(cdel.dataset.castPhotoDel); return; }
    const cast = t.closest("[data-cast-search]");
    // Diễn viên phim 18+: tìm trong Góc 18+ (tìm kiếm chung không có phim 18+)
    if (cast && cast.hasAttribute("data-cast-adult")) { adultQ = cast.dataset.castSearch; adultSearch = true; location.hash = "#/adult"; renderAdult(); return; }
    if (cast) { location.hash = "#/search/" + encodeURIComponent(cast.dataset.castSearch); return; }
    if (t.closest("[data-sub-toggle]")) {
      store.set("fimll:prefs", { ...getPrefs(), subtitles: getPrefs().subtitles === false });
      toast(getPrefs().subtitles ? "Phụ đề sẽ tự bật khi xem" : "Phụ đề sẽ tắt khi xem (bật lại trong trình phát)");
      rerender();
      return;
    }
    const tw = t.closest("[data-toggle-watched]");
    if (tw) {
      const id = tw.dataset.toggleWatched, w = getWatched();
      P.set("watched", w.includes(id) ? w.filter((x) => x !== id) : [id, ...w]);
      rerender();
      return;
    }
    const love = t.closest("[data-love]");
    if (love) {
      const id = love.dataset.love, on = ratingOf(id) !== 3;
      setRating(id, on ? 3 : 0);
      toast(on ? "Đã thêm vào phim yêu thích ♥" : "Đã bỏ yêu thích");
      rerender(); setTimeout(loadLikes, 2500);
      return;
    }
    const like = t.closest("[data-like]");
    if (like) {
      const id = like.dataset.like, on = ratingOf(id) < 2;
      setRating(id, on ? 2 : 0);
      likes[id] = Math.max(0, (likes[id] || 0) + (on ? 1 : -1));
      rerender(); setTimeout(loadLikes, 2500);
      return;
    }
    const favAct = t.closest("[data-fav-act]");
    if (favAct) {
      const on = toggleFav(favAct.dataset.favAct);
      toast(on ? "Đã thêm vào Danh sách của tôi" : "Đã bỏ khỏi Danh sách của tôi");
      rerender();
      return;
    }
    const subreq = t.closest("[data-subreq]");
    if (subreq) {
      const ids = subreq.dataset.subreq.split(",");
      Promise.all(ids.map((v) => Cloud.send("/api/account/subreq", { video: v }))).then(() => {
        store.set("fimll:subreq", [...new Set([...store.get("fimll:subreq", []), ...ids])].slice(-500));
        toast("Đã gửi yêu cầu phụ đề — quản trị viên sẽ làm và duyệt sớm");
        rerender();
      }).catch((err) => toast(err.message, { error: true }));
      return;
    }
    const share = t.closest("[data-share]");
    if (share) {
      const m = byId(share.dataset.share);
      const url = location.origin + location.pathname + "#/title/" + encodeURIComponent(m.id);
      if (Cloud.authed() && Cloud.canEdit() && !P.isKids() && (m.show ? m.episodes : [m]).some((x) => x.cloudId)) { shareSheet(m, url); return; }
      if (navigator.share) navigator.share({ title: m.title, text: `Xem “${m.title}” trên Net & Chill`, url }).catch(() => {});
      else navigator.clipboard?.writeText(url).then(() => toast("Đã sao chép liên kết"), () => prompt("Sao chép liên kết:", url));
      return;
    }
    const rate = t.closest("[data-rate]");
    if (rate) {
      const id = rate.dataset.rate, v = Number(rate.dataset.v);
      const next = ratingOf(id) === v || (rate.hasAttribute("data-toggle") && ratingOf(id) >= 2) ? 0 : v;
      setRating(id, next);
      document.querySelectorAll(`[data-rate="${CSS.escape(id)}"]`).forEach((b) => {
        const on = rate.hasAttribute("data-toggle") || b.hasAttribute("data-toggle") ? next >= 2 && (b.hasAttribute("data-toggle") || Number(b.dataset.v) === next) : Number(b.dataset.v) === next;
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", String(on));
      });
      toast(next === 1 ? "Đã ghi nhận: không thích. Phim này sẽ ít được gợi ý hơn."
        : next ? "Cảm ơn! Gợi ý sẽ hợp với bạn hơn." : "Đã bỏ đánh giá");
      return;
    }
    const clr = t.closest("[data-clear-progress]");
    if (clr) {
      const m = byId(clr.dataset.clearProgress);
      clearProgress((m?.show ? m.episodes : [m]).filter(Boolean).map((x) => x.id));
      rerender();
      toast("Đã xoá khỏi Xem tiếp");
      return;
    }
    const ep = t.closest("[data-play-ep]");
    if (ep && !t.closest("button, a, label")) {
      const target = "#/watch/" + ep.dataset.playEp;
      location.hash = byId(ep.dataset.playEp)?.locked ? loginHref(target) : target;
      return;
    }
    const sim = t.closest("[data-sim]");
    if (sim && !t.closest("a, button")) { openInfo(sim.dataset.sim); return; }
    const c = t.closest(".card[data-card], .az-card[data-card]");
    if (c) { openInfo(c.dataset.card); return; }

    const slide = t.closest("[data-slide]");
    if (slide) {
      const track = slide.parentElement.querySelector(".slider-track");
      track.scrollBy({ left: Number(slide.dataset.slide) * (track.clientWidth - 40), behavior: "smooth" });
      return;
    }
    const bf = t.closest("[data-bfilter]");
    if (bf) { browse[bf.dataset.bfilter] = bf.dataset.v; renderBrowse(); return; }
    const azu = t.closest("[data-az-unlock]");
    if (azu) { adultUnlock(azu); return; }
    if (t.closest(".az-exit")) { e.preventDefault(); azLeave(); return; }
    if (t.closest("[data-az-privacy]")) { adultPrivacy(); return; }
    if (t.closest("[data-az-vip]")) { adultVip(); return; }
    const vb = t.closest("[data-az-vip-buy]");
    if (vb) { adultVipBuy(vb); return; }
    if (t.closest("[data-az-pin-off]")) { azPinSave(t.closest("form"), true); return; }
    if (t.closest("[data-az-search]")) { adultSearch = !adultSearch; if (!adultSearch) adultQ = ""; paintAdultHead(true); renderAdult(); return; }
    if (t.closest("[data-bclear]")) { Object.assign(browse, { genre: "Tất cả", country: "Tất cả", decade: "all" }); renderBrowse(); return; }
    const gf = t.closest("[data-goto-filter]");
    if (gf) {
      Object.assign(browse, { genre: "Tất cả", country: "Tất cả", decade: "all", [gf.dataset.gotoFilter]: gf.dataset.v });
      location.hash = "#/browse";
      return;
    }
    const rt = t.closest("[data-rank-tab]");
    if (rt) { rankTab = rt.dataset.rankTab; renderRanking(); return; }

    if (t.closest("[data-back]")) {
      if (navDepth > 0) history.back();
      else location.hash = "#/";
      return;
    }
    if (t.closest('[data-action="logout"]')) { Cloud.logout(); return; }
    const pick = t.closest("[data-profile]");
    if (pick) {
      const p = P.list().find((x) => x.id === pick.dataset.profile);
      if (t.closest(".who.manage")) profileForm(p);
      else P.choose(p.id).then(() => { location.hash === "#/" ? route() : (location.hash = "#/"); });
      return;
    }
    if (t.closest("[data-profile-new]")) { profileForm(null); return; }
    // ----- ChillX: mua gói, sao chép, quản trị đơn / mã -----
    // Sau thao tác (nạp, huỷ đơn…): lấy dữ liệu mới trước rồi mới vẽ, tránh hiện bản cũ
    const cxRefresh = () => Promise.all([cxFetch("info"), Cloud.user()?.owner ? null : cxFetch("wallet")]).catch(() => {});
    const cxAct = async (fn, after) => { try { await fn(); } catch (err) { toast(err.message, { error: true }); } await cxRefresh(); after(); };
    const cxRe = () => (currentPage === "wallet" ? renderWallet() : renderChillx());
    const choose = t.closest("[data-cx-choose]");
    if (choose) { cxChoose(Number(choose.dataset.cxChoose)); return; }
    const agree = t.closest("[data-cx-agree]");
    if (agree) {
      agree.disabled = true;
      Cloud.send("/api/account/chillx/buy", { months: Number(agree.dataset.cxAgree) })
        .then(async (r) => {
          closeModal();
          await Cloud.refreshMe().catch(() => {});
          toast(`🎉 Đã ${cxInfo?.chillx ? "gia hạn" : "nâng cấp"} ChillX ${r.months} tháng — hết hạn ${dateVi(r.chillxUntil)}`);
          renderChillx();
        })
        .catch((err) => { closeModal(); if (err.status === 402) cxNoCoin(); else toast(err.message, { error: true }); });
      return;
    }
    const pack = t.closest("[data-cx-pack]");
    if (pack) { walletPack = Number(pack.dataset.cxPack); renderWallet(); return; }
    const topup = t.closest("[data-cx-topup]");
    if (topup) { topup.disabled = true; cxAct(() => Cloud.send("/api/account/wallet/topup", { amount: walletPack }), renderWallet); return; }
    const cxc = t.closest("[data-cx-cancel]");
    if (cxc) { cxAct(() => Cloud.call(`/api/account/chillx/order/${cxc.dataset.cxCancel}`, { method: "DELETE" }), cxRe); return; }
    const cp = t.closest("[data-copy]");
    if (cp) { navigator.clipboard?.writeText(cp.dataset.copy).then(() => toast("Đã sao chép"), () => toast(cp.dataset.copy)); return; }
    const conf = t.closest("[data-cx-confirm]");
    if (conf) {
      if (!confirm("Xác nhận đã nhận đủ tiền cho đơn này? ChillX sẽ được kích hoạt ngay.")) return;
      cxAct(() => Cloud.send(`/api/chillx/orders/${conf.dataset.cxConfirm}/confirm`), renderChillxAdmin); return;
    }
    const acn = t.closest("[data-cx-admin-cancel]");
    if (acn) { cxAct(() => Cloud.send(`/api/chillx/orders/${acn.dataset.cxAdminCancel}/cancel`), renderChillxAdmin); return; }
    const dcode = t.closest("[data-cx-del-code]");
    if (dcode) {
      if (!confirm("Xoá giftcode này? Người đã đổi vẫn giữ phần thưởng.")) return;
      cxAct(() => Cloud.call(`/api/chillx/codes/${dcode.dataset.cxDelCode}`, { method: "DELETE" }), renderChillxAdmin); return;
    }
    const gt = t.closest("[data-gift-toggle]");
    if (gt) { cxAct(() => Cloud.send(`/api/chillx/codes/${gt.dataset.giftToggle}`, { active: gt.dataset.on === "1" }, "PATCH"), renderChillxAdmin); return; }
    const gty = t.closest("[data-gift-type]");
    if (gty) { giftType = gty.dataset.giftType; renderChillxAdmin(); return; }
    const gfl = t.closest("[data-gift-filter]");
    if (gfl) { giftFilter = gfl.dataset.giftFilter; renderChillxAdmin(); return; }
    const md = t.closest("[data-moment-del]");
    if (md) { removeMoment(md.dataset.momentDel, Number(md.dataset.t)); md.closest(".moment").remove(); toast("Đã xoá khoảnh khắc"); return; }
    const acc = t.closest("[data-accent]");
    if (acc) { store.set(accentKey(), acc.dataset.accent); applyAccent(); renderChillx(); return; }
    const cxr = t.closest("[data-chillx-req]");
    if (cxr) {
      cxr.disabled = true;
      Cloud.chillxRequest(cxr.dataset.chillxReq === "1")
        .then(() => { toast(cxr.dataset.chillxReq === "1" ? "Đã gửi yêu cầu nâng cấp ChillX tới Quản Trị Viên" : "Đã huỷ yêu cầu"); rerender(); })
        .catch((err) => { toast(err.message, { error: true }); cxr.disabled = false; });
      return;
    }
    if (t.closest("[data-edit-profile]")) { if (P.active()) profileForm(P.active()); return; }
    const rmPic = t.closest("[data-avatar-remove]");
    if (rmPic) {
      const f = rmPic.closest("form");
      if (!f.dataset.id) { f._avatar = null; resetPfPic(f); return; }
      rmPic.disabled = true;
      P.removeAvatar(f.dataset.id).then(() => { resetPfPic(f); pfMsg(f, "Đã xoá ảnh đại diện"); })
        .catch((err) => pfMsg(f, err.message, true)).finally(() => { rmPic.disabled = false; });
      return;
    }
    const mg = t.closest("[data-who-manage]");
    if (mg) { mg.dataset.whoManage ? (location.hash = "#/profiles") : (P.needsChoice() ? renderWho() : (location.hash = "#/")); return; }
    const sw = t.closest("[data-switch-profile]");
    if (sw) {
      $("#profile-menu").hidden = true;
      if (sw.dataset.switchProfile) P.choose(sw.dataset.switchProfile).then(() => { location.hash = "#/"; route(); });
      else { P.switchAway(); location.hash = "#/"; route(); }
      return;
    }
    const del = t.closest("[data-profile-delete]");
    if (del) {
      if (!confirm("Xoá hồ sơ này cùng Danh sách, lịch sử xem và đánh giá của nó?")) return;
      P.remove(del.dataset.profileDelete).then(() => { closeModal(); rerender(); }).catch((err) => toast(err.message, { error: true }));
      return;
    }

    if (!t.closest(".cap-wrap")) document.querySelectorAll(".sleep-menu, .cap-menu").forEach((x) => { x.hidden = true; });
    const more = t.closest("[data-ep-menu]");
    if (more) {
      const menu = more.nextElementSibling;
      const open = menu.hidden;
      document.querySelectorAll(".ep-menu").forEach((x) => { x.hidden = true; });
      menu.hidden = !open;
      return;
    }
    if (!t.closest(".ep-menu label")) document.querySelectorAll(".ep-menu").forEach((x) => { x.hidden = true; });
    const menu = $("#profile-menu");
    if (t.closest("#avatar")) {
      menu.hidden = !menu.hidden;
      $("#avatar").setAttribute("aria-expanded", String(!menu.hidden));
    } else if (!t.closest("#profile-menu")) menu.hidden = true;
    else if (t.closest("a")) menu.hidden = true;

    if (t.closest("#menu-toggle")) {
      const nav = $("#nav");
      nav.classList.toggle("open");
      $("#menu-toggle").setAttribute("aria-expanded", String(nav.classList.contains("open")));
    }
    if (t.closest("[data-bottom-search]")) {
      scrollTo(0, 0);
      searchBox.classList.add("open");
      searchInput.focus();
      return;
    }
    if (t.closest("#search-toggle")) {
      searchBox.classList.add("open");
      searchInput.focus();
    }
  });

  let azEsc = 0;
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.classList.contains("adult-zone")) {
      if (Date.now() - azEsc < 700) { azEsc = 0; azLeave(); return; }
      azEsc = Date.now();
    }
    if (e.key === "Escape") {
      if (!modal.hidden) closeModal();
      else if (document.activeElement === searchInput) searchInput.blur();
    }
    if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
      e.preventDefault();
      searchBox.classList.add("open");
      searchInput.focus();
    }
  });

  searchInput.addEventListener("blur", () => { if (!searchInput.value && !listening) searchBox.classList.remove("open"); });
  // Tìm bằng giọng nói (Chrome / Edge / Safari có nhận dạng tiếng Việt)
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $("#voice-search");
  let listening = false;
  if (SR && mic) {
    mic.hidden = false;
    mic.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11z"/></svg>';
    mic.addEventListener("pointerdown", (e) => e.preventDefault()); // không làm ô tìm kiếm mất focus
    mic.addEventListener("click", () => {
      const rec = new SR();
      rec.lang = "vi-VN"; rec.interimResults = true; rec.maxAlternatives = 1;
      searchBox.classList.add("open");
      listening = true; mic.classList.add("on");
      searchInput.placeholder = "Đang nghe… hãy nói tên phim";
      rec.onresult = (e) => {
        searchInput.value = [...e.results].map((r) => r[0].transcript).join(" ").trim();
        searchInput.dispatchEvent(new Event("input"));
      };
      const stop = () => { listening = false; mic.classList.remove("on"); searchInput.placeholder = "Tên phim, thể loại…"; };
      rec.onend = stop;
      rec.onerror = (e) => { stop(); if (e.error === "not-allowed") toast("Hãy cho phép dùng micro để tìm bằng giọng nói", { error: true }); };
      try { rec.start(); } catch { stop(); }
    });
  }
  let searchTimer;
  document.addEventListener("input", (e) => { if (e.target.matches?.("[data-az-q]")) { adultQ = e.target.value; renderAdult(); } });
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const q = searchInput.value.trim();
      if (q) {
        const target = "#/search/" + encodeURIComponent(q);
        if (location.hash.startsWith("#/search")) { history.replaceState(null, "", target); renderSearch(q); currentPage = "search"; }
        else location.hash = target;
      } else if (location.hash.startsWith("#/search")) { history.replaceState(null, "", "#/search"); renderSearch(""); currentPage = "search"; }
    }, 250);
  });
  searchInput.addEventListener("keydown", (e) => { if (e.key === "Enter") addRecent(searchInput.value); });

  window.addEventListener("resize", updateSliders);

  document.addEventListener("change", (e) => {
    if (e.target.matches("[data-browse]")) { browse[e.target.dataset.browse] = e.target.value; renderBrowse(); return; }
    if (!e.target.matches("[data-csort]")) return;
    commentSort = e.target.value;
    const m = byId(document.getElementById("comments")?.dataset.title);
    if (m) loadComments(m);
  });
  document.addEventListener("submit", async (e) => {
    if (!e.target.classList.contains("c-reply-form")) return;
    e.preventDefault();
    const f = e.target, m = byId(document.getElementById("comments")?.dataset.title);
    const text = f.elements.text.value.trim();
    if (!m) return;
    if (!text) { f.querySelector(".form-error").textContent = "Hãy viết câu trả lời"; return; }
    try {
      const res = await fetch("/api/comments", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: m.id, parent: f.dataset.parent, text, spoiler: f.elements.spoiler.checked, author: P.active()?.name || "" }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Lỗi " + res.status);
      toast("Đã trả lời");
      await loadComments(m, true);
    } catch (err) { f.querySelector(".form-error").textContent = err.message; }
  });
  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "comment-form") return;
    e.preventDefault();
    const f = e.target, err = document.getElementById("comment-error");
    const m = byId(document.getElementById("comments")?.dataset.title);
    if (!m) return;
    const text = f.elements.text.value.trim();
    if (commentKind === "review" && !commentStars) { err.textContent = "Hãy chọn số sao (1–10)"; return; }
    if (commentKind === "comment" && !text) { err.textContent = "Hãy viết bình luận"; return; }
    const btn = f.querySelector("button:not([type])"); btn.disabled = true;
    try {
      const res = await fetch("/api/comments", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: m.id, kind: commentKind, text, stars: commentStars || null, spoiler: f.elements.spoiler.checked, author: P.active()?.name || "" }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Lỗi " + res.status);
      toast(commentKind === "review" ? "Đã gửi đánh giá" : "Đã gửi bình luận");
      commentStars = 0;
      await loadComments(m, true);
    } catch (e2) { err.textContent = e2.message; btn.disabled = false; }
  });

  document.addEventListener("submit", async (e) => {
    const cf = e.target;
    if (cf.id === "cx-redeem") {
      e.preventDefault();
      const err = document.getElementById("cx-redeem-error");
      err.textContent = "";
      try {
        const btn = cf.querySelector("button"); btn.disabled = true;
        const r = await Cloud.send("/api/account/chillx/redeem", { code: cf.elements.code.value }).finally(() => { btn.disabled = false; });
        await Cloud.refreshMe().catch(() => {});
        await Promise.all([cxFetch("info"), Cloud.user()?.owner ? null : cxFetch("wallet")]).catch(() => {});
        giftHistory = null;
        rerender();
        giftWon(r);
      } catch (e2) { err.textContent = e2.message; }
      return;
    }
    if (cf.id === "cx-pay-form") {
      e.preventDefault();
      const el = cf.elements;
      try {
        await Cloud.send("/api/chillx/pay", {
          bank: el.bank.value, account: el.account.value, name: el.name.value, sepayKey: el.sepayKey.value,
          packs: el.packs.value.split(/[,;\s]+/).map((x) => Number(x.replace(/[.k]/gi, (c) => (c.toLowerCase() === "k" ? "000" : "")))).filter(Boolean),
          prices: Object.fromEntries([1, 3, 6, 12].map((m) => [m, Number(el["price" + m]?.value) || 0])),
        }, "PUT");
        toast("Đã lưu cài đặt thanh toán");
        renderChillxAdmin();
      } catch (e2) { document.getElementById("cx-pay-error").textContent = e2.message; }
      return;
    }
    if (cf.id === "cx-code-form") {
      e.preventDefault();
      try {
        const el = cf.elements;
        const mv = el.months.value, gk = el.gkind.value;
        const reward = gk === "trial" ? { kind: "trial", days: Number(el.trialDays.value) }
          : gk === "coin" ? { coins: Number(el.coins.value) || 0 }
          : { months: mv[0] === "d" ? 0 : Number(mv), days: mv[0] === "d" ? Number(mv.slice(1)) : 0, coins: Number(el.coins.value) || 0 };
        const r = await Cloud.send("/api/chillx/codes", {
          code: el.code.value, count: Number(el.count.value), ...reward,
          max: Number(el.max.value) || 1, expires: el.expires.value ? new Date(el.expires.value + "T23:59:59").getTime() : null,
          target: el.target.value, username: el.username.value, note: el.note.value,
        });
        await renderChillxAdmin();
        openModal(`<div class="form-pad"><h2>Đã tạo ${r.codes.length} giftcode</h2>
          <textarea class="cx-codes-out" rows="${Math.min(10, r.codes.length + 1)}" readonly>${r.codes.join("\n")}</textarea>
          <div class="btns"><button class="btn btn-red btn-sm" data-copy="${r.codes.join("\n")}">Sao chép tất cả</button>
          <button class="btn btn-gray btn-sm" data-close>Đóng</button></div></div>`, { narrow: true });
      } catch (e2) { document.getElementById("gift-error").textContent = e2.message; }
      return;
    }
    if (e.target.id !== "profile-form") return;
    e.preventDefault();
    const f = e.target;
    const fields = { name: f.elements.name.value.trim(), color: f.elements.color.value, kids: f.elements.kids.checked };
    try {
      if (f.dataset.id) await P.update(f.dataset.id, fields);
      else {
        const p = await P.create(fields);
        if (f._avatar) {
          toast("Đang kiểm tra ảnh đại diện…");
          P.setAvatar(p.id, f._avatar).then(() => toast("Đã đặt ảnh đại diện")).catch((err) => toast(err.message, { error: true }));
        }
      }
      closeModal();
      rerender();
    } catch (err) { document.getElementById("profile-error").textContent = err.message; }
  });

  // Đăng nhập / đăng xuất → tải hồ sơ; đổi hồ sơ → vẽ lại trang
  let lastAuthed = null;
  document.addEventListener("cloud:change", () => {
    if (Cloud.authed() !== lastAuthed) { lastAuthed = Cloud.authed(); P.load(lastAuthed); if (lastAuthed) refreshNotices(true); }
  });
  document.addEventListener("profiles:change", () => {
    paintProfileChrome();
    paintBell();
    if (currentPage !== "watch" && modal.hidden) rerender();
  });

  window.Fimll = { ADULT_ZONE, encSetup, esc, icon, toast, card, openModal, closeModal, openInfo, rerender, byId, forget, scoreColor, scoreWord, scoreCard, updateSliders, paintBell, paintBadges, attachCueLayer, subLookHtml };
  route();

  // Bản tĩnh (GitHub Pages) không có máy chủ → mời mở bản đầy đủ trên Cloudflare nếu đã cấu hình địa chỉ.
  Cloud.whenReady().then(() => {
    const full = (window.NETCHILL_CONFIG || {}).fullSiteUrl;
    if (Cloud.isReady() && !Cloud.authed() && !document.querySelector('[data-nav="mine"]:not([hidden])') && full &&
        !location.href.startsWith(full)) {
      const bar = document.createElement("div");
      bar.className = "full-site-bar";
      bar.innerHTML = `Bản này không có máy chủ nên không có phim. Xem phim tại
        <a href="${esc(full)}">bản đầy đủ ↗</a><button aria-label="Đóng">${icon("close")}</button>`;
      bar.querySelector("button").onclick = () => bar.remove();
      document.body.append(bar);
    }
  });

  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
    // Có bản mới (đã triển khai lại): tự tải lại trang khi không bận, còn đang xem phim / tải lên thì chỉ báo
    const hadController = !!navigator.serviceWorker.controller;
    let swReloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || swReloaded) return;
      const busy = document.body.classList.contains("watching") || Cloud.busy?.() || !modal.hidden;
      if (!busy) { swReloaded = true; location.reload(); }
      else toast("Đã có bản Net & Chill mới — tải lại trang sau khi xong để cập nhật");
    });
  }
})();
