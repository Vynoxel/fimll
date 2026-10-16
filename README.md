# Fimll — Trang web xem phim

Trang xem phim tĩnh (HTML/CSS/JS thuần, không cần build).

## Tính năng
- Banner phim nổi bật, các hàng phim cuộn ngang (Nổi bật, Đánh giá cao, Xem tiếp)
- Lọc theo thể loại, tìm kiếm không dấu (phím tắt `/`)
- Cửa sổ chi tiết phim, trang xem phim với trình phát video
- **Xem tiếp**: tự lưu vị trí đang xem và phát lại từ đó
- **Yêu thích**: lưu danh sách phim trong trình duyệt (localStorage)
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
Mục **Phim của tôi** cho phép tải video từ máy lên và xem lại trên điện thoại, TV, máy tính khác.
Phim lưu trên **Cloudflare R2**, trang chạy trên **Cloudflare Workers**, không cần bật máy nào.
Có mật khẩu: chỉ người biết mật khẩu mới xem và tải phim được. (Trên GitHub Pages mục này tự ẩn.)

### Cài đặt lần đầu (làm hoàn toàn trên web)
1. Tạo tài khoản miễn phí tại <https://dash.cloudflare.com>.
2. Vào **R2 Object Storage**, bật R2 (Cloudflare yêu cầu thêm thẻ thanh toán, nhưng dưới 10 GB thì không mất phí),
   rồi **Create bucket** với tên `fimll-media`.
3. Vào **Workers & Pages → Create → Import a repository**, kết nối GitHub và chọn repo `fimll`.
   Để trống build command; deploy command giữ mặc định `npx wrangler deploy`.
   Cloudflare sẽ tự triển khai lại mỗi khi có commit mới trên nhánh đã chọn.
4. Mở Worker vừa tạo → **Settings → Variables and Secrets → Add**: loại *Secret*,
   tên `FIMLL_PASSWORD`, giá trị là mật khẩu bạn muốn. Lưu lại.
5. Mở địa chỉ `https://fimll.<tên-tài-khoản>.workers.dev`, chọn **Phim của tôi**, nhập mật khẩu.

(Hoặc dùng dòng lệnh: `npx wrangler r2 bucket create fimll-media`, `npx wrangler secret put FIMLL_PASSWORD`, `npx wrangler deploy`.)

### Dùng
- Kéo thả hoặc chọn nhiều video cùng lúc. File lớn được chia phần 50 MB, tự thử lại khi rớt mạng.
- Ảnh bìa và thời lượng được tạo tự động; có thể thêm phụ đề `.srt`/`.vtt` ở trang xem phim.
- Định dạng nên dùng: **MP4 (H.264 + AAC)**, phát được trên mọi thiết bị, kể cả iPhone.
  MKV/HEVC có thể không phát trên một số trình duyệt; chuyển đổi bằng HandBrake (preset "Fast 1080p30").
- Đăng nhập được nhớ 30 ngày trên mỗi thiết bị. Đổi mật khẩu sẽ đăng xuất mọi thiết bị.

### Giới hạn gói miễn phí
- R2: 10 GB lưu trữ miễn phí (khoảng 5–10 phim 1080p), xem không tính phí băng thông; vượt mức khoảng 0,015 USD/GB/tháng.
- Workers: 100.000 request/ngày, dư cho dùng cá nhân.

### Chạy thử trên máy
```bash
echo 'FIMLL_PASSWORD=matkhau' > .dev.vars
npx wrangler dev        # mở http://localhost:8787, R2 được giả lập cục bộ
```

## Thêm phim
Sửa `js/data.js` hoặc `js/classics.js`, mỗi phim gồm: `id`, `title`, `year`, `duration`, `rating`, `genres`,
`description`, `video` (URL file .mp4), `poster` (ảnh 16:9), `featured` (tùy chọn).

## Bản quyền nội dung mẫu
Các phim Big Buck Bunny, Elephants Dream, Sintel, Tears of Steel, Cycles Demo Reel
thuộc Blender Foundation, phát hành theo giấy phép CC BY. Chỉ nên thêm video mà bạn có quyền phát.
