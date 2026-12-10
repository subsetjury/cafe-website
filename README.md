# Quản lý quán café – khung ứng dụng (Nhóm 8)

React (Vite) + Tailwind CSS v4 cho frontend, Node.js + Express cho backend.
Đã có: Layout + Sidebar, đăng nhập thật (tên đăng nhập, mật khẩu), phân quyền theo từng tài khoản, và đầy đủ 6 phân hệ từ UC01 đến UC23.

## Chạy thử

Cần Node.js 22.5 trở lên (dùng SQLite có sẵn của Node, không cần cài MySQL).

```bash
# Terminal 1 – API (cổng 4000)
cd server
npm install
npm run dev               # lần đầu tự nạp database.sql (kèm ảnh Unsplash) vào server/data/cafe.sqlite

# Terminal 2 – Giao diện (cổng 5173)
cd client
npm install
npm run dev
```

- Dữ liệu SQLite được giữ lại giữa các lần chạy. Muốn nạp lại dữ liệu mẫu: `npm run db:reset` (trong `server`) rồi chạy lại. Server cũng tự nạp lại khi nội dung `database.sql` thay đổi.
- Dùng MySQL thay cho SQLite: `cp .env.example .env`, đặt `DB_CLIENT=mysql`, điền `DB_USER` / `DB_PASSWORD`, rồi chạy `mysql -u root -p < database.sql`.
- Ảnh món nằm ở cột `Mon.hinh_anh` trong `database.sql` (API trả về `hinhAnh`); phân loại Ý / Anh / Pháp / Âu ở cột `phong_cach`. Link ảnh lỗi thì giao diện hiện khung thay thế.

Mở http://localhost:5173, chọn vai trò rồi bấm "Vào hệ thống".

## Đăng nhập và phân quyền

Đăng nhập bằng tên đăng nhập và mật khẩu của bảng `TaiKhoan`. Quyền của mỗi tài khoản nằm ở bảng `PhanQuyen` (tích từng use case ở mục Phân quyền, UC20); Sidebar chỉ hiện những nhóm chức năng mà tài khoản có quyền.

Tài khoản trong dữ liệu mẫu (mật khẩu chung `Cafe@123`):

| Tên đăng nhập | Vai trò | Quyền mặc định |
| --- | --- | --- |
| `quanly.quan` | Quản lý | cả 23 chức năng (nên thấy đủ 6 nhóm trên Sidebar) |
| `thungan.ha`, `thungan.huy`, `phucvu.nam`, `phucvu.anh`, `phache.linh`, `phucvu.bao` | Nhân viên | UC01–UC08 |
| `kho.dat` | Kho | UC09–UC12 |
| `phucvu.tam` | Nhân viên đã nghỉ việc | bị khóa, dùng để thử đăng nhập thất bại |

Trang đăng nhập còn có nút "Xem thử nhanh theo vai trò" (đăng nhập không cần mật khẩu), chỉ để chạy thử. Đặt `DEMO_LOGIN=0` trong `server/.env` để tắt khi triển khai.

Về bảo mật:

- Mật khẩu băm bằng `scrypt` có muối. Mật khẩu mẫu ở dạng SHA-256 cũ vẫn đăng nhập được và tự đổi sang `scrypt` ngay lần đăng nhập đầu.
- Token là JWT ký HS256 (dùng thư viện chuẩn `crypto` của Node, không cần cài thêm gói), hết hạn sau 8 giờ (`TOKEN_TTL_HOURS`). Khóa ký đặt ở `JWT_SECRET`; để trống thì server tự tạo và lưu vào `server/data/jwt.secret`.
- Mỗi yêu cầu đều đọc lại tài khoản: khóa tài khoản, cho nghỉ việc hoặc đổi quyền có hiệu lực ngay. Đổi hoặc đặt lại mật khẩu làm các phiên cũ hết hiệu lực.
- Sai mật khẩu 5 lần trong 10 phút thì tạm khóa việc đăng nhập tên đó. Sai mật khẩu hay không có tài khoản đều trả cùng một thông báo.
- Tài khoản demo (`quanly.quan` và các tài khoản mẫu khác) dùng mật khẩu chung `Cafe@123`; **hãy đổi trước khi triển khai thật**.

## Cấu trúc

```
server/src
  index.js                 mở CSDL rồi khởi động server
  app.js                   dựng ứng dụng Express: route, bắt lỗi (createApp)
  config/roles.js          chỉ còn dùng cho nút "Đăng nhập nhanh" (vai trò -> tài khoản demo)
  middleware/auth.js       requireAuth (xác thực token, đọc lại quyền), requireUc(n), requireAnyUc([..])
  routes/auth.js           /api/auth: login, me, doi-mat-khau, roles (đăng nhập nhanh)
  routes/uc.js             GET /api/uc/:id  (khung kiểm tra quyền cho 23 UC)
  routes/banHang.js        /api/ban-hang  (UC01–UC04)
  routes/datBan.js         /api/dat-ban   (UC05–UC08)
  routes/thucDon.js        /api/thuc-don  (UC13–UC16)
  routes/nhanSu.js         /api/nhan-su   (UC17–UC20)
  routes/kho.js            /api/kho       (UC09–UC12)
  routes/thongKe.js        /api/thong-ke  (UC21–UC23)
  services/                nghiệp vụ: ban, hoaDon, thanhToan, datBan, kho, thucDon, khuyenMai, nhanSu, taiKhoan, thongKe;
                           đăng nhập: xacThuc, matKhau, token; dùng chung: inventory, pricing, menu
client/src
  config/navigation.js     danh mục 23 UC: nhóm, đường dẫn, tên, mô tả
  context/AuthContext.jsx  phiên đăng nhập (lưu localStorage), hàm login, logout, can
  components/              Layout, Sidebar, Topbar (menu trượt trên điện thoại)
  pages/                   Login, Dashboard, UcPage (trang giữ chỗ), Forbidden, NotFound
  pages/ban-hang/          màn hình UC01–UC04
  pages/dat-ban/           màn hình UC05–UC08
  pages/kho/               màn hình UC09–UC12
  pages/thuc-don/          màn hình UC13–UC16
  pages/nhan-su/           màn hình UC17–UC20
  pages/thong-ke/          màn hình UC21–UC23
  lib/api.js               hàm gọi /api, tự gắn token
  lib/csv.js               xuất báo cáo Excel (CSV chuẩn UTF-8 BOM)
```

## Thêm chức năng cho một use case

1. Giao diện: tạo component thật (vd. `pages/uc/HoaDon.jsx`) rồi thay `UcPage` trong `App.jsx` cho UC đó.
2. API: tạo route riêng (vd. `routes/hoaDon.js`), gắn `requireAuth` và `requireUc(1)`.
3. Nối CSDL: dùng `database.sql` đã thiết kế (MySQL), ví dụ với thư viện `mysql2`.

## Phân hệ Quản lý bán hàng (UC01 – UC04)

Vai trò "Nhân viên phục vụ / Thu ngân" dùng 4 màn hình (menu Bán hàng, Đặt bàn & Khách hàng):

| Màn hình | UC | Nội dung |
| --- | --- | --- |
| Sơ đồ bàn (`/ban-hang/ban`) | UC03 | Bàn theo khu vực, màu và kiểu viền theo Trống / Đang phục vụ / Đã đặt. Ghép bàn, chuyển bàn, kiểm tra 4a, 4b |
| Gọi món `FrmGoiMon` (`/ban-hang/hoa-don/:maBan`) | UC01 | Thực đơn + giá hiện hành + số phần còn lại, kiểm tra định mức cho cả giỏ, tạm tính kèm khuyến mãi, xác nhận (trừ kho), gọi thêm, hủy hóa đơn (hoàn kho, AD01b) |
| Đổi / trả món (`/ban-hang/doi-tra/:maBan`, hoặc ngay trong màn gọi món) | UC04 | Đổi / trả cả hoặc một phần, hoàn kho, tính chênh lệch, món đã chế biến cần quản lý duyệt, lịch sử đổi / trả |
| Thanh toán (`/ban-hang/thanh-toan/:maBan`) | UC02 | Hình thức tiền mặt / chuyển khoản / thẻ, tính tiền thừa, báo thiếu tiền, giao dịch điện tử lỗi, xem trước và in bill, in lại, bill điện tử |

API nằm dưới `/api/ban-hang` (`server/src/routes/banHang.js`); nghiệp vụ ở `server/src/services/`:
`ban.js` (UC03), `hoaDon.js` (UC01, UC04), `thanhToan.js` (UC02), `inventory.js` (định mức, trừ / hoàn kho), `pricing.js` (giá, khuyến mãi).

### Quy ước nghiệp vụ đã chọn

- **Trừ kho khi xác nhận hóa đơn, hoàn kho khi hủy** (theo Sequence / Activity Diagram UC01). Thanh toán không trừ kho lần hai. Mục "Hậu điều kiện" của UC02 trong tài liệu đang ghi khác, cần nhóm thống nhất lại.
- Mỗi hóa đơn chỉ áp dụng một khuyến mãi: chương trình giảm nhiều nhất.
- Mọi thao tác ghi dữ liệu chạy trong một transaction: lỗi giữa chừng thì hoàn tác toàn bộ.
- Nút "Đánh dấu đã làm xong" mô phỏng quầy pha chế; nút "Xin quản lý duyệt" và ô "Giả lập giao dịch điện tử lỗi" là giả lập. Khi làm thật, thay bằng xác thực quản lý và cổng thanh toán.

### Chưa làm

- Đổi / trả trên hóa đơn **đã thanh toán** (UC04 5a, hoàn / thu chênh lệch): hiện server từ chối kèm thông báo.
- Gộp hai hóa đơn đang phục vụ của hai bàn (UC03 chỉ ghép bàn trống vào hóa đơn đang có).
- Gắn khách hàng vào hóa đơn trên giao diện (API đã nhận `maKh`).

## Phân hệ Đặt bàn & Khách hàng (UC05 – UC08)

Vai trò "Nhân viên phục vụ / Thu ngân" dùng thêm 4 màn hình (menu Đặt bàn & Khách hàng):

| Màn hình | UC | Nội dung |
| --- | --- | --- |
| Đặt bàn trước `FrmDatBan` (`/dat-ban/phieu-dat`) | UC05 | Chọn khách (tìm theo tên không cần dấu hoặc số điện thoại; chưa có thì thêm ngay tại chỗ, đó là UC07 «extend»), nhập ngày, giờ, số người. Hệ thống liệt kê bàn còn trống (đủ chỗ, không trùng lịch, bàn vừa vặn nhất xếp trước, bàn bị loại có kèm lý do), xác nhận xong có phiếu xác nhận để in. Báo hết bàn (4a) và thiếu thông tin (5a) |
| Sửa / hủy phiếu (`/dat-ban/sua-huy-phieu`) | UC06 | Tìm theo mã, tên, số điện thoại; lọc theo trạng thái và ngày. Sửa giờ, bàn, số người, ghi chú; hủy (ghi lý do); "Khách đến" (giữ bàn rồi sang màn gọi món); xem và in lại phiếu. Phiếu đã sử dụng hoặc đã hủy bị khóa (4b); phiếu quá giờ mà khách chưa đến được đánh dấu |
| Thêm khách hàng (`/dat-ban/them-khach-hang`) | UC07 | Kiểm tra từng trường (họ tên, số điện thoại 10 số bắt đầu bằng 0, email), chấp nhận `+84` và dấu cách. Trùng số điện thoại thì gợi ý mở hồ sơ cũ (4a) |
| Thông tin khách hàng (`/dat-ban/cap-nhat-khach-hang`) | UC08 | Tìm và sửa hồ sơ, xem số phiếu đặt, số hóa đơn, tổng chi tiêu và các phiếu sắp tới |

API nằm dưới `/api/dat-ban` (`server/src/routes/datBan.js`), nghiệp vụ ở `server/src/services/datBan.js`.

### Quy ước nghiệp vụ đã chọn

- **Chống trùng lịch nằm trong service** (chế độ SQLite không nạp trigger), trong một transaction có khóa bàn; hai nhân viên cùng đặt một bàn một giờ thì chỉ một phiếu được lưu. Trigger MySQL vẫn là lớp bảo vệ thứ hai. Hai phiếu chỉ chạm giờ (kết thúc 21:00, bắt đầu 21:00) không bị coi là trùng.
- Giờ đặt phải nằm trong giờ mở cửa (lấy từ bảng ca làm, hiện 06:30 đến 22:30), tối đa 6 giờ một phiếu, đặt trước tối đa 60 ngày, không đặt vào quá khứ, 1 đến 50 người.
- Bàn đang có hóa đơn mở chưa được coi là trống trong 2 giờ tới.
- **Giữ bàn:** phiếu đặt cho **ngày hôm nay**, chưa hết giờ, đưa bàn sang "Đã đặt" ngay (đúng hậu điều kiện của UC05). Phiếu đặt cho ngày khác không khóa bàn, để bàn vẫn bán được cho tới ngày đó. Sửa hoặc hủy phiếu sẽ tự giải phóng bàn nếu không còn phiếu nào giữ nó trong ngày.
- Không có tiến trình chạy nền: phiếu ngày khác chỉ giữ bàn khi bấm "Khách đến" hoặc khi phiếu được lưu lại vào đúng ngày. Phiếu qua giờ mà khách không đến vẫn ở trạng thái "Đã đặt" (đánh dấu "Đã qua giờ"), nhân viên tự hủy.
- Lý do hủy được ghi vào ghi chú của phiếu (bảng chưa có cột riêng). Khách hàng không có chức năng xóa (đặc tả không có).
- Phiếu xác nhận chỉ để in, chưa gửi qua SMS hoặc email.

### Chưa làm

- Xóa hoặc gộp hồ sơ khách trùng.
- Tự nhả bàn khi hết giờ, tự giữ bàn cho phiếu ngày khác vào đúng ngày.
- "Khách đến" khi một bàn có nhiều phiếu trong ngày: hóa đơn sẽ gắn vào phiếu sớm nhất.
- Gửi phiếu xác nhận qua SMS / email.

## Phân hệ Kho & Định mức (UC09 – UC12)

Vai trò "Bộ phận kho" dùng 4 màn hình (menu Kho & Định mức):

| Màn hình | UC | Nội dung |
| --- | --- | --- |
| Nhập kho `FrmNhapKho` (`/kho/nhap-kho`) | UC09 | Chọn nhà cung cấp, thêm từng nguyên vật liệu (số lượng, đơn giá), tự tính thành tiền và tổng giá trị, xác nhận lưu thì tồn kho tăng. Thêm nguyên vật liệu mới ngay trong phiếu (3a), thêm nhanh nhà cung cấp, xem lại phiếu cũ, cảnh báo khi tồn vượt mức tối đa |
| Nguyên vật liệu (`/kho/nguyen-vat-lieu`) | UC10 | Danh sách có tìm kiếm, lọc nhóm; thêm, sửa, xóa; kiểm tra trùng tên (4a); không xóa khi có trong định mức, còn tồn hoặc đã có lịch sử, kèm gợi ý "Ngừng sử dụng" (4b) |
| Định mức (`/kho/dinh-muc`) | UC11 | Chọn món và khẩu phần, thêm / sửa / bỏ nguyên vật liệu và số lượng, kiểm tra số lượng > 0 (5a), báo khẩu phần chưa có định mức, cảnh báo thay đổi chưa lưu |
| Tồn kho (`/kho/ton-kho`) | UC12 | Tìm theo tên, lọc nhóm hoặc theo cảnh báo (dưới mức tối thiểu, tồn quá nhiều), thanh mức tồn, lịch sử biến động từng nguyên liệu, lối tắt sang Nhập kho cho mặt hàng sắp hết |

API nằm dưới `/api/kho` (`server/src/routes/kho.js`), nghiệp vụ ở `server/src/services/kho.js`.

### Quy ước nghiệp vụ đã chọn

- Nguyên vật liệu mới có tồn ban đầu 0. Tồn chỉ **tăng qua phiếu nhập kho** và **giảm qua bán hàng**, không sửa tay; mọi thay đổi đều ghi vào sổ `BienDongKho`.
- Mỗi nguyên vật liệu chỉ một dòng trong một phiếu; đơn giá là số nguyên đồng; ngày nhập không ở tương lai; không nhập kho nguyên liệu đã ngừng sử dụng.
- Không đổi đơn vị tính của nguyên liệu đã có định mức hoặc lịch sử (sẽ làm sai các số lượng đã lưu).
- Chuyển nguyên liệu trong định mức sang "Ngừng sử dụng" được phép, nhưng các món dùng nó sẽ báo hết nguyên liệu khi gọi món; hệ thống cảnh báo ngay lúc đổi.
- Lưu định mức là thay toàn bộ định mức của khẩu phần và chỉ áp dụng cho các lần bán sau. Định mức rỗng được phép (khẩu phần đó không bị kiểm tra và không trừ kho).
- Không có use case riêng cho nhà cung cấp, nên bản này chỉ có thêm nhanh trong phiếu nhập.

### Chưa làm

- Điều chỉnh tồn (kiểm kê, hao hụt): sổ `BienDongKho` đã có loại "Điều chỉnh" nhưng chưa có màn hình.
- Sửa / xóa nhà cung cấp.

## Phân hệ Thực đơn & Khuyến mãi (UC13 – UC16)

Dành cho tài khoản có các quyền UC13–UC16 (mặc định là Quản lý):

| Màn hình | UC | Nội dung |
| --- | --- | --- |
| Quản lý món (`/thuc-don/mon`) | UC13 | Tìm, lọc theo nhóm và trạng thái; thêm, sửa món (tên, nhóm, mô tả, phong cách, đường dẫn ảnh có xem trước); thêm nhóm món ngay trong form; Ngừng bán / Bán lại; xóa. Báo trùng tên (4a); món đã có trong hóa đơn hoặc khuyến mãi không xóa được và có nút chuyển sang "Ngừng bán" (4b) |
| Khẩu phần (`/thuc-don/khau-phan`) | UC14 | Chọn món, thêm / sửa / xóa khẩu phần (S, M, L, Phần...), có thể nhập luôn giá ban đầu. Cho biết khẩu phần chưa có giá hoặc chưa có định mức. Chặn trùng tên (4a) và chặn xóa khẩu phần đang trong hóa đơn mở hoặc đã bán (4b) |
| Cập nhật giá bán (`/thuc-don/gia-ban`) | UC15 | Đặt giá mới áp dụng ngay hoặc hẹn từ một ngày sau, có hộp xác nhận; xem lịch sử giá (đang áp dụng, hẹn áp dụng, đã thay thế); bỏ mức giá hẹn trước. Hóa đơn đã lập giữ nguyên giá cũ |
| Khuyến mãi (`/thuc-don/khuyen-mai`) | UC16 | Tạo, sửa, kết thúc chương trình (giảm theo phần trăm hoặc số tiền, toàn hóa đơn hoặc theo món, đơn tối thiểu, giảm tối đa, thời gian). Lọc theo hiệu lực. Cảnh báo khi trùng thời gian với chương trình cùng đối tượng, quản lý chọn "Quay lại chỉnh" hoặc "Vẫn lưu" (4b) |

API nằm dưới `/api/thuc-don` (`server/src/routes/thucDon.js`), nghiệp vụ ở `services/thucDon.js` và `services/khuyenMai.js`.

### Quy ước nghiệp vụ đã chọn

- Tên món, khẩu phần, nhóm và chương trình khuyến mãi được so sánh **không phân biệt hoa thường và dấu**, nên "Cà phê" và "ca phe" bị coi là trùng (cho cả SQLite lẫn MySQL).
- Giá là số nguyên đồng, lớn hơn 0 và không quá 100.000.000. Chuỗi kiểu Việt như `50.000` bị từ chối chứ không bị đọc nhầm thành 50.
- Mỗi mức giá là một dòng trong `GiaBan`, nên bảng này đồng thời là lịch sử giá. Ngày áp dụng không được ở quá khứ. Hẹn lại giá cho cùng một ngày tương lai thì sửa mức đã hẹn; ngày hôm nay đã có mức giá thì từ chối. Chỉ xóa được mức giá còn đang hẹn.
- Mỗi hóa đơn chỉ áp dụng một khuyến mãi: chương trình giảm nhiều nhất. Cảnh báo trùng thời gian chỉ nhằm để quản lý biết và xác nhận.
- Kết thúc khuyến mãi là dừng áp dụng cho hóa đơn mới, không xóa; có thể bật lại bằng cách sửa. Không có chức năng xóa khuyến mãi (đặc tả chỉ có tạo, sửa, kết thúc).

### Chưa làm

- Tải ảnh lên (hiện chỉ nhập đường dẫn ảnh).
- Khuyến mãi theo khung giờ, mã giảm giá, cộng dồn nhiều chương trình.
- Sửa hoặc xóa nhóm món (chỉ thêm).

## Phân hệ Nhân sự & Phân quyền (UC17 – UC20)

| Màn hình | UC | Nội dung |
| --- | --- | --- |
| Hồ sơ nhân viên (`/nhan-su/nhan-vien`) | UC17 | Tìm, lọc theo trạng thái và chức vụ; thêm, sửa hồ sơ; Cho nghỉ việc / Cho làm lại; xóa. Báo trùng số điện thoại (4a); nhân viên đã có ca, tài khoản hoặc giao dịch không xóa được, chỉ chuyển sang "Đã nghỉ việc" (4b) |
| Phân ca (`/nhan-su/phan-ca`) | UC18 | Lưới ca theo tuần (ca sáng, chiều, tối x 7 ngày), thêm / gỡ nhân viên từng ô, đánh dấu "Thiếu" khi chưa đủ số nhân viên tối thiểu (3b), báo trùng ca (3a), sao chép lịch tuần trước, bảng giờ làm trong tuần. Trang chủ có khối "Ca làm của bạn" |
| Tài khoản (`/nhan-su/tai-khoan`) | UC19 | Tạo tài khoản cho nhân viên (gợi ý tên đăng nhập, sinh mật khẩu), đặt lại mật khẩu (tự sinh hoặc tự nhập), khóa / mở khóa. Báo trùng tên đăng nhập và mật khẩu yếu (4a); không tự khóa mình, không khóa quản trị viên cuối cùng (4b) |
| Phân quyền (`/nhan-su/phan-quyen`) | UC20 | Chọn tài khoản, tích 23 chức năng theo nhóm, đặt theo quyền mặc định của vai trò, đổi vai trò. Không tự gỡ quyền quản trị của mình, không gỡ của quản trị viên cuối cùng (4a) |

API nằm dưới `/api/nhan-su` (`server/src/routes/nhanSu.js`), nghiệp vụ ở `services/nhanSu.js` và `services/taiKhoan.js`.

### Quy ước nghiệp vụ đã chọn

- **Hồ sơ:** số điện thoại 10 số và không trùng; nhân viên đủ 16 tuổi; ngày vào làm không quá 30 ngày kể từ hôm nay. Chức vụ chỉ để phân loại, quyền thật nằm ở Phân quyền.
- **Cho nghỉ việc** khóa luôn tài khoản và gỡ các ca từ ngày mai trở đi (ca hôm nay giữ nguyên). "Cho làm lại" không tự mở khóa tài khoản. Không tự cho mình nghỉ việc, không cho nghỉ việc quản trị viên cuối cùng.
- **Phân ca:** đặc tả nhắc "đủ số giờ quy định" nhưng không nêu con số, nên tôi đặt tối đa 8 giờ một ngày và 48 giờ một tuần (sửa ở đầu `nhanSu.js`). Ca dài khoảng 5 giờ nên thực tế mỗi người làm một ca mỗi ngày. Không sửa lịch của ngày đã qua.
- **Tài khoản:** tên đăng nhập 3 đến 50 ký tự gồm chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang. Mật khẩu ít nhất 8 ký tự, có cả chữ và số, không chứa tên đăng nhập, không thuộc danh sách quá phổ biến. Tài khoản mới nhận quyền mặc định theo vai trò (Quản lý 1–23, Nhân viên 1–8, Kho 9–12).
- **Quản trị viên** là tài khoản đang hoạt động có đồng thời UC19 và UC20. Luôn phải còn ít nhất một người.
- **Phân quyền có hiệu lực ngay** ở các yêu cầu tiếp theo (đặc tả nói từ lần đăng nhập kế tiếp; làm ngay thì chặt chẽ hơn). Menu của người đó cập nhật khi tải lại trang.

### Chưa làm

- Quên mật khẩu qua email, bắt đổi mật khẩu ở lần đăng nhập đầu, xác thực hai lớp.
- Nhật ký thao tác (ai đổi gì lúc nào).
- Nghỉ phép, chấm công, phân ca theo chức vụ hoặc vị trí.

## Phân hệ Thống kê báo cáo (UC21 – UC23)

Dành cho tài khoản có các quyền UC21–UC23 (mặc định là Quản lý):

| Màn hình | UC | Nội dung |
| --- | --- | --- |
| Thống kê doanh thu (`/thong-ke/doanh-thu`) | UC21 | Lọc nhanh hoặc chọn khoảng ngày, gom nhóm theo ngày / tháng / năm; 4 chỉ số tổng quan (thực thu, số hóa đơn, giảm giá, hóa đơn hủy), biểu đồ cột, cơ cấu hình thức thanh toán, doanh thu theo nhân viên, top món bán chạy; xuất Excel (CSV) và in báo cáo |
| Báo cáo nhập kho (`/thong-ke/nhap-kho`) | UC22 | Lọc theo khoảng ngày, nhà cung cấp và nguyên vật liệu; xem theo 3 góc nhìn (danh sách phiếu nhập + chi tiết từng phiếu, tổng hợp theo nguyên vật liệu kèm đơn giá bình quân, tổng hợp theo nhà cung cấp); xuất Excel (CSV) và in báo cáo |
| Báo cáo tồn kho (`/thong-ke/ton-kho`) | UC23 | Tái dựng số tồn kho tại cuối một ngày bất kỳ từ sổ `BienDongKho`, hiển thị nhập / xuất lũy kế, thanh mức tồn và cảnh báo dưới mức tối thiểu / tồn quá nhiều kèm lượng thiếu hoặc vượt; xuất Excel (CSV) và in báo cáo |

API nằm dưới `/api/thong-ke` (`server/src/routes/thongKe.js`), nghiệp vụ ở `server/src/services/thongKe.js`.

### Quy ước nghiệp vụ đã chọn

- **Doanh thu thực thu (UC21)** chỉ tính trên hóa đơn ở trạng thái `Đã thanh toán` theo `thoi_gian_thanh_toan`; hóa đơn hủy được đếm riêng để theo dõi. Doanh thu theo món tính trên các dòng chi tiết còn hiệu lực trước khuyến mãi.
- **Tồn kho theo thời điểm (UC23)** được cộng dồn từ `BienDongKho` với điều kiện `thoi_gian <= <ngày mốc> 23:59:59`, khớp hoàn toàn với tồn hiện tại và cho phép tra cứu ngược lại bất kỳ ngày quá khứ nào.
- **Xuất báo cáo** tạo file `.csv` có UTF-8 BOM (`client/src/lib/csv.js`) để mở thẳng bằng Excel không bị lỗi font tiếng Việt; nút **In báo cáo** dùng vùng `.print-report` khổ A4.

## Kiểm thử

Chạy trong thư mục `server` (Node 22.13 trở lên):

| Lệnh | Nội dung |
| --- | --- |
| `npm test` | 93 kịch bản nghiệp vụ trên SQLite trong bộ nhớ: 20 bán hàng (UC01–UC04), 16 đặt bàn và khách hàng (UC05–UC08), 12 kho (UC09–UC12), 15 thực đơn và khuyến mãi (UC13–UC16), 16 nhân sự, tài khoản, phân quyền (UC17–UC20), 3 thống kê báo cáo (UC21–UC23), 11 đăng nhập và bảo mật phiên. Kiểm tra luồng chính, luồng ngoại lệ và các bất biến: tồn kho luôn bằng tổng sổ biến động, tổng tiền hóa đơn và tổng phiếu nhập khớp chi tiết |
| `npm run test:e2e` | 141 kiểm tra qua HTTP thật (route, phân quyền, mã lỗi) trên SQLite trong bộ nhớ, dùng Express giả ở `testing/miniExpress.js` |
| `npm run smoke` | Cùng bộ 141 kiểm tra nhưng nhắm vào **server đang chạy** (SQLite hoặc MySQL). Tạo dữ liệu thật; chạy `npm run db:reset` để về dữ liệu mẫu |

Chưa có kiểm thử tự động cho giao diện. Hướng dẫn chạy thử trên trình duyệt: `KIEM-THU.md`.

## Khi triển khai thật

- Đặt `JWT_SECRET` (chuỗi ngẫu nhiên dài), `DEMO_LOGIN=0`, và `NODE_ENV=production` trong môi trường chạy server.
- Đổi mật khẩu của mọi tài khoản mẫu (hoặc khóa các tài khoản không dùng) trước khi mở cho người dùng.
- Chạy sau HTTPS. Token đang lưu ở `localStorage` của trình duyệt, nên cần cấu hình CSP và không chèn mã bên thứ ba vào trang.
