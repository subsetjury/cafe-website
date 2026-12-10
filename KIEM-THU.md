# Chạy thử và kiểm tra

Tôi (Claude) đã kiểm thử nghiệp vụ và lớp API tự động, **chưa chạy được giao diện trên trình duyệt và chưa chạy trên MySQL thật**.
Làm theo các bước dưới đây; bước nào lỗi thì chép nguyên văn thông báo lỗi gửi lại để sửa.

## 1. Chạy nhanh (SQLite, không cần cài MySQL)

```bash
cd server && npm install && npm run dev      # lần đầu tự nạp database.sql vào server/data/cafe.sqlite
cd client && npm install && npm run dev      # mở http://localhost:5173
```

Dữ liệu được giữ giữa các lần chạy. Muốn về lại dữ liệu mẫu: `npm run db:reset` trong `server`, rồi chạy lại.

## 2. Kiểm thử tự động

Trong thư mục `server` (Node 22.13 trở lên):

```bash
npm test            # 90 kịch bản nghiệp vụ: kỳ vọng "pass 90, fail 0"
npm run test:e2e    # 136 kiểm tra qua HTTP: kỳ vọng "TẤT CẢ ĐẠT: 136 đạt, 0 lỗi"
npm run smoke       # như test:e2e nhưng nhắm vào server ĐANG CHẠY (cần npm run dev ở terminal khác)
```

`npm run smoke` tạo dữ liệu thật (hóa đơn, phiếu nhập, nguyên vật liệu, khách hàng, món, nhân viên, tài khoản có tên "Smoke test ..."); dùng `npm run db:reset` để dọn.

## 3. Danh sách kiểm tra trên trình duyệt: phân hệ Đặt bàn & Khách hàng

Đăng nhập vai trò **Nhân viên phục vụ / Thu ngân**, rồi kiểm tra lần lượt:

1. Sidebar có nhóm "Đặt bàn & Khách hàng" với 4 mục.
2. **Thêm khách hàng:** để trống họ tên hoặc nhập số điện thoại sai thì có lỗi ngay dưới từng ô. Nhập `+84 912 000 111` thì lưu thành `0912000111`. Nhập số đã có (ví dụ `0908112233`) thì báo thuộc về Nguyễn Thị Lan Anh kèm nút "Mở hồ sơ cũ".
3. Lưu thành công thì bấm "Đặt bàn cho khách này": trang Đặt bàn mở ra với khách đã được chọn sẵn.
4. **Thông tin khách hàng:** gõ "tran van" ra Trần Văn Khoa. Sửa email lưu được và danh sách bên trái cập nhật. Sửa số điện thoại thành số của người khác thì báo trùng. Gõ một cái tên không có thì hiện "Không tìm thấy khách hàng" kèm liên kết thêm mới.
5. **Đặt bàn:** chưa nhập giờ thì phần chọn bàn chỉ nhắc nhập đủ thông tin. Chọn ngày mai, 19:00 đến 20:30, 4 người thì hiện các bàn trống, bàn vừa vặn xếp trước. Mục "Các bàn không phù hợp" nêu rõ lý do từng bàn (thiếu chỗ, đã có phiếu).
6. Đổi số người thành 9: báo "Không còn bàn trống phù hợp trong khung giờ này" (4a).
7. Bấm "Xác nhận đặt bàn" khi chưa chọn bàn hoặc chưa chọn khách thì liệt kê các mục còn thiếu (5a).
8. Đặt thành công: hiện phiếu xác nhận; "In phiếu xác nhận" mở hộp thoại in chỉ có tờ phiếu.
9. Đặt lại đúng bàn và giờ đó (hoặc giờ chồng lên): bàn vừa đặt biến mất khỏi danh sách trống và nằm trong "Các bàn không phù hợp" với lý do "Đã có phiếu #...".
10. Đặt một phiếu cho **hôm nay**, giờ sau thời điểm hiện tại: sang Sơ đồ bàn thấy bàn đó "Đã đặt" kèm tên khách. Đặt cho **ngày mai** thì bàn vẫn "Trống".
11. **Sửa / hủy phiếu:** tìm theo mã, theo tên, theo số điện thoại; các nút lọc Sắp tới, Đã sử dụng, Đã hủy, Tất cả; lọc theo ngày. Sửa giờ sang khung bị phiếu khác chiếm thì báo trùng và phiếu giữ nguyên; sửa hợp lệ thì cập nhật. Hủy có hộp thoại xác nhận và lý do tùy chọn; bàn hôm nay trở về "Trống".
12. Bấm "Khách đến" ở một phiếu: sang màn Gọi món của đúng bàn đó; lập hóa đơn xong thì phiếu chuyển sang "Đã sử dụng". Phiếu đã sử dụng hoặc đã hủy chỉ còn nút "Xem phiếu".
13. Thu nhỏ cửa sổ dưới 1024px: các khối xếp dọc, bảng cuộn ngang, không tràn trang.

## 4. Danh sách kiểm tra trên trình duyệt: phân hệ Kho

Đăng nhập vai trò **Bộ phận kho**, rồi kiểm tra lần lượt:

1. Sidebar chỉ có nhóm Kho & Định mức với 4 mục. Gõ tay `/ban-hang/ban` thì thấy trang "không có quyền".
2. **Tồn kho:** 23 nguyên vật liệu; chip "Dưới mức tối thiểu (2)" lọc ra Bột matcha và Syrup đào, "Tồn quá nhiều (1)" ra Bánh croissant. Mỗi dòng có thanh mức tồn (vạch đứng là mức tối thiểu). Tìm "sữa" ra các loại sữa; gõ từ không có thì hiện "Không tìm thấy".
3. Bấm "Lịch sử" ở Cà phê Robusta: có các dòng trừ kho theo hóa đơn (số âm, màu đỏ) và dòng nhập kho (số dương).
4. Bấm "Nhập kho" ở dòng Bột matcha: sang trang Nhập kho với Bột matcha đã được chọn sẵn.
5. **Nhập kho:** chọn nhà cung cấp, thêm Bột matcha 1 kg, đơn giá 950000 thì thành tiền hiện 950.000 đ. Thử số lượng 0, đơn giá 0 hoặc 1500,5 thì báo lỗi ngay tại chỗ. Thêm trùng nguyên liệu thì báo "đã có trong phiếu".
6. Bấm "Lưu phiếu nhập" khi chưa có dòng nào: báo phiếu trống. Có dòng: hiện hộp xác nhận, lưu xong có thông báo "Nhập kho thành công", phiếu mới nằm đầu cột "Phiếu nhập gần đây"; bấm vào phiếu để xem chi tiết.
7. Nhập thêm Bánh croissant: có cảnh báo tồn vượt mức tối đa nhưng vẫn lưu được.
8. Bấm "Không thấy nguyên vật liệu? Thêm mới": thêm "Siro caramel", nó tự được chọn trong phiếu. Nút "+" cạnh nhà cung cấp thêm nhà cung cấp mới và tự chọn.
9. Quay lại Tồn kho: Bột matcha đã tăng 1 kg và hết cảnh báo dưới mức tối thiểu.
10. **Nguyên vật liệu:** thêm một tên đã có (gõ khác hoa thường) thì báo trùng. Sửa mức tối thiểu thì lưu được. Bấm "Xóa" ở Cà phê Robusta: báo không xóa được (có trong định mức, còn tồn) và xuất hiện nút "Chuyển sang Ngừng sử dụng". Bấm nút đó, bật "Hiện cả nguyên liệu đã ngừng sử dụng" để thấy; đăng nhập nhân viên, các món dùng Robusta báo "Hết nguyên liệu" ở màn Gọi món. Sửa lại thành "Đang sử dụng" để trả về.
11. **Định mức:** chọn Espresso (M), sửa số lượng: hiện "Có thay đổi chưa lưu"; "Hoàn tác" khôi phục ngay. Nhập số lượng 0 rồi Lưu thì báo lỗi. Đang sửa dở mà chọn khẩu phần khác thì có hỏi xác nhận. Bỏ hết các dòng thì hiện cảnh báo vàng.
12. Lưu một định mức mới, rồi đăng nhập nhân viên mở Gọi món: số "Còn N phần" của món đó đổi theo.
13. Thu nhỏ cửa sổ dưới 1024px: bố cục xếp dọc, bảng cuộn ngang, không tràn trang.

## 5. Danh sách kiểm tra trên trình duyệt: đăng nhập, Thực đơn & Khuyến mãi, Nhân sự & Phân quyền

Tài khoản mẫu: `quanly.quan`, mật khẩu chung `Cafe@123`. Nên mở thêm một cửa sổ ẩn danh để thử phiên thứ hai.

**Đăng nhập**

1. Mở trang: có ô tên đăng nhập và mật khẩu. Nhập sai mật khẩu thì báo "Tên đăng nhập hoặc mật khẩu không đúng". Đăng nhập `quanly.quan` thì vào được và Sidebar có đủ các nhóm (Quản lý có cả 23 quyền trong dữ liệu mẫu).
2. Đăng nhập `phucvu.tam` (đã nghỉ việc): báo tài khoản bị khóa. Nhập sai 5 lần một tên thì lần tiếp theo báo "Đăng nhập sai quá nhiều lần".
3. Phần "Xem thử nhanh theo vai trò" có 3 thẻ, bấm là vào luôn.
4. Cuối Sidebar có "Đổi mật khẩu" và "Đăng xuất". Đổi mật khẩu: sai mật khẩu cũ, mật khẩu mới quá yếu, hai lần nhập không khớp đều báo lỗi; đổi đúng thì vẫn ở lại trong hệ thống.
5. Trang chủ có khối "Ca làm của bạn".

**Thực đơn & Khuyến mãi** (đăng nhập `quanly.quan`)

6. *Quản lý món:* thêm món mới; thử thêm lại cùng tên nhưng khác hoa thường hoặc bỏ dấu thì báo trùng; dán đường dẫn ảnh thì có ảnh xem trước; "Thêm nhóm mới" ngay trong form. Bấm "Ngừng bán" một món, đăng nhập nhân viên mở Gọi món thì món đó không còn bán được. Xóa một món đã bán (ví dụ Espresso) thì báo không xóa được và có nút "Chuyển sang Ngừng bán".
7. *Khẩu phần:* chọn món mới, thêm khẩu phần M kèm giá; thêm lại "m" thì báo trùng; xóa khẩu phần vừa thêm.
8. *Cập nhật giá bán:* chọn một khẩu phần, nhập giá 0 thì báo lỗi; đặt giá mới áp dụng từ ngày mai thì lịch sử có dòng "Hẹn áp dụng" và hộp xác nhận hiện đúng giá cũ, giá mới; bỏ mức hẹn bằng biểu tượng thùng rác.
9. *Khuyến mãi:* tạo chương trình "Toàn hóa đơn" trùng thời gian với "Giảm 10% hóa đơn từ 150.000đ" thì hiện khung vàng với hai nút "Quay lại chỉnh" và "Vẫn lưu". Chọn ngày kết thúc trước ngày bắt đầu thì báo lỗi dưới ô. "Kết thúc" một chương trình thì nó chuyển sang nhóm "Đã hết".

**Nhân sự & Phân quyền**

10. *Hồ sơ nhân viên:* thêm một nhân viên; thêm lại cùng số điện thoại thì báo trùng kèm tên người đang dùng số đó. "Cho nghỉ việc" một nhân viên có tài khoản: hộp thoại nêu rõ hệ quả (khóa tài khoản, gỡ ca từ ngày mai). Xóa một nhân viên đã làm việc thì báo không xóa được và có nút chuyển sang "Cho nghỉ việc". Tự cho mình nghỉ việc thì bị từ chối.
11. *Phân ca:* chuyển sang tuần sau: mọi ô đều có nhãn "Thiếu". Thêm một nhân viên vào ca thì thông báo "mới có 1/2"; thêm đủ hai người thì nhãn biến mất. Thêm lại cùng người vào cùng ca thì báo trùng; thêm người đó vào ca thứ hai trong cùng ngày thì báo vượt giới hạn giờ. Các ô của ngày đã qua bị mờ và không có nút thêm hoặc gỡ. "Sao chép từ tuần trước" thêm các ca và liệt kê ca bị bỏ qua.
12. *Tài khoản:* tạo tài khoản cho nhân viên mới (gợi ý tên đăng nhập, nút "Sinh ngẫu nhiên"), hộp kết quả hiện tên và mật khẩu để chép. Đăng nhập thử ở cửa sổ ẩn danh. Quay lại "Đặt lại mật khẩu" bằng mật khẩu tự sinh: cửa sổ ẩn danh bị đăng xuất và hiện thông báo ở trang đăng nhập. "Khóa" tài khoản đó thì phiên cũng bị đăng xuất ngay. Thử tự khóa tài khoản của mình thì bị từ chối.
13. *Phân quyền:* chọn tài khoản vừa tạo, tích thêm một chức năng rồi lưu; ở cửa sổ ẩn danh, tải lại trang thì Sidebar có thêm mục mới. Thử tự gỡ quyền UC20 của `quanly.quan` thì báo không được. Nút "Đặt theo quyền mặc định" trả về tập quyền của vai trò.
14. Thu nhỏ cửa sổ dưới 1024px: các khối xếp dọc, lưới phân ca cuộn ngang, không tràn trang.

## 6. Dùng MySQL (tùy chọn)

```bash
mysql --version                       # cần MySQL 8.0.16 trở lên (bản cũ hơn bỏ qua CHECK, không báo lỗi)
mysql -u root -p --default-character-set=utf8mb4 -e "source database.sql"
```

Trong `server/.env` đặt `DB_CLIENT=mysql`, `DB_USER`, `DB_PASSWORD`, rồi `npm run dev` và `npm run smoke`.
Dùng lệnh `source` như trên, không dùng `< database.sql` trong PowerShell (dễ hỏng tiếng Việt).

## 7. Lỗi thường gặp

| Triệu chứng | Nguyên nhân và cách xử lý |
| --- | --- |
| Giao diện báo "Không kết nối được máy chủ" | API chưa chạy hoặc sai cổng (đổi `PORT` thì sửa cả proxy trong `client/vite.config.js`) |
| Đăng nhập báo hết phiên liên tục sau khi khởi động lại server | Chưa đặt `JWT_SECRET` và không ghi được `server/data/jwt.secret`; đặt `JWT_SECRET` trong `server/.env` |
| Không tải được `node:sqlite` | Cần Node 22.5 trở lên, hoặc đặt `DB_CLIENT=mysql` |
| Dữ liệu mẫu không khớp mô tả trong hướng dẫn | File SQLite cũ còn lại sau khi thử nghiệm: chạy `npm run db:reset` |
| `ER_ACCESS_DENIED_ERROR`, `ECONNREFUSED 3306` (MySQL) | Sai `DB_USER` / `DB_PASSWORD` hoặc MySQL chưa chạy |
| Chữ tiếng Việt thành `?` (MySQL) | Nạp lại bằng lệnh `source` ở mục 6 |
| Lỗi ở các dòng `CREATE TRIGGER` / `DELIMITER` (MySQL) | Công cụ như phpMyAdmin không hiểu `DELIMITER`; dùng mysql CLI hoặc Workbench. Ứng dụng vẫn chạy nếu bỏ 3 trigger cuối file |
| `npm test` báo sai phiên bản Node | Cần Node 22.13 trở lên cho bộ test |

## 8. Khi gửi lỗi cho tôi

Gửi kèm: (1) bước đang làm, (2) thông báo lỗi nguyên văn từ terminal hoặc Console (F12) của trình duyệt,
(3) kết quả `npm run smoke` nếu có.
