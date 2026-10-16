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

## Thêm phim
Sửa `js/data.js` hoặc `js/classics.js`, mỗi phim gồm: `id`, `title`, `year`, `duration`, `rating`, `genres`,
`description`, `video` (URL file .mp4), `poster` (ảnh 16:9), `featured` (tùy chọn).

## Bản quyền nội dung mẫu
Các phim Big Buck Bunny, Elephants Dream, Sintel, Tears of Steel, Cycles Demo Reel
thuộc Blender Foundation, phát hành theo giấy phép CC BY. Chỉ nên thêm video mà bạn có quyền phát.
