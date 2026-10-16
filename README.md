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

## Thêm phim
Sửa `js/data.js`, mỗi phim gồm: `id`, `title`, `year`, `duration`, `rating`, `genres`,
`description`, `video` (URL file .mp4), `poster` (ảnh 16:9), `featured` (tùy chọn).

## Bản quyền nội dung mẫu
Các phim Big Buck Bunny, Elephants Dream, Sintel, Tears of Steel, Cycles Demo Reel
thuộc Blender Foundation, phát hành theo giấy phép CC BY. Chỉ nên thêm video mà bạn có quyền phát.
