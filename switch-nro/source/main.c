// Net & Chill cho Nintendo Switch (Atmosphère, homebrew .nro)
// Giao diện kiểu TV: ảnh lớn của phim đang chọn ở trên, các hàng poster (Xem tiếp, Mới cập nhật, Phim bộ, Phim lẻ, Danh sách)
// lấy thẳng từ máy chủ. Đăng nhập một lần trong ứng dụng; mở phim → trình duyệt của Switch nhận phiên qua mã chuyển phiên
// (/api/handoff) rồi vào trang riêng cho Switch (nx.html) — không phải gõ lại mật khẩu.
// Tự cập nhật: đọc app/version.json (mục "nro") → tải NetChill.nro mới, ghi đè chính nó rồi mở lại.
// Không cần khoá của Nintendo, không cài vào hệ thống — chạy từ Homebrew Menu.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <ctype.h>
#include <math.h>
#include <time.h>
#include <sys/stat.h>
#include <dirent.h>
#include <switch.h>
#include <SDL2/SDL.h>
#include <SDL2/SDL_ttf.h>
#include <SDL2/SDL_image.h>
#include <curl/curl.h>
#include <jansson.h>
#include <mpv/client.h>
#include <mpv/render_gl.h>
#include <mpv/stream_cb.h>

#ifndef SITE
#define SITE "https://netchill.id.vn/"
#endif
#ifndef DATA_DIR
#define DATA_DIR "sdmc:/switch/NetChill"
#endif
#ifndef ASSET_DIR
#define ASSET_DIR "romfs:/"
#endif
#define VERSION "2.4.0"
#define VERSION_CODE 19
#define W 1280
#define H 720

// Bảng màu
#define C_BG 0x0b0c10
#define C_CARD 0x1b1c22
#define C_RED 0xe50914
#define C_SUB 0xa8a8b0
#define C_DIM 0x6b6b75

static SDL_Renderer* R;
static TTF_Font *fHero, *fTitle, *fBody, *fSmall, *fTiny, *fBold;
static SDL_Texture *logoTex, *wordTex;
static char selfPath[FS_MAX_PATH] = "sdmc:/switch/NetChill.nro";
static bool appMode = true;
static float tsec;                                 // thời gian (giây) cho hiệu ứng

// ============================================================ Mạng ============================================================
typedef struct { char* buf; size_t len; } Mem;
static size_t toMem(void* p, size_t sz, size_t n, void* u) {
    Mem* m = u; size_t add = sz * n;
    char* b = realloc(m->buf, m->len + add + 1);
    if (!b) return 0;
    m->buf = b; memcpy(b + m->len, p, add); m->len += add; b[m->len] = 0;
    return add;
}
static char session[100];                          // cookie phiên "ncs" của ứng dụng
static SDL_mutex* netLock;
static size_t onHeader(char* p, size_t sz, size_t n, void* u) {
    size_t len = sz * n;
    if (len > 16 && !strncasecmp(p, "set-cookie: ncs=", 16)) {
        size_t i = 16, j = 0;
        char v[100];
        while (i < len && p[i] != ';' && p[i] != '\r' && j < sizeof v - 1) v[j++] = p[i++];
        v[j] = 0;
        SDL_LockMutex(netLock); snprintf(session, sizeof session, "%s", v); SDL_UnlockMutex(netLock);
    }
    return len;
}
static CURL* mkCurl(const char* path) {
    char url[600];
    snprintf(url, sizeof url, "%s%s", SITE, path[0] == '/' ? path + 1 : path);
    CURL* c = curl_easy_init();
    curl_easy_setopt(c, CURLOPT_URL, url);
    curl_easy_setopt(c, CURLOPT_FOLLOWLOCATION, 1L);
    curl_easy_setopt(c, CURLOPT_USERAGENT, "NetChillNX/" VERSION);
    curl_easy_setopt(c, CURLOPT_CONNECTTIMEOUT, 8L);
    curl_easy_setopt(c, CURLOPT_NOSIGNAL, 1L);
    char ck[140] = "";
    SDL_LockMutex(netLock);
    if (*session) snprintf(ck, sizeof ck, "ncs=%s", session);
    SDL_UnlockMutex(netLock);
    if (*ck) curl_easy_setopt(c, CURLOPT_COOKIE, ck);     // curl tự chép chuỗi
    return c;
}
// Gọi API JSON; trả mã HTTP (0 = mất mạng). out (nếu có) nhận nội dung trả về.
static long apiCall(const char* method, const char* path, const char* body, Mem* out) {
    CURL* c = mkCurl(path);
    struct curl_slist* hd = NULL;
    Mem tmp = {0};
    curl_easy_setopt(c, CURLOPT_TIMEOUT, 20L);
    curl_easy_setopt(c, CURLOPT_CUSTOMREQUEST, method);
    curl_easy_setopt(c, CURLOPT_WRITEFUNCTION, toMem);
    curl_easy_setopt(c, CURLOPT_WRITEDATA, out ? out : &tmp);
    curl_easy_setopt(c, CURLOPT_HEADERFUNCTION, onHeader);
    if (body) {
        hd = curl_slist_append(hd, "content-type: application/json");
        curl_easy_setopt(c, CURLOPT_HTTPHEADER, hd);
        curl_easy_setopt(c, CURLOPT_POSTFIELDS, body);
    }
    long code = 0;
    if (curl_easy_perform(c) == CURLE_OK) curl_easy_getinfo(c, CURLINFO_RESPONSE_CODE, &code);
    curl_easy_cleanup(c);
    curl_slist_free_all(hd);
    free(tmp.buf);
    return code;
}
static void saveText(const char* name, const char* s) {
    char p[300]; snprintf(p, sizeof p, DATA_DIR "/%s", name);
    FILE* f = fopen(p, "w"); if (f) { fputs(s, f); fclose(f); }
}
static void loadText(const char* name, char* out, size_t n) {
    char p[300]; snprintf(p, sizeof p, DATA_DIR "/%s", name);
    out[0] = 0;
    FILE* f = fopen(p, "r"); if (!f) return;
    size_t r = fread(out, 1, n - 1, f); out[r] = 0; fclose(f);
    while (r && (out[r - 1] == '\n' || out[r - 1] == '\r')) out[--r] = 0;
}
static const char* jstr(json_t* o, const char* k) { const char* s = json_string_value(json_object_get(o, k)); return s ? s : ""; }

// ============================================================ Thư viện ============================================================
typedef struct { char id[16], title[160], series[160], thumb[220], vposter[220], desc[400], sub[220]; int episode, res; double duration, created, intro0, intro1, credits; } Vid;
typedef struct { char key[180], name[160], poster[220], thumb[220], meta[160], desc[400], genres[120], rsrc[8]; bool show; int* eps; int nEps, year, res, likes; double created, rating; } Title;
typedef struct { int title, vid; float pct; double updated; } Cont;
typedef struct { char id[48], name[64]; Uint32 color; } Prof;

static Vid* vids; static int nVids;
static Title* titles; static int nTitles;
static Prof profs[12]; static int nProfs;
static Prof* prof;
static char userName[64];
static json_t* progress;                           // { "u-<id>": { time, duration, updated } }
static char favs[64][180]; static int nFavs;

// Bỏ dấu tiếng Việt (UTF-8) → a-z0-9 nối bằng "-", giống slug() của trang web
static void slugify(const char* s, char* out, size_t n) {
    static const char* map[][2] = {
        {"àáạảãâầấậẩẫăằắặẳẵÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴ", "a"}, {"èéẹẻẽêềếệểễÈÉẸẺẼÊỀẾỆỂỄ", "e"}, {"ìíịỉĩÌÍỊỈĨ", "i"},
        {"òóọỏõôồốộổỗơờớợởỡÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠ", "o"}, {"ùúụủũưừứựửữÙÚỤỦŨƯỪỨỰỬỮ", "u"}, {"ỳýỵỷỹỲÝỴỶỸ", "y"}, {"đĐ", "d"} };
    size_t j = 0; bool dash = false;
    for (const unsigned char* p = (const unsigned char*)s; *p && j < n - 1;) {
        char c = 0; int len = 1;
        if (*p < 0x80) c = (char)tolower(*p);
        else {
            len = (*p >= 0xF0) ? 4 : (*p >= 0xE0) ? 3 : 2;
            for (int g = 0; g < 7 && !c; g++)
                for (const char* q = map[g][0]; *q; ) {
                    int ql = ((unsigned char)*q >= 0xE0) ? 3 : ((unsigned char)*q >= 0xC0) ? 2 : 1;
                    if (ql == len && !memcmp(q, p, len)) { c = map[g][1][0]; break; }
                    q += ql;
                }
        }
        p += len;
        if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')) { if (dash && j && j < n - 2) out[j++] = '-'; dash = false; out[j++] = c; }
        else dash = true;
    }
    out[j] = 0;
    if (!j) snprintf(out, n, "bo-phim");
}
static int titleCmp(const void* a, const void* b) { double d = ((const Title*)b)->created - ((const Title*)a)->created; return d > 0 ? 1 : d < 0 ? -1 : 0; }
static int epCmp(const void* a, const void* b) {
    const Vid *x = &vids[*(const int*)a], *y = &vids[*(const int*)b];
    int ex = x->episode ? x->episode : 1000000000, ey = y->episode ? y->episode : 1000000000;
    return ex != ey ? (ex < ey ? -1 : 1) : (x->created < y->created ? -1 : 1);
}
static int findTitle(const char* key) { for (int i = 0; i < nTitles; i++) if (!strcmp(titles[i].key, key)) return i; return -1; }

static void freeLibrary(void) {
    for (int i = 0; i < nTitles; i++) free(titles[i].eps);
    free(titles); free(vids); titles = NULL; vids = NULL; nTitles = nVids = 0;
}
static void buildLibrary(json_t* boot) {
    freeLibrary();
    json_t* vs = json_object_get(boot, "videos");
    json_t* ss = json_object_get(boot, "series");
    nVids = json_array_size(vs);
    vids = calloc(nVids + 1, sizeof(Vid));
    titles = calloc(nVids + 1, sizeof(Title));
    for (int i = 0; i < nVids; i++) {
        json_t* v = json_array_get(vs, i); Vid* d = &vids[i];
        snprintf(d->id, sizeof d->id, "%s", jstr(v, "id"));
        snprintf(d->title, sizeof d->title, "%s", jstr(v, "title"));
        snprintf(d->series, sizeof d->series, "%s", jstr(v, "series"));
        snprintf(d->thumb, sizeof d->thumb, "%s", jstr(v, "thumb"));
        snprintf(d->vposter, sizeof d->vposter, "%s", jstr(v, "vposter"));
        snprintf(d->desc, sizeof d->desc, "%s", jstr(v, "description"));
        // Phụ đề: phụ đề chính, không có thì phụ đề AI (máy chủ chỉ trả phụ đề AI cho tài khoản ChillX)
        snprintf(d->sub, sizeof d->sub, "%s", *jstr(v, "subtitle") ? jstr(v, "subtitle") : jstr(json_object_get(v, "aiSub"), "url"));
        d->episode = json_integer_value(json_object_get(v, "episode"));
        d->res = json_integer_value(json_object_get(v, "res"));
        d->duration = json_number_value(json_object_get(v, "duration"));
        d->created = json_number_value(json_object_get(v, "created"));
        json_t* in = json_object_get(v, "intro");     // đoạn giới thiệu [a, b] (giây) → nút Bỏ Qua Giới Thiệu
        if (json_array_size(in) == 2) { d->intro0 = json_number_value(json_array_get(in, 0)); d->intro1 = json_number_value(json_array_get(in, 1)); }
        d->credits = json_number_value(json_object_get(v, "credits"));   // giây bắt đầu đoạn cuối phim → mời xem tập sau
        char key[180];
        if (*d->series) { char sl[160]; slugify(d->series, sl, sizeof sl); snprintf(key, sizeof key, "s-%s", sl); }
        else snprintf(key, sizeof key, "u-%s", d->id);
        int ti = *d->series ? findTitle(key) : -1;
        Title* t;
        if (ti < 0) {
            t = &titles[nTitles++];
            snprintf(t->key, sizeof t->key, "%s", key);
            snprintf(t->name, sizeof t->name, "%s", *d->series ? d->series : d->title);
            t->show = *d->series;
            t->eps = malloc(sizeof(int) * (nVids + 1));
            json_t* meta = json_object_get(v, "meta");
            if (t->show) for (size_t k = 0; k < json_array_size(ss); k++) {
                json_t* s = json_array_get(ss, k);
                if (!strcasecmp(jstr(s, "name"), d->series)) {
                    snprintf(t->poster, sizeof t->poster, "%s", jstr(s, "vposter"));
                    snprintf(t->thumb, sizeof t->thumb, "%s", jstr(s, "poster"));
                    snprintf(t->desc, sizeof t->desc, "%s", jstr(s, "description"));
                    meta = json_object_get(s, "meta");
                }
            }
            if (meta) {
                char g[120] = ""; json_t* gs = json_object_get(meta, "genres");
                for (size_t k = 0; k < json_array_size(gs) && k < 3; k++) {
                    const char* gn = json_string_value(json_array_get(gs, k));
                    if (gn && strlen(g) + strlen(gn) + 3 < sizeof g) { if (*g) strcat(g, ", "); strcat(g, gn); }
                }
                int y = (int)json_integer_value(json_object_get(meta, "year"));
                t->year = y;
                // Điểm như web: IMDb (OMDb) · TMDB · điểm nhập tay
                double im = json_number_value(json_object_get(meta, "imdbRating")), rt = json_number_value(json_object_get(meta, "rating"));
                bool tmdb = !strcmp(jstr(meta, "ratingSource"), "tmdb") || json_object_get(meta, "tmdbId");
                if (im > 0) { t->rating = im; snprintf(t->rsrc, sizeof t->rsrc, "IMDb"); }
                else if (rt > 0) { t->rating = rt; snprintf(t->rsrc, sizeof t->rsrc, "%s", tmdb ? "TMDB" : "Điểm"); }
                snprintf(t->genres, sizeof t->genres, "%s", g);
                if (y && *g) snprintf(t->meta, sizeof t->meta, "%d  ·  %s", y, g);
                else if (y) snprintf(t->meta, sizeof t->meta, "%d", y);
                else snprintf(t->meta, sizeof t->meta, "%s", g);
                if (!*t->desc) snprintf(t->desc, sizeof t->desc, "%s", jstr(meta, "overview"));
            }
        } else t = &titles[ti];
        t->eps[t->nEps++] = i;
        if (d->res > t->res) t->res = d->res;
        if (d->created > t->created) t->created = d->created;
        if (!*t->desc && *d->desc) snprintf(t->desc, sizeof t->desc, "%s", d->desc);
    }
    for (int i = 0; i < nTitles; i++) {
        Title* t = &titles[i];
        qsort(t->eps, t->nEps, sizeof(int), epCmp);
        for (int k = 0; k < t->nEps && !*t->thumb; k++) snprintf(t->thumb, sizeof t->thumb, "%s", vids[t->eps[k]].thumb);
        for (int k = 0; k < t->nEps && !*t->poster; k++) snprintf(t->poster, sizeof t->poster, "%s", vids[t->eps[k]].vposter);
    }
    qsort(titles, nTitles, sizeof(Title), titleCmp);
    nProfs = 0;
    json_t* ps = json_object_get(boot, "profiles");
    for (size_t i = 0; i < json_array_size(ps) && nProfs < 12; i++) {
        json_t* p = json_array_get(ps, i); Prof* d = &profs[nProfs++];
        snprintf(d->id, sizeof d->id, "%s", jstr(p, "id"));
        snprintf(d->name, sizeof d->name, "%s", jstr(p, "name"));
        const char* c = jstr(p, "color");
        d->color = *c == '#' ? (Uint32)strtoul(c + 1, NULL, 16) : C_RED;
    }
}

// ============================================================ Ảnh (tải nền + nhớ trên thẻ) ============================================================
typedef struct { char key[260]; int w, h; volatile int state; SDL_Surface* surf; SDL_Texture* tex; Uint32 used; } Img;   // state: 0 chờ, 1 đang tải, 2 xong, 3 lỗi
#define NIMG 160
static Img imgs[NIMG];
static SDL_mutex* imgLock;
static SDL_cond* imgCond;
static volatile bool quitting;

static Uint64 fnv(const char* s) { Uint64 h = 1469598103934665603ULL; while (*s) { h ^= (unsigned char)*s++; h *= 1099511628211ULL; } return h; }
// Cắt giữa cho đúng tỉ lệ rồi thu nhỏ — ảnh nhỏ, nhẹ RAM, vẽ nhanh
static SDL_Surface* fitSurface(SDL_Surface* src, int w, int h) {
    SDL_Surface* s = SDL_ConvertSurfaceFormat(src, SDL_PIXELFORMAT_RGBA32, 0);
    if (!s) return NULL;
    SDL_Rect cr = { 0, 0, s->w, s->h };
    if ((float)s->w / s->h > (float)w / h) { cr.w = s->h * w / h; cr.x = (s->w - cr.w) / 2; }
    else { cr.h = s->w * h / w; cr.y = (s->h - cr.h) / 2; }
    SDL_Surface* d = SDL_CreateRGBSurfaceWithFormat(0, w, h, 32, SDL_PIXELFORMAT_RGBA32);
    if (d && SDL_SoftStretchLinear(s, &cr, d, NULL)) SDL_BlitScaled(s, &cr, d, NULL);
    SDL_FreeSurface(s);
    return d;
}
static int imgThread(void* _) {
    while (!quitting) {
        SDL_LockMutex(imgLock);
        int pick = -1; Uint32 best = 0;
        for (int i = 0; i < NIMG; i++) if (imgs[i].key[0] && imgs[i].state == 0 && imgs[i].used >= best) { best = imgs[i].used; pick = i; }
        if (pick < 0) { SDL_CondWaitTimeout(imgCond, imgLock, 500); SDL_UnlockMutex(imgLock); continue; }
        Img* im = &imgs[pick]; im->state = 1;
        char url[260]; snprintf(url, sizeof url, "%s", im->key);
        int w = im->w, h = im->h;
        SDL_UnlockMutex(imgLock);

        char path[320]; snprintf(path, sizeof path, DATA_DIR "/cache/%016llx", (unsigned long long)fnv(url));
        SDL_Surface* raw = IMG_Load(path);
        if (!raw) {
            Mem m = {0};
            CURL* c = mkCurl(url);
            curl_easy_setopt(c, CURLOPT_TIMEOUT, 20L);
            curl_easy_setopt(c, CURLOPT_WRITEFUNCTION, toMem);
            curl_easy_setopt(c, CURLOPT_WRITEDATA, &m);
            long code = 0;
            if (curl_easy_perform(c) == CURLE_OK) curl_easy_getinfo(c, CURLINFO_RESPONSE_CODE, &code);
            curl_easy_cleanup(c);
            if (code == 200 && m.len) {
                raw = IMG_Load_RW(SDL_RWFromConstMem(m.buf, m.len), 1);
                if (raw) { FILE* f = fopen(path, "wb"); if (f) { fwrite(m.buf, 1, m.len, f); fclose(f); } }
            }
            free(m.buf);
        }
        SDL_Surface* fit = raw ? fitSurface(raw, w, h) : NULL;
        if (raw) SDL_FreeSurface(raw);
        SDL_LockMutex(imgLock);
        if (im->state == 1 && !strcmp(im->key, url) && im->w == w && im->h == h) { im->surf = fit; im->state = fit ? 2 : 3; }
        else if (fit) SDL_FreeSurface(fit);
        SDL_UnlockMutex(imgLock);
    }
    return 0;
}
// Ảnh (đường dẫn của máy chủ) đã thu về cỡ w×h; chưa có thì xếp hàng tải và trả NULL
static SDL_Texture* image(const char* url, int w, int h) {
    if (!url || !*url) return NULL;
    // Ô ảnh nhỏ (poster, thẻ tập) → xin bản ảnh nhỏ của máy chủ (?s=1, ~540px) thay ảnh gốc 1280px: tải nhanh, giải mã nhẹ
    char key[260]; snprintf(key, sizeof key, "%s%s", url[0] == '/' ? url + 1 : url, w <= 560 && strstr(url, "v=") && !strstr(url, "s=1") ? "&s=1" : "");
    Uint32 now = SDL_GetTicks();
    SDL_LockMutex(imgLock);
    Img* hit = NULL; int freeSlot = -1, oldest = -1;
    for (int i = 0; i < NIMG; i++) {
        if (imgs[i].key[0] && imgs[i].w == w && imgs[i].h == h && !strcmp(imgs[i].key, key)) { hit = &imgs[i]; break; }
        if (!imgs[i].key[0]) { if (freeSlot < 0) freeSlot = i; }
        else if (imgs[i].state != 1 && (oldest < 0 || imgs[i].used < imgs[oldest].used)) oldest = i;
    }
    if (!hit) {
        int slot = freeSlot >= 0 ? freeSlot : oldest;     // hết chỗ → bỏ ảnh lâu không dùng nhất
        if (slot < 0) { SDL_UnlockMutex(imgLock); return NULL; }
        hit = &imgs[slot];
        if (hit->tex) SDL_DestroyTexture(hit->tex);
        if (hit->surf) SDL_FreeSurface(hit->surf);
        memset(hit, 0, sizeof *hit);
        snprintf(hit->key, sizeof hit->key, "%s", key); hit->w = w; hit->h = h;
        SDL_CondSignal(imgCond);
    }
    hit->used = now;
    if (hit->state == 2 && !hit->tex && hit->surf) {
        hit->tex = SDL_CreateTextureFromSurface(R, hit->surf);
        SDL_FreeSurface(hit->surf); hit->surf = NULL;
    }
    SDL_Texture* t = hit->tex;
    SDL_UnlockMutex(imgLock);
    return t;
}

// ============================================================ Vẽ ============================================================
static void color(Uint32 rgb, Uint8 a) { SDL_SetRenderDrawColor(R, rgb >> 16, (rgb >> 8) & 255, rgb & 255, a); }
static void fillRect(int x, int y, int w, int h, Uint32 rgb, Uint8 a) { color(rgb, a); SDL_RenderFillRect(R, &(SDL_Rect){ x, y, w, h }); }
static void roundRect(int x, int y, int w, int h, int r, Uint32 rgb, Uint8 a) {
    color(rgb, a);
    if (r * 2 > h) r = h / 2;
    if (r * 2 > w) r = w / 2;
    if (h - 2 * r > 0) SDL_RenderFillRect(R, &(SDL_Rect){ x, y + r, w, h - 2 * r });
    for (int i = 0; i < r; i++) {
        float dy = r - i - 0.5f; int dx = r - (int)(sqrtf(r * r - dy * dy) + 0.5f);
        SDL_RenderDrawLine(R, x + dx, y + i, x + w - 1 - dx, y + i);
        SDL_RenderDrawLine(R, x + dx, y + h - 1 - i, x + w - 1 - dx, y + h - 1 - i);
    }
}
// Viền bo góc dày th
static void ring(int x, int y, int w, int h, int r, int th, Uint32 rgb, Uint8 a) {
    color(rgb, a);
    for (int i = 0; i < h; i++) {
        // khoảng ngoài [xo0, xo1] trừ khoảng trong [xi0, xi1] trên dòng i
        float yy = i + 0.5f;
        int xo = 0;
        if (yy < r) { float d = r - yy; xo = r - (int)(sqrtf(r * r - d * d) + 0.5f); }
        else if (yy > h - r) { float d = yy - (h - r); xo = r - (int)(sqrtf(fmaxf(r * r - d * d, 0)) + 0.5f); }
        int ri = r - th; if (ri < 0) ri = 0;
        bool inner = i >= th && i < h - th;
        int xi = 0;
        if (inner) {
            float iy = i - th + 0.5f, ih = h - 2 * th;
            if (iy < ri) { float d = ri - iy; xi = ri - (int)(sqrtf(ri * ri - d * d) + 0.5f); }
            else if (iy > ih - ri) { float d = iy - (ih - ri); xi = ri - (int)(sqrtf(fmaxf(ri * ri - d * d, 0)) + 0.5f); }
        }
        if (!inner) SDL_RenderDrawLine(R, x + xo, y + i, x + w - 1 - xo, y + i);
        else {
            SDL_RenderDrawLine(R, x + xo, y + i, x + th + xi - 1, y + i);
            SDL_RenderDrawLine(R, x + w - th - xi, y + i, x + w - 1 - xo, y + i);
        }
    }
}
// Bo góc ảnh: tô 4 góc bằng màu nền (ảnh nằm trên nền phẳng)
static void cornerMask(int x, int y, int w, int h, int r, Uint32 bg) {
    color(bg, 255);
    for (int i = 0; i < r; i++) {
        float dy = r - i - 0.5f; int dx = r - (int)(sqrtf(r * r - dy * dy) + 0.5f);
        if (!dx) continue;
        SDL_RenderDrawLine(R, x, y + i, x + dx - 1, y + i);
        SDL_RenderDrawLine(R, x + w - dx, y + i, x + w - 1, y + i);
        SDL_RenderDrawLine(R, x, y + h - 1 - i, x + dx - 1, y + h - 1 - i);
        SDL_RenderDrawLine(R, x + w - dx, y + h - 1 - i, x + w - 1, y + h - 1 - i);
    }
}
// Dải chuyển màu (dọc / ngang) alpha a0 → a1, vẽ sẵn một lần vào texture
static SDL_Texture* gradient(Uint32 rgb, int w, int h, Uint8 a0, Uint8 a1, bool horizontal) {
    SDL_Surface* s = SDL_CreateRGBSurfaceWithFormat(0, w, h, 32, SDL_PIXELFORMAT_RGBA32);
    Uint32* px = s->pixels;
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
        float t = horizontal ? (float)x / (w - 1) : (float)y / (h - 1);
        t = t * t * (3 - 2 * t);
        px[y * (s->pitch / 4) + x] = SDL_MapRGBA(s->format, rgb >> 16, (rgb >> 8) & 255, rgb & 255, (Uint8)(a0 + (a1 - a0) * t));
    }
    SDL_Texture* t = SDL_CreateTextureFromSurface(R, s);
    SDL_SetTextureBlendMode(t, SDL_BLENDMODE_BLEND);
    SDL_FreeSurface(s);
    return t;
}
// Bộ nhớ đệm chữ (bỏ mục lâu không dùng nhất khi đầy)
typedef struct { char s[420]; TTF_Font* f; Uint32 c; int wrap; SDL_Texture* t; int w, h; Uint32 used; } TextC;
#define NTEXT 240
static TextC tcache[NTEXT];
static TextC* text(TTF_Font* f, const char* s, Uint32 rgb, int wrap) {
    Uint32 now = SDL_GetTicks(); int slot = 0;
    for (int i = 0; i < NTEXT; i++) {
        if (tcache[i].t && tcache[i].f == f && tcache[i].c == rgb && tcache[i].wrap == wrap && !strcmp(tcache[i].s, s)) { tcache[i].used = now; return &tcache[i]; }
        if (!tcache[i].t) { slot = i; break; }
        if (tcache[i].used < tcache[slot].used) slot = i;
    }
    TextC* e = &tcache[slot];
    if (e->t) SDL_DestroyTexture(e->t);
    SDL_Color c = { rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255 };
    SDL_Surface* sf = wrap ? TTF_RenderUTF8_Blended_Wrapped(f, *s ? s : " ", c, wrap) : TTF_RenderUTF8_Blended(f, *s ? s : " ", c);
    snprintf(e->s, sizeof e->s, "%s", s); e->f = f; e->c = rgb; e->wrap = wrap; e->used = now;
    e->t = sf ? SDL_CreateTextureFromSurface(R, sf) : NULL; e->w = sf ? sf->w : 0; e->h = sf ? sf->h : 0;
    if (sf) SDL_FreeSurface(sf);
    return e;
}
static int draw(TTF_Font* f, const char* s, int x, int y, Uint32 rgb, int align) {   // align: 0 trái, 1 giữa, 2 phải
    TextC* e = text(f, s, rgb, 0);
    if (!e->t) return 0;
    SDL_RenderCopy(R, e->t, NULL, &(SDL_Rect){ x - (align == 1 ? e->w / 2 : align == 2 ? e->w : 0), y, e->w, e->h });
    return e->w;
}
// Chữ quá dài → cắt bớt, thêm "…"
static int drawFit(TTF_Font* f, const char* s, int x, int y, int maxw, Uint32 rgb, int align) {
    char buf[220]; snprintf(buf, sizeof buf, "%s", s);
    int w = 0; TTF_SizeUTF8(f, buf, &w, NULL);
    if (w > maxw) {
        size_t n = strlen(buf);
        while (n > 2) {
            n--; while (n && ((unsigned char)buf[n] & 0xC0) == 0x80) n--;      // lùi tới đầu ký tự UTF-8
            buf[n] = 0;
            char t[230]; snprintf(t, sizeof t, "%s…", buf);
            TTF_SizeUTF8(f, t, &w, NULL);
            if (w <= maxw) return draw(f, t, x, y, rgb, align);
        }
    }
    return draw(f, buf, x, y, rgb, align);
}
static int drawWrap(TTF_Font* f, const char* s, int x, int y, int wrap, int maxLines, Uint32 rgb) {
    TextC* e = text(f, s, rgb, wrap);
    if (!e->t) return 0;
    int lh = TTF_FontLineSkip(f), h = e->h < lh * maxLines ? e->h : lh * maxLines;
    SDL_RenderCopy(R, e->t, &(SDL_Rect){ 0, 0, e->w, h }, &(SDL_Rect){ x, y, e->w, h });
    return h;
}
// ---------- Chạm màn hình (cầm tay): mỗi khung vẽ ghi lại các vùng bấm được; chạm vào → chọn mục / giả lập nút ----------
enum { HK_PAD = 1, HK_CARD, HK_DBTN, HK_EP, HK_FIELD, HK_MENU, HK_PROF };
typedef struct { SDL_Rect r; int kind; long long a; int b; } Hit;
#define NHIT 200
static Hit hits[NHIT]; static int nHits;
static void addHit(int x, int y, int w, int h, int kind, long long a, int b) { if (nHits < NHIT) hits[nHits++] = (Hit){ { x, y, w, h }, kind, a, b }; }
static long long padBit(const char* k) {
    return !strcmp(k, "A") ? HidNpadButton_A : !strcmp(k, "B") ? HidNpadButton_B : !strcmp(k, "X") ? HidNpadButton_X
         : !strcmp(k, "Y") ? HidNpadButton_Y : !strcmp(k, "+") ? HidNpadButton_Plus : 0;
}
// Nút tay cầm vẽ tay: hình tròn trắng + chữ (chạm vào = bấm nút đó)
static int padBtn(const char* k, const char* label, int x, int y, Uint32 labelColor) {
    roundRect(x, y, 30, 30, 15, 0xffffff, 240);
    draw(fBold, k, x + 15, y + 2, C_BG, 1);
    int w = 40 + draw(fSmall, label, x + 40, y + 2, labelColor, 0) + 30;
    addHit(x - 10, y - 12, w - 10, 54, HK_PAD, padBit(k), 0);
    return w;
}
static void spinner(int cx, int cy, int r) {
    for (int i = 0; i < 10; i++) {
        float a = i * 6.28318f / 10 + tsec * 5;
        int x = cx + (int)(cosf(a) * r), y = cy + (int)(sinf(a) * r);
        roundRect(x - 4, y - 4, 8, 8, 4, 0xffffff, (Uint8)(40 + 21 * i));
    }
}

// Nhãn nhỏ bo góc (năm, Full HD, số tập…) → trả bề rộng đã dùng (kể cả khoảng cách)
static int chip(const char* s, int x, int y, Uint32 bg, Uint8 ba, Uint32 fg) {
    TextC* e = text(fTiny, s, fg, 0);
    int w = e->w + 22;
    roundRect(x, y, w, e->h + 8, 8, bg, ba);
    if (e->t) SDL_RenderCopy(R, e->t, NULL, &(SDL_Rect){ x + 11, y + 4, e->w, e->h });
    return w + 10;
}
static void triangle(float x, float y, float sz, Uint32 rgb) {
    SDL_Color c = { rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255 };
    SDL_Vertex v[3] = { { { x, y }, c, { 0, 0 } }, { { x, y + sz }, c, { 0, 0 } }, { { x + sz * 0.87f, y + sz / 2 }, c, { 0, 0 } } };
    SDL_RenderGeometry(R, NULL, v, 3, NULL, 0);
}
// Nút bo góc có biểu tượng (0 không, 1 phát, 2 dấu cộng, 3 dấu tích) → trả bề rộng
static int pill(const char* label, int icon, int x, int y, bool primary, bool focus) {
    Uint32 fg = primary ? C_BG : 0xffffff;
    TextC* e = text(fBold, label, fg, 0);
    int w = e->w + 52 + (icon ? 30 : 0), h = 56;
    roundRect(x, y, w, h, 14, primary ? (focus ? 0xffffff : 0xcfcfd6) : (focus ? 0x5a5b64 : 0x2c2d35), 255);
    if (focus) ring(x - 6, y - 6, w + 12, h + 12, 20, 4, 0xffffff, 255);
    int ix = x + 26;
    if (icon == 1) triangle(ix + 2, y + 18, 20, fg);
    else if (icon == 2) { fillRect(ix, y + 26, 20, 4, fg, 255); fillRect(ix + 8, y + 18, 4, 20, fg, 255); }
    else if (icon == 3) { color(fg, 255); for (int t = 0; t < 3; t++) { SDL_RenderDrawLine(R, ix, y + 27 + t, ix + 7, y + 34 + t); SDL_RenderDrawLine(R, ix + 7, y + 34 + t, ix + 20, y + 20 + t); } }
    if (e->t) SDL_RenderCopy(R, e->t, NULL, &(SDL_Rect){ x + 26 + (icon ? 30 : 0), y + (h - e->h) / 2, e->w, e->h });
    return w;
}
static void durText(double sec, char* out, size_t n) {
    int m = sec > 0 ? (int)(sec / 60 + 0.5) : 0; if (sec > 0 && m < 1) m = 1;
    if (m >= 60) snprintf(out, n, "%d giờ %d phút", m / 60, m % 60); else if (m) snprintf(out, n, "%d phút", m); else out[0] = 0;
}

// ============================================================ Cập nhật ============================================================
enum { U_IDLE, U_CHECKING, U_NONE, U_AVAILABLE, U_OFFLINE, U_DOWNLOADING, U_DONE, U_FAILED };
static volatile int uState = U_IDLE;
static volatile float uProgress = -1;
static char uVersion[32], uNotes[600], uError[200];
static long long uBytes;
static int onProgress(void* u, curl_off_t total, curl_off_t now, curl_off_t ut, curl_off_t un) {
    if (!total && uBytes) total = uBytes;              // máy chủ không gửi Content-Length → dùng số byte trong version.json
    uProgress = total ? (float)now / total : -1;
    return quitting;
}
static int checkThread(void* _) {
    Mem m = {0};
    long code = apiCall("GET", "app/version.json", NULL, &m);
    int st = U_OFFLINE;
    json_t* root = code == 200 && m.buf ? json_loads(m.buf, 0, NULL) : NULL;
    json_t* nro = root ? json_object_get(root, "nro") : NULL;
    if (nro) {
        uBytes = json_integer_value(json_object_get(nro, "bytes"));
        snprintf(uVersion, sizeof uVersion, "%s", jstr(nro, "version"));
        snprintf(uNotes, sizeof uNotes, "%s", jstr(nro, "notes"));
        st = json_integer_value(json_object_get(nro, "code")) > VERSION_CODE ? U_AVAILABLE : U_NONE;
    }
    json_decref(root); free(m.buf);
    uState = st;
    return 0;
}
static int downloadThread(void* _) {
    char tmp[FS_MAX_PATH + 8], old[FS_MAX_PATH + 8];
    snprintf(tmp, sizeof tmp, "%s.new", selfPath);
    snprintf(old, sizeof old, "%s.old", selfPath);
    FILE* f = fopen(tmp, "wb");
    if (!f) { snprintf(uError, sizeof uError, "Không ghi được vào thẻ nhớ"); uState = U_FAILED; return 0; }
    CURL* c = mkCurl("app/NetChill.nro");
    curl_easy_setopt(c, CURLOPT_WRITEDATA, f);
    curl_easy_setopt(c, CURLOPT_NOPROGRESS, 0L);
    curl_easy_setopt(c, CURLOPT_XFERINFOFUNCTION, onProgress);
    curl_easy_setopt(c, CURLOPT_FAILONERROR, 1L);
    CURLcode r = curl_easy_perform(c);
    curl_easy_cleanup(c);
    fclose(f);
    char magic[4] = {0};                                   // NRO hợp lệ có "NRO0" ở byte 0x10
    if ((f = fopen(tmp, "rb"))) { fseek(f, 0x10, SEEK_SET); if (fread(magic, 1, 4, f) != 4) magic[0] = 0; fclose(f); }
    if (r != CURLE_OK || memcmp(magic, "NRO0", 4)) {
        remove(tmp);
        snprintf(uError, sizeof uError, "Tải thất bại: %s", r != CURLE_OK ? curl_easy_strerror(r) : "file hỏng");
        uState = U_FAILED; return 0;
    }
    // Phông / ảnh đã nạp vào RAM và romfs đã đóng lúc khởi động → file .nro đang chạy không bị giữ, ghi đè được.
    // Phòng hờ: không xoá được thì đổi tên bản cũ sang .old (lần mở sau tự dọn).
    remove(old);
    if (remove(selfPath) != 0) rename(selfPath, old);
    if (rename(tmp, selfPath) != 0) {
        rename(old, selfPath);
        snprintf(uError, sizeof uError, "Không thay được file cũ — chép NetChill.nro mới vào /switch/ bằng máy tính");
        uState = U_FAILED; return 0;
    }
    uState = U_DONE;
    return 0;
}

// ============================================================ Trạng thái ứng dụng ============================================================
enum { S_LOADING, S_LOGIN, S_HOME, S_ERROR, S_DETAIL };
static volatile int screen = S_LOADING;
static char errMsg[200];
static volatile bool busy;                          // đang chạy việc nền (đăng nhập, mở phim…)
static char loginUser[64], loginPass[64], loginErr[200];
static int loginFocus;                              // 0 tên, 1 mật khẩu, 2 nút
static json_t* bootJson;
static volatile bool bootReady, stateReady;
static SDL_mutex* dataLock;                         // giữ thư viện / tiến độ khi luồng nền đang ghi

typedef struct { const char* name; bool wide, rank; int items[400]; int n; float scroll; int sel; } Row;
static Row rows[14]; static int nRows;
static char genreNames[4][48];
static char searchQ[80], searchName[120];             // tìm phim ngay trong ứng dụng (hàng "Kết quả" đầu trang)
static int detTitle = -1, detFocus, detBtn, detEp;    // trang phim: 0 = hàng nút, 1 = hàng tập
static float detScroll;
static Cont conts[40]; static int nConts;
static int rowSel; static float rowScroll;
static int overlay;                                 // 0 không, 1 menu, 2 hồ sơ, 3 cập nhật
static int ovSel;
static char toast[200]; static Uint32 toastUntil;
static void say(const char* s) { snprintf(toast, sizeof toast, "%s", s); toastUntil = SDL_GetTicks() + 4000; }

static void buildRows(void) {
    int keepSel[12] = {0}; for (int i = 0; i < nRows && i < 12; i++) keepSel[i] = rows[i].sel;
    nRows = 0; nConts = 0;
    // Xem tiếp: tập xem dở gần nhất của mỗi phim
    const char* k; json_t* v;
    json_object_foreach(progress, k, v) {
        if (json_is_true(json_object_get(v, "deleted"))) continue;
        double dur = json_number_value(json_object_get(v, "duration")), t = json_number_value(json_object_get(v, "time"));
        if (dur <= 0 || strncmp(k, "u-", 2)) continue;
        int vi = -1; for (int i = 0; i < nVids; i++) if (!strcmp(vids[i].id, k + 2)) { vi = i; break; }
        if (vi < 0) continue;
        int ti = -1; for (int i = 0; i < nTitles && ti < 0; i++) for (int e = 0; e < titles[i].nEps; e++) if (titles[i].eps[e] == vi) { ti = i; break; }
        if (ti < 0) continue;
        double up = json_number_value(json_object_get(v, "updated"));
        int dup = -1; for (int i = 0; i < nConts; i++) if (conts[i].title == ti) dup = i;
        Cont c = { ti, vi, (float)(t / dur), up };
        if (dup >= 0) { if (conts[dup].updated < up) conts[dup] = c; }
        else if (nConts < 40) conts[nConts++] = c;
    }
    for (int i = 0; i < nConts; i++) for (int j = i + 1; j < nConts; j++) if (conts[j].updated > conts[i].updated) { Cont t = conts[i]; conts[i] = conts[j]; conts[j] = t; }
    Row* r;
    if (*searchQ) {
        char q[100], sl[200]; slugify(searchQ, q, sizeof q);
        r = &rows[nRows++]; *r = (Row){ .name = searchName };
        for (int i = 0; i < nTitles && r->n < 400; i++) { slugify(titles[i].name, sl, sizeof sl); if (strstr(sl, q)) r->items[r->n++] = i; }
        snprintf(searchName, sizeof searchName, "Kết quả cho “%s” · %d phim", searchQ, r->n);
    }
    if (nConts) { r = &rows[nRows++]; *r = (Row){ .name = "Xem Tiếp", .wide = true }; for (int i = 0; i < nConts && i < 20; i++) r->items[r->n++] = i; }
    r = &rows[nRows++]; *r = (Row){ .name = "Mới Cập Nhật" }; for (int i = 0; i < nTitles && r->n < 20; i++) r->items[r->n++] = i;
    // Top 10 được yêu thích (lượt thích) · Điểm cao — đáng xem (điểm ≥ 7) — sắp xếp chọn đơn giản
    {
        int ord[400], n = 0;
        for (int i = 0; i < nTitles && n < 400; i++) if (titles[i].likes > 0) ord[n++] = i;
        for (int a = 0; a < n; a++) for (int b = a + 1; b < n; b++) if (titles[ord[b]].likes > titles[ord[a]].likes) { int x = ord[a]; ord[a] = ord[b]; ord[b] = x; }
        if (n >= 3) { r = &rows[nRows++]; *r = (Row){ .name = "Top 10 Được Yêu Thích", .rank = true }; for (int i = 0; i < n && i < 10; i++) r->items[r->n++] = ord[i]; }
        n = 0;
        for (int i = 0; i < nTitles && n < 400; i++) if (titles[i].rating >= 7) ord[n++] = i;
        for (int a = 0; a < n; a++) for (int b = a + 1; b < n; b++) if (titles[ord[b]].rating > titles[ord[a]].rating) { int x = ord[a]; ord[a] = ord[b]; ord[b] = x; }
        if (n >= 4) { r = &rows[nRows++]; *r = (Row){ .name = "Điểm Cao — Đáng Xem" }; for (int i = 0; i < n && i < 20; i++) r->items[r->n++] = ord[i]; }
    }
    if (nFavs) {
        r = &rows[nRows++]; *r = (Row){ .name = "Danh Sách Của Tôi" };
        for (int f = 0; f < nFavs && r->n < 400; f++) { int ti = findTitle(favs[f]); if (ti >= 0) r->items[r->n++] = ti; }
        if (!r->n) nRows--;
    }
    r = &rows[nRows++]; *r = (Row){ .name = "Phim Bộ" }; for (int i = 0; i < nTitles && r->n < 400; i++) if (titles[i].show) r->items[r->n++] = i;
    if (!r->n) nRows--;
    r = &rows[nRows++]; *r = (Row){ .name = "Phim Lẻ" }; for (int i = 0; i < nTitles && r->n < 400; i++) if (!titles[i].show) r->items[r->n++] = i;
    if (!r->n) nRows--;
    // Hàng theo thể loại: 4 thể loại có nhiều phim nhất (từ 3 phim trở lên)
    struct { char n[48]; int c; } gc[48]; int ng = 0;
    for (int i = 0; i < nTitles; i++) {
        char g[120]; snprintf(g, sizeof g, "%s", titles[i].genres);
        char* save = NULL;
        for (char* tok = strtok_r(g, ",", &save); tok; tok = strtok_r(NULL, ",", &save)) {
            while (*tok == ' ') tok++;
            if (!*tok) continue;
            int f = -1; for (int j = 0; j < ng; j++) if (!strcmp(gc[j].n, tok)) { f = j; break; }
            if (f >= 0) gc[f].c++; else if (ng < 48) { snprintf(gc[ng].n, sizeof gc[ng].n, "%s", tok); gc[ng++].c = 1; }
        }
    }
    for (int k2 = 0; k2 < 4 && nRows < 14; k2++) {
        int best = -1; for (int j = 0; j < ng; j++) if (gc[j].c >= 3 && (best < 0 || gc[j].c > gc[best].c)) best = j;
        if (best < 0) break;
        snprintf(genreNames[k2], sizeof genreNames[k2], "%s", gc[best].n); gc[best].c = 0;
        r = &rows[nRows++]; *r = (Row){ .name = genreNames[k2] };
        for (int i = 0; i < nTitles && r->n < 400; i++) {
            char g[120]; snprintf(g, sizeof g, "%s", titles[i].genres); char* save = NULL;
            for (char* tok = strtok_r(g, ",", &save); tok; tok = strtok_r(NULL, ",", &save)) { while (*tok == ' ') tok++; if (!strcmp(tok, genreNames[k2])) { r->items[r->n++] = i; break; } }
        }
    }
    for (int i = 0; i < nRows; i++) rows[i].sel = keepSel[i] < rows[i].n ? keepSel[i] : 0;
    if (*searchQ && nRows) rows[0].sel = rows[0].sel < rows[0].n ? rows[0].sel : 0;
    if (rowSel >= nRows) rowSel = nRows - 1;
    if (rowSel < 0) rowSel = 0;
}
static int titleOfItem(Row* r, int i) { return r->wide ? conts[r->items[i]].title : r->items[i]; }

static Prof* threadProf;
static int loadStateThread(void* _) {
    Prof* p = threadProf;
    if (p) {
        char path[120]; snprintf(path, sizeof path, "api/profiles/%s/state", p->id);
        Mem m = {0};
        if (apiCall("GET", path, NULL, &m) == 200) {
            json_t* st = json_loads(m.buf, 0, NULL);
            json_t* pv = json_object_get(json_object_get(st, "progress"), "value");
            json_t* fv = json_object_get(json_object_get(st, "favs"), "value");
            SDL_LockMutex(dataLock);
            json_decref(progress); progress = json_is_object(pv) ? json_incref(pv) : json_object();
            nFavs = 0;
            for (size_t i = 0; i < json_array_size(fv) && nFavs < 64; i++) snprintf(favs[nFavs++], 180, "%s", json_string_value(json_array_get(fv, i)) ?: "");
            SDL_UnlockMutex(dataLock);
            json_decref(st);
        }
        free(m.buf);
    }
    // Lượt thích (Top 10 như web)
    Mem lm = {0};
    if (apiCall("GET", "api/likes", NULL, &lm) == 200) {
        json_t* lj = json_loads(lm.buf, 0, NULL);
        SDL_LockMutex(dataLock);
        for (int i = 0; i < nTitles; i++) titles[i].likes = (int)json_integer_value(json_object_get(lj, titles[i].key));
        SDL_UnlockMutex(dataLock);
        json_decref(lj);
    }
    free(lm.buf);
    stateReady = true;
    return 0;
}
static void refreshState(void) { threadProf = prof; SDL_DetachThread(SDL_CreateThread(loadStateThread, "state", NULL)); }
static void pickProfile(int i) {
    if (!nProfs) { prof = NULL; return; }
    prof = &profs[i >= 0 && i < nProfs ? i : 0];
    saveText("profile.txt", prof->id);
}
// quiet: tải lại thư viện ngầm (vd quay về từ trình duyệt) — không đổi màn hình, giữ trang phim đang mở, lỗi thì bỏ qua
static volatile bool quiet;
static char detKey[180];
static Uint32 bootAt;
static int bootThread(void* _) {
    Mem m = {0};
    long code = apiCall("GET", "api/status?boot=1", NULL, &m);
    json_t* j = code == 200 ? json_loads(m.buf, 0, NULL) : NULL;
    free(m.buf);
    if (quiet && (!j || !json_is_true(json_object_get(j, "authed")) || !json_object_get(j, "boot"))) { json_decref(j); quiet = false; return 0; }
    if (!code) { snprintf(errMsg, sizeof errMsg, "Không kết nối được máy chủ — kiểm tra Wi-Fi rồi thử lại"); screen = S_ERROR; busy = false; return 0; }
    if (!j || !json_is_true(json_object_get(j, "authed")) || !json_object_get(j, "boot")) { json_decref(j); screen = S_LOGIN; busy = false; return 0; }
    SDL_LockMutex(dataLock);
    snprintf(userName, sizeof userName, "%s", jstr(json_object_get(j, "user"), "username"));
    json_decref(bootJson); bootJson = j;
    buildLibrary(json_object_get(j, "boot"));
    char pid[64]; loadText("profile.txt", pid, sizeof pid);
    int pi = 0; for (int i = 0; i < nProfs; i++) if (!strcmp(profs[i].id, pid)) pi = i;
    pickProfile(pi);
    if (quiet) detTitle = *detKey ? findTitle(detKey) : -1;          // thứ tự phim đổi → tìm lại trang phim đang mở
    else { json_decref(progress); progress = json_object(); nFavs = 0; }
    bootAt = SDL_GetTicks();
    SDL_UnlockMutex(dataLock);
    threadProf = prof;
    loadStateThread(NULL);
    bootReady = true;
    busy = false;
    return 0;
}
static void startBoot(void) { busy = true; quiet = false; screen = S_LOADING; SDL_DetachThread(SDL_CreateThread(bootThread, "boot", NULL)); }
static void quietBoot(void) { if (busy || quiet) return; quiet = true; SDL_DetachThread(SDL_CreateThread(bootThread, "boot", NULL)); }

static int loginThread(void* _) {
    json_t* b = json_pack("{s:s, s:s}", "username", loginUser, "password", loginPass);
    char* body = json_dumps(b, 0); json_decref(b);
    Mem m = {0};
    SDL_LockMutex(netLock); session[0] = 0; SDL_UnlockMutex(netLock);
    long code = apiCall("POST", "api/login", body, &m);
    free(body);
    if (code == 200 && *session) {
        saveText("session.txt", session);
        loginPass[0] = 0; loginErr[0] = 0;
        free(m.buf);
        return bootThread(NULL);
    }
    json_t* j = m.buf ? json_loads(m.buf, 0, NULL) : NULL;
    snprintf(loginErr, sizeof loginErr, "%s", code ? (*jstr(j, "error") ? jstr(j, "error") : "Đăng nhập không được") : "Không kết nối được máy chủ");
    json_decref(j); free(m.buf);
    busy = false;
    return 0;
}

// Bàn phím của Switch
static bool keyboard(const char* title, const char* init, char* out, size_t n, bool password) {
    SwkbdConfig kbd;
    if (R_FAILED(swkbdCreate(&kbd, 0))) return false;
    if (password) swkbdConfigMakePresetPassword(&kbd); else swkbdConfigMakePresetDefault(&kbd);
    swkbdConfigSetHeaderText(&kbd, title);
    swkbdConfigSetGuideText(&kbd, title);
    if (init && *init) swkbdConfigSetInitialText(&kbd, init);
    swkbdConfigSetStringLenMax(&kbd, n - 1);
    char buf[128] = "";
    Result rc = swkbdShow(&kbd, buf, sizeof buf);
    swkbdClose(&kbd);
    if (R_FAILED(rc)) return false;
    snprintf(out, n, "%s", buf);
    return true;
}

// ---------- Mở trình duyệt ----------
static Result webOpen(const char* url) {
    WebCommonConfig cfg; WebCommonReply reply;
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
static char openHash[200], openUrl[1400], openProf[48];
static volatile bool openReady;
// Xin mã chuyển phiên → link /api/handoff?t=…&next=/nx.html?p=<hồ sơ>#/<trang> (đã mã hoá để nằm gọn trong tham số)
static int handoffThread(void* _) {
    Mem m = {0};
    long code = apiCall("POST", "api/account/handoff", "{}", &m);
    json_t* j = code == 200 ? json_loads(m.buf, 0, NULL) : NULL;
    const char* t = jstr(j, "token");
    char next[400];
    snprintf(next, sizeof next, "%%2Fnx.html%s%s%%23%%2F%s", *openProf ? "%3Fp%3D" : "", openProf, openHash);
    if (*t) snprintf(openUrl, sizeof openUrl, "%sapi/handoff?t=%s&next=%s", SITE, t, next);
    else snprintf(openUrl, sizeof openUrl, "%snx.html", SITE);
    json_decref(j); free(m.buf);
    openReady = true;
    return 0;
}
static void openWeb(const char* hash) {
    snprintf(openHash, sizeof openHash, "%s", hash);
    snprintf(openProf, sizeof openProf, "%s", prof ? prof->id : "");
    openReady = false; busy = true;
    SDL_DetachThread(SDL_CreateThread(handoffThread, "handoff", NULL));
}

// Tiến độ xem một tập (0 = chưa xem); leftSec = số giây còn lại
static float vidPct(int vi, double* leftSec, double* updated) {
    char k[24]; snprintf(k, sizeof k, "u-%s", vids[vi].id);
    json_t* p = json_object_get(progress, k);
    if (!p || json_is_true(json_object_get(p, "deleted"))) return 0;
    double d = json_number_value(json_object_get(p, "duration")), t = json_number_value(json_object_get(p, "time"));
    if (d <= 0) return 0;
    if (leftSec) *leftSec = d - t;
    if (updated) *updated = json_number_value(json_object_get(p, "updated"));
    return (float)(t / d);
}
// Tập nên xem tiếp: tập xem dở gần nhất, không có thì tập đầu → chỉ số trong t->eps
static int resumeEp(Title* t, bool* has) {
    int best = 0; double at = 0; *has = false;
    for (int e = 0; e < t->nEps; e++) { double up = 0; if (vidPct(t->eps[e], NULL, &up) > 0 && up > at) { at = up; best = e; *has = true; } }
    return best;
}
static bool isFav(const char* key) { for (int i = 0; i < nFavs; i++) if (!strcmp(favs[i], key)) return true; return false; }
static int favThread(void* body) {
    char path[120]; snprintf(path, sizeof path, "api/profiles/%s/state", (char*)body);
    apiCall("PUT", path, (char*)body + 48, NULL);
    free(body);
    return 0;
}
// Thêm / bỏ phim khỏi Danh sách của tôi (đồng bộ với web, điện thoại)
static void toggleFav(Title* t) {
    if (!prof) { say("Chọn hồ sơ trước nhé"); return; }
    bool had = isFav(t->key);
    if (had) { int j = 0; for (int i = 0; i < nFavs; i++) if (strcmp(favs[i], t->key)) { if (j != i) memcpy(favs[j], favs[i], 180); j++; } nFavs = j; }
    else if (nFavs < 64) { memmove(favs[1], favs[0], (size_t)nFavs * 180); snprintf(favs[0], 180, "%s", t->key); nFavs++; }
    json_t* arr = json_array(); for (int i = 0; i < nFavs; i++) json_array_append_new(arr, json_string(favs[i]));
    json_t* b = json_pack("{s:s, s:o, s:f}", "key", "favs", "value", arr, "updated", (double)time(NULL) * 1000.0);
    char* js = json_dumps(b, 0); json_decref(b);
    char* buf = malloc(48 + strlen(js) + 1);
    snprintf(buf, 48, "%s", prof->id); strcpy(buf + 48, js); free(js);
    SDL_DetachThread(SDL_CreateThread(favThread, "fav", buf));
    say(had ? "Đã bỏ khỏi Danh sách của tôi" : "Đã thêm vào Danh sách của tôi");
    buildRows();
}

// ============================================================ Trình phát ngay trong ứng dụng (mpv) ============================================================
// Phát phim bằng mpv, giải mã phần cứng của Switch (nvtegra) — không mở trình duyệt. mpv vẽ bằng một ngữ cảnh OpenGL riêng
// (giao diện SDL giữ ngữ cảnh của nó, không lẫn trạng thái). Lỗi → thử link qua máy chủ → vẫn lỗi thì mở thẳng file phim (không qua trang web).
static SDL_Window* WIN;
static SDL_GLContext uiCtx, mpvCtx;
static mpv_handle* mpv;
static mpv_render_context* mpvGL;
static bool playing, playEof;
static int playVi = -1, playTi = -1;
static char playUrl[1400], playSub[400], playErr[200];
static double playStart, playLastT, playDur;
static volatile bool playNx;                          // đang phát bản Switch 720p (false: chưa có bản 720p → bản gốc)
static volatile int playReq;
static int playTry;                                   // 0: link thẳng từ kho · 1: link qua máy chủ (?proxy=1)                          // 0 không, 1 đang xin link, 2 có link, 3 lỗi
static Uint32 playSaveAt, playEofAt;
static bool usePlayer = true;                        // Menu → Mở phim bằng: trong ứng dụng / trình duyệt (chỉ người xem chọn, lưu ở player2.txt)
static bool flagCleared;                              // đã phát được ≥ 1 giây → bỏ dấu "đang khởi động trình phát"
static char playFail[160], mpvLog[1500];              // lý do trình phát không chạy + nhật ký lỗi của mpv (gửi về Báo lỗi ứng dụng)
static int reportThread(void* body) { apiCall("POST", "api/account/app/crash", (char*)body, NULL); free(body); return 0; }
// Gửi báo lỗi về trang quản trị (Báo lỗi ứng dụng) để biết vì sao trình phát không chạy trên máy này
static void report(const char* what) {
    char t[2200]; snprintf(t, sizeof t, "%s · chế độ %s · phim %s\n%s", what, appMode ? "ứng dụng" : "Album", playVi >= 0 ? vids[playVi].id : "-", mpvLog);
    json_t* b = json_pack("{s:s, s:s}", "device", "NetChill.nro " VERSION, "text", t);
    char* js = json_dumps(b, 0); json_decref(b);
    if (js) SDL_DetachThread(SDL_CreateThread(reportThread, "report", js));
}
static void* glAddr(void* _, const char* n) { return SDL_GL_GetProcAddress(n); }

// ---------- Luồng phim qua libcurl ----------
// ffmpeg của devkitPro không có giao thức https (chỉ http / tls) → mpv không tự mở được link phim https.
// Link phim được đổi thành "ncs://…" và mpv đọc qua các hàm dưới: mỗi lần tải một khúc 2 MB bằng libcurl (Range), giữ kết nối.
#define NC_CHUNK (2 * 1024 * 1024)
typedef struct { CURL* c; char url[1600]; int64_t size, pos, at; char* buf; size_t len; volatile bool cancel; long code; int64_t total; } NcStream;
static size_t ncWrite(void* p, size_t sz, size_t n, void* u) {
    NcStream* s = u; size_t k = sz * n;
    if (s->len + k > NC_CHUNK) k = NC_CHUNK - s->len;            // máy chủ không hỗ trợ Range → chỉ giữ khúc đầu
    memcpy(s->buf + s->len, p, k); s->len += k;
    return k == sz * n ? k : 0;
}
static size_t ncHeader(char* b, size_t sz, size_t n, void* u) {
    NcStream* s = u; size_t k = sz * n;
    if (k > 14 && !strncasecmp(b, "content-range:", 14)) { const char* sl = memchr(b, '/', k); if (sl && sl[1] != '*') s->total = strtoll(sl + 1, NULL, 10); }
    return k;
}
static int ncProgress(void* u, curl_off_t a, curl_off_t b, curl_off_t c, curl_off_t d) { return ((NcStream*)u)->cancel; }
static bool ncFetch(NcStream* s, int64_t at) {
    for (int tries = 0; tries < 3 && !s->cancel; tries++) {
        char r[64]; snprintf(r, sizeof r, "%lld-%lld", (long long)at, (long long)(at + NC_CHUNK - 1));
        curl_easy_setopt(s->c, CURLOPT_RANGE, r);
        s->len = 0; s->total = -1; s->code = 0;
        CURLcode rc = curl_easy_perform(s->c);
        curl_easy_getinfo(s->c, CURLINFO_RESPONSE_CODE, &s->code);
        bool whole = s->code == 200 && at == 0;
        if ((rc == CURLE_OK || (rc == CURLE_WRITE_ERROR && whole)) && (s->code == 206 || whole) && s->len > 0) {
            s->at = at;
            if (s->total > 0) s->size = s->total;
            else if (whole) { curl_off_t cl = -1; curl_easy_getinfo(s->c, CURLINFO_CONTENT_LENGTH_DOWNLOAD_T, &cl); if (cl > 0) s->size = cl; }
            return true;
        }
        if (s->code == 416) { s->len = 0; s->at = at; return true; }      // đọc quá cuối file
        if (s->code >= 400 && s->code != 429 && s->code < 500) break;     // link hết hạn / không có quyền: thử lại vô ích
        SDL_Delay(400 * (tries + 1));
    }
    return false;
}
static int64_t ncRead(void* ck, char* out, uint64_t n) {
    NcStream* s = ck;
    if (s->size > 0 && s->pos >= s->size) return 0;
    if (s->pos < s->at || s->pos >= s->at + (int64_t)s->len) { if (!ncFetch(s, s->pos)) return -1; if (!s->len) return 0; }
    int64_t off = s->pos - s->at, k = (int64_t)s->len - off;
    if (k > (int64_t)n) k = n;
    memcpy(out, s->buf + off, k); s->pos += k;
    return k;
}
static int64_t ncSeek(void* ck, int64_t off) { NcStream* s = ck; if (off < 0 || (s->size > 0 && off > s->size)) return MPV_ERROR_GENERIC; s->pos = off; return off; }
static int64_t ncSize(void* ck) { NcStream* s = ck; return s->size > 0 ? s->size : MPV_ERROR_UNSUPPORTED; }
static void ncClose(void* ck) { NcStream* s = ck; curl_easy_cleanup(s->c); free(s->buf); free(s); }
static void ncCancel(void* ck) { ((NcStream*)ck)->cancel = true; }
static int ncOpen(void* ud, char* uri, mpv_stream_cb_info* info) {
    if (strncmp(uri, "ncs://", 6)) return MPV_ERROR_LOADING_FAILED;
    NcStream* s = calloc(1, sizeof *s);
    s->buf = malloc(NC_CHUNK);
    snprintf(s->url, sizeof s->url, "https://%s", uri + 6);
    s->c = curl_easy_init();
    curl_easy_setopt(s->c, CURLOPT_URL, s->url);
    curl_easy_setopt(s->c, CURLOPT_FOLLOWLOCATION, 1L);
    curl_easy_setopt(s->c, CURLOPT_USERAGENT, "NetChillNX/" VERSION);
    curl_easy_setopt(s->c, CURLOPT_CONNECTTIMEOUT, 10L);
    curl_easy_setopt(s->c, CURLOPT_LOW_SPEED_LIMIT, 1L);
    curl_easy_setopt(s->c, CURLOPT_LOW_SPEED_TIME, 20L);
    curl_easy_setopt(s->c, CURLOPT_NOSIGNAL, 1L);
    curl_easy_setopt(s->c, CURLOPT_WRITEFUNCTION, ncWrite);
    curl_easy_setopt(s->c, CURLOPT_WRITEDATA, s);
    curl_easy_setopt(s->c, CURLOPT_HEADERFUNCTION, ncHeader);
    curl_easy_setopt(s->c, CURLOPT_HEADERDATA, s);
    curl_easy_setopt(s->c, CURLOPT_NOPROGRESS, 0L);
    curl_easy_setopt(s->c, CURLOPT_XFERINFOFUNCTION, ncProgress);
    curl_easy_setopt(s->c, CURLOPT_XFERINFODATA, s);
    // Link của chính trang (qua máy chủ, phụ đề) cần cookie đăng nhập; link kho đã ký sẵn thì không
    if (!strncmp(s->url, SITE, strlen(SITE))) {
        char ck[140] = ""; SDL_LockMutex(netLock); if (*session) snprintf(ck, sizeof ck, "ncs=%s", session); SDL_UnlockMutex(netLock);
        if (*ck) curl_easy_setopt(s->c, CURLOPT_COOKIE, ck);
    }
    s->size = -1; s->at = 0; s->len = 0;
    if (!ncFetch(s, 0)) {
        char m[200]; snprintf(m, sizeof m, "[ncs] tải khúc đầu lỗi: HTTP %ld\n", s->code);
        size_t L = strlen(mpvLog); if (L < sizeof mpvLog - 210) strcat(mpvLog, m);
        ncClose(s); return MPV_ERROR_LOADING_FAILED;
    }
    info->cookie = s; info->read_fn = ncRead; info->seek_fn = ncSeek; info->size_fn = ncSize; info->close_fn = ncClose; info->cancel_fn = ncCancel;
    return 0;
}
// "https://…" → "ncs://…" để mpv đọc qua libcurl
static void ncUrl(char* out, size_t n, const char* url) {
    if (!strncmp(url, "https://", 8)) snprintf(out, n, "ncs://%s", url + 8); else snprintf(out, n, "%s", url);
}

static int playUrlThread(void* _) {
    // ?lite=1: có bản Switch 720p thì phát bản đó (nhẹ, mượt, giống khi mở bằng trình duyệt); chưa có thì phát bản gốc
    char path[160]; snprintf(path, sizeof path, "api/account/app/play/%s?lite=1%s", vids[playVi].id, playTry ? "&proxy=1" : "");
    Mem m = {0};
    long code = apiCall("GET", path, NULL, &m);
    json_t* j = m.buf ? json_loads(m.buf, 0, NULL) : NULL;
    const char* u = jstr(j, "url");
    playNx = json_is_true(json_object_get(j, "nx"));
    if (code == 200 && *u) {
        if (!strncmp(u, "http", 4)) snprintf(playUrl, sizeof playUrl, "%s", u);
        else snprintf(playUrl, sizeof playUrl, "%s%s", SITE, u[0] == '/' ? u + 1 : u);
        playReq = 2;
    } else {
        snprintf(playErr, sizeof playErr, "%s", code ? (*jstr(j, "error") ? jstr(j, "error") : "Không mở được phim này") : "Không kết nối được máy chủ");
        playReq = 3;
    }
    json_decref(j); free(m.buf);
    return 0;
}
// Mở thẳng file phim bằng trình phát video của trình duyệt Switch (không qua trang web)
static void openDirect(void) {   // #t=: phát tiếp từ chỗ đang xem dở
    if (playStart > 5) snprintf(openUrl, sizeof openUrl, "%s#t=%.0f", playUrl, playStart - 3); else snprintf(openUrl, sizeof openUrl, "%s", playUrl);
    openReady = true;
}
// Bấm xem: xin link phát (nền) → khi có link thì bật trình phát
static void playVideo(int vi, int ti) {
    if (vi < 0 || vi >= nVids) return;
    if (vi != playVi || !playReq) playTry = 0;
    playVi = vi; playTi = ti;
    double left = 0; float pc = vidPct(vi, &left, NULL);
    playStart = pc > 0 && pc < 0.95f ? vids[vi].duration * pc : 0;
    playSub[0] = 0;
    if (*vids[vi].sub) snprintf(playSub, sizeof playSub, "%s%s", SITE, vids[vi].sub[0] == '/' ? vids[vi].sub + 1 : vids[vi].sub);
    playReq = 1; busy = true;
    SDL_DetachThread(SDL_CreateThread(playUrlThread, "play", NULL));
}
// Lưu tiến độ tập đang xem lên hồ sơ (máy chủ gộp từng tập) + cập nhật ngay hàng Xem tiếp trên máy
static int progThread(void* body) {
    char path[120]; snprintf(path, sizeof path, "api/profiles/%s/state", (char*)body);
    apiCall("PUT", path, (char*)body + 48, NULL);
    free(body);
    return 0;
}
static void saveProgress(void) {
    if (!prof || playVi < 0 || playDur <= 0) return;
    char key[24]; snprintf(key, sizeof key, "u-%s", vids[playVi].id);
    double now = (double)time(NULL) * 1000.0;
    json_t* e = playLastT / playDur > 0.95 || playLastT < 5
        ? json_pack("{s:b, s:f}", "deleted", 1, "updated", now)
        : json_pack("{s:f, s:f, s:f}", "time", playLastT, "duration", playDur, "updated", now);
    if (playLastT < 5 && !json_object_get(progress, key)) { json_decref(e); return; }
    SDL_LockMutex(dataLock); json_object_set(progress, key, e); SDL_UnlockMutex(dataLock);
    json_t* val = json_object(); json_object_set_new(val, key, e);
    json_t* b = json_pack("{s:s, s:o, s:f}", "key", "progress", "value", val, "updated", now);
    char* js = json_dumps(b, 0); json_decref(b);
    char* buf = malloc(48 + strlen(js) + 1);
    snprintf(buf, 48, "%s", prof->id); strcpy(buf + 48, js); free(js);
    SDL_DetachThread(SDL_CreateThread(progThread, "prog", buf));
}
static void playerStop(void) {
    if (!mpv) return;
    saveProgress();
    if (mpvCtx) SDL_GL_MakeCurrent(WIN, mpvCtx);
    if (mpvGL) mpv_render_context_free(mpvGL);
    mpvGL = NULL;
    mpv_terminate_destroy(mpv); mpv = NULL;
    SDL_GL_MakeCurrent(WIN, uiCtx);
    if (mpvCtx) SDL_GL_DeleteContext(mpvCtx);
    mpvCtx = NULL;
    appletSetMediaPlaybackState(false);
    playing = false;
    remove(DATA_DIR "/playing.flag");
    SDL_LockMutex(dataLock); buildRows(); SDL_UnlockMutex(dataLock);
}
static void playerReset(void);
static bool playerStart(void) {
    playDur = 0; playLastT = 0; playFail[0] = 0; mpvLog[0] = 0;
    saveText("playing.flag", "1");                     // văng lúc khởi động trình phát → lần mở sau biết để báo lỗi
    flagCleared = false;
    mpv = mpv_create();
    if (!mpv) { snprintf(playFail, sizeof playFail, "mpv_create lỗi"); remove(DATA_DIR "/playing.flag"); return false; }
    mpv_request_log_messages(mpv, "warn");
    char ck[160] = "";
    SDL_LockMutex(netLock); if (*session) snprintf(ck, sizeof ck, "Cookie: ncs=%s", session); SDL_UnlockMutex(netLock);
    mpv_set_option_string(mpv, "vo", "libmpv");
    // Giải mã phần cứng của Switch (ffmpeg nvtegra, chép khung về bộ nhớ); không có thì mpv thử loại khác rồi giải mã bằng CPU
    if (mpv_set_option_string(mpv, "hwdec", "nvtegra-copy,auto-copy") < 0) mpv_set_option_string(mpv, "hwdec", "auto-copy");
    mpv_set_option_string(mpv, "user-agent", "NetChillNX/" VERSION);
    if (*ck) mpv_set_option_string(mpv, "http-header-fields", ck);
    // Tiếng: gộp về 2 kênh (loa Switch / tai nghe), kênh giữa (lời thoại) giữ nguyên mức thay vì -3 dB → phim 5.1 / 7.1 không bị mất thoại
    mpv_set_option_string(mpv, "audio-channels", "stereo");
    mpv_set_option_string(mpv, "audio-swresample-o", "center_mix_level=1.0,surround_mix_level=0.6");
    mpv_set_option_string(mpv, "audio-normalize-downmix", "no");
    mpv_set_option_string(mpv, "volume-max", "200");
    mpv_set_option_string(mpv, "cache", "yes");
    mpv_set_option_string(mpv, "demuxer-max-bytes", appMode ? "48MiB" : "12MiB");   // mở từ Album: ít bộ nhớ
    mpv_set_option_string(mpv, "demuxer-max-back-bytes", "16MiB");
    mpv_set_option_string(mpv, "keep-open", "yes");
    mpv_set_option_string(mpv, "input-default-bindings", "no");
    mpv_set_option_string(mpv, "osd-level", "0");                 // thông báo / thanh tiến độ do giao diện của app vẽ
    mpv_set_option_string(mpv, "osd-font-size", "34");
    mpv_set_option_string(mpv, "osd-bar-h", "2");
    playerReset();                                     // nạp tùy chọn đã lưu, đóng các bảng (cỡ phụ đề đặt khi phim mở xong)
    mpv_set_option_string(mpv, "sub-font-size", "46");
    mpv_set_option_string(mpv, "sub-border-size", "2.5");
    char st[32]; snprintf(st, sizeof st, "%.1f", playStart > 0 ? playStart - 3 : 0);
    mpv_set_option_string(mpv, "start", st);
    int ir = mpv_initialize(mpv);
    if (ir >= 0) mpv_stream_cb_add_ro(mpv, "ncs", NULL, ncOpen);
    if (ir < 0) { snprintf(playFail, sizeof playFail, "mpv_initialize: %s", mpv_error_string(ir)); mpv_terminate_destroy(mpv); mpv = NULL; remove(DATA_DIR "/playing.flag"); return false; }
    uiCtx = SDL_GL_GetCurrentContext();
    SDL_GL_SetAttribute(SDL_GL_CONTEXT_PROFILE_MASK, SDL_GL_CONTEXT_PROFILE_ES);
    SDL_GL_SetAttribute(SDL_GL_CONTEXT_MAJOR_VERSION, 3);
    SDL_GL_SetAttribute(SDL_GL_CONTEXT_MINOR_VERSION, 0);
    mpvCtx = SDL_GL_CreateContext(WIN);
    if (!mpvCtx) { snprintf(playFail, sizeof playFail, "Không tạo được OpenGL: %s", SDL_GetError()); mpv_terminate_destroy(mpv); mpv = NULL; SDL_GL_MakeCurrent(WIN, uiCtx); remove(DATA_DIR "/playing.flag"); return false; }
    SDL_GL_MakeCurrent(WIN, mpvCtx);
    mpv_opengl_init_params gp = { glAddr, NULL };
    mpv_render_param ps[] = { { MPV_RENDER_PARAM_API_TYPE, MPV_RENDER_API_TYPE_OPENGL }, { MPV_RENDER_PARAM_OPENGL_INIT_PARAMS, &gp }, { 0 } };
    int rr = mpv_render_context_create(&mpvGL, mpv, ps);
    if (rr < 0) { snprintf(playFail, sizeof playFail, "mpv_render_context_create: %s", mpv_error_string(rr)); mpvGL = NULL; playing = true; playerStop(); return false; }
    static char ncPlay[1700]; ncUrl(ncPlay, sizeof ncPlay, playUrl);
    const char* cmd[] = { "loadfile", ncPlay, NULL };
    mpv_command_async(mpv, 0, cmd);
    appletSetMediaPlaybackState(true);                  // không tắt màn hình khi đang xem
    playing = true; playEof = false; playLastT = playStart; playDur = vids[playVi].duration; playSaveAt = SDL_GetTicks(); playEofAt = 0;
    return true;
}
// ---------- Giao diện trình phát (vẽ bằng SDL đè lên khung phim của mpv, giống trình phát web) ----------
static char ptoast[200]; static Uint32 ptoastUntil;
static void osd(const char* s) { snprintf(ptoast, sizeof ptoast, "%s", s); ptoastUntil = SDL_GetTicks() + 2200; }
static void mpvCmd(const char* a, const char* b, const char* c) { const char* v[] = { a, b, c, NULL }; mpv_command_async(mpv, 0, v); }
static Uint32 uiUntil;                 // thanh điều khiển hiện tới lúc này
static int pFocus, pBtn;               // pFocus 0: thanh tua · 1: hàng nút
static double seekTarget = -1; static Uint32 seekAt;   // tua dồn: bấm liên tục cộng dồn, thả tay 0,6 giây mới tua thật
static bool epPanel; static int epSel;
static const double SPEEDS[] = { 0.75, 1, 1.25, 1.5, 2 }; static int spIdx = 1;
static bool fillMode;
static SDL_Texture *pgTop, *pgBot;
enum { PB_PLAY, PB_PREV, PB_NEXT, PB_SUB, PB_AUDIO, PB_SPEED, PB_FIT, PB_EPS, PB_OPT };
// Tùy chọn (nhớ giữa các lần xem): cỡ phụ đề, tự bỏ qua giới thiệu; hẹn giờ tắt chỉ cho lần xem này
static int subSize = 1; static const char* SUBSZ[] = { "38", "46", "58" }; static const char* SUBSZN[] = { "Nhỏ", "Vừa", "Lớn" };
static bool autoSkip, skippedOnce, optPanel, prefsLoaded; static int optSel, sleepMode; static Uint32 sleepAt;
static const char* SLEEPN[] = { "Tắt", "15 Phút", "30 Phút", "60 Phút", "Hết Tập Này" }; static const int SLEEPM[] = { 0, 15, 30, 60, 0 };
#define NOPT 9
static int volIdx; static const int VOLS[] = { 100, 130, 160, 200 }; static bool dialog = true;   // âm lượng · lời thoại rõ (chuẩn hoá tiếng)
#define DIALOG_AF "lavfi=[dynaudnorm=f=100:g=9:m=6:p=0.9]"
static void loadPrefs(void) {
    if (prefsLoaded) return; prefsLoaded = true;
    char b[64]; loadText("player_prefs.txt", b, sizeof b);
    int sp = 1, fi = 0, ss = 1, as = 0, vo = 0, dl = 1;
    if (sscanf(b, "%d %d %d %d %d %d", &sp, &fi, &ss, &as, &vo, &dl) >= 1) { spIdx = sp >= 0 && sp < 5 ? sp : 1; fillMode = fi; subSize = ss >= 0 && ss < 3 ? ss : 1; autoSkip = as; volIdx = vo >= 0 && vo < 4 ? vo : 0; dialog = dl; }
}
static void playerReset(void) { loadPrefs(); skippedOnce = false; optPanel = false; epPanel = false; seekTarget = -1; }
static void savePrefs(void) { char b[64]; snprintf(b, sizeof b, "%d %d %d %d %d %d", spIdx, fillMode, subSize, autoSkip, volIdx, dialog); saveText("player_prefs.txt", b); }
static void drawStatus(void);
static int nextEp(void) {
    if (playTi < 0 || playTi >= nTitles) return -1;
    Title* t = &titles[playTi];
    for (int e = 0; e < t->nEps - 1; e++) if (t->eps[e] == playVi) return t->eps[e + 1];
    return -1;
}
static int prevEp(void) {
    if (playTi < 0 || playTi >= nTitles) return -1;
    Title* t = &titles[playTi];
    for (int e = 1; e < t->nEps; e++) if (t->eps[e] == playVi) return t->eps[e - 1];
    return -1;
}
static void fmtClock(double t, char* out, size_t n) {
    int s = t > 0 ? (int)t : 0;
    if (s >= 3600) snprintf(out, n, "%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60); else snprintf(out, n, "%d:%02d", s / 60, s % 60);
}
static void showUi(void) { uiUntil = SDL_GetTicks() + 4500; }
static Uint32 holdStart, lastSeekKey;
static void seekBy(double d, double pos, double dur) {
    // Giữ ←→: sau 1,5 giây tua 30 giây mỗi nhịp, sau 4 giây 60 giây
    Uint32 now = SDL_GetTicks();
    if (fabs(d) == 10) {
        if (now - lastSeekKey > 250) holdStart = now;
        lastSeekKey = now;
        if (now - holdStart > 4000) d *= 6; else if (now - holdStart > 1500) d *= 3;
    }
    if (seekTarget < 0) seekTarget = pos;
    seekTarget += d;
    if (seekTarget < 0) seekTarget = 0;
    if (dur > 0 && seekTarget > dur - 2) seekTarget = dur - 2;
    seekAt = SDL_GetTicks() + 600; showUi();
}
static void seekTo(double t) { char b[32]; snprintf(b, sizeof b, "%.2f", t); mpvCmd("seek", b, "absolute"); playLastT = t; seekTarget = -1; }
// Chuyển tập (lưu tiến độ tập đang xem trước)
static void switchEp(int vi) { if (vi < 0) return; playerStop(); playEof = true; playVideo(vi, playTi); }
static int propFlag(const char* n) { int f = 0; mpv_get_property(mpv, n, MPV_FORMAT_FLAG, &f); return f; }
static void propStr(const char* n, char* out, size_t sz) { char* v = mpv_get_property_string(mpv, n); snprintf(out, sz, "%s", v ? v : ""); if (v) mpv_free(v); }
static int pButtons(int* ids) {
    int n = 0; Title* t = playTi >= 0 && playTi < nTitles ? &titles[playTi] : NULL;
    ids[n++] = PB_PLAY;
    if (prevEp() >= 0) ids[n++] = PB_PREV;
    if (nextEp() >= 0) ids[n++] = PB_NEXT;
    ids[n++] = PB_SUB; ids[n++] = PB_SPEED;
    if (t && t->show && t->nEps > 1) ids[n++] = PB_EPS;
    ids[n++] = PB_OPT;
    return n;
}
static void pAction(int id) {
    char v[32];
    switch (id) {
    case PB_PLAY: mpvCmd("cycle", "pause", NULL); break;
    case PB_PREV: switchEp(prevEp()); break;
    case PB_NEXT: switchEp(nextEp()); break;
    case PB_SUB: mpvCmd("cycle", "sub", NULL); break;
    case PB_AUDIO: mpvCmd("cycle", "audio", NULL); osd("Đã Đổi Âm Thanh"); break;
    case PB_SPEED: spIdx = (spIdx + 1) % 5; snprintf(v, sizeof v, "%.2f", SPEEDS[spIdx]); mpv_set_property_string(mpv, "speed", v);
        snprintf(v, sizeof v, "Tốc Độ %gx", SPEEDS[spIdx]); osd(v); savePrefs(); break;
    case PB_FIT: fillMode = !fillMode; mpv_set_property_string(mpv, "panscan", fillMode ? "1.0" : "0.0"); osd(fillMode ? "Lấp Đầy Màn Hình" : "Vừa Khung Hình"); savePrefs(); break;
    case PB_OPT: optPanel = true; optSel = 0; break;
    case PB_EPS: { epPanel = true; Title* t = &titles[playTi]; epSel = 0; for (int e = 0; e < t->nEps; e++) if (t->eps[e] == playVi) epSel = e; } break;
    }
}
// Đổi một mục trong bảng Tùy Chọn (dir: +1 / -1)
static void optChange(int i, int dir) {
    char v[16];
    switch (i) {
    case 0: pAction(PB_SUB); break;
    case 1: subSize = (subSize + dir + 3) % 3; mpv_set_property_string(mpv, "sub-font-size", SUBSZ[subSize]); savePrefs(); break;
    case 2: pAction(PB_AUDIO); break;
    case 3: volIdx = (volIdx + dir + 4) % 4; snprintf(v, sizeof v, "%d", VOLS[volIdx]); mpv_set_property_string(mpv, "volume", v); savePrefs(); break;
    case 4: dialog = !dialog; mpv_set_property_string(mpv, "af", dialog ? DIALOG_AF : ""); savePrefs();
        osd(dialog ? "Lời thoại rõ: Bật (tiếng nhỏ được nâng lên)" : "Lời thoại rõ: Tắt"); break;
    case 5: spIdx = (spIdx + dir + 5) % 5; snprintf(v, sizeof v, "%.2f", SPEEDS[spIdx]); mpv_set_property_string(mpv, "speed", v); savePrefs(); break;
    case 6: pAction(PB_FIT); break;
    case 7: sleepMode = (sleepMode + dir + 5) % 5; sleepAt = SLEEPM[sleepMode] ? SDL_GetTicks() + SLEEPM[sleepMode] * 60000u : 0;
        if (sleepMode) { char m[80]; snprintf(m, sizeof m, "Hẹn giờ tắt: %s", SLEEPN[sleepMode]); osd(m); } else osd("Đã tắt hẹn giờ"); break;
    case 8: autoSkip = !autoSkip; savePrefs(); osd(autoSkip ? "Tự bỏ qua giới thiệu: Bật" : "Tự bỏ qua giới thiệu: Tắt"); break;
    }
}
static void playerUI(double pos, double dur, bool paused, bool buffering, double cached) {
    Uint32 now = SDL_GetTicks();
    bool ui = paused || now < uiUntil || seekTarget >= 0 || epPanel || optPanel;
    Vid* v = &vids[playVi];
    Title* t = playTi >= 0 && playTi < nTitles ? &titles[playTi] : NULL;
    bool inIntro = v->intro1 > v->intro0 && pos >= v->intro0 && pos < v->intro1 - 2;
    bool credits = v->credits > 0 && pos >= v->credits && nextEp() >= 0 && !playEofAt;
    if (!pgTop) { pgTop = gradient(0, W, 170, 210, 0, false); pgBot = gradient(0, W, 260, 0, 235, false); }
    if (ui) {
        SDL_RenderCopy(R, pgTop, NULL, &(SDL_Rect){ 0, 0, W, 170 });
        SDL_RenderCopy(R, pgBot, NULL, &(SDL_Rect){ 0, H - 260, W, 260 });
        // Đầu: tên phim · tập · bản đang phát
        char b[240];
        if (t && t->show && v->episode) snprintf(b, sizeof b, "%s", t->name); else snprintf(b, sizeof b, "%s", t ? t->name : v->title);
        drawFit(fTitle, b, 48, 30, 900, 0xffffff, 0);
        if (t && t->show && v->episode) { snprintf(b, sizeof b, "Tập %d%s%s", v->episode, *v->title ? " · " : "", v->title); drawFit(fSmall, b, 48, 72, 900, C_SUB, 0); }
        chip(playNx ? "Bản Switch 720p" : "Bản Gốc", 48, t && t->show && v->episode ? 104 : 74, 0xffffff, 40, 0xffffff);
        if (sleepMode) { char sl[60]; if (sleepMode == 4) snprintf(sl, sizeof sl, "Tắt sau tập này"); else snprintf(sl, sizeof sl, "Tắt sau %d phút", (int)((sleepAt > now ? sleepAt - now : 0) / 60000) + 1);
            chip(sl, 220, t && t->show && v->episode ? 104 : 74, C_RED, 220, 0xffffff); }
        drawStatus();
        // Thanh tua: đã xem (đỏ) · đã tải (xám sáng) · điểm đích khi đang tua dồn
        int bx = 48, bw = W - 96, by = H - 150;
        double shown = seekTarget >= 0 ? seekTarget : pos;
        roundRect(bx, by, bw, 6, 3, 0xffffff, 60);
        if (dur > 0) {
            if (cached > 0) roundRect(bx, by, (int)(bw * fmin(1, (pos + cached) / dur)), 6, 3, 0xffffff, 110);
            int px = (int)(bw * fmin(1, shown / dur));
            roundRect(bx, by, px, 6, 3, C_RED, 255);
            int r = pFocus == 0 ? 11 : 8;
            roundRect(bx + px - r, by + 3 - r, r * 2, r * 2, r, C_RED, 255);
            if (pFocus == 0 && !epPanel) ring(bx + px - r - 4, by + 3 - r - 4, r * 2 + 8, r * 2 + 8, r + 4, 2, 0xffffff, 200);
            if (seekTarget >= 0) {
                char ts[32], dl[48]; fmtClock(seekTarget, ts, sizeof ts);
                double d = seekTarget - pos; snprintf(dl, sizeof dl, "%s  (%s%d giây)", ts, d >= 0 ? "+" : "−", (int)fabs(d));
                TextC* e = text(fBold, dl, 0xffffff, 0);
                int tx = bx + px - e->w / 2 - 14; if (tx < 20) tx = 20; if (tx + e->w + 28 > W - 20) tx = W - 20 - e->w - 28;
                roundRect(tx, by - 58, e->w + 28, 40, 10, 0x000000, 200);
                draw(fBold, dl, tx + 14, by - 51, 0xffffff, 0);
            }
            addHit(bx, by - 22, bw, 50, HK_PAD, -1, 0);
        }
        char a[32], c[32], rest[48]; fmtClock(shown, a, sizeof a); fmtClock(dur, c, sizeof c);
        snprintf(b, sizeof b, "%s / %s", a, c); draw(fSmall, b, bx, by + 18, 0xffffff, 0);
        if (dur > 0) { fmtClock(dur - shown, rest, sizeof rest); snprintf(b, sizeof b, "Còn %s", rest); draw(fSmall, b, bx + bw, by + 18, C_SUB, 2); }
        // Hàng nút
        int ids[8], n = pButtons(ids), x = bx, y = H - 82;
        if (pBtn >= n) pBtn = n - 1;
        char sid[16] = "", lab[48];
        propStr("sid", sid, sizeof sid);
        for (int i = 0; i < n; i++) {
            switch (ids[i]) {
            case PB_PLAY: snprintf(lab, sizeof lab, "%s", paused ? "Phát" : "Tạm Dừng"); break;
            case PB_PREV: snprintf(lab, sizeof lab, "Tập Trước"); break;
            case PB_NEXT: snprintf(lab, sizeof lab, "Tập Sau"); break;
            case PB_SUB: snprintf(lab, sizeof lab, "Phụ Đề: %s", !*sid || !strcmp(sid, "no") ? "Tắt" : "Bật"); break;
            case PB_AUDIO: snprintf(lab, sizeof lab, "Âm Thanh"); break;
            case PB_SPEED: snprintf(lab, sizeof lab, "Tốc Độ %gx", SPEEDS[spIdx]); break;
            case PB_FIT: snprintf(lab, sizeof lab, "%s", fillMode ? "Lấp Đầy" : "Vừa Khung"); break;
            case PB_EPS: snprintf(lab, sizeof lab, "Các Tập"); break;
            case PB_OPT: snprintf(lab, sizeof lab, "Tùy Chọn"); break;
            }
            bool f = pFocus == 1 && pBtn == i && !epPanel && !optPanel;
            TextC* e = text(fBold, lab, 0xffffff, 0);
            int w = e->w + 36;
            if (x + w > W - 40) break;
            roundRect(x, y, w, 46, 12, f ? 0xffffff : 0x2c2d35, f ? 255 : 220);
            draw(fBold, lab, x + 18, y + (46 - e->h) / 2, f ? C_BG : 0xffffff, 0);
            addHit(x, y, w, 46, HK_DBTN, ids[i], i);
            x += w + 10;
        }
        // Giữa màn hình: nút phát lớn khi dừng
        if (paused && !buffering && !epPanel && !optPanel) {
            roundRect(W / 2 - 46, H / 2 - 46, 92, 92, 46, 0x000000, 150);
            triangle(W / 2 - 14, H / 2 - 22, 44, 0xffffff);
            addHit(W / 2 - 60, H / 2 - 60, 120, 120, HK_PAD, HidNpadButton_A, 0);
        }
    }
    if (buffering) { roundRect(W / 2 - 40, H / 2 - 40, 80, 80, 40, 0x000000, 140); spinner(W / 2, H / 2, 26); }
    // Bỏ qua giới thiệu / Tập tiếp theo (nút góc phải, bấm ZR hoặc chạm)
    if ((inIntro || credits) && !epPanel && !optPanel) {
        const char* lab = inIntro ? "Bỏ Qua Giới Thiệu" : "Tập Tiếp Theo";
        TextC* e = text(fBold, lab, C_BG, 0);
        int w = e->w + 90, x = W - w - 48, y = ui ? H - 250 : H - 120;
        roundRect(x, y, w, 52, 12, 0xffffff, 240);
        roundRect(x + 14, y + 12, 44, 28, 8, C_BG, 255); draw(fTiny, "ZR", x + 36, y + 15, 0xffffff, 1);
        draw(fBold, lab, x + 70, y + (52 - e->h) / 2, C_BG, 0);
        addHit(x, y, w, 52, HK_PAD, HidNpadButton_ZR, 0);
    }
    // Danh sách tập (X): bảng bên phải
    if (epPanel && t) {
        int pw = 460, px = W - pw;
        fillRect(px, 0, pw, H, 0x101116, 245);
        draw(fTitle, "Các Tập", px + 28, 26, 0xffffff, 0);
        int rowH = 74, vis = (H - 100) / rowH, first = epSel - vis / 2;
        if (first > t->nEps - vis) first = t->nEps - vis;
        if (first < 0) first = 0;
        for (int i = first; i < t->nEps && i < first + vis; i++) {
            Vid* e = &vids[t->eps[i]]; int y = 84 + (i - first) * rowH;
            bool cur = t->eps[i] == playVi, f = i == epSel;
            roundRect(px + 16, y, pw - 32, rowH - 10, 12, f ? 0xffffff : cur ? 0x3a1013 : 0x1b1c22, 255);
            char b[200]; snprintf(b, sizeof b, "Tập %d", e->episode ? e->episode : i + 1);
            draw(fBold, b, px + 34, y + 8, f ? C_BG : cur ? 0xff5a63 : 0xffffff, 0);
            drawFit(fTiny, *e->title ? e->title : (cur ? "Đang xem" : ""), px + 34, y + 36, pw - 90, f ? 0x3a3b44 : C_SUB, 0);
            float pc = vidPct(t->eps[i], NULL, NULL);
            if (pc > 0) { fillRect(px + 34, y + rowH - 18, pw - 100, 3, f ? 0xcccccc : 0x44444c, 255); fillRect(px + 34, y + rowH - 18, (int)((pw - 100) * pc), 3, C_RED, 255); }
            addHit(px + 16, y, pw - 32, rowH - 10, HK_EP, i, 0);
        }
        draw(fTiny, "A: Xem · B / X: Đóng", px + 28, H - 34, C_SUB, 0);
    }
    // Bảng Tùy Chọn: ↑↓ chọn · ←→ / A đổi · B đóng
    if (optPanel) {
        int pw = 500, px = W - pw;
        fillRect(px, 0, pw, H, 0x101116, 245);
        draw(fTitle, "Tùy Chọn", px + 28, 26, 0xffffff, 0);
        char sid[16] = ""; propStr("sid", sid, sizeof sid);
        const char* names[NOPT] = { "Phụ Đề", "Cỡ Phụ Đề", "Luồng Âm Thanh", "Âm Lượng", "Lời Thoại Rõ", "Tốc Độ", "Khung Hình", "Hẹn Giờ Tắt", "Tự Bỏ Qua Giới Thiệu" };
        char vals[NOPT][32];
        snprintf(vals[0], 32, "%s", !*sid || !strcmp(sid, "no") ? "Tắt" : "Bật");
        snprintf(vals[1], 32, "%s", SUBSZN[subSize]);
        char aid[16] = ""; propStr("aid", aid, sizeof aid); snprintf(vals[2], 32, "Luồng %s", *aid && strcmp(aid, "no") ? aid : "1");
        snprintf(vals[3], 32, "%d%%", VOLS[volIdx]);
        snprintf(vals[4], 32, "%s", dialog ? "Bật" : "Tắt");
        snprintf(vals[5], 32, "%gx", SPEEDS[spIdx]);
        snprintf(vals[6], 32, "%s", fillMode ? "Lấp Đầy" : "Vừa Khung");
        snprintf(vals[7], 32, "%s", SLEEPN[sleepMode]);
        snprintf(vals[8], 32, "%s", autoSkip ? "Bật" : "Tắt");
        for (int i = 0; i < NOPT; i++) {
            int y = 80 + i * 64; bool f = i == optSel;
            roundRect(px + 16, y, pw - 32, 56, 12, f ? 0xffffff : 0x1b1c22, 255);
            draw(fBold, names[i], px + 34, y + 14, f ? C_BG : 0xffffff, 0);
            char vv[48]; snprintf(vv, sizeof vv, "‹  %s  ›", vals[i]);
            draw(fSmall, vv, px + pw - 34, y + 15, f ? C_RED : C_SUB, 2);
            addHit(px + 16, y, pw - 32, 56, HK_MENU, i, 0);
        }
        draw(fTiny, "←→ / A: Đổi · B: Đóng", px + 28, H - 34, C_SUB, 0);
    }
    if (now < ptoastUntil) {
        TextC* e = text(fBold, ptoast, 0xffffff, 0);
        roundRect(W / 2 - e->w / 2 - 20, 110, e->w + 40, 46, 12, 0x000000, 190);
        draw(fBold, ptoast, W / 2, 110 + (46 - e->h) / 2, 0xffffff, 1);
    }
}
// Một khung của trình phát; trả false khi người xem thoát (về trang phim)
static bool playerFrame(u64 k, int tapx, int tapy, int sdx, int sdy) {
    bool failed = false;
    for (;;) {
        mpv_event* e = mpv_wait_event(mpv, 0);
        if (e->event_id == MPV_EVENT_NONE) break;
        if (e->event_id == MPV_EVENT_FILE_LOADED) {
            if (*playSub) { static char ncSub[700]; ncUrl(ncSub, sizeof ncSub, playSub); const char* c[] = { "sub-add", ncSub, "select", "Phụ đề", NULL }; mpv_command_async(mpv, 0, c); }
            if (spIdx != 1) { char v[16]; snprintf(v, sizeof v, "%.2f", SPEEDS[spIdx]); mpv_set_property_string(mpv, "speed", v); }
            mpv_set_property_string(mpv, "sub-font-size", SUBSZ[subSize]);
            { char v[8]; snprintf(v, sizeof v, "%d", VOLS[volIdx]); mpv_set_property_string(mpv, "volume", v); }
            mpv_set_property_string(mpv, "af", dialog ? DIALOG_AF : "");
            if (fillMode) mpv_set_property_string(mpv, "panscan", "1.0");
            showUi();
        } else if (e->event_id == MPV_EVENT_LOG_MESSAGE) {
            mpv_event_log_message* lm = e->data; size_t n = strlen(mpvLog);
            if (n < sizeof mpvLog - 200) snprintf(mpvLog + n, sizeof mpvLog - n, "[%s] %s", lm->prefix, lm->text);
        } else if (e->event_id == MPV_EVENT_END_FILE && ((mpv_event_end_file*)e->data)->reason == MPV_END_FILE_REASON_ERROR) {
            failed = true; snprintf(playFail, sizeof playFail, "Không mở được phim: %s", mpv_error_string(((mpv_event_end_file*)e->data)->error));
        }
    }
    if (failed) { report(playFail); playerStop(); snprintf(playErr, sizeof playErr, "retry"); return false; }
    double t = 0, d = 0, cached = 0; int eof = 0;
    if (mpv_get_property(mpv, "time-pos", MPV_FORMAT_DOUBLE, &t) >= 0 && t > 0) {
        playLastT = t;
        if (!flagCleared) { flagCleared = true; remove(DATA_DIR "/playing.flag"); saveText("crash.txt", ""); }   // phát được rồi → không phải văng lúc khởi động
    }
    if (mpv_get_property(mpv, "duration", MPV_FORMAT_DOUBLE, &d) >= 0 && d > 0) playDur = d;
    mpv_get_property(mpv, "demuxer-cache-duration", MPV_FORMAT_DOUBLE, &cached);
    mpv_get_property(mpv, "eof-reached", MPV_FORMAT_FLAG, &eof);
    bool paused = propFlag("pause"), buffering = propFlag("paused-for-cache") || (!flagCleared && !paused);
    double pos = playLastT, dur = playDur;
    if (SDL_GetTicks() - playSaveAt > 20000) { playSaveAt = SDL_GetTicks(); saveProgress(); }
    // Hết phim: phim bộ còn tập sau → tự sang tập sau (5 giây, B để dừng); không thì về trang phim
    // Hẹn giờ tắt: tới giờ → dừng phim; "Hết tập này" → không tự sang tập sau
    if (sleepMode >= 1 && sleepMode <= 3 && SDL_GetTicks() >= sleepAt) {
        sleepMode = 0; mpv_set_property_string(mpv, "pause", "yes"); saveProgress();
        osd("Hết giờ hẹn — đã dừng phim (A: xem tiếp)"); ptoastUntil = SDL_GetTicks() + 8000;
    }
    if (eof && sleepMode == 4) { sleepMode = 0; playLastT = playDur; playerStop(); say("Đã tắt sau tập này theo giờ hẹn"); return false; }
    if (eof) {
        if (!playEofAt) { playEofAt = SDL_GetTicks(); if (nextEp() >= 0) { osd("Hết tập — 5 giây nữa sang tập tiếp theo (B: dừng)"); ptoastUntil = SDL_GetTicks() + 5000; } }
        else if (SDL_GetTicks() - playEofAt > 5000) {
            int nx = nextEp();
            playLastT = playDur; playerStop();
            if (nx >= 0) { playEof = true; playVideo(nx, playTi); }
            return false;
        }
    } else playEofAt = 0;
    Vid* v = &vids[playVi];
    bool inIntro = v->intro1 > v->intro0 && pos >= v->intro0 && pos < v->intro1 - 2;
    bool credits = v->credits > 0 && pos >= v->credits && nextEp() >= 0;
    if (autoSkip && inIntro && !skippedOnce) { skippedOnce = true; seekTo(v->intro1); osd("Đã tự bỏ qua giới thiệu"); }
    bool ui = paused || SDL_GetTicks() < uiUntil || seekTarget >= 0;
    // Chạm: theo vùng bấm của khung trước
    if (tapx >= 0) {
        int hit = -1;
        for (int i = nHits - 1; i >= 0; i--) { SDL_Rect* r = &hits[i].r; if (tapx >= r->x && tapx < r->x + r->w && tapy >= r->y && tapy < r->y + r->h) { hit = i; break; } }
        if (hit < 0) { if (optPanel) optPanel = false; else if (epPanel) epPanel = false; else if (ui && !paused) uiUntil = 0; else showUi(); }
        else {
            Hit* h = &hits[hit];
            if (h->kind == HK_PAD && h->a == -1 && dur > 0) { seekTo(dur * (tapx - h->r.x) / (double)h->r.w); pFocus = 0; showUi(); }
            else if (h->kind == HK_PAD) k |= (u64)h->a;
            else if (h->kind == HK_DBTN) { pFocus = 1; pBtn = h->b; pAction((int)h->a); showUi(); if (!mpv) return false; }
            else if (h->kind == HK_MENU && optPanel) { optSel = (int)h->a; optChange(optSel, 1); }
            else if (h->kind == HK_EP && playTi >= 0) { epPanel = false; Title* tt = &titles[playTi]; if (tt->eps[h->a] != playVi) { switchEp(tt->eps[h->a]); return false; } }
        }
    }
    nHits = 0;
    if (abs(sdx) > abs(sdy) && abs(sdx) > 40) seekBy(sdx / 6, pos, dur);
    if (optPanel) {
        if (k & HidNpadButton_AnyUp) optSel = optSel > 0 ? optSel - 1 : 0;
        if (k & HidNpadButton_AnyDown) optSel = optSel < NOPT - 1 ? optSel + 1 : optSel;
        if (k & (HidNpadButton_AnyRight | HidNpadButton_A)) optChange(optSel, 1);
        if (k & HidNpadButton_AnyLeft) optChange(optSel, -1);
        if (k & HidNpadButton_B) optPanel = false;
        k = 0;
    }
    // Danh sách tập: ↑↓ chọn · A xem · B / X đóng
    if (epPanel) {
        Title* tt = &titles[playTi];
        if (k & HidNpadButton_AnyUp) epSel = epSel > 0 ? epSel - 1 : 0;
        if (k & HidNpadButton_AnyDown) epSel = epSel < tt->nEps - 1 ? epSel + 1 : epSel;
        if (k & (HidNpadButton_B | HidNpadButton_X)) epPanel = false;
        else if (k & HidNpadButton_A) { epPanel = false; if (tt->eps[epSel] != playVi) { switchEp(tt->eps[epSel]); return false; } }
        k = 0;
    }
    if (k & HidNpadButton_B) { playerStop(); return false; }
    if (k & HidNpadButton_ZR) {
        if (inIntro) { seekTo(v->intro1); osd("Đã bỏ qua giới thiệu"); }
        else if (credits) { switchEp(nextEp()); return false; }
        else seekBy(60, pos, dur);
    }
    if (k & HidNpadButton_ZL) seekBy(-60, pos, dur);
    if (k & HidNpadButton_L) seekBy(-60, pos, dur);
    if (k & HidNpadButton_R) seekBy(60, pos, dur);
    if (k & HidNpadButton_Y) { pAction(PB_SUB); showUi(); }
    if (k & HidNpadButton_X) { int ids[8], n = pButtons(ids); if (ids[n - 1] == PB_EPS) pAction(PB_EPS); else { pAction(PB_AUDIO); } showUi(); }
    if (k & HidNpadButton_Plus) { pAction(PB_PLAY); showUi(); }
    if (k & HidNpadButton_Minus) { pAction(PB_SPEED); showUi(); }
    if (!ui) {
        // Thanh điều khiển đang ẩn: A dừng/phát · ←→ tua 10 giây · ↑↓ hiện thanh điều khiển
        if (k & HidNpadButton_A) { pAction(PB_PLAY); showUi(); }
        if (k & HidNpadButton_AnyLeft) { pFocus = 0; seekBy(-10, pos, dur); }
        if (k & HidNpadButton_AnyRight) { pFocus = 0; seekBy(10, pos, dur); }
        if (k & (HidNpadButton_AnyUp | HidNpadButton_AnyDown)) { pFocus = k & HidNpadButton_AnyDown ? 1 : 0; showUi(); }
    } else if (k) {
        showUi();
        int ids[8], n = pButtons(ids);
        if (pFocus == 0) {
            if (k & HidNpadButton_AnyLeft) seekBy(-10, pos, dur);
            if (k & HidNpadButton_AnyRight) seekBy(10, pos, dur);
            if (k & HidNpadButton_A) pAction(PB_PLAY);
            if (k & HidNpadButton_AnyDown) pFocus = 1;
        } else {
            if (k & HidNpadButton_AnyLeft) pBtn = pBtn > 0 ? pBtn - 1 : 0;
            if (k & HidNpadButton_AnyRight) pBtn = pBtn < n - 1 ? pBtn + 1 : n - 1;
            if (k & HidNpadButton_AnyUp) pFocus = 0;
            if (k & HidNpadButton_A) { pAction(ids[pBtn < n ? pBtn : 0]); if (!mpv) return false; }
        }
    }
    // Tua dồn: thả tay 0,6 giây → tua tới điểm đã chọn
    if (seekTarget >= 0 && SDL_GetTicks() >= seekAt) seekTo(seekTarget);
    // Vẽ khung phim (ngữ cảnh mpv) rồi vẽ giao diện bằng SDL (ngữ cảnh giao diện) lên trên
    SDL_GL_MakeCurrent(WIN, mpvCtx);
    int dw = W, dh = H; SDL_GL_GetDrawableSize(WIN, &dw, &dh);
    mpv_opengl_fbo fbo = { 0, dw, dh, 0 }; int flip = 1;
    mpv_render_param rp[] = { { MPV_RENDER_PARAM_OPENGL_FBO, &fbo }, { MPV_RENDER_PARAM_FLIP_Y, &flip }, { 0 } };
    mpv_render_context_render(mpvGL, rp);
    SDL_GL_MakeCurrent(WIN, uiCtx);
    tsec = SDL_GetTicks() / 1000.0f;
    playerUI(pos, dur, paused, buffering, cached);
    SDL_RenderPresent(R);
    return true;
}

// ============================================================ Màn hình ============================================================
static SDL_Texture *gLeft, *gBottom, *gTop, *gBottomBar;
#define HERO_W 860
#define HERO_H 430
#define ROWS_Y 392
#define POSTER_W 138
#define POSTER_H 207
#define WIDE_W 256
#define WIDE_H 144
#define GAP 20
#define MARGIN 64

static void initial(const char* name, char* out) {
    int l = ((unsigned char)name[0] >= 0xF0) ? 4 : ((unsigned char)name[0] >= 0xE0) ? 3 : ((unsigned char)name[0] >= 0xC0) ? 2 : 1;
    memcpy(out, name[0] ? name : "?", l); out[l] = 0;
    if (l == 1) out[0] = toupper((unsigned char)out[0]);
}
static void drawStatus(void) {
    char buf[64];
    int x = W - MARGIN;
    u32 pct = 0; PsmChargerType ch = PsmChargerType_Unconnected;
    if (R_SUCCEEDED(psmGetBatteryChargePercentage(&pct))) {
        psmGetChargerType(&ch);
        int bw = 34, bh = 18, bx = x - bw - 4, by = 31;
        ring(bx, by, bw, bh, 5, 2, 0xffffff, 230);
        fillRect(bx + bw, by + 5, 3, 8, 0xffffff, 230);
        Uint32 bc = pct <= 15 && ch == PsmChargerType_Unconnected ? 0xff4d57 : ch != PsmChargerType_Unconnected ? 0x46d369 : 0xffffff;
        fillRect(bx + 4, by + 4, (bw - 8) * (int)pct / 100, bh - 8, bc, 255);
        snprintf(buf, sizeof buf, "%u%%", pct);
        x = bx - 10 - draw(fSmall, buf, bx - 10, 27, 0xe6e6ea, 2) - 24;
    }
    NifmInternetConnectionType ct; u32 str = 0; NifmInternetConnectionStatus cs;
    bool net = R_SUCCEEDED(nifmGetInternetConnectionStatus(&ct, &str, &cs)) && cs == NifmInternetConnectionStatus_Connected;
    for (int i = 0; i < 3; i++) fillRect(x - 26 + i * 9, 48 - (i + 1) * 6, 6, (i + 1) * 6, net ? 0xffffff : 0xff4d57, net && (int)str > i ? 235 : 80);
    x -= 26 + 24;
    time_t t = time(NULL); struct tm* tm = localtime(&t);
    snprintf(buf, sizeof buf, "%02d:%02d", tm->tm_hour, tm->tm_min);
    x -= draw(fBold, buf, x, 26, 0xffffff, 2) + 24;
    if (prof) {
        roundRect(x - 36, 22, 36, 36, 10, prof->color, 255);
        char ini[8]; initial(prof->name, ini);
        draw(fBold, ini, x - 18, 27, 0xffffff, 1);
    }
}
static void drawTop(void) {
    SDL_RenderCopy(R, gTop, NULL, &(SDL_Rect){ 0, 0, W, 120 });
    if (wordTex) SDL_RenderCopy(R, wordTex, NULL, &(SDL_Rect){ MARGIN, 24, 189, 30 });
    drawStatus();
}
static void drawHints(const char** keys, const char** labels, int n) {
    SDL_RenderCopy(R, gBottomBar, NULL, &(SDL_Rect){ 0, H - 84, W, 22 });
    fillRect(0, H - 62, W, 62, C_BG, 250);
    int x = MARGIN;
    for (int i = 0; i < n; i++) x += padBtn(keys[i], labels[i], x, H - 46, 0xe6e6ea);
    draw(fTiny, "v" VERSION, W - MARGIN, H - 41, C_DIM, 2);
}

static void drawCard(Row* r, int i, int x, int y, bool focus) {
    int ti = titleOfItem(r, i); Title* t = &titles[ti];
    int w = r->wide ? WIDE_W : POSTER_W, h = r->wide ? WIDE_H : POSTER_H;
    const char* url = r->wide ? (*vids[conts[r->items[i]].vid].thumb ? vids[conts[r->items[i]].vid].thumb : t->thumb) : (*t->poster ? t->poster : t->thumb);
    SDL_Texture* tex = image(url, w, h);
    if (tex) SDL_RenderCopy(R, tex, NULL, &(SDL_Rect){ x, y, w, h });
    else {
        roundRect(x, y, w, h, 12, C_CARD, 255);
        drawWrap(fBold, t->name, x + 14, y + 14, w - 28, 4, C_SUB);
    }
    if (tex && !r->wide && !*t->poster) {          // không có poster dọc → ghi tên lên ảnh
        SDL_RenderCopy(R, gBottom, NULL, &(SDL_Rect){ x, y + h - 110, w, 110 });
        drawWrap(fBold, t->name, x + 12, y + h - 66, w - 24, 2, 0xffffff);
    }
    cornerMask(x, y, w, h, 12, C_BG);
    if (!r->wide && t->created > (double)time(NULL) * 1000.0 - 3 * 86400000.0) chip("MỚI", x + 8, y + 8, C_RED, 255, 0xffffff);   // lên trong 3 ngày qua
    if (!r->wide && t->rating > 0) {                  // điểm góc phải như thẻ phim của web
        char sc[16]; snprintf(sc, sizeof sc, "★ %.1f", t->rating);
        int cw = text(fTiny, sc, 0xffffff, 0)->w + 22;
        chip(sc, x + w - cw - 6, y + 8, 0x000000, 190, t->rating >= 8 ? 0x46d369 : t->rating >= 6.5 ? 0xf5c518 : 0xf39c12);
    }
    if (r->rank) {                                    // Top 10: số thứ tự lớn viền đen ở góc dưới
        char n[4]; snprintf(n, sizeof n, "%d", i + 1);
        for (int dx = -3; dx <= 3; dx += 3) for (int dy = -3; dy <= 3; dy += 3) if (dx || dy) draw(fHero, n, x + 12 + dx, y + h - 70 + dy, 0x000000, 0);
        draw(fHero, n, x + 12, y + h - 70, 0xffffff, 0);
    }
    if (r->wide) {
        Cont* c = &conts[r->items[i]];
        roundRect(x + 14, y + h - 16, w - 28, 6, 3, 0x000000, 150);
        roundRect(x + 14, y + h - 16, (int)((w - 28) * (c->pct > 1 ? 1 : c->pct < 0.03f ? 0.03f : c->pct)), 6, 3, C_RED, 255);
        char lab[200];
        if (t->show && vids[c->vid].episode) snprintf(lab, sizeof lab, "%s · Tập %d", t->name, vids[c->vid].episode);
        else snprintf(lab, sizeof lab, "%s", t->name);
        drawFit(fSmall, lab, x, y + h + 10, w, focus ? 0xffffff : C_SUB, 0);
    }
    if (focus) ring(x - 7, y - 7, w + 14, h + 14, 18, 4, 0xffffff, 255);
}

// Ảnh lớn bên phải: đổi phim → ảnh mới hiện dần lên trên ảnh cũ (ảnh mới chưa tải xong thì giữ ảnh cũ, không chớp đen)
static char heroNow[260], heroOld[260]; static Uint32 heroAt;
static void drawHero(const char* url) {
    if (!url || !*url) { heroNow[0] = heroOld[0] = 0; return; }
    if (strcmp(url, heroNow) && image(url, 960, 540)) { snprintf(heroOld, sizeof heroOld, "%s", heroNow); snprintf(heroNow, sizeof heroNow, "%s", url); heroAt = SDL_GetTicks(); }
    float a = (SDL_GetTicks() - heroAt) / 300.0f; if (a > 1) a = 1;
    SDL_Rect d = { W - HERO_W, 0, HERO_W, HERO_H };
    SDL_Texture* o = a < 1 && *heroOld ? image(heroOld, 960, 540) : NULL;
    SDL_Texture* n = *heroNow ? image(heroNow, 960, 540) : NULL;
    if (o) SDL_RenderCopy(R, o, NULL, &d);
    if (n) { SDL_SetTextureAlphaMod(n, (Uint8)(255 * a)); SDL_RenderCopy(R, n, NULL, &d); SDL_SetTextureAlphaMod(n, 255); }
}
static void drawHome(void) {
    fillRect(0, 0, W, H, C_BG, 255);
    Row* r = nRows ? &rows[rowSel] : NULL;
    int ti = r && r->n ? titleOfItem(r, r->sel) : -1;
    Title* t = ti >= 0 ? &titles[ti] : NULL;
    // Ảnh lớn của phim đang chọn (bên phải), mờ dần sang trái và xuống dưới
    if (t) {
        const char* hu = r->wide && *vids[conts[r->items[r->sel]].vid].thumb ? vids[conts[r->items[r->sel]].vid].thumb : (*t->thumb ? t->thumb : t->poster);
        drawHero(hu);
    }
    SDL_RenderCopy(R, gLeft, NULL, &(SDL_Rect){ W - HERO_W, 0, 560, HERO_H });
    SDL_RenderCopy(R, gBottom, NULL, &(SDL_Rect){ 0, HERO_H - 230, W, 230 });
    if (t) {
        int y = 92;
        draw(fBold, r->name == searchName ? "Kết quả tìm kiếm" : r->name, MARGIN, y, 0xff5a63, 0);
        y += 34;
        y += drawWrap(fHero, t->name, MARGIN, y, 640, 2, 0xffffff) + 10;
        int cx = MARGIN; char b[80];
        if (t->year) { snprintf(b, sizeof b, "%d", t->year); cx += chip(b, cx, y, 0xffffff, 40, 0xffffff); }
        if (t->res >= 1000) cx += chip(t->res >= 2000 ? "4K" : "Full HD", cx, y, 0xf5b301, 255, 0x1a1300);
        if (t->show) snprintf(b, sizeof b, "%d tập", t->nEps); else durText(vids[t->eps[0]].duration, b, sizeof b);
        if (*b) cx += chip(b, cx, y, 0xffffff, 40, 0xffffff);
        if (t->rating > 0) { snprintf(b, sizeof b, "%s %.1f", t->rsrc, t->rating); cx += chip(b, cx, y, !strcmp(t->rsrc, "IMDb") ? 0xf5c518 : !strcmp(t->rsrc, "TMDB") ? 0x01b4e4 : 0xffffff,
            !strcmp(t->rsrc, "Điểm") ? 40 : 255, !strcmp(t->rsrc, "IMDb") ? 0x1a1300 : !strcmp(t->rsrc, "TMDB") ? 0x032541 : 0xffffff); }
        const char* g = strstr(t->meta, "·"); if (g) { g += 2; while (*g == ' ') g++; drawFit(fSmall, g, cx + 4, y + 2, MARGIN + 640 - cx, C_SUB, 0); }
        y += 46;
        if (r->wide) {                                   // xem dở: thanh tiến độ + còn bao nhiêu
            Cont* c = &conts[r->items[r->sel]];
            double lf = 0; vidPct(c->vid, &lf, NULL);
            roundRect(MARGIN, y + 10, 200, 6, 3, 0xffffff, 60);
            roundRect(MARGIN, y + 10, (int)(200 * (c->pct > 1 ? 1 : c->pct < 0.03f ? 0.03f : c->pct)), 6, 3, C_RED, 255);
            char d[60]; durText(lf, d, sizeof d);
            if (t->show && vids[c->vid].episode) snprintf(b, sizeof b, "Tập %d · còn %s", vids[c->vid].episode, *d ? d : "ít phút"); else snprintf(b, sizeof b, "Còn %s", *d ? d : "ít phút");
            draw(fSmall, b, MARGIN + 216, y, 0xd7d7de, 0);
        } else if (*t->desc) {
            char d[300]; snprintf(d, sizeof d, "%s", t->desc);
            for (char* p = d; *p; p++) if (*p == '\n' || *p == '\r') *p = ' ';
            if (strlen(d) > 200) { size_t n = 196; while (n && ((unsigned char)d[n] & 0xC0) == 0x80) n--; d[n] = 0; strcat(d, "…"); }
            drawWrap(fSmall, d, MARGIN, y, 600, 2, C_SUB);
        }
    }
    // Các hàng poster: hàng đang chọn nằm ngay dưới ảnh lớn, hàng kế tiếp ló lên
    float target = 0;
    for (int i = 0; i < rowSel; i++) target += (rows[i].wide ? WIDE_H + 40 : POSTER_H) + 64;
    rowScroll += (target - rowScroll) * 0.2f;
    SDL_RenderSetClipRect(R, &(SDL_Rect){ 0, ROWS_Y - 6, W, H - ROWS_Y + 6 });
    int y = ROWS_Y - (int)(rowScroll + 0.5f);
    for (int ri = 0; ri < nRows; ri++) {
        Row* rw = &rows[ri];
        int rh = (rw->wide ? WIDE_H + 40 : POSTER_H) + 64;
        if (y > H) break;
        if (y + rh > ROWS_Y - 6) {
            draw(fTitle, rw->name, MARGIN, y, ri == rowSel ? 0xffffff : C_SUB, 0);
            int w = rw->wide ? WIDE_W : POSTER_W;
            float tx = (rw->sel - 1) * (float)(w + GAP); if (tx < 0) tx = 0;
            rw->scroll += (tx - rw->scroll) * 0.22f;
            for (int i = 0; i < rw->n; i++) {
                int x = MARGIN + i * (w + GAP) - (int)(rw->scroll + 0.5f);
                if (x > W || x + w < -20) continue;
                drawCard(rw, i, x, y + 44, ri == rowSel && i == rw->sel && !overlay);
                int ch = rw->wide ? WIDE_H : POSTER_H, cy = y + 44 < ROWS_Y ? ROWS_Y : y + 44;
                int cb = y + 44 + ch < H - 84 ? y + 44 + ch : H - 84;           // thanh gợi ý dưới cùng che phần dưới
                if (cb > cy) addHit(x, cy, w, cb - cy, HK_CARD, ri, i);
            }
        }
        y += rh;
    }
    SDL_RenderSetClipRect(R, NULL);
    drawTop();
    if (!nTitles) draw(fBody, "Chưa có phim nào.", W / 2, 560, C_SUB, 1);
    const char* k[] = { "A", "X", "Y", "+", "B" };
    const char* l[] = { r && r->wide ? "Xem Tiếp" : "Chi Tiết", "Tìm Phim", "Đổi Hồ Sơ", "Menu", "Bỏ Tìm" };
    drawHints(k, l, *searchQ ? 5 : 4);
    if (uState == U_AVAILABLE && !overlay) {
        char b[80]; snprintf(b, sizeof b, "Có bản mới %s · bấm + để cập nhật", uVersion);
        int w = text(fTiny, b, 0xffffff, 0)->w;
        roundRect(W - MARGIN - w - 28, 74, w + 28, 34, 17, C_RED, 255);
        draw(fTiny, b, W - MARGIN - 14, 80, 0xffffff, 2);
    }
}

// Trang phim: ảnh nền, poster, thông tin, nút Xem / Danh sách, các tập
#define EP_W 256
#define EP_H 144
// Có thể bạn cũng thích (phim lẻ): phim cùng thể loại, khác phim đang xem
static int sim[16], nSim;
static void buildSimilar(int ti) {
    nSim = 0; Title* t = &titles[ti];
    char g[120]; snprintf(g, sizeof g, "%s", t->genres);
    for (int pass = 0; pass < 2 && nSim < 14; pass++)
        for (int i = 0; i < nTitles && nSim < 14; i++) {
            if (i == ti) continue;
            bool dup = false; for (int k = 0; k < nSim; k++) if (sim[k] == i) dup = true;
            if (dup) continue;
            bool match = false;
            if (pass == 0 && *g) { char a[120]; snprintf(a, sizeof a, "%s", g); char* sv = NULL;
                for (char* tok = strtok_r(a, ",", &sv); tok && !match; tok = strtok_r(NULL, ",", &sv)) { while (*tok == ' ') tok++; if (*tok && strstr(titles[i].genres, tok)) match = true; } }
            if (match || pass == 1) sim[nSim++] = i;
        }
}
// Điểm Net&Chill (trung bình đánh giá có sao) + điểm của bạn — tải nền khi mở trang phim
static char revKey[180], myText[2100]; static volatile double revAvg; static volatile int revN, myStars, rateSel; static volatile bool mySpoiler, rateBusy;
static int revThread(void* arg) {
    char key[180]; snprintf(key, sizeof key, "%s", (char*)arg); free(arg);
    char path[260], enc[200] = ""; char* e = curl_easy_escape(NULL, key, 0); snprintf(enc, sizeof enc, "%s", e ? e : key); curl_free(e);
    snprintf(path, sizeof path, "api/comments?title=%s", enc);
    Mem m = {0}; long code = apiCall("GET", path, NULL, &m);
    json_t* j = code == 200 && m.buf ? json_loads(m.buf, 0, NULL) : NULL;
    double sum = 0; int n = 0, mine = 0; char txt[2100] = ""; bool sp = false;
    for (size_t i = 0; i < json_array_size(j); i++) {
        json_t* c = json_array_get(j, i);
        int st = (int)json_integer_value(json_object_get(c, "stars"));
        if (strcmp(jstr(c, "kind"), "review") || st <= 0) continue;
        sum += st; n++;
        if (json_is_true(json_object_get(c, "mine"))) { mine = st; snprintf(txt, sizeof txt, "%s", jstr(c, "text")); sp = json_is_true(json_object_get(c, "spoiler")); }
    }
    json_decref(j); free(m.buf);
    SDL_LockMutex(dataLock);
    if (!strcmp(key, revKey)) { revAvg = n ? sum / n : 0; revN = n; myStars = mine; snprintf(myText, sizeof myText, "%s", txt); mySpoiler = sp; }
    SDL_UnlockMutex(dataLock);
    return 0;
}
static void loadReviews(const char* key) { snprintf(revKey, sizeof revKey, "%s", key); SDL_DetachThread(SDL_CreateThread(revThread, "rev", strdup(key))); }
static int rateThread(void* arg) {
    int st = (int)(intptr_t)arg;
    SDL_LockMutex(dataLock);
    json_t* b = json_pack("{s:s, s:s, s:i, s:s, s:b, s:s}", "title", revKey, "kind", "review", "stars", st, "text", myText, "spoiler", mySpoiler, "author", prof ? prof->name : "");
    char key[180]; snprintf(key, sizeof key, "%s", revKey);
    SDL_UnlockMutex(dataLock);
    char* js = json_dumps(b, 0); json_decref(b);
    Mem m = {0}; long code = apiCall("POST", "api/comments", js, &m);
    json_t* r = m.buf ? json_loads(m.buf, 0, NULL) : NULL;
    char msg[160];
    if (code == 200) snprintf(msg, sizeof msg, "Đã chấm %d/10", st); else snprintf(msg, sizeof msg, "%s", *jstr(r, "error") ? jstr(r, "error") : "Chưa gửi được điểm — kiểm tra mạng");
    json_decref(r); free(m.buf); free(js);
    SDL_LockMutex(dataLock); say(msg); rateBusy = false; SDL_UnlockMutex(dataLock);
    if (code == 200) { char* k = strdup(key); revThread(k); }
    return 0;
}
static const char* scoreWord(double v) { return v >= 8.5 ? "Xuất Sắc" : v >= 7.5 ? "Rất Hay" : v >= 6.5 ? "Khá Hay" : v >= 5 ? "Trung Bình" : "Chưa Hay"; }
static Uint32 scoreColor(double v) { return v >= 8 ? 0x46d369 : v >= 6.5 ? 0xf5c518 : v >= 5 ? 0xf39c12 : 0xe50914; }
static void drawDetail(void) {
    Title* t = &titles[detTitle];
    fillRect(0, 0, W, H, C_BG, 255);
    drawHero(*t->thumb ? t->thumb : t->poster);
    SDL_RenderCopy(R, gLeft, NULL, &(SDL_Rect){ W - HERO_W, 0, 560, HERO_H });
    SDL_RenderCopy(R, gBottom, NULL, &(SDL_Rect){ 0, HERO_H - 230, W, 230 });
    int px = MARGIN, py = 92, pw = 200, ph = 300;
    SDL_Texture* po = image(*t->poster ? t->poster : t->thumb, pw, ph);
    if (po) SDL_RenderCopy(R, po, NULL, &(SDL_Rect){ px, py, pw, ph }); else roundRect(px, py, pw, ph, 14, C_CARD, 255);
    cornerMask(px, py, pw, ph, 14, C_BG);
    int x = px + pw + 40, y = 96, tw = W - MARGIN - x;
    int th = drawWrap(fHero, t->name, x, y, tw, 2, 0xffffff);
    y += th + 12;
    int cx = x; char b[120];
    if (t->year) { snprintf(b, sizeof b, "%d", t->year); cx += chip(b, cx, y, 0xffffff, 40, 0xffffff); }
    if (t->res >= 1000) cx += chip(t->res >= 2000 ? "4K" : "Full HD", cx, y, 0xf5b301, 255, 0x1a1300);
    if (t->show) snprintf(b, sizeof b, "%d tập", t->nEps); else durText(vids[t->eps[0]].duration, b, sizeof b);
    if (*b) cx += chip(b, cx, y, 0xffffff, 40, 0xffffff);
    const char* g = strstr(t->meta, "·"); if (g) { g += 2; while (*g == ' ') g++; drawFit(fSmall, g, cx + 4, y + 2, x + tw - cx, C_SUB, 0); }
    y += 46;
    // Điểm: IMDb / TMDB · Net&Chill · của bạn
    if (t->rating > 0 || revN || myStars) {
        int sx = x;
        if (t->rating > 0) {
            snprintf(b, sizeof b, "%s %.1f · %s", t->rsrc, t->rating, scoreWord(t->rating));
            sx += chip(b, sx, y, !strcmp(t->rsrc, "IMDb") ? 0xf5c518 : !strcmp(t->rsrc, "TMDB") ? 0x01b4e4 : 0xffffff, !strcmp(t->rsrc, "Điểm") ? 40 : 255,
                       !strcmp(t->rsrc, "IMDb") ? 0x1a1300 : !strcmp(t->rsrc, "TMDB") ? 0x032541 : 0xffffff);
        }
        if (revN) { snprintf(b, sizeof b, "Net&Chill %.1f · %d đánh giá", revAvg, revN); sx += chip(b, sx, y, C_RED, 255, 0xffffff); }
        if (myStars) { snprintf(b, sizeof b, "Bạn chấm %d/10", myStars); sx += chip(b, sx, y, scoreColor(myStars), 255, 0x111111); }
        y += 40;
    }
    if (*t->desc) {
        char d[400]; snprintf(d, sizeof d, "%s", t->desc);
        for (char* p = d; *p; p++) if (*p == '\n' || *p == '\r') *p = ' ';
        y += drawWrap(fSmall, d, x, y, tw > 820 ? 820 : tw, th > 70 ? 2 : 3, C_SUB) + 12;
    }
    bool has; int re = resumeEp(t, &has);
    if (has) {
        double lf = 0; float pc = vidPct(t->eps[re], &lf, NULL);
        roundRect(x, y + 10, 180, 6, 3, 0xffffff, 60);
        roundRect(x, y + 10, (int)(180 * (pc > 1 ? 1 : pc < 0.03f ? 0.03f : pc)), 6, 3, C_RED, 255);
        char d[60]; durText(lf, d, sizeof d);
        if (t->show && vids[t->eps[re]].episode) snprintf(b, sizeof b, "Tập %d · còn %s", vids[t->eps[re]].episode, *d ? d : "ít phút"); else snprintf(b, sizeof b, "Còn %s", *d ? d : "ít phút");
        draw(fSmall, b, x + 196, y, 0xd7d7de, 0);
        y += 36;
    }
    if (y > 344) y = 344;
    if (has) snprintf(b, sizeof b, t->show && vids[t->eps[re]].episode ? "Xem Tiếp Tập %d" : "Xem Tiếp", vids[t->eps[re]].episode);
    else if (t->show) snprintf(b, sizeof b, "Xem Tập %d", vids[t->eps[0]].episode ? vids[t->eps[0]].episode : 1);
    else snprintf(b, sizeof b, "Xem Phim");
    int pw0 = pill(b, 1, x, y + 8, true, detFocus == 0 && detBtn == 0), bx = x + pw0 + 18;
    addHit(x, y + 8, pw0, 56, HK_DBTN, 0, 0);
    bool fav = isFav(t->key);
    int pw1 = pill(fav ? "Trong Danh Sách" : "Danh Sách", fav ? 3 : 2, bx, y + 8, false, detFocus == 0 && detBtn == 1);
    addHit(bx, y + 8, pw1, 56, HK_DBTN, 1, 0);
    char rl[40]; if (myStars) snprintf(rl, sizeof rl, "Điểm Của Bạn: %d", myStars); else snprintf(rl, sizeof rl, "Chấm Điểm");
    int bx2 = bx + pw1 + 18, pw2 = pill(rl, 0, bx2, y + 8, false, detFocus == 0 && detBtn == 2);
    addHit(bx2, y + 8, pw2, 56, HK_DBTN, 2, 0);
    // Các tập
    if (t->show) {
        int y0 = 410;
        draw(fTitle, "Các Tập", MARGIN, y0, detFocus == 1 ? 0xffffff : C_SUB, 0);
        snprintf(b, sizeof b, "%d tập", t->nEps); draw(fSmall, b, MARGIN + 116, y0 + 6, C_DIM, 0);
        float tx = (detEp - 1) * (float)(EP_W + GAP), mx = t->nEps * (float)(EP_W + GAP) - GAP - (W - 2 * MARGIN);
        if (tx > mx) tx = mx;
        if (tx < 0) tx = 0;
        detScroll += (tx - detScroll) * 0.22f;
        for (int e = 0; e < t->nEps; e++) {
            int ex = MARGIN + e * (EP_W + GAP) - (int)(detScroll + 0.5f), ey = y0 + 44;
            if (ex > W || ex + EP_W < -20) continue;
            Vid* v = &vids[t->eps[e]];
            SDL_Texture* im = image(*v->thumb ? v->thumb : t->thumb, EP_W, EP_H);
            if (im) SDL_RenderCopy(R, im, NULL, &(SDL_Rect){ ex, ey, EP_W, EP_H }); else roundRect(ex, ey, EP_W, EP_H, 12, C_CARD, 255);
            addHit(ex, ey, EP_W, EP_H + 34, HK_EP, e, 0);
            cornerMask(ex, ey, EP_W, EP_H, 12, C_BG);
            if (v->episode) { snprintf(b, sizeof b, "Tập %d", v->episode); chip(b, ex + 10, ey + 10, 0x000000, 190, 0xffffff); }
            double lf = 0; float pc = vidPct(t->eps[e], &lf, NULL);
            if (pc > 0) { roundRect(ex + 12, ey + EP_H - 16, EP_W - 24, 6, 3, 0x000000, 150); roundRect(ex + 12, ey + EP_H - 16, (int)((EP_W - 24) * (pc > 1 ? 1 : pc < 0.03f ? 0.03f : pc)), 6, 3, C_RED, 255); }
            bool f = detFocus == 1 && e == detEp;
            if (f) ring(ex - 7, ey - 7, EP_W + 14, EP_H + 14, 18, 4, 0xffffff, 255);
            else if (has && e == re) ring(ex - 3, ey - 3, EP_W + 6, EP_H + 6, 14, 3, C_RED, 255);
            char d[60]; durText(pc > 0 ? lf : v->duration, d, sizeof d);
            bool named = *v->title && strncasecmp(v->title, "Tập", 4) && strcmp(v->title, t->name);   // tên tập riêng (không phải "Tập 3")
            if (pc > 0.9f) snprintf(b, sizeof b, "Đã xem"); else if (pc > 0) snprintf(b, sizeof b, "Đang xem · còn %s", *d ? d : "ít phút");
            else if (named) snprintf(b, sizeof b, *d ? "%s · %s" : "%s", v->title, d); else snprintf(b, sizeof b, "%s", d);
            drawFit(fSmall, b, ex, ey + EP_H + 8, EP_W, f ? 0xffffff : C_SUB, 0);
        }
    }
    if (!t->show && nSim) {
        int y0 = 410;
        draw(fTitle, "Có Thể Bạn Cũng Thích", MARGIN, y0, detFocus == 1 ? 0xffffff : C_SUB, 0);
        float tx = (detEp - 1) * (float)(EP_W + GAP), mx = nSim * (float)(EP_W + GAP) - GAP - (W - 2 * MARGIN);
        if (tx > mx) tx = mx;
        if (tx < 0) tx = 0;
        detScroll += (tx - detScroll) * 0.22f;
        for (int e = 0; e < nSim; e++) {
            int ex = MARGIN + e * (EP_W + GAP) - (int)(detScroll + 0.5f), ey = y0 + 44;
            if (ex > W || ex + EP_W < -20) continue;
            Title* st = &titles[sim[e]];
            SDL_Texture* im = image(*st->thumb ? st->thumb : st->poster, EP_W, EP_H);
            if (im) SDL_RenderCopy(R, im, NULL, &(SDL_Rect){ ex, ey, EP_W, EP_H }); else { roundRect(ex, ey, EP_W, EP_H, 12, C_CARD, 255); drawWrap(fBold, st->name, ex + 14, ey + 14, EP_W - 28, 3, C_SUB); }
            addHit(ex, ey, EP_W, EP_H + 34, HK_EP, e, 0);
            cornerMask(ex, ey, EP_W, EP_H, 12, C_BG);
            if (st->rating > 0) { char sc[16]; snprintf(sc, sizeof sc, "★ %.1f", st->rating); chip(sc, ex + 10, ey + 10, 0x000000, 190, 0xf5c518); }
            bool f = detFocus == 1 && e == detEp;
            if (f) ring(ex - 7, ey - 7, EP_W + 14, EP_H + 14, 18, 4, 0xffffff, 255);
            drawFit(fSmall, st->name, ex, ey + EP_H + 8, EP_W, f ? 0xffffff : C_SUB, 0);
        }
    }
    drawTop();
    const char* k[] = { "A", "Y", "B" };
    const char* l[] = { "Chọn", fav ? "Bỏ Khỏi Danh Sách" : "Thêm Vào Danh Sách", "Quay Lại" };
    drawHints(k, l, 3);
}
static void openDetail(int ti) {
    detTitle = ti; detFocus = 0; detBtn = 0; detScroll = 0;
    snprintf(detKey, sizeof detKey, "%s", titles[ti].key);
    bool has; detEp = resumeEp(&titles[ti], &has);
    revAvg = 0; revN = 0; myStars = 0; myText[0] = 0; mySpoiler = false;
    if (!titles[ti].show) { buildSimilar(ti); detEp = 0; } else nSim = 0;
    loadReviews(titles[ti].key);
    screen = S_DETAIL;
}

static void drawLogin(void) {
    fillRect(0, 0, W, H, C_BG, 255);
    for (int r = 460; r > 20; r -= 16) roundRect(W / 2 - r, -r / 2, r * 2, r, r / 2, C_RED, 4);
    if (logoTex) SDL_RenderCopy(R, logoTex, NULL, &(SDL_Rect){ W / 2 - 44, 60, 88, 88 });
    draw(fHero, "Đăng Nhập", W / 2, 162, 0xffffff, 1);
    draw(fSmall, "Dùng tài khoản Net & Chill của bạn — chỉ cần đăng nhập một lần", W / 2, 234, C_SUB, 1);
    const char* lab[] = { "Tên Đăng Nhập", "Mật Khẩu" };
    for (int i = 0; i < 2; i++) {
        int x = W / 2 - 270, y = 290 + i * 96;
        bool f = loginFocus == i;
        roundRect(x, y, 540, 76, 16, f ? 0x26272f : C_CARD, 255);
        addHit(x, y, 540, 76, HK_FIELD, i, 0);
        if (f) ring(x - 5, y - 5, 550, 86, 20, 3, 0xffffff, 255);
        draw(fTiny, lab[i], x + 24, y + 10, C_DIM, 0);
        char shown[70];
        if (i == 0) snprintf(shown, sizeof shown, "%s", *loginUser ? loginUser : "Bấm A để nhập");
        else { size_t n = strlen(loginPass); if (n > 40) n = 40; for (size_t j = 0; j < n; j++) shown[j] = '*'; shown[n] = 0; if (!n) snprintf(shown, sizeof shown, "Bấm A để nhập"); }
        draw(fBody, shown, x + 24, y + 36, (i == 0 ? *loginUser : *loginPass) ? 0xffffff : C_DIM, 0);
    }
    int bx = W / 2 - 270, by = 492;
    roundRect(bx, by, 540, 66, 16, C_RED, 255);
    addHit(bx, by, 540, 66, HK_FIELD, 2, 0);
    if (loginFocus == 2) ring(bx - 5, by - 5, 550, 76, 20, 3, 0xffffff, 255);
    if (busy) spinner(W / 2, by + 33, 14); else draw(fBold, "Đăng Nhập", W / 2, by + 19, 0xffffff, 1);
    if (*loginErr) drawFit(fSmall, loginErr, W / 2, 580, 900, 0xff6b73, 1);
    const char* k[] = { "A", "+" };
    const char* l[] = { "Chọn", "Thoát" };
    drawHints(k, l, 2);
}
static void drawLoading(const char* msg) {
    fillRect(0, 0, W, H, C_BG, 255);
    if (logoTex) SDL_RenderCopy(R, logoTex, NULL, &(SDL_Rect){ W / 2 - 56, H / 2 - 110, 112, 112 });
    if (msg) drawFit(fBody, msg, W / 2, H / 2 + 34, 1000, C_SUB, 1);
    else spinner(W / 2, H / 2 + 62, 16);
}
static void modal(int w, int h, int* mx, int* my) {
    fillRect(0, 0, W, H, 0x000000, 180);
    *mx = (W - w) / 2; *my = (H - h) / 2;
    roundRect(*mx, *my, w, h, 26, 0x1d1e25, 255);
}
static const char* menuItems[] = { "Cập Nhật Ứng Dụng", "Đổi Hồ Sơ", "Tải Lại Thư Viện", "Đăng Xuất", "Mở Phim Bằng", "Thoát" };
#define NMENU 6
static void drawOverlay(void) {
    int mx, my;
    if (overlay == 1) {
        modal(560, 110 + NMENU * 66, &mx, &my);
        draw(fTitle, "Menu", mx + 40, my + 32, 0xffffff, 0);
        for (int i = 0; i < NMENU; i++) {
            int y = my + 92 + i * 66; bool f = ovSel == i;
            if (f) roundRect(mx + 20, y, 520, 56, 14, C_RED, 255);
            addHit(mx + 20, y, 520, 56, HK_MENU, i, 0);
            draw(fBody, menuItems[i], mx + 44, y + 13, 0xffffff, 0);
            char b[80] = "";
            if (i == 0) snprintf(b, sizeof b, uState == U_AVAILABLE ? "Có bản %s" : "Bản %s", uState == U_AVAILABLE ? uVersion : VERSION);
            if (i == 1 && prof) snprintf(b, sizeof b, "%s", prof->name);
            if (i == 3) snprintf(b, sizeof b, "%s", userName);
            if (i == 4) snprintf(b, sizeof b, "%s", usePlayer ? "Trong Ứng Dụng" : "Trình Duyệt");
            if (*b) drawFit(fSmall, b, mx + 516, y + 16, 200, f ? 0xffe3e5 : (i == 0 && uState == U_AVAILABLE ? 0xff6b73 : C_DIM), 2);
        }
    } else if (overlay == 2) {
        int w = nProfs * 176 + 96; if (w < 560) w = 560;
        modal(w, 340, &mx, &my);
        draw(fTitle, "Ai Đang Xem?", mx + w / 2, my + 32, 0xffffff, 1);
        for (int i = 0; i < nProfs; i++) {
            int x = mx + (w - nProfs * 176) / 2 + i * 176 + 28, y = my + 104;
            roundRect(x, y, 120, 120, 26, profs[i].color, 255);
            addHit(x, y, 120, 160, HK_PROF, i, 0);
            char ini[8]; initial(profs[i].name, ini);
            draw(fHero, ini, x + 60, y + 26, 0xffffff, 1);
            if (ovSel == i) ring(x - 7, y - 7, 134, 134, 32, 4, 0xffffff, 255);
            drawFit(fSmall, profs[i].name, x + 60, y + 138, 160, ovSel == i ? 0xffffff : C_SUB, 1);
        }
        if (!nProfs) draw(fBody, "Tài khoản chưa có hồ sơ nào", mx + w / 2, my + 150, C_SUB, 1);
    } else if (overlay == 4) {
        modal(760, 300, &mx, &my);
        draw(fTitle, "Điểm Của Bạn", mx + 380, my + 32, 0xffffff, 1);
        for (int i = 1; i <= 10; i++) {
            int x = mx + 50 + (i - 1) * 67, y = my + 100; bool on = i <= rateSel;
            roundRect(x, y, 58, 58, 16, on ? scoreColor(rateSel) : 0x2c2d35, 255);
            char n[4]; snprintf(n, sizeof n, "%d", i); draw(fBold, n, x + 29, y + 15, on ? 0x111111 : 0xa8a8b0, 1);
            if (i == rateSel) ring(x - 6, y - 6, 70, 70, 20, 3, 0xffffff, 255);
            addHit(x, y, 58, 58, HK_MENU, i, 0);
        }
        char b[80]; snprintf(b, sizeof b, "%d/10 · %s", rateSel, scoreWord(rateSel));
        draw(fBody, b, mx + 380, my + 180, scoreColor(rateSel), 1);
        padBtn("A", myStars ? "Đổi Điểm" : "Gửi", mx + 220, my + 236, 0xffffff);
        padBtn("B", "Đóng", mx + 420, my + 236, 0xe6e6ea);
    } else if (overlay == 3) {
        bool dl = uState == U_DOWNLOADING || uState == U_DONE, big = uState == U_AVAILABLE || uState == U_FAILED;
        modal(740, big ? 400 : 230, &mx, &my);
        char b[200];
        if (uState == U_CHECKING) { draw(fTitle, "Đang kiểm tra bản mới…", mx + 44, my + 44, 0xffffff, 0); spinner(mx + 370, my + 156, 14); }
        else if (uState == U_NONE || uState == U_OFFLINE || uState == U_IDLE) {
            draw(fTitle, uState == U_NONE ? "Bạn đang dùng bản mới nhất" : "Không kết nối được máy chủ", mx + 44, my + 44, 0xffffff, 0);
            snprintf(b, sizeof b, "Phiên bản %s", VERSION); draw(fSmall, b, mx + 44, my + 96, C_SUB, 0);
            padBtn("B", "Đóng", mx + 44, my + 160, 0xe6e6ea);
        } else if (dl) {
            snprintf(b, sizeof b, uState == U_DONE ? "Đã cập nhật! Đang mở lại…" : "Đang tải bản %s", uVersion);
            draw(fTitle, b, mx + 44, my + 40, 0xffffff, 0);
            if (uState == U_DOWNLOADING) {
                roundRect(mx + 44, my + 110, 652, 14, 7, 0x34353d, 255);
                float p = uProgress;
                if (p >= 0) roundRect(mx + 44, my + 110, (int)(652 * (p > 1 ? 1 : p)) < 14 ? 14 : (int)(652 * (p > 1 ? 1 : p)), 14, 7, C_RED, 255);
                else { int off = (int)(tsec * 300) % 492; roundRect(mx + 44 + off, my + 110, 160, 14, 7, C_RED, 255); }
                if (p >= 0) { snprintf(b, sizeof b, "%d%%", (int)(p * 100 > 100 ? 100 : p * 100)); draw(fSmall, b, mx + 44, my + 144, C_SUB, 0); }
                draw(fSmall, "Đừng tắt máy trong lúc tải", mx + 696, my + 144, C_DIM, 2);
            }
        } else {
            snprintf(b, sizeof b, "Có bản mới %s", uVersion);
            draw(fTitle, b, mx + 44, my + 40, 0xffffff, 0);
            int y = my + 100;
            char notes[600]; snprintf(notes, sizeof notes, "%s", *uNotes ? uNotes : "Bản cập nhật mới đã sẵn sàng.");
            char* save = NULL;
            for (char* line = strtok_r(notes, "\n", &save); line && y < my + 260; line = strtok_r(NULL, "\n", &save)) { drawFit(fSmall, line, mx + 44, y, 652, 0xd7d7de, 0); y += 36; }
            if (uState == U_FAILED) drawFit(fSmall, uError, mx + 44, my + 268, 652, 0xff6b73, 0);
            roundRect(mx + 44, my + 316, 300, 56, 16, C_RED, 255);
            padBtn("A", uState == U_FAILED ? "Thử Lại" : "Cập Nhật Ngay", mx + 70, my + 329, 0xffffff);
            padBtn("B", "Để Sau", mx + 380, my + 329, 0xe6e6ea);
        }
    }
}

// ============================================================ Vòng chính ============================================================
static Uint32 doneAt;
static int tapX = -1, tapY = -1, swipeDX, swipeDY;     // chạm / vuốt vừa xong (toạ độ 1280×720)
static bool appFrame(u64 k, bool* relaunch) {
    tsec = SDL_GetTicks() / 1000.0f;
    SDL_LockMutex(dataLock);
    if (bootReady) {
        bootReady = false; stateReady = false; buildRows();
        if (quiet) { quiet = false; if (screen == S_DETAIL && (detTitle < 0 || detTitle >= nTitles)) screen = S_HOME; }
        else { screen = S_HOME; detTitle = -1; }
    }
    // Xin link phát xong: bật trình phát; không bật được (bộ nhớ khi mở từ Album, lỗi đồ hoạ…) → mở thẳng file phim
    if (playReq == 2) {
        playReq = 0; busy = false;
        bool ok = usePlayer && playerStart();
        // Không mở trang web nữa: mở thẳng file phim bằng trình phát video của Switch → bấm Xem là vào phim luôn
        if (!ok) { if (usePlayer) report(playFail); openDirect(); }
    } else if (playReq == 3) { playReq = 0; busy = false; say(playErr); }
    // Chạm: tìm vùng bấm trên cùng (vẽ sau cùng) ở khung trước → chọn mục rồi giả lập nút A, hoặc bấm nút ở thanh gợi ý
    if (tapX >= 0) {
        int x = tapX, y = tapY; tapX = -1;
        for (int i = nHits - 1; i >= 0; i--) {
            Hit* h = &hits[i];
            if (x < h->r.x || y < h->r.y || x >= h->r.x + h->r.w || y >= h->r.y + h->r.h) continue;
            if (h->kind == HK_PAD) k |= (u64)h->a;
            else if (h->kind == HK_CARD && !overlay && screen == S_HOME && h->a < nRows && h->b < rows[h->a].n) { rowSel = (int)h->a; rows[h->a].sel = h->b; k |= HidNpadButton_A; }
            else if (h->kind == HK_DBTN && !overlay && screen == S_DETAIL) { detFocus = 0; detBtn = (int)h->a; k |= HidNpadButton_A; }
            else if (h->kind == HK_EP && !overlay && screen == S_DETAIL) { detFocus = 1; detEp = (int)h->a; k |= HidNpadButton_A; }
            else if (h->kind == HK_FIELD && !overlay && screen == S_LOGIN) { loginFocus = (int)h->a; k |= HidNpadButton_A; }
            else if (h->kind == HK_MENU && overlay == 1) { ovSel = (int)h->a; k |= HidNpadButton_A; }
            else if (h->kind == HK_MENU && overlay == 4) { rateSel = (int)h->a; k |= HidNpadButton_A; }
            else if (h->kind == HK_PROF && overlay == 2) { ovSel = (int)h->a; k |= HidNpadButton_A; }
            else continue;
            break;
        }
    }
    // Vuốt ngang: lướt poster / tập theo độ dài vuốt; vuốt dọc: đổi hàng
    if (swipeDX || swipeDY) {
        int dx = swipeDX, dy = swipeDY; swipeDX = swipeDY = 0;
        if (!overlay && screen == S_HOME && nRows) {
            Row* r = &rows[rowSel];
            if (abs(dx) > abs(dy)) {
                int step = (int)lroundf(-dx / (float)((r->wide ? WIDE_W : POSTER_W) + GAP)); if (!step) step = dx > 0 ? -1 : 1;
                int n = r->sel + step; r->sel = n < 0 ? 0 : n >= r->n ? (r->n ? r->n - 1 : 0) : n;
            } else if (dy < 0 && rowSel < nRows - 1) rowSel++;
            else if (dy > 0 && rowSel > 0) rowSel--;
        } else if (!overlay && screen == S_DETAIL && detTitle >= 0 && detTitle < nTitles && titles[detTitle].show && abs(dx) > abs(dy)) {
            Title* t = &titles[detTitle];
            int step = (int)lroundf(-dx / (float)(EP_W + GAP)); if (!step) step = dx > 0 ? -1 : 1;
            int n = detEp + step;
            detFocus = 1; detEp = n < 0 ? 0 : n >= t->nEps ? t->nEps - 1 : n;
        }
    }
    nHits = 0;                                                        // khung này vẽ lại các vùng bấm
    if (stateReady) { stateReady = false; if (screen == S_HOME) buildRows(); }
    if (openReady) {
        openReady = false; busy = false;
        SDL_UnlockMutex(dataLock);
        Result rc = webOpen(openUrl);
        SDL_LockMutex(dataLock);
        if (R_FAILED(rc)) say(appMode ? "Không mở được trình duyệt — thử lại nhé" : "Mở lại app bằng cách giữ R khi mở một game");
        else if (SDL_GetTicks() - bootAt > 5 * 60 * 1000) quietBoot();   // xem lâu → tải lại cả thư viện (tập mới) ngầm
        else refreshState();                                      // xem xong → cập nhật hàng Xem tiếp
    }
    if (overlay == 3 && uState == U_DONE) { if (!doneAt) doneAt = SDL_GetTicks(); if (SDL_GetTicks() - doneAt > 900) { *relaunch = true; SDL_UnlockMutex(dataLock); return false; } }

    bool quit = false;
    if (overlay == 1) {
        if (k & HidNpadButton_AnyUp) ovSel = (ovSel + NMENU - 1) % NMENU;
        if (k & HidNpadButton_AnyDown) ovSel = (ovSel + 1) % NMENU;
        if (k & (HidNpadButton_B | HidNpadButton_Plus)) overlay = 0;
        else if (k & HidNpadButton_A) {
            if (ovSel == 0) { overlay = 3; if (uState != U_AVAILABLE && uState != U_CHECKING) { uState = U_CHECKING; SDL_DetachThread(SDL_CreateThread(checkThread, "check", NULL)); } }
            else if (ovSel == 1) { overlay = 2; ovSel = prof ? (int)(prof - profs) : 0; }
            else if (ovSel == 2) { overlay = 0; startBoot(); }
            else if (ovSel == 3) { overlay = 0; apiCall("POST", "api/logout", "{}", NULL); session[0] = 0; saveText("session.txt", ""); screen = S_LOGIN; loginFocus = 1; }
            else if (ovSel == 4) { usePlayer = !usePlayer; saveText("player2.txt", usePlayer ? "app" : "web"); saveText("crash.txt", ""); say(usePlayer ? "Xem phim ngay trong ứng dụng" : "Xem phim bằng trình duyệt của Switch"); }
            else quit = true;
        }
    } else if (overlay == 2) {
        if (k & HidNpadButton_AnyLeft) ovSel = ovSel > 0 ? ovSel - 1 : 0;
        if (k & HidNpadButton_AnyRight) ovSel = ovSel < nProfs - 1 ? ovSel + 1 : ovSel;
        if (k & HidNpadButton_B) overlay = 0;
        else if ((k & HidNpadButton_A) && nProfs) {
            pickProfile(ovSel); overlay = 0;
            json_decref(progress); progress = json_object(); nFavs = 0; buildRows();
            refreshState();
        }
    } else if (overlay == 4) {
        // Chấm điểm: ←→ chọn số sao · A gửi · B đóng (chấm lại thì thay điểm cũ, giữ lời đánh giá)
        if (k & HidNpadButton_AnyLeft) rateSel = rateSel > 1 ? rateSel - 1 : 1;
        if (k & HidNpadButton_AnyRight) rateSel = rateSel < 10 ? rateSel + 1 : 10;
        if (k & HidNpadButton_B) overlay = 0;
        else if ((k & HidNpadButton_A) && !rateBusy) {
            overlay = 0;
            if (rateSel != myStars) { rateBusy = true; myStars = rateSel; SDL_DetachThread(SDL_CreateThread(rateThread, "rate", (void*)(intptr_t)rateSel)); }
        }
    } else if (overlay == 3) {
        if (uState == U_AVAILABLE || uState == U_FAILED) {
            if (k & HidNpadButton_A) { uProgress = -1; uState = U_DOWNLOADING; SDL_DetachThread(SDL_CreateThread(downloadThread, "dl", NULL)); }
            else if (k & HidNpadButton_B) { overlay = 0; if (uState == U_FAILED) uState = U_AVAILABLE; }
        } else if (uState != U_DOWNLOADING && uState != U_DONE && uState != U_CHECKING && (k & (HidNpadButton_B | HidNpadButton_A))) overlay = 0;
    } else if (screen == S_LOGIN) {
        if (k & HidNpadButton_AnyUp) loginFocus = loginFocus > 0 ? loginFocus - 1 : 0;
        if (k & HidNpadButton_AnyDown) loginFocus = loginFocus < 2 ? loginFocus + 1 : 2;
        if (k & HidNpadButton_Plus) quit = true;
        if ((k & HidNpadButton_A) && !busy) {
            SDL_UnlockMutex(dataLock);
            if (loginFocus == 0) { if (keyboard("Tên đăng nhập", loginUser, loginUser, sizeof loginUser, false)) loginFocus = 1; }
            else if (loginFocus == 1) { if (keyboard("Mật khẩu", NULL, loginPass, sizeof loginPass, true)) loginFocus = 2; }
            else if (*loginUser && *loginPass) { busy = true; loginErr[0] = 0; saveText("user.txt", loginUser); SDL_DetachThread(SDL_CreateThread(loginThread, "login", NULL)); }
            else snprintf(loginErr, sizeof loginErr, "Nhập tên đăng nhập và mật khẩu trước nhé");
            SDL_LockMutex(dataLock);
        }
    } else if (screen == S_ERROR) {
        if (k & HidNpadButton_A) startBoot();
        if (k & HidNpadButton_Plus) quit = true;
    } else if (screen == S_HOME && !busy && nRows) {
        Row* r = &rows[rowSel];
        if ((k & HidNpadButton_AnyLeft) && r->sel > 0) r->sel--;
        if ((k & HidNpadButton_AnyRight) && r->sel < r->n - 1) r->sel++;
        if ((k & HidNpadButton_AnyUp) && rowSel > 0) rowSel--;
        if ((k & HidNpadButton_AnyDown) && rowSel < nRows - 1) rowSel++;
        if (k & HidNpadButton_L) r->sel = r->sel > 5 ? r->sel - 5 : 0;
        if (k & HidNpadButton_R) r->sel = r->sel + 5 < r->n ? r->sel + 5 : (r->n ? r->n - 1 : 0);
        if (k & HidNpadButton_Plus) { overlay = 1; ovSel = uState == U_AVAILABLE ? 0 : 1; }
        if (k & HidNpadButton_Y) { overlay = 2; ovSel = prof ? (int)(prof - profs) : 0; }
        if (k & HidNpadButton_X) {
            SDL_UnlockMutex(dataLock);
            char q[80] = "";
            bool ok = keyboard("Tìm phim", searchQ, q, sizeof q, false);
            SDL_LockMutex(dataLock);
            if (ok) {
                snprintf(searchQ, sizeof searchQ, "%s", q);
                if (*searchQ) { buildRows(); rowSel = 0; rowScroll = 0; rows[0].sel = 0; rows[0].scroll = 0; if (!rows[0].n) say("Không tìm thấy phim nào — thử từ khác"); }
                else buildRows();
            }
        }
        if ((k & HidNpadButton_B) && *searchQ) { searchQ[0] = 0; buildRows(); rowSel = 0; }
        if ((k & HidNpadButton_A) && r->n) {
            if (r->wide) { Cont* c = &conts[r->items[r->sel]]; playVideo(c->vid, c->title); }
            else openDetail(r->items[r->sel]);
        }
    } else if (screen == S_HOME && !busy && (k & HidNpadButton_Plus)) { overlay = 1; ovSel = 0; }
    else if (screen == S_DETAIL && !busy && detTitle >= 0 && detTitle < nTitles) {
        Title* t = &titles[detTitle];
        if (k & HidNpadButton_B) screen = S_HOME;
        if (k & HidNpadButton_Y) toggleFav(t);
        if ((k & HidNpadButton_AnyDown) && (t->show || nSim)) detFocus = 1;
        int nItems = t->show ? t->nEps : nSim;
        if (k & HidNpadButton_AnyUp) detFocus = 0;
        if (detFocus == 0) {
            if ((k & HidNpadButton_AnyLeft) && detBtn > 0) detBtn--;
            if ((k & HidNpadButton_AnyRight) && detBtn < 2) detBtn++;
        } else {
            if ((k & HidNpadButton_AnyLeft) && detEp > 0) detEp--;
            if ((k & HidNpadButton_AnyRight) && detEp < nItems - 1) detEp++;
            if (k & HidNpadButton_L) detEp = detEp > 5 ? detEp - 5 : 0;
            if (k & HidNpadButton_R) detEp = detEp + 5 < nItems ? detEp + 5 : nItems - 1;
        }
        if (k & HidNpadButton_Plus) { overlay = 1; ovSel = 1; }
        if (k & HidNpadButton_A) {
            if (detFocus == 0 && detBtn == 1) toggleFav(t);
            else if (detFocus == 0 && detBtn == 2) { overlay = 4; rateSel = myStars ? myStars : 8; }
            else if (detFocus == 1 && !t->show) { if (detEp < nSim) openDetail(sim[detEp]); }
            else {
                bool has; int e = detFocus == 1 ? detEp : resumeEp(t, &has);
                playVideo(t->eps[e], detTitle);
            }
        }
    } else if (screen == S_DETAIL && (detTitle < 0 || detTitle >= nTitles)) screen = S_HOME;

    if (screen == S_HOME) drawHome();
    else if (screen == S_DETAIL && detTitle >= 0 && detTitle < nTitles) drawDetail();
    else if (screen == S_LOGIN) drawLogin();
    else if (screen == S_ERROR) {
        drawLoading(errMsg);
        const char* kk[] = { "A", "+" }; const char* ll[] = { "Thử Lại", "Thoát" };
        drawHints(kk, ll, 2);
    } else drawLoading(NULL);
    if (busy && (screen == S_HOME || screen == S_DETAIL)) { fillRect(0, 0, W, H, 0x000000, 130); spinner(W / 2, H / 2, 18); }
    if (overlay) drawOverlay();
    if (*toast && SDL_GetTicks() < toastUntil) {
        int w = text(fSmall, toast, 0xffffff, 0)->w;
        roundRect(W / 2 - w / 2 - 26, H - 140, w + 52, 52, 26, 0x2b2c34, 248);
        draw(fSmall, toast, W / 2, H - 128, 0xffffff, 1);
    }
    SDL_UnlockMutex(dataLock);
    SDL_RenderPresent(R);
    return !quit;
}

// Phông / ảnh nạp hết vào RAM rồi đóng romfs → file .nro không bị giữ, tự cập nhật ghi đè được
static void* slurp(const char* path, size_t* n) {
    FILE* f = fopen(path, "rb"); if (!f) return NULL;
    fseek(f, 0, SEEK_END); *n = ftell(f); fseek(f, 0, SEEK_SET);
    void* b = malloc(*n); if (b && fread(b, 1, *n, f) != *n) { free(b); b = NULL; }
    fclose(f); return b;
}
static TTF_Font* font(void* buf, size_t n, int size) {
    TTF_Font* f = buf ? TTF_OpenFontRW(SDL_RWFromConstMem(buf, n), 1, size) : NULL;
    if (f) TTF_SetFontHinting(f, TTF_HINTING_LIGHT);
    return f;
}

// Dọn bộ nhớ ảnh trên thẻ nhớ: ảnh đổi phiên bản (?v=) để lại file cũ → quá 1500 file hoặc 150 MB thì xoá file cũ nhất cho tới còn một nửa
typedef struct { char name[24]; time_t at; off_t size; } CacheF;
static int cacheCmp(const void* a, const void* b) { time_t x = ((const CacheF*)a)->at, y = ((const CacheF*)b)->at; return x < y ? -1 : x > y; }
static int pruneThread(void* _) {
    DIR* d = opendir(DATA_DIR "/cache");
    if (!d) return 0;
    int n = 0, cap = 256; CacheF* fs = malloc(sizeof(CacheF) * cap); long long total = 0;
    struct dirent* e; char p[320]; struct stat st;
    while (fs && (e = readdir(d))) {
        if (e->d_name[0] == '.' || strlen(e->d_name) >= sizeof fs->name) continue;
        snprintf(p, sizeof p, DATA_DIR "/cache/%s", e->d_name);
        if (stat(p, &st)) continue;
        if (n == cap) { CacheF* nf = realloc(fs, sizeof(CacheF) * (cap *= 2)); if (!nf) break; fs = nf; }
        snprintf(fs[n].name, sizeof fs[n].name, "%s", e->d_name); fs[n].at = st.st_mtime; fs[n].size = st.st_size; total += st.st_size; n++;
    }
    closedir(d);
    if (fs && (n > 1500 || total > 150LL * 1024 * 1024)) {
        qsort(fs, n, sizeof(CacheF), cacheCmp);
        for (int i = 0; i < n && (n - i > 750 || total > 75LL * 1024 * 1024); i++) {
            snprintf(p, sizeof p, DATA_DIR "/cache/%s", fs[i].name);
            if (!remove(p)) total -= fs[i].size;
        }
    }
    free(fs);
    return 0;
}

static void appInit(void) {
    mkdir(DATA_DIR, 0777);
    mkdir(DATA_DIR "/cache", 0777);
    SDL_DetachThread(SDL_CreateThread(pruneThread, "prune", NULL));
    netLock = SDL_CreateMutex(); imgLock = SDL_CreateMutex(); imgCond = SDL_CreateCond(); dataLock = SDL_CreateMutex();
    SDL_SetHint(SDL_HINT_RENDER_SCALE_QUALITY, "1");
    SDL_SetRenderDrawBlendMode(R, SDL_BLENDMODE_BLEND);
    TTF_Init(); IMG_Init(IMG_INIT_PNG | IMG_INIT_JPG | IMG_INIT_WEBP);
    size_t nr = 0, ns = 0, nl = 0;
    void* reg = slurp(ASSET_DIR "inter-Regular.otf", &nr);         // giữ trong RAM suốt phiên (phông đọc dần)
    void* semi = slurp(ASSET_DIR "inter-SemiBold.otf", &ns);
    void* logo = slurp(ASSET_DIR "logo.png", &nl);
    size_t nw = 0; void* word = slurp(ASSET_DIR "wordmark.png", &nw);
    wordTex = word ? IMG_LoadTexture_RW(R, SDL_RWFromConstMem(word, nw), 1) : NULL;
    free(word);
    fHero = font(semi, ns, 50); fTitle = font(semi, ns, 28); fBold = font(semi, ns, 21);
    fBody = font(reg, nr, 24); fSmall = font(reg, nr, 20); fTiny = font(reg, nr, 17);
    logoTex = logo ? IMG_LoadTexture_RW(R, SDL_RWFromConstMem(logo, nl), 1) : NULL;
    free(logo);
    romfsExit();
    gLeft = gradient(C_BG, 560, 8, 255, 0, true);
    gBottom = gradient(C_BG, 8, 230, 0, 255, false);
    gTop = gradient(0x000000, 8, 120, 190, 0, false);
    gBottomBar = gradient(C_BG, 8, 80, 0, 250, false);
    progress = json_object();
    loadText("session.txt", session, sizeof session);
    loadText("user.txt", loginUser, sizeof loginUser);
    // Mặc định xem ngay trong ứng dụng. (Bản 2.0.0–2.0.2 tự ghi "web" vào player.txt khi tắt app lúc đang xem → kẹt ở trình duyệt;
    // giờ bỏ file đó, chỉ dùng lựa chọn của người xem ở player2.txt)
    remove(DATA_DIR "/player.txt");
    char pm[8]; loadText("player2.txt", pm, sizeof pm); usePlayer = strcmp(pm, "web");
    FILE* pf = fopen(DATA_DIR "/playing.flag", "r");
    if (pf) {                                          // lần trước văng ngay lúc khởi động trình phát (chưa kịp phát giây nào)
        fclose(pf); remove(DATA_DIR "/playing.flag");
        char ct[40]; loadText("crash.txt", ct, sizeof ct);
        int n = !strncmp(ct, VERSION ":", strlen(VERSION) + 1) ? atoi(ct + strlen(VERSION) + 1) + 1 : 1;
        snprintf(ct, sizeof ct, "%s:%d", VERSION, n); saveText("crash.txt", ct);
        report("Ứng dụng văng lúc khởi động trình phát lần trước");
        // Văng 2 lần liền với cùng bản → tạm dùng trình duyệt (bản cập nhật sau tự thử lại trình phát)
        if (n >= 2) { usePlayer = false; say("Trình phát gặp lỗi 2 lần — tạm mở phim bằng trình duyệt (đã báo quản trị viên)"); }
    } else {
        char ct[40]; loadText("crash.txt", ct, sizeof ct);
        if (!strncmp(ct, VERSION ":", strlen(VERSION) + 1) && atoi(ct + strlen(VERSION) + 1) >= 2) usePlayer = false;
    }
    char old[FS_MAX_PATH + 8]; snprintf(old, sizeof old, "%s.old", selfPath); remove(old);   // dọn bản cũ sau cập nhật
    SDL_DetachThread(SDL_CreateThread(imgThread, "img", NULL));
    uState = U_CHECKING; SDL_DetachThread(SDL_CreateThread(checkThread, "check", NULL));
    startBoot();
}

#ifndef NX_PREVIEW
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
    WIN = win;
    R = SDL_CreateRenderer(win, -1, SDL_RENDERER_ACCELERATED | SDL_RENDERER_PRESENTVSYNC);
    padConfigureInput(1, HidNpadStyleSet_NpadStandard);
    PadState pad;
    padInitializeDefault(&pad);
    hidInitializeTouchScreen();
    appInit();

    bool relaunch = false;
    u64 held = 0; Uint32 repeatAt = 0;
    const u64 dirs = HidNpadButton_AnyLeft | HidNpadButton_AnyRight | HidNpadButton_AnyUp | HidNpadButton_AnyDown;
    while (appletMainLoop()) {
        padUpdate(&pad);
        u64 k = padGetButtonsDown(&pad), h = padGetButtons(&pad);
        // Giữ phím hướng → tự lặp (lướt nhanh danh sách)
        if (k & dirs) { held = k & dirs; repeatAt = SDL_GetTicks() + 380; }
        else if (held && (h & held) && SDL_GetTicks() > repeatAt) { k |= h & held; repeatAt = SDL_GetTicks() + 95; }
        else if (!(h & held)) held = 0;
        // Màn hình cảm ứng (cầm tay): nhấc tay → chạm (di < 24 điểm) hoặc vuốt
        static bool touching; static int sx, sy, lx, ly;
        HidTouchScreenState ts = {0};
        if (hidGetTouchScreenStates(&ts, 1)) {
            if (ts.count) { int x = ts.touches[0].x, y = ts.touches[0].y; if (!touching) { touching = true; sx = x; sy = y; } lx = x; ly = y; }
            else if (touching) {
                touching = false;
                if (abs(lx - sx) < 24 && abs(ly - sy) < 24) { tapX = lx; tapY = ly; } else { swipeDX = lx - sx; swipeDY = ly - sy; }
            }
        }
        SDL_Event ev; while (SDL_PollEvent(&ev)) {}
        if (playing) {                                     // đang xem phim: trình phát nhận phím / chạm
            int tx = tapX, ty = tapY, sdx = swipeDX, sdy = swipeDY; tapX = -1; swipeDX = swipeDY = 0;
            // Trình phát không mở được link: thử lại bằng link qua máy chủ, vẫn lỗi thì mở thẳng file phim (không qua trang web)
            if (!playerFrame(k, tx, ty, sdx, sdy) && !strcmp(playErr, "retry") && !playEof && playVi >= 0) {
                playErr[0] = 0;
                if (!playTry) { playTry = 1; playReq = 1; busy = true; SDL_DetachThread(SDL_CreateThread(playUrlThread, "play", NULL)); }
                else { SDL_LockMutex(dataLock); openDirect(); SDL_UnlockMutex(dataLock); }
            }
            continue;
        }
        if (!appFrame(k, &relaunch)) break;
    }
    if (playing) playerStop();
    quitting = true;
    SDL_LockMutex(imgLock); SDL_CondSignal(imgCond); SDL_UnlockMutex(imgLock);
    SDL_Delay(60);
    TTF_Quit(); IMG_Quit();
    SDL_DestroyRenderer(R); SDL_DestroyWindow(win); SDL_Quit();
    curl_global_cleanup();
    nifmExit(); psmExit(); socketExit();
    if (relaunch) envSetNextLoad(selfPath, selfPath);   // mở lại bản vừa cập nhật
    return 0;
}
#endif
