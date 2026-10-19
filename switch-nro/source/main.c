// Net & Chill cho Nintendo Switch (Atmosphère, homebrew .nro)
// Màn hình chính riêng (logo, các ô lối tắt, giờ / pin / Wi-Fi) → mở trang Net & Chill bằng trình duyệt có sẵn
// của Switch (web applet): toàn màn hình, con trỏ bằng cần trái, chạm khi cầm tay, đăng nhập được giữ lại.
// Tự cập nhật: đọc app/version.json (mục "nro") → tải NetChill.nro mới, ghi đè chính nó rồi mở lại.
// Không cần khoá của Nintendo, không cài vào hệ thống — chạy từ Homebrew Menu.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <switch.h>
#include <SDL2/SDL.h>
#include <SDL2/SDL_ttf.h>
#include <SDL2/SDL_image.h>
#include <curl/curl.h>
#include <jansson.h>

#define SITE "https://fimll.dov77471.workers.dev/"
#define VERSION "1.3.0"
#define VERSION_CODE 4
#define W 1280
#define H 720

static SDL_Renderer* R;
static TTF_Font *fBig, *fMid, *fSmall, *fTiny, *fSym;
static SDL_Texture* logo;
static char selfPath[FS_MAX_PATH] = "sdmc:/switch/NetChill.nro";
static bool appMode;

// ---------- Cập nhật (chạy ở luồng riêng, màn hình vẫn mượt) ----------
enum { U_IDLE, U_CHECKING, U_NONE, U_AVAILABLE, U_OFFLINE, U_DOWNLOADING, U_DONE, U_FAILED };
static volatile int uState = U_IDLE;
static volatile float uProgress = -1;
static char uVersion[32], uNotes[600], uError[160];
static int uCode;
static long long uBytes;

typedef struct { char* buf; size_t len; } Mem;
static size_t toMem(void* p, size_t sz, size_t n, void* u) {
    Mem* m = u; size_t add = sz * n;
    char* b = realloc(m->buf, m->len + add + 1);
    if (!b) return 0;
    m->buf = b; memcpy(b + m->len, p, add); m->len += add; b[m->len] = 0;
    return add;
}
static int onProgress(void* u, curl_off_t total, curl_off_t now, curl_off_t ut, curl_off_t un) {
    if (!total && uBytes) total = uBytes;            // máy chủ không gửi Content-Length → dùng số byte trong version.json
    uProgress = total ? (float)now / total : -1;
    return 0;
}
static CURL* mkCurl(const char* url) {
    CURL* c = curl_easy_init();
    curl_easy_setopt(c, CURLOPT_URL, url);
    curl_easy_setopt(c, CURLOPT_FOLLOWLOCATION, 1L);
    curl_easy_setopt(c, CURLOPT_USERAGENT, "NetChillNX/" VERSION);
    curl_easy_setopt(c, CURLOPT_CONNECTTIMEOUT, 8L);
    curl_easy_setopt(c, CURLOPT_FAILONERROR, 1L);
    return c;
}
static int checkThread(void* _) {
    Mem m = {0};
    CURL* c = mkCurl(SITE "app/version.json");
    curl_easy_setopt(c, CURLOPT_TIMEOUT, 10L);
    curl_easy_setopt(c, CURLOPT_WRITEFUNCTION, toMem);
    curl_easy_setopt(c, CURLOPT_WRITEDATA, &m);
    CURLcode r = curl_easy_perform(c);
    curl_easy_cleanup(c);
    int st = U_OFFLINE;
    json_t* root = r == CURLE_OK && m.buf ? json_loads(m.buf, 0, NULL) : NULL;
    json_t* nro = root ? json_object_get(root, "nro") : NULL;
    if (nro) {
        uCode = json_integer_value(json_object_get(nro, "code"));
        uBytes = json_integer_value(json_object_get(nro, "bytes"));
        snprintf(uVersion, sizeof uVersion, "%s", json_string_value(json_object_get(nro, "version")) ?: "?");
        snprintf(uNotes, sizeof uNotes, "%s", json_string_value(json_object_get(nro, "notes")) ?: "");
        st = uCode > VERSION_CODE ? U_AVAILABLE : U_NONE;
    }
    json_decref(root);
    free(m.buf);
    uState = st;
    return 0;
}
static int downloadThread(void* _) {
    char tmp[FS_MAX_PATH + 8];
    snprintf(tmp, sizeof tmp, "%s.new", selfPath);
    FILE* f = fopen(tmp, "wb");
    if (!f) { snprintf(uError, sizeof uError, "Không ghi được vào thẻ nhớ"); uState = U_FAILED; return 0; }
    CURL* c = mkCurl(SITE "app/NetChill.nro");
    curl_easy_setopt(c, CURLOPT_WRITEDATA, f);
    curl_easy_setopt(c, CURLOPT_NOPROGRESS, 0L);
    curl_easy_setopt(c, CURLOPT_XFERINFOFUNCTION, onProgress);
    CURLcode r = curl_easy_perform(c);
    curl_easy_cleanup(c);
    fclose(f);
    // NRO hợp lệ có chữ "NRO0" ở byte 0x10 — tải hỏng thì giữ nguyên bản cũ
    char magic[4] = {0};
    if ((f = fopen(tmp, "rb"))) { fseek(f, 0x10, SEEK_SET); fread(magic, 1, 4, f); fclose(f); }
    if (r != CURLE_OK || memcmp(magic, "NRO0", 4)) {
        remove(tmp);
        snprintf(uError, sizeof uError, "Tải thất bại: %s", r != CURLE_OK ? curl_easy_strerror(r) : "file hỏng");
        uState = U_FAILED; return 0;
    }
    remove(selfPath);
    if (rename(tmp, selfPath)) { snprintf(uError, sizeof uError, "Không thay được file cũ"); uState = U_FAILED; return 0; }
    uState = U_DONE;
    return 0;
}
static void startCheck(void) { uState = U_CHECKING; SDL_DetachThread(SDL_CreateThread(checkThread, "check", NULL)); }
static void startDownload(void) { uProgress = -1; uState = U_DOWNLOADING; SDL_DetachThread(SDL_CreateThread(downloadThread, "dl", NULL)); }

// ---------- Trình duyệt ----------
static Result openSite(const char* path) {
    char url[256];
    snprintf(url, sizeof url, SITE "%s", path);
    WebCommonConfig cfg;
    WebCommonReply reply;
    Result rc = webPageCreate(&cfg, url);
    if (R_FAILED(rc)) return rc;
    webConfigSetWhitelist(&cfg, "^http");                 // cho phép mọi liên kết (đăng nhập Google, trang chia sẻ…)
    webConfigSetFooter(&cfg, false);                      // bỏ thanh dưới → toàn màn hình
    webConfigSetPointer(&cfg, true);                      // con trỏ di bằng cần trái, A để bấm
    webConfigSetTouchEnabledOnContents(&cfg, true);
    webConfigSetPageCache(&cfg, true);
    webConfigSetWebAudio(&cfg, true);
    webConfigSetMediaAutoPlay(&cfg, true);
    webConfigSetMediaPlayerAutoClose(&cfg, true);
    webConfigSetMediaPlayerSpeedControl(&cfg, true);
    webConfigSetPageScrollIndicator(&cfg, true);
    webConfigSetBootDisplayKind(&cfg, WebBootDisplayKind_Black);
    webConfigSetUserAgentAdditionalString(&cfg, "NetChillNX/" VERSION);
    return webConfigShow(&cfg, &reply);
}

// ---------- Vẽ ----------
static void color(Uint32 rgb, Uint8 a) { SDL_SetRenderDrawColor(R, rgb >> 16, (rgb >> 8) & 255, rgb & 255, a); }
static void roundRect(int x, int y, int w, int h, int r, Uint32 rgb, Uint8 a) {
    color(rgb, a);
    for (int i = 0; i < h; i++) {
        int dy = i < r ? r - i : i >= h - r ? i - (h - r - 1) : 0, dx = 0;
        if (dy) { float t = r * r - (float)dy * dy; dx = r - (t > 0 ? (int)SDL_sqrtf(t) : 0); }
        SDL_RenderDrawLine(R, x + dx, y + i, x + w - 1 - dx, y + i);
    }
}
// Bộ nhớ đệm chữ: không dựng lại texture mỗi khung hình
typedef struct { char s[200]; TTF_Font* f; Uint32 c; SDL_Texture* t; int w, h; } TextC;
static TextC cache[96];
static int cacheN;
static TextC* text(TTF_Font* f, const char* s, Uint32 rgb) {
    for (int i = 0; i < cacheN; i++) if (cache[i].f == f && cache[i].c == rgb && !strcmp(cache[i].s, s)) return &cache[i];
    if (cacheN == 96) { for (int i = 0; i < cacheN; i++) SDL_DestroyTexture(cache[i].t); cacheN = 0; }
    SDL_Surface* sf = TTF_RenderUTF8_Blended(f, *s ? s : " ", (SDL_Color){rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255});
    TextC* e = &cache[cacheN++];
    snprintf(e->s, sizeof e->s, "%s", s); e->f = f; e->c = rgb;
    e->t = SDL_CreateTextureFromSurface(R, sf); e->w = sf->w; e->h = sf->h;
    SDL_FreeSurface(sf);
    return e;
}
static int draw(TTF_Font* f, const char* s, int x, int y, Uint32 rgb, int align) {   // align: 0 trái, 1 giữa, 2 phải
    TextC* e = text(f, s, rgb);
    SDL_Rect d = { x - (align == 1 ? e->w / 2 : align == 2 ? e->w : 0), y, e->w, e->h };
    SDL_RenderCopy(R, e->t, NULL, &d);
    return e->w;
}

typedef struct { const char* title; const char* sub; const char* path; const char* glyph; } Tile;
static const Tile tiles[] = {
    // Trang riêng cho trình duyệt Switch (nx.html): phông tiếng Việt nhúng sẵn, JavaScript kiểu cũ
    { "Xem phim", "Trang chủ Net & Chill", "nx.html#/", "▶" },
    { "Xem tiếp", "Phim đang xem dở", "nx.html#/history", "↻" },
    { "Tìm kiếm", "Tìm phim theo tên", "nx.html#/search", "" },
    { "Danh sách", "Phim đã lưu của tôi", "nx.html#/list", "★" },
    { "Phim bộ", "Tất cả phim bộ", "nx.html#/series", "☰" },
    { "Phim lẻ", "Tất cả phim lẻ", "nx.html#/movies", "♪" },
    { "Cập nhật", "Phiên bản " VERSION, NULL, "⇩" },
    { "Thoát", "Về Homebrew Menu", NULL, "✕" },
};
#define NT (int)(sizeof tiles / sizeof *tiles)
#define COLS 4
#define TW 268
#define TH 150
#define GAP 22
#define GX ((W - (COLS * TW + (COLS - 1) * GAP)) / 2)
#define GY 300

static void tileRect(int i, SDL_Rect* r) { *r = (SDL_Rect){ GX + (i % COLS) * (TW + GAP), GY + (i / COLS) * (TH + GAP), TW, TH }; }

static char note[200];
static Uint32 noteUntil;
static void say(const char* s) { snprintf(note, sizeof note, "%s", s); noteUntil = SDL_GetTicks() + 4500; }

static void drawStatus(void) {
    char buf[64];
    time_t t = time(NULL);
    struct tm* tm = localtime(&t);
    int x = W - 48;
    u32 pct = 0; PsmChargerType ch = PsmChargerType_Unconnected;
    if (R_SUCCEEDED(psmGetBatteryChargePercentage(&pct))) {
        psmGetChargerType(&ch);
        snprintf(buf, sizeof buf, "Pin %u%%%s", pct, ch != PsmChargerType_Unconnected ? " · đang sạc" : "");
        x -= draw(fSmall, buf, x, 34, pct <= 15 && ch == PsmChargerType_Unconnected ? 0xff5a63 : 0xd0d0d0, 2) + 28;
    }
    NifmInternetConnectionType ct; u32 str = 0; NifmInternetConnectionStatus cs;
    bool net = R_SUCCEEDED(nifmGetInternetConnectionStatus(&ct, &str, &cs)) && cs == NifmInternetConnectionStatus_Connected;
    snprintf(buf, sizeof buf, net ? (ct == NifmInternetConnectionType_WiFi ? "Wi-Fi %s" : "Có mạng") : "Mất mạng",
             str >= 3 ? "mạnh" : str == 2 ? "vừa" : "yếu");
    x -= draw(fSmall, buf, x, 34, net ? 0xd0d0d0 : 0xff5a63, 2) + 28;
    snprintf(buf, sizeof buf, "%02d:%02d", tm->tm_hour, tm->tm_min);
    draw(fSmall, buf, x, 34, 0xffffff, 2);
}

static void drawUpdateModal(void) {
    color(0x000000, 170); SDL_RenderFillRect(R, &(SDL_Rect){0, 0, W, H});
    int mw = 720, mh = uState == U_DOWNLOADING || uState == U_DONE ? 230 : 380, mx = (W - mw) / 2, my = (H - mh) / 2;
    roundRect(mx, my, mw, mh, 22, 0x1c1d22, 255);
    int y = my + 36;
    char buf[200];
    if (uState == U_DOWNLOADING) {
        snprintf(buf, sizeof buf, "Đang tải bản %s", uVersion);
        draw(fMid, buf, mx + 40, y, 0xffffff, 0); y += 80;
        roundRect(mx + 40, y, mw - 80, 14, 7, 0x33343a, 255);
        float p = uProgress;
        if (p >= 0) roundRect(mx + 40, y, (int)((mw - 80) * (p > 1 ? 1 : p)), 14, 7, 0xe50914, 255);
        else { int off = (SDL_GetTicks() / 3) % (mw - 80 - 160); roundRect(mx + 40 + off, y, 160, 14, 7, 0xe50914, 255); }
        y += 34;
        if (p >= 0) { snprintf(buf, sizeof buf, "%d%%", (int)(p * 100 > 100 ? 100 : p * 100)); draw(fSmall, buf, mx + 40, y, 0xb3b3b3, 0); }
        draw(fSmall, "Đừng tắt máy trong lúc tải", mx + mw - 40, y, 0x8a8a8a, 2);
        return;
    }
    if (uState == U_DONE) { draw(fMid, "Đã cập nhật! Đang mở lại…", mx + mw / 2, my + mh / 2 - 24, 0xffffff, 1); return; }
    snprintf(buf, sizeof buf, "Có bản mới %s", uVersion);
    draw(fMid, buf, mx + 40, y, 0xffffff, 0); y += 64;
    // Nội dung thay đổi: tách theo dòng
    char notes[600]; snprintf(notes, sizeof notes, "%s", *uNotes ? uNotes : "Bản cập nhật mới của Net & Chill đã sẵn sàng.");
    for (char* line = strtok(notes, "\n"); line && y < my + mh - 110; line = strtok(NULL, "\n")) { draw(fSmall, line, mx + 40, y, 0xd0d0d0, 0); y += 34; }
    if (uState == U_FAILED) draw(fSmall, uError, mx + 40, my + mh - 120, 0xff5a63, 0);
    int bx = mx + mw - 40;
    bx -= draw(fSmall, "Ⓑ  Để sau", bx, my + mh - 66, 0xb3b3b3, 2) + 40;
    roundRect(bx - 270, my + mh - 82, 270, 60, 16, 0xe50914, 255);
    draw(fSmall, uState == U_FAILED ? "Ⓐ  Thử lại" : "Ⓐ  Cập nhật ngay", bx - 135, my + mh - 66, 0xffffff, 1);
}

static void render(int sel, bool modal) {
    // Nền + quầng đỏ mờ sau logo (nhiều vòng tròn chồng nhau) — vẽ một lần vào texture, mỗi khung hình chỉ dán lại
    static SDL_Texture* bg;
    if (!bg && (bg = SDL_CreateTexture(R, SDL_PIXELFORMAT_RGBA8888, SDL_TEXTUREACCESS_TARGET, W, H))) {
        SDL_SetRenderTarget(R, bg);
        color(0x0f1014, 255); SDL_RenderClear(R);
        for (int r = 380; r > 20; r -= 12) roundRect(165 - r, 145 - r, r * 2, r * 2, r, 0xe50914, 5);
        SDL_SetRenderTarget(R, NULL);
    }
    color(0x0f1014, 255); SDL_RenderClear(R);
    if (bg) SDL_RenderCopy(R, bg, NULL, NULL);
    SDL_RenderCopy(R, logo, NULL, &(SDL_Rect){ 90, 70, 150, 150 });
    draw(fBig, "NET & CHILL", 272, 92, 0xffffff, 0);
    draw(fSmall, "Phim hay mỗi ngày — ngay trên Nintendo Switch", 276, 168, 0xb3b3b3, 0);
    drawStatus();
    if (uState == U_AVAILABLE && !modal) {
        char b[80]; snprintf(b, sizeof b, "Có bản mới %s — chọn Cập nhật", uVersion);
        int w = text(fTiny, b, 0xffffff)->w;
        roundRect(W - 48 - w - 32, 86, w + 32, 40, 20, 0xe50914, 255);
        draw(fTiny, b, W - 48 - 16, 94, 0xffffff, 2);
    }
    for (int i = 0; i < NT; i++) {
        SDL_Rect r; tileRect(i, &r);
        bool on = i == sel && !modal;
        if (on) roundRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10, 22, 0xffffff, 255);
        roundRect(r.x, r.y, r.w, r.h, 18, on ? 0xe50914 : 0x1d1e23, 255);
        Uint32 ic = on ? 0xffffff : 0xe50914;
        if (*tiles[i].glyph) draw(fSym, tiles[i].glyph, r.x + 26, r.y + 16, ic, 0);
        else {   // kính lúp
            roundRect(r.x + 28, r.y + 24, 30, 30, 15, ic, 255);
            roundRect(r.x + 33, r.y + 29, 20, 20, 10, on ? 0xe50914 : 0x1d1e23, 255);
            color(ic, 255);
            for (int d = -2; d <= 2; d++) SDL_RenderDrawLine(R, r.x + 54 + d, r.y + 50, r.x + 66 + d, r.y + 62);
        }
        draw(fMid, tiles[i].title, r.x + 26, r.y + 70, 0xffffff, 0);
        draw(fTiny, i == 6 && uState == U_AVAILABLE ? "Có bản mới!" : tiles[i].sub, r.x + 26, r.y + 112, on ? 0xffe0e2 : 0x9a9a9a, 0);
        if (i == 6 && uState == U_AVAILABLE) roundRect(r.x + r.w - 34, r.y + 20, 14, 14, 7, on ? 0xffffff : 0xe50914, 255);
    }
    if (*note && SDL_GetTicks() < noteUntil) draw(fSmall, note, W / 2, H - 92, 0xf5b301, 1);
    color(0x2a2b30, 255); SDL_RenderDrawLine(R, 48, H - 56, W - 48, H - 56);
    draw(fTiny, "Ⓐ Chọn    (+) Thoát    Trong trang phim: cần trái di con trỏ · Ⓐ bấm · Ⓑ quay lại", 48, H - 44, 0x8a8a8a, 0);
    draw(fTiny, "v" VERSION, W - 48, H - 44, 0x5a5a5a, 2);
    if (modal) drawUpdateModal();
    SDL_RenderPresent(R);
}

int main(int argc, char* argv[]) {
    if (argc > 0 && argv[0] && !strncmp(argv[0], "sdmc:/", 6)) snprintf(selfPath, sizeof selfPath, "%s", argv[0]);
    romfsInit();
    socketInitializeDefault();
    psmInitialize();
    nifmInitialize(NifmServiceType_User);
    curl_global_init(CURL_GLOBAL_DEFAULT);
    AppletType at = appletGetAppletType();
    appMode = at == AppletType_Application || at == AppletType_SystemApplication;

    SDL_Init(SDL_INIT_VIDEO);
    SDL_Window* win = SDL_CreateWindow("Net & Chill", 0, 0, W, H, 0);
    R = SDL_CreateRenderer(win, -1, SDL_RENDERER_ACCELERATED | SDL_RENDERER_PRESENTVSYNC);
    SDL_SetRenderDrawBlendMode(R, SDL_BLENDMODE_BLEND);
    TTF_Init();
    IMG_Init(IMG_INIT_PNG);
    fBig = TTF_OpenFont("romfs:/inter-SemiBold.otf", 64);
    fMid = TTF_OpenFont("romfs:/inter-SemiBold.otf", 34);
    fSmall = TTF_OpenFont("romfs:/inter-Regular.otf", 26);
    fTiny = TTF_OpenFont("romfs:/inter-Regular.otf", 21);
    fSym = TTF_OpenFont("romfs:/symbols.ttf", 38);
    logo = IMG_LoadTexture(R, "romfs:/logo.png");

    padConfigureInput(1, HidNpadStyleSet_NpadStandard);
    PadState pad;
    padInitializeDefault(&pad);
    hidInitializeTouchScreen();

    startCheck();
    int sel = 0;
    bool modal = false, running = true, relaunch = false, manualCheck = false;
    Uint32 doneAt = 0;
    while (running && appletMainLoop()) {
        padUpdate(&pad);
        u64 k = padGetButtonsDown(&pad);
        int act = -1;
        // Chạm màn hình (cầm tay)
        SDL_Event ev;
        while (SDL_PollEvent(&ev)) {
            if (ev.type == SDL_QUIT) running = false;
            if (ev.type == SDL_FINGERDOWN && !modal) {
                int x = ev.tfinger.x * W, y = ev.tfinger.y * H;
                for (int i = 0; i < NT; i++) { SDL_Rect r; tileRect(i, &r); if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) { sel = i; act = i; } }
            }
        }
        if (manualCheck && uState != U_CHECKING) {
            manualCheck = false;
            if (uState == U_AVAILABLE) modal = true;
            else say(uState == U_NONE ? "Bạn đang dùng bản mới nhất" : "Không kết nối được máy chủ — kiểm tra Wi-Fi");
        }
        if (modal) {
            if (uState == U_DONE) { if (!doneAt) doneAt = SDL_GetTicks(); if (SDL_GetTicks() - doneAt > 900) { relaunch = true; running = false; } }
            else if (uState != U_DOWNLOADING) {
                if (k & HidNpadButton_A) startDownload();
                if (k & HidNpadButton_B) { modal = false; if (uState == U_FAILED) uState = U_AVAILABLE; }
            }
        } else {
            if (k & (HidNpadButton_AnyLeft)) sel = sel % COLS ? sel - 1 : sel;
            if (k & (HidNpadButton_AnyRight)) sel = sel % COLS < COLS - 1 && sel + 1 < NT ? sel + 1 : sel;
            if (k & (HidNpadButton_AnyUp)) sel = sel >= COLS ? sel - COLS : sel;
            if (k & (HidNpadButton_AnyDown)) sel = sel + COLS < NT ? sel + COLS : sel;
            if (k & HidNpadButton_A) act = sel;
            if (k & HidNpadButton_Plus) running = false;
        }
        if (act >= 0) {
            if (tiles[act].path) {
                render(sel, false);
                Result rc = openSite(tiles[act].path);
                if (R_FAILED(rc)) say(appMode ? "Không mở được trình duyệt — thử lại nhé"
                                              : "Giữ nút R khi mở một game để vào Homebrew Menu, rồi chạy lại Net & Chill");
            } else if (act == 6) {
                if (uState == U_AVAILABLE || uState == U_FAILED) modal = true;
                else if (uState != U_CHECKING) { startCheck(); manualCheck = true; say("Đang kiểm tra bản mới…"); }
            } else running = false;
        }
        render(sel, modal);
    }

    for (int i = 0; i < cacheN; i++) SDL_DestroyTexture(cache[i].t);
    SDL_DestroyTexture(logo);
    TTF_CloseFont(fBig); TTF_CloseFont(fMid); TTF_CloseFont(fSmall); TTF_CloseFont(fTiny); TTF_CloseFont(fSym);
    TTF_Quit(); IMG_Quit();
    SDL_DestroyRenderer(R); SDL_DestroyWindow(win); SDL_Quit();
    curl_global_cleanup();
    nifmExit(); psmExit(); socketExit(); romfsExit();
    // Mở lại bản vừa cập nhật (hbloader chạy file này ngay sau khi thoát)
    if (relaunch) envSetNextLoad(selfPath, selfPath);
    return 0;
}
