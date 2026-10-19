// Net & Chill cho Nintendo Switch (Atmosphère, homebrew .nro)
// Mở trang Net & Chill bằng trình duyệt có sẵn của Switch (web applet): toàn màn hình, điều khiển bằng Joy-Con,
// đăng nhập được giữ lại. Tự cập nhật: đọc app/version.json → tải NetChill.nro mới, ghi đè chính nó rồi mở lại.
// Không cần khoá của Nintendo, không cài vào hệ thống — chạy từ Homebrew Menu.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <switch.h>
#include <curl/curl.h>
#include <jansson.h>

#define SITE "https://fimll.dov77471.workers.dev/"
#define VERSION "1.1.0"
#define VERSION_CODE 2

static char selfPath[FS_MAX_PATH] = "sdmc:/switch/NetChill.nro";
static char newVersion[32];
static int newCode;
static long long newBytes;

// ---------- Trình duyệt ----------
static Result openSite(void) {
    WebCommonConfig cfg;
    WebCommonReply reply;
    Result rc = webPageCreate(&cfg, SITE);
    if (R_FAILED(rc)) return rc;
    webConfigSetWhitelist(&cfg, "^http");                 // cho phép mọi liên kết (đăng nhập Google, trang chia sẻ…)
    webConfigSetFooter(&cfg, false);                      // bỏ thanh dưới → toàn màn hình
    webConfigSetPointer(&cfg, true);                      // con trỏ di bằng cần trái, A để bấm
    webConfigSetTouchEnabledOnContents(&cfg, true);       // chạm màn hình khi cầm tay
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

// ---------- Tải qua mạng ----------
typedef struct { char* buf; size_t len; } Mem;
static size_t toMem(void* p, size_t sz, size_t n, void* u) {
    Mem* m = u; size_t add = sz * n;
    char* b = realloc(m->buf, m->len + add + 1);
    if (!b) return 0;
    m->buf = b; memcpy(b + m->len, p, add); m->len += add; b[m->len] = 0;
    return add;
}
static int progress(void* u, curl_off_t total, curl_off_t now, curl_off_t ut, curl_off_t un) {
    if (!total && newBytes) total = newBytes;          // máy chủ không gửi Content-Length → dùng số byte trong version.json
    static int last = -1;
    int pct = total ? (int)(now * 100 / total) : -1;
    if (pct != last) {
        last = pct;
        if (pct >= 0) printf("\r   Dang tai... %3d%%   ", pct > 100 ? 100 : pct);
        else printf("\r   Dang tai... %lld KB   ", (long long)now / 1024);
        consoleUpdate(NULL);
    }
    return appletMainLoop() ? 0 : 1;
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

// Có bản mới? (1 = có, 0 = không, -1 = lỗi mạng)
static int checkUpdate(void) {
    Mem m = {0};
    CURL* c = mkCurl(SITE "app/version.json");
    curl_easy_setopt(c, CURLOPT_TIMEOUT, 10L);
    curl_easy_setopt(c, CURLOPT_WRITEFUNCTION, toMem);
    curl_easy_setopt(c, CURLOPT_WRITEDATA, &m);
    CURLcode r = curl_easy_perform(c);
    curl_easy_cleanup(c);
    int res = -1;
    if (r == CURLE_OK && m.buf) {
        json_t* root = json_loads(m.buf, 0, NULL);
        json_t* nro = root ? json_object_get(root, "nro") : NULL;
        if (nro) {
            newCode = json_integer_value(json_object_get(nro, "code"));
            snprintf(newVersion, sizeof newVersion, "%s", json_string_value(json_object_get(nro, "version")) ?: "?");
            newBytes = json_integer_value(json_object_get(nro, "bytes"));
            res = newCode > VERSION_CODE;
        }
        json_decref(root);
    }
    free(m.buf);
    return res;
}

// Tải bản mới → kiểm tra đúng file NRO → ghi đè chính nó
static bool doUpdate(void) {
    char tmp[FS_MAX_PATH + 8];
    snprintf(tmp, sizeof tmp, "%s.new", selfPath);
    FILE* f = fopen(tmp, "wb");
    if (!f) { printf("   Khong ghi duoc vao the nho.\n"); return false; }
    CURL* c = mkCurl(SITE "app/NetChill.nro");
    curl_easy_setopt(c, CURLOPT_WRITEDATA, f);
    curl_easy_setopt(c, CURLOPT_NOPROGRESS, 0L);
    curl_easy_setopt(c, CURLOPT_XFERINFOFUNCTION, progress);
    CURLcode r = curl_easy_perform(c);
    curl_easy_cleanup(c);
    fclose(f);
    printf("\n");
    // NRO hợp lệ có chữ "NRO0" ở byte 0x10
    char magic[4] = {0};
    f = fopen(tmp, "rb");
    if (f) { fseek(f, 0x10, SEEK_SET); fread(magic, 1, 4, f); fclose(f); }
    if (r != CURLE_OK || memcmp(magic, "NRO0", 4) != 0) {
        remove(tmp);
        printf("   Tai that bai (%s). Thu lai sau nhe.\n", r != CURLE_OK ? curl_easy_strerror(r) : "file hong");
        return false;
    }
    remove(selfPath);
    if (rename(tmp, selfPath) != 0) { printf("   Khong thay duoc file cu.\n"); return false; }
    return true;
}

static void header(void) {
    consoleClear();
    printf("\n\n   NET & CHILL  v" VERSION "\n\n");
}
static void menu(void) {
    printf("\n   A  Mo Net & Chill\n   Y  Kiem tra cap nhat\n   +  Thoat ve Homebrew Menu\n");
}

int main(int argc, char* argv[]) {
    if (argc > 0 && argv[0] && !strncmp(argv[0], "sdmc:/", 6)) snprintf(selfPath, sizeof selfPath, "%s", argv[0]);
    consoleInit(NULL);
    padConfigureInput(1, HidNpadStyleSet_NpadStandard);
    PadState pad;
    padInitializeDefault(&pad);
    socketInitializeDefault();
    curl_global_init(CURL_GLOBAL_DEFAULT);

    AppletType at = appletGetAppletType();
    bool appMode = at == AppletType_Application || at == AppletType_SystemApplication;

    // Mở app: kiểm tra bản mới trước, không có thì vào thẳng trang xem phim
    header();
    printf("   Dang kiem tra ban moi...\n");
    consoleUpdate(NULL);
    int upd = checkUpdate();
    bool open = upd != 1, askUpdate = upd == 1;
    if (askUpdate) {
        header();
        printf("   Co ban moi %s!\n\n   A  Cap nhat ngay\n   B  De sau\n", newVersion);
    }

    bool relaunch = false;
    while (appletMainLoop()) {
        padUpdate(&pad);
        u64 k = padGetButtonsDown(&pad);
        if (askUpdate) {
            if (k & HidNpadButton_A) {
                header();
                printf("   Cap nhat len %s\n\n", newVersion);
                consoleUpdate(NULL);
                if (doUpdate()) {
                    printf("\n   Da cap nhat! Dang mo lai...\n");
                    consoleUpdate(NULL);
                    svcSleepThread(800000000ULL);
                    relaunch = true;
                    break;
                }
                askUpdate = false; menu();
            } else if (k & HidNpadButton_B) { askUpdate = false; open = true; }
        } else {
            if (k & HidNpadButton_Plus) break;
            if (k & HidNpadButton_A) open = true;
            if (k & HidNpadButton_Y) {
                header();
                printf("   Dang kiem tra ban moi...\n");
                consoleUpdate(NULL);
                int u = checkUpdate();
                header();
                if (u == 1) { askUpdate = true; printf("   Co ban moi %s!\n\n   A  Cap nhat ngay\n   B  De sau\n", newVersion); }
                else { printf(u == 0 ? "   Ban dang dung ban moi nhat.\n" : "   Khong ket noi duoc may chu. Kiem tra Wi-Fi.\n"); menu(); }
            }
        }
        if (open) {
            open = false;
            header();
            printf("   Dang mo...\n");
            consoleUpdate(NULL);
            Result rc = openSite();
            header();
            if (R_FAILED(rc)) {
                printf("   Khong mo duoc trinh duyet (loi 0x%x).\n\n", rc);
                if (!appMode) printf("   Trinh duyet chi chay o che do ung dung:\n"
                                     "   GIU nut R trong khi mo mot game bat ky -> Homebrew Menu\n"
                                     "   -> chay lai Net & Chill.\n");
            } else printf("   Da thoat trang xem phim.\n");
            menu();
        }
        consoleUpdate(NULL);
    }
    curl_global_cleanup();
    socketExit();
    consoleExit(NULL);
    // Mở lại bản vừa cập nhật (hbloader chạy file này ngay sau khi thoát)
    if (relaunch) envSetNextLoad(selfPath, selfPath);
    return 0;
}
