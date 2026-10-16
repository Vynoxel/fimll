# Fimll — Trang web xem phim

Trang xem phim tĩnh (HTML/CSS/JS thuần, không cần build).

## Tính năng
- Giao diện kiểu dịch vụ xem phim trực tuyến: ảnh lớn đầu trang, hàng phim trượt ngang, Top 10,
  khung xem trước khi rê chuột, cửa sổ thông tin kèm phim tương tự, trình phát toàn màn hình tự gợi ý phim tiếp theo
- Lọc theo thể loại, tìm kiếm không dấu (phím tắt `/`)
- Cửa sổ chi tiết phim, trang xem phim với trình phát video
- **Xem tiếp**: tự lưu vị trí đang xem và phát lại từ đó
- **Danh sách của tôi**: lưu phim muốn xem trong trình duyệt (localStorage)
- Giao diện tối, tương thích điện thoại

## Chạy thử
```bash
python3 -m http.server 8000
# mở http://localhost:8000
```
Hoặc mở trực tiếp `index.html`. Có thể đăng lên GitHub Pages mà không cần cấu hình thêm.

## Phim kinh điển miễn phí
`js/classics.js` có 20 phim kinh điển phát trực tiếp từ Internet Archive (Nosferatu, Metropolis,
The General, Sherlock Jr., His Girl Friday, Battleship Potemkin…). Chỉ chọn phim phát hành từ
1950 trở về trước, đã hết thời hạn bảo hộ 75 năm theo luật Việt Nam và thuộc phạm vi công cộng ở Mỹ,
cùng Sita Sings the Blues (tác giả phát hành tự do).

Tìm thêm phim: lấy ID từ đường dẫn `archive.org/details/<ID>` rồi chạy
```bash
python3 tools/archive_fetch.py <ID> [<ID> ...]
```
Script in ra đường dẫn mp4 phù hợp nhất, thời lượng, năm và giấy phép để chép vào `js/classics.js`.

## Phim của tôi — tải phim lên, xem trên mọi máy
Mục **Phim của tôi** cho phép tải video lên và xem lại trên điện thoại, TV, máy tính khác.
Trang chạy trên **Cloudflare Workers** (miễn phí, không cần thẻ), không cần bật máy nào.
Có mật khẩu: chỉ người biết mật khẩu mới xem và tải phim được. (Trên GitHub Pages mục này tự ẩn.)

### Cài đặt lần đầu (làm hoàn toàn trên web)
1. Tạo tài khoản miễn phí tại <https://dash.cloudflare.com>.
2. Vào **Workers & Pages → Create → Import a repository**, kết nối GitHub, chọn repo `fimll`, nhánh `main`.
   Để trống build command; deploy command giữ mặc định `npx wrangler deploy`.
   Lần triển khai đầu, Cloudflare tự tạo cơ sở dữ liệu D1 tên `fimll` để lưu thư viện phim.
   Từ đó mỗi commit mới trên `main` sẽ tự được triển khai lại.
3. Mở Worker vừa tạo → **Settings → Variables and Secrets → Add**: loại *Secret*,
   tên `FIMLL_PASSWORD`, giá trị là mật khẩu bạn muốn.
4. Mở `https://fimll.<tên-tài-khoản>.workers.dev`, chọn **Phim của tôi**, đăng nhập.
5. Vào **Cài đặt nguồn lưu** (bấm ảnh đại diện góc phải), thêm Cloudflare R2 và Google Drive.
   Trang có hướng dẫn từng bước và tự kiểm tra kết nối trước khi lưu.

### Nguồn lưu phim: Cloudflare R2 + Google Drive chạy song song
Thêm cả hai nguồn trong **Cài đặt nguồn lưu**. Không cần chọn nguồn khi tải phim: Fimll tự chia phim vào hai nguồn.

- Tải nhiều phim cùng lúc thì hai nguồn **tải song song**, ví dụ phim A lên R2 trong khi phim B lên Drive.
- Mỗi phim vào nguồn **đang rảnh**; nếu cả hai cùng rảnh thì vào nguồn **còn trống nhiều hơn**.
- Nguồn không đủ chỗ cho file sẽ bị bỏ qua; hết chỗ cả hai thì Fimll báo trước khi tải.
- Trang Phim của tôi hiện dung lượng đã dùng của từng nguồn.

| Nguồn | Miễn phí | Ghi chú |
|---|---|---|
| Cloudflare R2 | 10 GB | Mặc định giới hạn 10 GB để không bao giờ mất phí (đổi được trong ô "Giới hạn dung lượng"). Cần thêm thẻ khi bật R2. Xem phim không tính phí băng thông. |
| Google Drive | 15 GB | Dùng chung với Gmail và Google Photos; Fimll đọc dung lượng trống thật từ Google. |

Ngoài ra vẫn có thể **thêm phim bằng liên kết** trực tiếp tới file .mp4 (không tốn dung lượng).
TeraBox không được hỗ trợ: không có API công khai để phát video trực tiếp.

Khoá truy cập nguồn lưu được giữ trong D1 trên Worker của bạn và không bao giờ gửi lại trình duyệt.
Phim luôn đi qua Worker (có kiểm tra đăng nhập), nên bucket để chế độ riêng tư.

#### Tạo bucket và khoá Cloudflare R2
1. Dashboard → **R2 Object Storage** → bật R2 → **Create bucket** (ví dụ `fimll-phim`, Location Automatic).
2. Bucket → **Settings** → chép dòng **S3 API** (`https://<account-id>.r2.cloudflarestorage.com/fimll-phim`).
3. Trang R2 → **Manage API tokens** → **Create Account API token**: quyền **Object Read & Write**,
   chỉ bucket `fimll-phim`, TTL Forever → chép **Access Key ID** và **Secret Access Key** (chỉ hiện một lần).
4. Fimll → Cài đặt nguồn lưu → Cloudflare R2: dán endpoint (để trống ô bucket) và hai khoá → Kiểm tra & thêm.

#### Lấy refresh token Google Drive
1. [Google Cloud Console](https://console.cloud.google.com) → tạo project → **APIs & Services → Library** → bật **Google Drive API**.
2. **OAuth consent screen**: chọn External, điền tên ứng dụng và email, thêm email của bạn vào Test users,
   rồi bấm **Publish app**. Nếu để ở chế độ Testing, refresh token sẽ hết hạn sau 7 ngày.
3. **Credentials → Create credentials → OAuth client ID** → Web application.
   Thêm Authorized redirect URI: `https://developers.google.com/oauthplayground`. Chép Client ID và Client Secret.
4. Mở [OAuth 2.0 Playground](https://developers.google.com/oauthplayground) → biểu tượng ⚙ →
   tick **Use your own OAuth credentials**, dán Client ID/Secret.
5. Ô "Input your own scopes" nhập `https://www.googleapis.com/auth/drive.file` → **Authorize APIs** → đăng nhập
   (bỏ qua cảnh báo "Google hasn't verified this app" vì đây là ứng dụng của chính bạn) →
   **Exchange authorization code for tokens** → chép **Refresh token**.
6. Dán Client ID, Client Secret, Refresh token vào Fimll, **để trống ID thư mục**.
   Quyền `drive.file` chỉ cho Fimll thấy các file do chính nó tạo (tên dạng `fimll-xxxx.mp4` ở thư mục gốc);
   đừng xoá các file này trên Drive nếu không phim trong Fimll sẽ hỏng.

### Dùng
- Kéo thả hoặc chọn nhiều video cùng lúc; R2 và Drive tải song song, mỗi phim chia phần 50 MB, tự thử lại khi rớt mạng, có thể huỷ.
- Ảnh bìa và thời lượng được tạo tự động; đổi tên, thêm phụ đề `.srt`/`.vtt`, xoá phim trong cửa sổ thông tin phim.
- Định dạng nên dùng: **MP4 (H.264 + AAC)**, phát được trên mọi thiết bị, kể cả iPhone.
  MKV/HEVC có thể không phát trên một số trình duyệt; chuyển đổi bằng HandBrake (preset "Fast 1080p30").
- Đăng nhập được nhớ 30 ngày trên mỗi thiết bị. Đổi mật khẩu sẽ đăng xuất mọi thiết bị.
- Chỉ tải lên phim bạn có quyền sử dụng; điều khoản của các dịch vụ lưu trữ cấm nội dung vi phạm bản quyền.

### Giới hạn gói miễn phí của Cloudflare
- Workers: 100.000 request/ngày; D1: 5 GB. Đều dư cho dùng cá nhân.

### Chạy thử trên máy
```bash
echo 'FIMLL_PASSWORD=matkhau' > .dev.vars
npx wrangler dev        # mở http://localhost:8787 (D1 được giả lập cục bộ)
```

## Thêm phim
Sửa `js/data.js` hoặc `js/classics.js`, mỗi phim gồm: `id`, `title`, `year`, `duration`, `rating`, `genres`,
`description`, `video` (URL file .mp4), `poster` (ảnh 16:9), `featured` (tùy chọn).

## Bản quyền nội dung mẫu
Các phim Big Buck Bunny, Elephants Dream, Sintel, Tears of Steel, Cycles Demo Reel
thuộc Blender Foundation, phát hành theo giấy phép CC BY. Chỉ nên thêm video mà bạn có quyền phát.
