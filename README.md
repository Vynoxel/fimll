# Net & Chill — Trang web xem phim

Trang xem phim HTML/CSS/JS thuần, không cần build, chạy trên Cloudflare Workers. Chỉ có phim do chủ trang tải lên
(không còn phim mẫu).

## Tính năng
- Giao diện kiểu dịch vụ xem phim trực tuyến: ảnh lớn đầu trang, hàng phim trượt ngang, Top 10,
  khung xem trước khi rê chuột, cửa sổ thông tin kèm phim tương tự, trình phát toàn màn hình tự gợi ý phim tiếp theo
- Mục **Phim bộ** (`#/series`) và **Phim lẻ** (`#/movies`); **Duyệt phim** lọc theo **quốc gia**, **thể loại**, thập niên
  (bấm quốc gia / thể loại trên trang phim để xem các phim cùng loại); trang chủ có hàng Phim bộ, Phim lẻ, theo quốc gia,
  theo thể loại. Quốc gia tự lấy từ TMDB (bấm "↻ Cập nhật lại các phim đã liên kết" để điền cho phim cũ) hoặc gõ trong Thông tin phim.
- **Tra cứu phim** — mục riêng (`#/explore`, cần khoá TMDB trong Cài đặt), tách khỏi phim của bạn, có 3 thẻ
  **Khám phá / Muốn xem / Đã xem**. Tra cứu **mọi phim trên TMDB bằng tiếng Việt**: xu hướng tuần, đang chiếu rạp, sắp chiếu,
  phim bộ Hàn / Trung / Thái, phim Việt Nam, anime, phổ biến, điểm cao; lọc theo phim bộ / lẻ, quốc gia, thể loại, năm, sắp xếp;
  ô tìm kiếm riêng. Ô tìm kiếm chung chỉ tìm phim của bạn, kèm nút "Tra cứu … trên TMDB".
  - Trang phim: thông tin, diễn viên, điểm IMDb + TMDB, **Trailer**, phim tương tự; nếu phim đã có trên Net & Chill thì có nút xem ngay.
  - **Xem ở đâu (Việt Nam)**: dịch vụ đang có phim theo TMDB / JustWatch (gói thành viên, miễn phí, thuê, mua). Bấm là mở thẳng
    trang tìm kiếm phim đó trên dịch vụ (Netflix, FPT Play, VieON, Prime Video, Disney+, Apple TV, Google Play, YouTube, iQIYI);
    dịch vụ khác (Galaxy Play…) mở trang "Xem ở đâu" của TMDB có nút dẫn thẳng tới phim.
  - **Muốn xem**, **Đã xem**, **Điểm của bạn** (1–10) — lưu theo hồ sơ, đồng bộ giữa các máy; xem trong thẻ Muốn xem / Đã xem.
  - Kết quả TMDB được lưu đệm 6–12 giờ trên Cloudflare nên nhanh và ít tốn lượt gọi.
- Tìm kiếm không dấu theo tên, thể loại, quốc gia, diễn viên (phím tắt `/`)
- Cửa sổ chi tiết phim, trang xem phim với trình phát video
- **Trình phát kiểu ứng dụng** (điều khiển riêng, không dùng thanh mặc định của trình duyệt): trên cùng ✕, tên phim, "Tập tiếp", menu ⋮;
  giữa màn hình ⏮ tập trước · ⏪ 10 giây · ⏯ · ⏩ 10 giây · ⏭ tập tiếp; thanh tua kéo được; dưới cùng **Khoá** (khoá cảm ứng),
  **Xoay**, **Tỷ lệ** (Vừa màn hình / Đầy màn hình / Kéo giãn), **Tập** (danh sách tập). Menu ⋮: **Tốc độ chơi video**, **Hẹn giờ tắt**,
  **Tùy chỉnh các cử chỉ** (bật/tắt: vuốt ngang để tua, vuốt dọc chỉnh âm lượng & ánh sáng, nhấn giữ phát nhanh 2x), hình trong hình,
  đặt mốc mở đầu (quản trị). Chạm để ẩn / hiện điều khiển, chạm 2 lần nửa trái / phải để tua 10 giây. Máy tính: bấm để phát / dừng,
  bấm đúp toàn màn hình, phím tắt như cũ. Điều khiển được từ màn hình khoá / tai nghe; cỡ phụ đề trong Cài đặt phát.
- Trang phim: hàng **"Có thể bạn cũng thích"** trượt ngang gồm phim cùng thể loại của bạn và gợi ý từ TMDB (phim đã liên kết).
- **Xem tiếp**: tự lưu vị trí đang xem và phát lại từ đó
- **Danh sách của tôi**: lưu phim muốn xem trong trình duyệt (localStorage)
- **Phim bộ**: tải lên "Ten phim tap 1.mp4", "Ten.Phim.S01E02.mkv"… sẽ tự gom thành một bộ có danh sách tập,
  bấm Phát sẽ phát tập đang xem dở / tập tiếp theo, hết tập tự chuyển tập sau 5 giây (sửa được tên bộ và số tập)
- **Phím tắt khi xem**: Space/K phát-dừng, ←/→ (J/L) tua 10 giây, ↑/↓ âm lượng, F toàn màn hình, M tắt tiếng,
  N tập tiếp, < / > đổi tốc độ (0.75x–2x, nhớ tốc độ và âm lượng giữa các lần xem); trên điện thoại chạm 2 lần vào cạnh trái/phải để tua
- **Trang chi tiết dạng ứng dụng xem phim**: hàng Yêu thích ♥ / Thêm vào / Chia sẻ / ★ số hồ sơ đã thích;
  tab **Tập phim** (chọn Phần của cùng bộ, công tắc Rút gọn: lưới "▶ Tập 01" hoặc danh sách có ảnh, chia trang
  50 tập, ô bật/tắt phụ đề mặc định, đánh dấu đã xem), **Hình ảnh** (bấm để phóng to), **Diễn viên**
  (bấm tên để tìm phim khác), **Đề xuất**. Các phần được nhận theo tên "… Phần 2 / Mùa 2" hoặc ô Phần trong Thông tin phim.
- **Tự tìm thông tin phim & diễn viên (TMDB)**: thêm khoá API miễn phí của TMDB trong Cài đặt → "Tự tìm thông tin phim"
  (đăng ký ở themoviedb.org → Settings → API). Sau đó trong Sửa phim / Sửa bộ phim → Thông tin phim bấm
  "Tự tìm thông tin": chọn đúng phim, chọn phần, chọn nhập gì (thông tin/thể loại/diễn viên/điểm TMDB, poster dọc,
  ảnh bìa, tên & mô tả từng tập, ảnh từng tập, đổi tên). Hoặc "Tự nhập cho tất cả phim chưa có thông tin".
  Ưu tiên tiếng Việt, thiếu thì lấy tiếng Anh; độ tuổi quy đổi sang P/K/T13/T16/T18. Dữ liệu và ảnh từ TMDB (có ghi nguồn).
  - An toàn hơn: lưu khoá làm **Secret `TMDB_KEY`** của Worker (Settings → Variables and Secrets) thay vì dán trong trang.
  - **Diễn viên có ảnh và tên vai**; tên Hàn/Trung/Nhật tự đổi sang chữ Latin (kèm tên gốc).
  - Nút **Trailer** (YouTube) trên trang phim; nút **↻ Cập nhật từ TMDB** (tập mới, trạng thái, điểm) và cập nhật hàng loạt.
  - **Tự nhập khi tải phim lên** (bật/tắt trong Cài đặt): bộ / phim mới tự tìm; tập mới của bộ đã liên kết tự có tên tập.
- **Thang điểm IMDb**: trang phim có vòng điểm màu theo mức (xanh ≥ 8, vàng ≥ 6.5…), kèm nhận xét và số lượt chấm,
  bấm vào mở trang IMDb. Muốn có **điểm IMDb chính thức**: lấy khoá miễn phí ở omdbapi.com/apikey.aspx (gói FREE,
  1.000 lượt/ngày), dán vào Cài đặt → "Điểm IMDb" (hoặc Secret `OMDB_KEY`), rồi bấm "↻ Cập nhật lại các phim đã liên kết".
  Chưa có khoá thì hiện điểm TMDB. Bên cạnh là **điểm Net&Chill** — trung bình đánh giá của người xem trên trang.
- **Bình luận & đánh giá**: dưới trang phim có mục "Đánh giá (n)" với hai thẻ Bình luận / Đánh giá. Đánh giá chấm 1–10 sao
  (mỗi người một đánh giá cho mỗi phim, gửi lại thì thay), có thể đánh dấu **tiết lộ nội dung** để ẩn, sắp xếp mới/cũ/điểm cao.
  Tên hiện theo hồ sơ đang dùng. Người viết xoá được bình luận của mình, quản trị xoá được mọi bình luận.
  Tài khoản chỉ xem cũng bình luận được; khách chỉ đọc (khi danh sách phim công khai).
- Hàng **"Điểm cao — đáng xem"** trên trang chủ.
- **Trả lời & thích bình luận**: bấm "Trả lời" dưới một bình luận / đánh giá, bấm ♥ để thích; sắp xếp theo "Nhiều lượt thích".
  Xoá bình luận gốc thì xoá luôn các câu trả lời.
- **Trải nghiệm**: bấm Quay lại sẽ về đúng chỗ đang cuộn; ảnh thẻ phim chỉ tải khi sắp hiện ra (nhẹ hơn trên điện thoại);
  khung chờ thay cho chữ "Đang tải…"; chuyển trang mượt; nút lên đầu trang; thanh điều hướng dưới gọn kiểu ứng dụng.
- **Thích bình luận** (♥, bấm lại để bỏ); ô viết bình luận có hàng emoji chèn nhanh.
- **Hiện cả điểm IMDb và TMDB**: trang phim có thẻ điểm riêng cho từng nguồn (kèm số lượt chấm) và điểm Net&Chill.
- **Duyệt phim** (`#/browse`): lọc theo thể loại (tự gộp thể loại trùng tên), phim lẻ / phim bộ, thập niên;
  sắp xếp theo mới thêm, điểm cao, phù hợp với bạn, năm, tên A → Z.
- **Bảng xếp hạng** (`#/ranking`): điểm IMDb / TMDB, người xem chấm cao, bàn luận nhiều, và dòng bình luận mới nhất trên toàn trang
  (bình luận có tiết lộ nội dung không hiện ở đây).
- **Đổi ảnh tập phim**: trong tab Tập phim tắt Rút gọn, mỗi tập có nút ⋮ → chọn ảnh từ máy
  và nút "Lấy ảnh từ phim" (tự chụp một khung hình); nút "Tạo ảnh cho N tập chưa có ảnh" làm hàng loạt.
- **🔔 Thông báo tập mới** cho các bộ phim trong Danh sách hoặc đang xem; mở bộ phim là đánh dấu đã biết.
- **Lịch sử xem** (`#/history`): Đang xem / Đã xem kèm thời gian, xoá từng phim hoặc toàn bộ.
- **🎲 Xem ngẫu nhiên**: chọn giúp một phim hợp gu bạn chưa xem rồi phát luôn (nút trên ảnh lớn và trong Tài khoản).
- **Thanh điều hướng dưới cùng** trên điện thoại: Trang chủ · Tìm kiếm · Mới cập nhật · Tài khoản (trang Tài khoản gom
  đổi hồ sơ, danh sách, phim của tôi, cài đặt, đăng xuất).
- **Tự động phát**: vào xem là phim chạy ngay; nếu trình duyệt chặn phát có tiếng (thường trên điện thoại) thì phát
  không tiếng kèm nút "Bấm để bật tiếng". Xem tiếp có thông báo "Đang xem tiếp từ 12:34" + nút Xem từ đầu.
  Trên điện thoại tự vào toàn màn hình và xoay ngang.
- **Xem trước ở trang chủ**: ảnh lớn đầu trang tự chạy một đoạn phim không tiếng (có nút bật tiếng, cuộn đi thì dừng).
- **Hẹn giờ tắt** khi xem: 15 / 30 / 60 phút hoặc hết tập này.
- **Cài đặt phát** (`#/playback`, trong menu tài khoản và chân trang): bật/tắt tự phát tập tiếp, xem trước,
  toàn màn hình trên điện thoại — lưu theo từng thiết bị.
- **Danh sách phim cho khách** (Cài đặt → "Ai được xem gì", mặc định bật): người chưa đăng nhập thấy tên, ảnh bìa,
  mô tả, danh sách tập như trang chủ dịch vụ xem phim, nhưng bấm Phát sẽ được đưa tới trang đăng nhập rồi quay lại
  đúng phim. File phim và phụ đề luôn chỉ phát cho người đã đăng nhập. Tắt công tắc để danh sách về riêng tư.
- **Trang chi tiết phim** (bấm vào phim): ảnh nền mờ, poster dọc, tên gốc, mục "Thông tin phim" (điểm IMDb, độ tuổi,
  năm, phần, số tập x/y, thể loại, trạng thái Hoàn tất / Đang cập nhật), giới thiệu, lưới chọn tập, phim tương tự.
  Với phim của bạn: điền các thông tin này và tải poster dọc trong Sửa thông tin / Sửa bộ phim → "Thông tin phim".
- **Hồ sơ người xem** (tối đa 5, màn hình "Ai đang xem?"): mỗi hồ sơ có Danh sách, Xem tiếp, lịch sử và đánh giá riêng,
  **đồng bộ giữa các thiết bị** (xem dở trên điện thoại, mở máy tính xem tiếp). **Hồ sơ trẻ em** chỉ thấy phim
  hoạt hình / gia đình, không thấy phim tải lên và trang quản lý.
- **Đánh giá** 👎 / 👍 / 👍👍 → **% phù hợp** cho từng phim, hàng **Gợi ý cho bạn** và **Vì bạn đã thích…**;
  phim "không thích" không còn được gợi ý.
- **Bỏ qua phần mở đầu**: đặt mốc một lần cho cả bộ (nút "Mốc mở đầu" khi đang xem, hoặc trong Sửa bộ phim)
- **Cài như ứng dụng** (PWA) trên điện thoại, máy tính, TV: trình duyệt → "Thêm vào màn hình chính" / "Cài đặt ứng dụng"
- Giao diện tối, tương thích điện thoại

## GitHub Pages và bản đầy đủ
GitHub Pages chỉ phát file tĩnh, không có máy chủ, nên không có phim. Phim của tôi, hồ sơ, đồng bộ,
Mới cập nhật cần bản chạy trên Cloudflare Workers (`https://fimll.<tên>.workers.dev`).
Điền địa chỉ đó vào `fullSiteUrl` trong `js/config.js` để bản GitHub Pages hiện thanh dẫn sang bản đầy đủ.

## Chạy thử
```bash
python3 -m http.server 8000
# mở http://localhost:8000
```
Hoặc mở trực tiếp `index.html`. Có thể đăng lên GitHub Pages mà không cần cấu hình thêm.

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
5. Vào **Cài đặt nguồn lưu** (bấm ảnh đại diện góc phải), thêm Cloudflare R2.
   Trang có hướng dẫn từng bước và tự kiểm tra kết nối trước khi lưu.

### Ảnh đại diện hồ sơ
Mỗi hồ sơ có thể tải ảnh làm ảnh đại diện (Tài khoản → Hồ sơ). Ảnh được cắt vuông ngay trên máy rồi kiểm duyệt tự động bằng
**Workers AI** (binding `AI` trong `wrangler.jsonc`, gói miễn phí là đủ): ảnh khoả thân, gợi dục, bạo lực, máu me, biểu tượng
thù ghét, ma tuý… bị từ chối. Nếu Workers AI chưa bật hoặc đang lỗi, ảnh sẽ không được nhận (không cho qua khi chưa kiểm tra).

### Dò tập lỗi
Phim của tôi → **Dò tập lỗi**: tìm tập bị thiếu / trùng số tập, file bị mất hoặc hỏng trên nguồn lưu, và (tuỳ chọn) phát thử
từng tập trên trình duyệt. Mỗi lỗi có nút bổ sung ngay: *Tải tập N* (đúng số tập còn thiếu) hoặc *Tải lại file* (xong tự xoá bản hỏng).
Phim tải dở: chọn lại file (hoặc *Tải tiếp tất cả* nhiều file một lần) — web tự khớp theo tên và dung lượng; chọn nhầm vào
"Tải phim lên" cũng tự tải tiếp chứ không tải lại từ đầu.

### ChillX (gói nâng cấp) và thanh toán
- **Quyền lợi**: phụ đề AI tiếng Việt, “Nãy giờ có gì?” (AI tóm tắt đoạn vừa xem / tập trước, không spoil), tốc độ phát 2.5x / 3x, tối đa 8 hồ sơ, màu giao diện riêng, huy hiệu. Quản Trị Viên luôn có ChillX.
- **Thời hạn**: ChillX tính theo tháng (1 / 3 / 6 / 12), gia hạn cộng nối tiếp. Quản trị viên cũng có thể tặng vĩnh viễn.
- **Ví Coin** (1 Coin = 1đ): thành viên vào *Nạp Coin* → chọn gói Coin → chuyển khoản bằng mã **VietQR** (đã điền sẵn số tiền và
  nội dung `CHILLX <mã đơn>`), rồi dùng Coin bấm **Chọn** gói ChillX để mua / gia hạn. Cài đặt ngân hàng, gói nạp và giá gói ở
  Quản lý tài khoản → *ChillX & thanh toán*; quản trị viên cũng cộng / trừ Coin cho từng tài khoản.
  - Tự cộng Coin: đăng ký [SePay](https://sepay.vn), liên kết tài khoản ngân hàng, tạo WebHook trỏ tới `https://<tên-miền>/api/pay/sepay`
    (chứng thực API Key) rồi dán khoá vào trang cài đặt. Tiền về là Coin được cộng sau vài giây.
    Khoá cố định (khuyên dùng): Cloudflare Dashboard → Workers & Pages → fimll → Settings → Variables and Secrets →
    **Add** → loại **Secret**, tên `SEPAY_KEY`, giá trị = khoá API đã nhập bên SePay → Deploy. Khoá này được ưu tiên hơn
    khoá nhập trong trang cài đặt và không nằm trong mã nguồn.
  - Không dùng SePay: bấm **Đã nhận tiền** ở danh sách đơn để cộng Coin bằng tay.
- **Giftcode** (Quản lý tài khoản → Giftcode): mã ngẫu nhiên `CHX-XXXX-XXXX` hoặc tự đặt (vd `TET2027`); thưởng tháng ChillX
  và / hoặc Coin; số lượt dùng (mỗi tài khoản 1 lần), ngày hết hạn, đối tượng (mọi người / chỉ tài khoản chưa từng có ChillX /
  riêng một tài khoản); tắt / bật, xem ai đã dùng. Người nhận đổi ở Tài khoản → *Giftcode*. Nhập sai 10 lần bị khoá 15 phút.
- **Phiếu trải nghiệm**: một loại giftcode (bên cạnh ChillX và Coin). Tạo ở Quản lý tài khoản → Giftcode → *Phiếu trải nghiệm*,
  chọn 1 / 3 / 7 / 14 / 30 ngày dùng thử; mã ngẫu nhiên có dạng `TRY-XXXX-XXXX`. Chỉ dùng được khi chưa có ChillX, và mỗi
  tài khoản chỉ dùng được **một** phiếu trải nghiệm (dù là mã khác). Giftcode ChillX cũng thưởng được theo ngày.
- **Độc quyền ChillX**: trong form sửa phim / bộ phim chọn *Ai được xem*: mọi người, độc quyền ChillX, hoặc ChillX xem trước
  đến một ngày. Máy chủ chặn file phim với tài khoản chưa có ChillX. Thành viên ChillX còn có huy hiệu vàng trong bình luận
  và trang *Thống kê xem phim*.
- **Bản 4K**: tải bản chất lượng cao lên như phim thường, rồi ở phim gốc bấm **Gắn bản 4K**. Bản 4K ẩn khỏi danh sách; trong trình phát
  có nút chất lượng (vd **720p / 1080p / 4K**), chỉ tài khoản ChillX còn hạn mới phát được (máy chủ kiểm tra).
- **Nén phim** (ngay trong trình duyệt, không tốn phí — Chrome / Edge / Safari bản mới, nên dùng máy tính): khi tải lên chọn
  *Nén + giữ bản gốc* (mọi người xem bản nén, bản gốc thành bản chất lượng cao chỉ cho ChillX) hoặc *Chỉ bản nén*
  (tiết kiệm nhất), mức 1080p (~1,2 GB/giờ) / 720p (~650 MB/giờ) / 480p (~370 MB/giờ). Phim đã tải lên: Phim của tôi →
  mở phim → **Nén phim**, hoặc *Chọn nhiều* → **Nén phim** — phim giữ nguyên tên, tập, tiến độ xem, bình luận.
  Phim đã đủ nhẹ (nén không bớt được 20%) được giữ nguyên. Giữ trang mở trong lúc nén; nén xong tập nào tải lên tập đó.
  Thư viện nén: [Mediabunny](https://mediabunny.dev) (MPL-2.0), file `js/vendor/`.
- **ChillX AI** (Workers AI — binding `AI` đã có trong `wrangler.jsonc`):
  - *Phụ đề AI tiếng Việt*: Phim của tôi → mở phim → **Phụ đề AI** (hoặc *Chọn nhiều* → Phụ đề AI). Trình duyệt đọc phần tiếng của phim,
    Whisper chép lời, AI dịch sang tiếng Việt. Chỉ tài khoản ChillX bật được phụ đề này (trình phát → ⋮ → Phụ đề).
  - *Nãy giờ có gì?*: trình phát → ⋮ → AI tóm tắt 5 / 10 phút vừa qua, từ đầu tới chỗ đang xem hoặc tập trước — chỉ dựa trên lời thoại
    đã qua (cần phụ đề tải lên hoặc phụ đề AI). Giới hạn 40 lượt / 6 giờ mỗi tài khoản.
  - Chi phí: gói miễn phí Workers AI 10.000 neuron/ngày; vượt thì tính theo dùng (phụ đề ~1 tập 1 giờ chỉ vài trăm đồng).
  - *Model dịch phụ đề studio*: chọn khi bắt đầu làm phụ đề (mặc định đặt ở Cài đặt → Phụ đề studio). Workers AI (GPT-OSS 120B,
    Llama 3.3 70B, Llama 4 Scout, DeepSeek V4 Pro) miễn phí; **Gemini 3.8 Flash** miễn phí với khoá Google AI Studio
    (aistudio.google.com/apikey, hoặc Secret `GEMINI_API_KEY`) — hay nhất sau Claude; **Claude** (Opus 5.5 hay nhất, Sonnet 5.5, Haiku 5.5) dịch tự nhiên như người Việt, trả phí
    theo lượng dùng (Opus ~1 USD / tập 45 phút). Cần khoá API từ [console.anthropic.com](https://console.anthropic.com): dán vào
    Cài đặt, hoặc thêm Secret `ANTHROPIC_API_KEY` cho Worker (Settings → Variables and Secrets). Thư viện `@anthropic-ai/sdk`
    khai báo trong `package.json` — Cloudflare tự cài khi deploy.
- **Dò quảng cáo**: Phim của tôi → **Dò quảng cáo** (hoặc trong trang phim / Chọn nhiều). AI xem khung hình khắp phim tìm đoạn
  quảng cáo bị chèn (web cờ bạc, nhà cái, casino…), rồi bấm **Xem & cắt** để xem thử, sửa giờ và cắt. Phim được ghép lại không nén
  (giữ nguyên chất lượng), phụ đề tự dời giờ; có thể cắt cả bản chất lượng cao. Chữ quảng cáo đè lên hình suốt phim thì không cắt được (chỉ báo).
  Bật **Tự cắt liên tục** để dò xong tập nào tự cắt luôn đoạn chắc chắn (đoạn có thể nhầm vẫn chờ duyệt). Bản gốc được giữ 7 ngày:
  Phim của tôi → **Đã cắt quảng cáo** để phát lại đúng đoạn đã cắt, **Khôi phục bản gốc** nếu cắt nhầm, hoặc **Xoá bản gốc** cho nhẹ.
- **Học ngoại ngữ qua phim** (ChillX, độc quyền): phim đã có phụ đề AI từ tiếng nước ngoài → trình phát ⋮ → **Học ngoại ngữ qua phim**:
  phụ đề song ngữ (lời gốc + tiếng Việt), **Câu trước / Nghe lại / Chậm (0.6x) / Câu sau** (phím A / R / S / D), **Dừng mỗi câu**,
  **Giải nghĩa** (AI giải thích từ, cách đọc, ngữ pháp) và **Lưu** câu vào **Sổ tay ngoại ngữ** (Tài khoản → Sổ tay; có chế độ ôn tập che nghĩa,
  bấm ▶ để xem lại đúng câu). Phim tạo phụ đề AI trước bản này cần bấm **Tạo lại phụ đề AI** để có lời gốc.
- **Chế độ học nâng cấp**: nút **Tuỳ chỉnh** (song ngữ / chỉ lời gốc / chỉ tiếng Việt / **che nghĩa** bấm để hiện; lặp mỗi câu 1–5 lần;
  4 cỡ chữ; tự dừng sau mỗi câu), **Lời thoại** (bảng cả phim, tìm kiếm, bấm để nhảy tới câu), từ đã lưu được gạch chân xanh.
- **Nói theo** (ChillX, độc quyền): đọc to câu thoại → Whisper nhận diện (không được gợi ý câu gốc) → chấm điểm từng từ, nghe lại giọng mình (phím V).
- **Chép chính tả** (ChillX): phim tự dừng cuối mỗi câu, gõ lại câu vừa nghe → chấm ngay trên máy (không tốn lượt AI), có gợi ý chữ đầu.
- **Từ điển khi xem phim** (ChillX): ở chế độ học, bấm vào **từ bất kỳ** trong lời gốc → mục từ chuẩn học thuật: phiên âm IPA Anh / Mỹ kèm
  giọng đọc thật, cấp độ CEFR (TOPIK / JLPT / HSK với tiếng Hàn / Nhật / Trung), **nghĩa đúng trong câu đang xem**, các nghĩa phổ biến kèm ví dụ,
  collocation, từ đồng nghĩa để paraphrase IELTS, họ từ, mẹo IELTS. Tiếng Anh lấy phiên âm + định nghĩa gốc từ Free Dictionary API (Wiktionary),
  AI soạn phần tiếng Việt. Mục từ lưu vào **kho chung**: mỗi từ chỉ soạn bằng AI một lần cho mọi người. **Sổ tay** có tab Từ vựng (lọc theo
  cấp độ A1 → C2, tra từ bất kỳ, ôn tập che nghĩa) và Câu thoại.
- **Dịch sát nghĩa**: phụ đề AI dịch bằng mô hình lớn với yêu cầu giữ đủ ý / thì / phủ định / sắc thái, thành ngữ dịch theo cách nói Việt,
  và một **sổ xưng hô** (tên nhân vật, ai xưng gì với ai) mang suốt cả phim cho nhất quán. Phim đã có phụ đề AI: bấm **Dịch lại sát nghĩa**
  (trang phim, hoặc Chọn nhiều ở Phim của tôi) — dịch lại từ lời gốc, không phải nghe lại phim.
- **Phụ đề studio** (phim chưa có sub): Phim của tôi → **Tạo phụ đề cho phim chưa có sub** (hoặc nút trên từng phim). Quy trình như nhóm làm phụ đề:
  (1) Whisper chép lời gốc cả phim; (2) AI đọc hết một lượt lập **hồ sơ dịch** — nhân vật, quan hệ, cặp xưng hô, giọng điệu, thuật ngữ;
  (3) dịch từng lô 30 câu kèm hồ sơ + câu trước / sau; (4) **biên tập viên AI soát lại** từng câu (sai nghĩa, câu cứng kiểu máy dịch, xưng hô lệch);
  (5) **tổng biên tập đọc lại cả phim** theo đoạn 40 câu — thống nhất xưng hô, tên, giọng nhân vật giữa các lô; (6) canh giờ đủ thời gian đọc, ngắt 2 dòng ở chỗ tự nhiên.
  Dịch bằng **gpt-oss-120b** (dự phòng Llama 3.3 70B) theo **cẩm nang phụ đề Việt** từng kiểu phim: Hàn (oppa → anh, kính ngữ → ạ), Trung cổ trang (Hán Việt:
  ta / ngươi, huynh / muội, bổn cung…), Nhật / anime, Thái, Âu Mỹ; kèm ví dụ "máy dịch → người dịch", chửi thề, thành ngữ, đơn vị tiền. Tuỳ chọn dùng làm **phụ đề chính** cho mọi người. Mỗi tập ~45 phút tốn xấp xỉ
  10.000 neuron (cả ngày miễn phí của Workers AI) — nên bật Workers Paid (~0,1–0,2 USD / tập).
- **Kho sub** (`#/subs`, nút ở Phim của tôi): mọi phụ đề AI (studio / dịch lại / **nâng cấp phụ đề** có sẵn) làm xong vào kho **chờ duyệt**;
  quản trị viên xem thử với phụ đề mới, sửa từng câu (bản nâng cấp hiện "Cũ:" để so), **Duyệt & đăng** → thành phụ đề chính, mọi tài khoản xem được.
  Tiến độ lưu sau từng bước (nghe xong từng đoạn, hồ sơ phim, mỗi lô 30 câu): **hết lượt AI giữa chừng không mất gì** — bấm **Làm tiếp**
  chạy tiếp từ đúng chỗ dừng. Thành viên bấm **Xin phụ đề** ở trang phim chưa có sub → hiện ở đầu Kho sub.
- **Lịch sử cắt quảng cáo**: Phim của tôi → **Lịch sử cắt** — mọi lần cắt (tự động / dò thông minh / duyệt / thủ công), chữ quảng cáo,
  thời lượng & dung lượng trước → sau, xem lại đoạn đã cắt khi còn bản gốc, khôi phục.
- **Dò thông minh** (mặc định khi chọn ≥ 2 tập cùng bộ): so "dấu vân tay" hình 8 phút đầu/cuối mỗi tập để tìm đoạn lặp lại giữa
  các tập, AI chỉ xác nhận mỗi đoạn lặp 1 lần (cả bộ chỉ vài lượt AI). Đoạn lặp là quảng cáo → cắt; là nhạc mở đầu / đoạn kết →
  tự đánh dấu để trình phát hiện **Bỏ qua mở đầu** và mời **Tập tiếp theo** ngay khi vào đoạn kết. Hết lượt AI miễn phí
  (Workers AI 10.000 neuron/ngày, làm mới 7:00 sáng giờ VN) thì báo rõ, các đoạn lặp được liệt kê để tự xem và cắt.
- **Chống tải phim**: file phim chỉ trả về cho trình phát của trang (máy chủ kiểm tra nhãn Sec-Fetch của trình duyệt). Mở link phim trong
  tab, nhấn giữ → Tải video, trang khác nhúng phim, phần mềm tải (IDM…) đều bị chặn; công cụ quản trị (nén, dò quảng cáo, phụ đề AI) vẫn
  đọc được (kèm mã `x-fimll-tool`, chỉ tài khoản quản trị). Nút Tải của Cốc Cốc (Savior) gửi lại link phim bằng bộ tải riêng → bị chặn
  vì không phải thẻ video của trang (thiếu nhãn / sai chế độ / không Referer). Cài đặt → **Chặn tải phim** liệt kê các lần thử tải bị chặn
  (trình duyệt, phim, tài khoản) trong 30 ngày. Không chặn được quay màn hình. Tắt chống tải: biến môi trường `ALLOW_DOWNLOAD=1`.
- **Mã hoá dữ liệu phim khi phát**: máy chủ gửi phim đã mã hoá (AES-128-CTR, khoá riêng theo phiên đăng nhập + phim, mỗi lần 2 MB),
  service worker của trang giải mã rồi đưa cho trình phát — tua, đổi chất lượng như cũ. Bộ tải bắt đường truyền (Cốc Cốc, IDM…) chỉ có
  dữ liệu mã hoá; khi máy đang bật mã hoá, đường lấy file thô bị khoá. Máy không hỗ trợ (vd iPhone cũ) tự quay về cách phát thường.
  Bật / tắt theo từng máy ở Cài đặt → Chặn tải phim. Khoá bí mật tự tạo và lưu trong cơ sở dữ liệu (hoặc đặt secret `ENC_SECRET`).
- **Xem chung (Watch Party)**: trình phát → ⋮ → *Xem chung với bạn bè* (mọi thành viên đều tạo phòng được) → gửi liên kết `#/party/<mã>`. Cả phòng
  phát / dừng / tua / đổi tập đồng bộ (ai cũng điều khiển được), chat, thả cảm xúc bay trên màn hình. Phòng tự hết hạn sau 24 giờ.
- **Theo dõi & thông báo đẩy**: nút *Theo dõi* ở trang bộ phim; trang Thông báo bật / tắt / gửi thử thông báo về máy, tuỳ chọn báo mọi
  phim mới. Web Push chuẩn VAPID (khoá tự tạo, không cần dịch vụ ngoài); iPhone cần cài ứng dụng (iOS 16.4+).
- **Lịch chiếu & công chiếu hẹn giờ**: form sửa phim → *Công chiếu lúc*. Trước giờ đó người xem không thấy / không phát được; trang
  *Lịch chiếu* đếm ngược, nút *Nhắc tôi*; trang chủ có hàng *Sắp chiếu*. Cron 5 phút (`triggers.crons` trong wrangler.jsonc) báo tập
  mới / phim tới giờ cho người theo dõi.
- **Tối nay xem gì?**: nút ở đầu trang chủ / Tài khoản — nói tâm trạng, AI chọn 3 phim trong kho kèm lý do (15 lượt / 6 giờ, ChillX 60).
- **Ứng dụng toàn màn hình**: cài web như ứng dụng (Android: Chrome → ⋮ → *Cài đặt ứng dụng*; iPhone: Safari → Chia sẻ →
  *Thêm vào MH chính*; hoặc Tài khoản → *Cài ứng dụng*). Mở từ biểu tượng đó: toàn màn hình, xem phim tự xoay ngang, không còn dòng
  "vuốt xuống để thoát chế độ toàn màn hình" (trình duyệt luôn hiện dòng này khi trang trong tab xin toàn màn hình). iPhone trong Safari
  không xin toàn màn hình nữa.

### Nguồn lưu phim: Cloudflare R2
Phim tải lên được lưu trong **Cloudflare R2** (10 GB miễn phí, xem phim không tính phí băng thông).

- **Chuyển kho**: Phim của tôi → *Chuyển kho* (hoặc Cài đặt → thẻ nguồn lưu → *Chuyển phim ra*, hoặc trong app: sửa phim → *Chuyển kho…*).
  Chọn tập / cả bộ và kho đích; máy chủ tự chép từng đoạn 20 MB sang kho mới (không đi qua máy bạn), chép xong mới đổi file
  và xoá bản ở kho cũ. Phim giữ nguyên lượt xem, tiến độ, bình luận, phụ đề; lỗi giữa chừng thì phim vẫn nằm nguyên ở kho cũ.
- **Nguồn lưu miễn phí khác** (Cài đặt → Thêm nguồn lưu, có hướng dẫn từng bước). **Tự cài**: R2 (dán 1 API token Cloudflare),
  Backblaze B2 (dán khoá chính, 10 GB, không cần thẻ), Tigris / Synology C2 (dán khoá truy cập) — máy chủ tự tạo bucket và khoá riêng.
  Synology C2 (15 GB), Tigris (5 GB, không tính phí băng thông), Google Drive (15 GB, **đăng nhập Google là tự cài**: tạo OAuth client
  1 lần với Redirect URI `https://<tên-miền>/api/gdrive/callback`, hoặc đặt Secret `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`), hoặc S3 bất kỳ. Thêm nhiều nguồn để cộng dồn
  dung lượng; ô *Giới hạn dung lượng* giữ mỗi nguồn trong mức miễn phí. Gói miễn phí do nhà cung cấp quyết định — kiểm tra lại khi đăng ký.
- **R2 tích hợp** (mặc định): bucket `fimll-media` gắn thẳng vào Worker qua `wrangler.jsonc`, **không cần tạo khoá API**.
  Nguồn này tự xuất hiện trong Cài đặt nguồn lưu sau lần triển khai đầu. Phim tải lên từ bản đầu tiên của trang
  cũng được tự nhập vào thư viện. Cần bật R2 trong tài khoản Cloudflare (thêm thẻ; dưới 10 GB không mất phí).
- Ô "Giới hạn dung lượng" mặc định 10 GB để không bao giờ mất phí; khi đầy, trang báo trước khi tải chứ không tải dở.
- Có thể thêm bucket R2 khác bằng khoá API (bên dưới); khi đó phim được tự chia vào bucket còn trống và tải song song.
- Ngoài ra vẫn có thể **thêm phim bằng liên kết** trực tiếp tới file .mp4 (không tốn dung lượng).

Khoá truy cập được giữ trong D1 trên Worker của bạn và không bao giờ gửi lại trình duyệt.
Phim luôn đi qua Worker (có kiểm tra đăng nhập), nên bucket để chế độ riêng tư.

### Tài khoản
- **Chủ trang**: tên đăng nhập `admin` + mật khẩu Secret `FIMLL_PASSWORD` (đổi mật khẩu trong Cloudflare).
- **Quản lý tài khoản** (menu tài khoản → Quản lý tài khoản): tạo tài khoản cho người nhà với quyền
  **Chỉ xem** (xem phim, hồ sơ/danh sách/lịch sử riêng, không tải lên hay sửa được gì — máy chủ chặn mọi thao tác sửa)
  hoặc **Quản trị** (toàn quyền). Đặt lại mật khẩu, khoá/mở khoá, đăng xuất khỏi mọi máy, xoá.
- Mỗi người tự **đổi mật khẩu** và **đăng xuất mọi thiết bị** trong trang Tài khoản.
- Mật khẩu băm PBKDF2-SHA256 (100.000 vòng), phiên đăng nhập 30 ngày lưu dạng băm trong D1;
  sai 8 lần liên tiếp thì tạm chặn 15 phút. Hồ sơ người xem tách riêng theo từng tài khoản.

### Quản lý phim của tôi
- **Đổi tên, mô tả, ảnh bìa**: rê chuột (hoặc chạm) vào thẻ phim → biểu tượng bút. Chọn ảnh từ máy (JPEG/PNG/WebP,
  tự thu nhỏ). Với bộ phim: đổi tên bộ, mô tả và ảnh bìa riêng cho cả bộ, hoặc tách thành phim lẻ.
- **Chụp làm ảnh bìa**: khi đang xem phim của bạn, bấm 📷 để lấy khung hình hiện tại làm ảnh bìa
  (với phim bộ: chọn cho tập đó hoặc cho cả bộ).
- **Xoá khỏi Xem tiếp**: trong cửa sổ thông tin phim. Phim của bạn có ảnh bìa cũng xuất hiện ở ảnh lớn đầu trang chủ.
- **Gộp phim thành bộ**: bấm **Chọn nhiều** → chọn các phim/bộ → **Gộp thành bộ phim** → nhập tên bộ, chọn cách đánh
  số tập (theo số tập trong tên, theo ngày tải lên, hoặc giữ số cũ), xem trước rồi bấm Gộp.
  Chọn tên một bộ đã có để thêm phim vào bộ đó.
- **Tải lên — gộp vào đâu?**: chọn file xong (hoặc kéo thả) hiện cửa sổ chọn: **bộ phim có sẵn** (thêm thành tập tiếp theo),
  **bộ phim mới** (gõ tên), **phim lẻ**, hoặc **tự nhận theo tên file**. File tên số từ điện thoại (`1000187335.mp4`) được chọn sẵn
  bộ mới nhất. **Giữ nguyên tên file**: tên phim là đúng tên file (bỏ đuôi .mp4). Trên Android, ô chọn file mở trình quản lý
  tệp (Tệp / Downloads) để giữ tên gốc — chọn từ Thư viện ảnh / video thì Android đổi tên thành số. Trên trang bộ phim / trong Sửa bộ phim có nút **"Tải thêm tập"** tải thẳng vào bộ đó.
  Tên bộ đọc từ tên file khớp bộ đã có dù khác dấu / hoa thường ("thanh tra mau muc tap 5" → "Thanh Tra Mẫu Mực");
  phim lẻ trùng tên một bộ thì Phim của tôi hiện nút **Gộp vào bộ**.
- **Xoá phim**: bấm bút ✎ trên thẻ phim → "Xoá phim" / "Xoá cả bộ"; hoặc nút Xoá trên trang phim, "Xoá tập" ở từng tập, **"Xoá cả bộ"** trên trang bộ phim hoặc trong
  Sửa bộ phim. Xoá là xoá cả file trên nguồn lưu, bình luận / lượt thích của phim; bộ không còn tập nào thì xoá luôn
  mô tả, ảnh bìa, mốc mở đầu của bộ. Phim đã xoá tự rời khỏi Xem tiếp và Danh sách; đang mở trang phim đó thì về Phim của tôi.
- **Xoá nhiều phim** cùng lúc, **lọc** Phim bộ / Phim lẻ, **sắp xếp** mới nhất / cũ nhất / A→Z.
- Mục **Mới cập nhật** (thanh menu và hàng đầu trang chủ): phim và tập mới, nhóm theo Hôm nay / 7 ngày / 30 ngày;
  phim tải lên trong 3 ngày có nhãn **Mới** / **Tập mới**.

#### Thêm bucket R2 khác bằng khoá API (không bắt buộc)
1. Dashboard → **R2 Object Storage** → bật R2 → **Create bucket** (ví dụ `fimll-phim`, Location Automatic).
2. Bucket → **Settings** → chép dòng **S3 API** (`https://<account-id>.r2.cloudflarestorage.com/fimll-phim`).
3. Trang R2 → **Manage API tokens** → **Create Account API token**: quyền **Object Read & Write**,
   chỉ bucket `fimll-phim`, TTL Forever → chép **Access Key ID** và **Secret Access Key** (chỉ hiện một lần).
4. Net & Chill → Cài đặt nguồn lưu → Cloudflare R2: dán endpoint (để trống ô bucket) và hai khoá → Kiểm tra & thêm.

### Dùng
- Kéo thả hoặc chọn nhiều video cùng lúc; mỗi phim chia phần 50 MB, tự thử lại khi rớt mạng, có thể huỷ.
- Ảnh bìa và thời lượng được tạo tự động; đổi tên, thêm phụ đề `.srt`/`.vtt`, xoá phim trong cửa sổ thông tin phim.
- Định dạng nên dùng: **MP4 (H.264 + AAC)**, phát được trên mọi thiết bị, kể cả iPhone.
  MKV/HEVC có thể không phát trên một số trình duyệt; chuyển đổi bằng HandBrake (preset "Fast 1080p30").
- Đăng nhập được nhớ 30 ngày trên mỗi thiết bị. Đổi mật khẩu sẽ đăng xuất mọi thiết bị.
- Chỉ tải lên phim bạn có quyền sử dụng; điều khoản của các dịch vụ lưu trữ cấm nội dung vi phạm bản quyền.

### Nhận diện số tập
Khi tải lên, tên bộ và số tập được đọc từ tên file, hiểu nhiều kiểu đặt tên: `S01E07`, `1x07`, `Tập 7`, `Tap.07`, `EP.651`,
`Tên - 12`, `第12集`, `3화`, `#45`, `Tên 08`; bỏ qua thông tin kỹ thuật (1080p, x264, WEB-DL, Vietsub, năm…).
Tên file gốc được lưu lại. Tải xong, nếu số tập của bộ bị sai / trùng (ví dụ tải nhiều tập cùng lúc, tải thêm tập về sau),
trang **tự sửa lại theo tên file** và báo cho bạn; bộ đã liên kết TMDB được cập nhật lại tên tập theo số mới.
Trong trang bộ phim (quản trị) có nút **"Kiểm tra thứ tự tập"** để xem đề xuất và áp dụng; tập bị tải trùng file được đánh dấu.

### Tốc độ tải lên
Phim được chia thành từng phần 20 MB và gửi **nhiều phần cùng lúc** (máy tính 4 luồng, điện thoại 3, mạng yếu 2) lên R2,
nên dùng hết băng thông tải lên hơn so với gửi từng phần; rớt mạng chỉ phải gửi lại phần 20 MB đó.
Tốc độ cuối cùng vẫn phụ thuộc tốc độ **tải lên (upload)** của mạng bạn — Wi-Fi thường nhanh hơn 4G nhiều.

### Tải dưới nền
Trên **Chrome / Edge (Android, máy tính)**, bật "Tải dưới nền" trong Phim của tôi (mặc định bật): trình duyệt tự tải phim
lên kể cả khi tắt màn hình, chuyển ứng dụng hay đóng trang, có thông báo tiến độ; tải xong phim tự hiện. Safari / iPhone và
Firefox chưa hỗ trợ — khi đó trang tải như bình thường (giữ trang mở). Bị gián đoạn thì bấm "Tải tiếp", chỉ tải các phần còn thiếu.

### Tải dở, tải tiếp
Phim chỉ hiện sau khi tải xong 100%. Trong lúc tải, trang giữ màn hình sáng; nếu mất mạng, tắt màn hình, chuyển ứng dụng
hay đóng trang giữa chừng, phần đã tải vẫn được giữ 3 ngày: vào **Phim của tôi → Phim tải dở → Tải tiếp** và chọn lại đúng file
(trang kiểm tra dung lượng) để tải nốt phần còn lại. Mất mạng ngắn thì trang tự thử lại và tự tải tiếp khi quay lại trang.

### Giới hạn gói miễn phí của Cloudflare
- Workers: 100.000 request/ngày; D1: 5 GB. Đều dư cho dùng cá nhân.

### Chạy thử trên máy
```bash
echo 'FIMLL_PASSWORD=matkhau' > .dev.vars
npx wrangler dev        # mở http://localhost:8787 (D1 được giả lập cục bộ)
```

## Bản quyền
Chỉ tải lên video mà bạn có quyền xem / chia sẻ.

## Ghi chú kỹ thuật
Tên Worker trên Cloudflare (`fimll`), database D1 (`fimll`) và các khoá lưu trong trình duyệt giữ tên cũ
để bản đang chạy tự cập nhật mà không mất dữ liệu. Muốn đổi địa chỉ `*.workers.dev`, đổi tên Worker trong
Cloudflare (Settings → General) rồi sửa `name` trong `wrangler.jsonc` cho khớp.

## Ứng dụng Android (không WebView)

Mã nguồn ở `android/` (Kotlin + Jetpack Compose + Media3 ExoPlayer). File cài sẵn: `app/NetChill.apk` (điện thoại, TV box) và `app/NetChill-Switch.apk` (LineageOS cho Nintendo Switch) — web: Tài khoản → **Tải xuống**. Build: `gradle assembleRelease` ra 2 bản (flavor `phone` / `switch`).

Switch chạy Atmosphère (hệ điều hành gốc): `app/NetChill.nro` — mã nguồn `switch-nro/` (libnx). Build: `docker run --rm -v "$PWD/switch-nro":/src -w /src devkitpro/devkita64 make`. Ra bản mới: tăng `VERSION`/`VERSION_CODE` trong `source/main.c` (và `APP_VERSION` trong Makefile), build, chép .nro vào `app/` rồi chạy `python3 tools/app-version.py --nro-notes "…"` (ghi phiên bản, dung lượng, giờ cập nhật vào `app/version.json`) — app trên Switch tự cập nhật. App đăng nhập một lần rồi mở trình duyệt qua mã chuyển phiên `/api/handoff` (dùng một lần, 2 phút) vào trang riêng `nx.html`.
- Đăng nhập bằng tài khoản web, chọn hồ sơ, Trang chủ / Tìm kiếm / trang phim / danh sách tập; tiến độ xem đồng bộ với web.
- Trình phát gốc: phụ đề (cả phụ đề AI với ChillX), tốc độ, tua ±10s, **Bỏ qua mở đầu**, **Tập tiếp theo**, hình trong hình, chặn quay / chụp màn hình.
- **Như bản web (1.2.0)** — dùng chung dữ liệu với web: Danh sách của tôi, Yêu thích / Thích, Theo dõi bộ phim, Chia sẻ, Xin phụ đề,
  **bình luận & đánh giá sao**, Đang xem, **Lịch chiếu** (đếm ngược), hàng Sắp chiếu / Được yêu thích nhất, **Tối nay xem gì?** (AI),
  **ChillX**: gói, ví Coin (nạp bằng QR ngân hàng, tự kiểm tra đã nhận tiền), mua / gia hạn bằng Coin, đổi giftcode; **Sổ tay ngoại ngữ** (ôn tập che nghĩa).
  Trình phát (nút ⋯): **Chất lượng 4K**, **Nãy giờ có gì?**, **Lưu khoảnh khắc**, **Học ngoại ngữ** (song ngữ, chạm từ để tra từ điển IELTS, lưu từ / câu),
  **Xem chung** (tạo / vào phòng bằng mã, đồng bộ phát – dừng – tua – đổi tập với người xem trên web, chat, thả cảm xúc).
- **Quản trị trong ứng dụng (1.3.0, Tài khoản → Quản trị)**: tải phim lên từ điện thoại (tự lấy thời lượng / độ phân giải / ảnh bìa, tải từng phần song song);
  quản lý phim (tên, bộ, tập, mô tả, độc quyền ChillX, hẹn giờ công chiếu, ảnh bìa, file phụ đề, xoá); **Kho sub** (duyệt, sửa từng câu, đăng / từ chối,
  **làm phụ đề studio ngay trên điện thoại** — giải mã tiếng bằng MediaCodec, cùng quy trình & cùng điểm lưu với web; dịch lại; nâng cấp; làm tiếp khi hết lượt AI);
  lịch sử cắt quảng cáo (khôi phục / xoá bản gốc); tài khoản (tạo, quyền, khoá, ChillX, Coin, mật khẩu, xoá); ChillX (duyệt đơn nạp, tạo / tắt giftcode); báo tập mới ngay.
- **1.4.0 — đủ công cụ quản trị**: **nén phim** ngay trên điện thoại (Media3 Transformer, mã hoá phần cứng H.264 480/720/1080p → tải lên → đổi file,
  bản gốc thành bản chất lượng cao hoặc xoá); **dò quảng cáo** (khung hình khắp phim → lưới 3×3 → AI đọc chữ quảng cáo → gom đoạn) và **cắt**
  (xem & sửa giờ từng đoạn, thêm đoạn thủ công → ghép phần giữ lại → thay file, bản gốc giữ 7 ngày, ghi Lịch sử cắt); **nguồn lưu** (dung lượng,
  thêm R2 / B2 / Wasabi / S3 / Google Drive, kiểm tra, đặt mặc định, sửa, xoá). Địa chỉ máy chủ cố định trong ứng dụng (không đổi được).
- **Chỉ có trên ứng dụng (1.1.0)**:
  - **Tải về xem offline** (ChillX): Media3 DownloadManager, lưu trong bộ nhớ riêng của ứng dụng (ứng dụng khác không mở được), tải kèm phụ đề;
    mở ứng dụng không có mạng → vào thẳng mục **Tải xuống**. Phải mở có mạng với ChillX còn hạn ít nhất 30 ngày / lần. Link tải hết hạn giữa chừng → tự xin link mới, tải tiếp.
  - Cử chỉ: chạm đúp trái / phải tua ±10s (giữa: dừng / phát), vuốt dọc bên trái độ sáng, bên phải âm lượng, nhấn giữ phát 2x.
  - **Khoá màn hình** (nằm xem không lỡ tay), **hẹn giờ tắt** 15 / 30 / 60 phút hoặc hết tập.
- **Phát thẳng từ kho lưu trữ**: nguồn lưu kiểu S3 (B2, R2 qua S3, Wasabi…) → `/api/account/app/play/:id` trả link có chữ ký SigV4 (6 giờ),
  ứng dụng tải phim trực tiếp từ kho. Nguồn R2 tích hợp / Google Drive → link qua Worker kèm **vé phát** HMAC (theo phim + tài khoản, 6 giờ).
- Build: cài Android SDK (platform 35, build-tools 35), `cd android && gradle assembleRelease`. Khoá ký đặt trong `android/keystore.properties`
  (không đưa lên git) hoặc biến môi trường `NC_KEYSTORE`, `NC_KEYSTORE_PASSWORD`, `NC_KEY_ALIAS`, `NC_KEY_PASSWORD`. Bản cập nhật phải ký cùng khoá.


## Nguồn HHPANDA
- Mục **HHPANDA** nằm trong menu **Thêm**: xem catalog, tìm kiếm, lịch chiếu, chi tiết phim và danh sách tập.
- API HHPANDA được gọi từ Cloudflare Worker qua `/api/hhpanda/*` để trình duyệt không phải gọi trực tiếp sang domain HHPANDA (tránh lỗi CORS).
- Các endpoint proxy: `GET /api/hhpanda/catalog?page=1`, `GET /api/hhpanda/search?q=...`, `GET /api/hhpanda/schedule`, `GET /api/hhpanda/movie/:id`, `POST /api/hhpanda/play`.
- HHPANDA trả nguồn phát dạng `embed` thì giao diện mở bằng iframe; không chuyển đổi thành URL MP4/HLS.
- Nguồn HHPANDA là nguồn ngoài, hoạt động độc lập với thư viện video tự tải lên của Net & Chill.
