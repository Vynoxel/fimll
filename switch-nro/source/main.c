// Net & Chill cho Nintendo Switch (Atmosphère, homebrew .nro)
// Mở trang Net & Chill bằng trình duyệt có sẵn của Switch (web applet): toàn màn hình, điều khiển bằng Joy-Con,
// đăng nhập được giữ lại. Không cần khoá của Nintendo, không cài vào hệ thống — chạy từ Homebrew Menu.
#include <stdio.h>
#include <string.h>
#include <switch.h>

#define SITE "https://fimll.dov77471.workers.dev/"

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
    webConfigSetUserAgentAdditionalString(&cfg, "NetChillNX/1.0");
    return webConfigShow(&cfg, &reply);
}

int main(int argc, char* argv[]) {
    consoleInit(NULL);
    padConfigureInput(1, HidNpadStyleSet_NpadStandard);
    PadState pad;
    padInitializeDefault(&pad);

    AppletType at = appletGetAppletType();
    bool appMode = at == AppletType_Application || at == AppletType_SystemApplication;

    bool first = true;
    while (appletMainLoop()) {
        bool open = first;
        first = false;
        if (!open) {
            padUpdate(&pad);
            u64 k = padGetButtonsDown(&pad);
            if (k & HidNpadButton_Plus) break;
            if (k & HidNpadButton_A) open = true;
        }
        if (open) {
            consoleClear();
            printf("\n\n   NET & CHILL\n\n   Dang mo...\n");
            consoleUpdate(NULL);
            Result rc = openSite();
            consoleClear();
            printf("\n\n   NET & CHILL\n\n");
            if (R_FAILED(rc)) {
                printf("   Khong mo duoc trinh duyet (loi 0x%x).\n\n", rc);
                if (!appMode) printf("   Trinh duyet chi chay o che do ung dung:\n"
                                     "   GIU nut R trong khi mo mot game bat ky -> Homebrew Menu\n"
                                     "   -> chay lai Net & Chill.\n\n");
            } else {
                printf("   Da thoat trang xem phim.\n\n");
            }
            printf("   A  Mo lai Net & Chill\n   +  Thoat ve Homebrew Menu\n");
        }
        consoleUpdate(NULL);
    }
    consoleExit(NULL);
    return 0;
}
