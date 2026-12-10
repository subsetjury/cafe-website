import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET = 'khoa-ky-dung-cho-kiem-thu-khong-dung-that-0123456789';
const { createTestDb } = await import('../testing/sqliteDb.js');
const ns = await import('../src/services/nhanSu.js');
const tk = await import('../src/services/taiKhoan.js');
const xt = await import('../src/services/xacThuc.js');

const NOW = new Date(2026, 10, 29, 9, 0, 0);        // Chủ nhật 29/11/2026 09:00
const QL = { id: 1, maTk: 1 };                       // Nguyễn Minh Quân, quản trị duy nhất trong dữ liệu mẫu
const THU_NGAN = { id: 2, maTk: 2 };                 // Trần Thị Thu Hà, không phải quản trị
const rejects = (p, code, status) => assert.rejects(p, (e) => {
  if (code) assert.equal(e.extra?.code, code, e.message);
  if (status) assert.equal(e.status, status, e.message);
  return true;
});
const dem = async (db, bang, dk = '1=1') => (await db.query(`SELECT COUNT(*) AS n FROM ${bang} WHERE ${dk}`))[0].n;
const nv = (o = {}) => ({ hoTen: 'Trịnh Văn Long', ngaySinh: '2000-05-20', sdt: '0911 222 333', diaChi: '10 Lê Lợi, Quận 1', chucVu: 'Phục vụ', ngayVaoLam: '2026-11-20', ...o });

// ------------------------------------------------------------------ UC17
test('UC17 danh sách nhân viên: tìm không dấu, lọc trạng thái và chức vụ, kèm tài khoản', async () => {
  const db = await createTestDb();
  const all = await ns.dsNhanVien(db);
  assert.equal(all.nhanVien.length, 9);
  assert.deepEqual((await ns.dsNhanVien(db, { q: 'mỹ linh' })).nhanVien.map((n) => n.hoTen), ['Đặng Thị Mỹ Linh']);
  assert.equal((await ns.dsNhanVien(db, { q: 'dang thi' })).nhanVien[0].hoTen, 'Đặng Thị Mỹ Linh');
  assert.equal((await ns.dsNhanVien(db, { q: '0903124578' })).nhanVien[0].hoTen, 'Nguyễn Minh Quân');
  assert.deepEqual((await ns.dsNhanVien(db, { trangThai: 'Đã nghỉ việc' })).nhanVien.map((n) => n.hoTen), ['Nguyễn Văn Tâm']);
  assert.ok((await ns.dsNhanVien(db, { chucVu: 'Thu ngân' })).nhanVien.every((n) => n.chucVu === 'Thu ngân'));
  assert.equal(all.nhanVien[0].taiKhoan.tenDangNhap, 'quanly.quan');
  assert.equal((await ns.dsNhanVien(db, { q: 'không-có' })).nhanVien.length, 0);
});

test('UC17 thêm nhân viên: chuẩn hóa dữ liệu, 4a trùng số điện thoại, kiểm tra từng trường', async () => {
  const db = await createTestDb();
  const n = await ns.themNhanVien(db, nv(), NOW);
  assert.equal(n.sdt, '0911222333');
  assert.equal(n.trangThai, 'Đang làm việc');
  assert.equal(n.taiKhoan, null);
  const trung = await ns.themNhanVien(db, nv({ hoTen: 'Người khác' }), NOW).catch((e) => e);
  assert.equal(trung.extra.code, 'TRUNG_SDT');
  assert.match(trung.message, /Trịnh Văn Long/);

  const sai = await ns.themNhanVien(db, { hoTen: '', sdt: '123', chucVu: 'Bảo vệ', ngaySinh: '2015-01-01', ngayVaoLam: '' }, NOW).catch((e) => e);
  assert.deepEqual(sai.extra.loi.map((l) => l.truong).sort(), ['chucVu', 'hoTen', 'ngaySinh', 'ngayVaoLam', 'sdt']);
  const loi = async (o) => (await ns.themNhanVien(db, nv({ sdt: '0922333444', ...o }), NOW).catch((e) => e)).extra.loi.map((l) => l.truong);
  assert.deepEqual(await loi({ ngaySinh: '1930-01-01' }), ['ngaySinh']);
  assert.deepEqual(await loi({ ngaySinh: '2026-02-30' }), ['ngaySinh']);
  assert.deepEqual(await loi({ ngayVaoLam: '2027-06-01' }), ['ngayVaoLam']);
  assert.deepEqual(await loi({ diaChi: 'x'.repeat(201) }), ['diaChi']);
  assert.equal((await ns.themNhanVien(db, nv({ hoTen: 'Không ngày sinh', sdt: '0955111222', ngaySinh: '', diaChi: '' }), NOW)).ngaySinh, null);
  assert.equal(await dem(db, 'NhanVien'), 11);
});

test('UC17 sửa nhân viên: giữ số của mình, 4a trùng số người khác, không đổi trạng thái', async () => {
  const db = await createTestDb();
  const s = await ns.suaNhanVien(db, 3, nv({ hoTen: 'Lê Hoàng Nam (tổ trưởng)', sdt: '0987654322', chucVu: 'Thu ngân' }), NOW);
  assert.equal(s.hoTen, 'Lê Hoàng Nam (tổ trưởng)');
  assert.equal(s.chucVu, 'Thu ngân');
  assert.equal(s.trangThai, 'Đang làm việc');
  assert.equal(s.taiKhoan.tenDangNhap, 'phucvu.nam');
  await rejects(ns.suaNhanVien(db, 3, nv({ sdt: '0903124578' }), NOW), 'TRUNG_SDT', 409);
  await rejects(ns.suaNhanVien(db, 3, nv({ hoTen: '' }), NOW), 'DU_LIEU_KHONG_HOP_LE', 400);
  await rejects(ns.suaNhanVien(db, 999, nv(), NOW), 'KHONG_TIM_THAY', 404);
});

test('UC17 cho nghỉ việc: khóa tài khoản, gỡ ca tương lai, giữ ca hôm nay; không tự nghỉ, không bỏ quản trị cuối', async () => {
  const db = await createTestDb();
  await ns.themPhanCa(db, { maNv: 3, maCa: 1, ngay: '2026-12-01' }, NOW);
  await ns.themPhanCa(db, { maNv: 3, maCa: 2, ngay: '2026-12-02' }, NOW);
  const homNay = await dem(db, 'PhanCa', `ma_nv = 3 AND ngay_lam = '2026-11-29'`);
  const r = await ns.choNghiViec(db, 3, QL, NOW);
  assert.equal(r.nhanVien.trangThai, 'Đã nghỉ việc');
  assert.equal(r.daKhoaTaiKhoan, true);
  assert.equal(r.soCaDaGo, 2);
  assert.equal(await dem(db, 'PhanCa', `ma_nv = 3 AND ngay_lam > '2026-11-29'`), 0);
  assert.equal(await dem(db, 'PhanCa', `ma_nv = 3 AND ngay_lam = '2026-11-29'`), homNay, 'ca hôm nay giữ nguyên');
  assert.equal((await tk.dsTaiKhoan(db)).find((t) => t.maNv === 3).trangThai, 'Bị khóa');
  await rejects(xt.dangNhap(db, { tenDangNhap: 'phucvu.nam', matKhau: 'Cafe@123' }, NOW), 'TAI_KHOAN_BI_KHOA', 403);
  await rejects(ns.choNghiViec(db, 3, QL, NOW), 'DA_NGHI', 409);

  await rejects(ns.choNghiViec(db, 1, QL, NOW), 'TU_NGHI_VIEC', 409);
  await rejects(ns.choNghiViec(db, 1, THU_NGAN, NOW), 'QL_CUOI_CUNG', 409);                     // quản trị duy nhất

  const lai = await ns.choLamLai(db, 3);
  assert.equal(lai.nhanVien.trangThai, 'Đang làm việc');
  assert.equal(lai.taiKhoanConKhoa, true, 'tài khoản vẫn khóa cho tới khi quản lý mở');
  await rejects(ns.choLamLai(db, 3), 'DANG_LAM', 409);
  await tk.moKhoaTaiKhoan(db, 3);
  assert.equal((await xt.dangNhap(db, { tenDangNhap: 'phucvu.nam', matKhau: 'Cafe@123' }, NOW)).user.id, 3);
});

test('UC17 4b xóa nhân viên: có ca, tài khoản hoặc giao dịch thì chặn; hồ sơ mới thì xóa được', async () => {
  const db = await createTestDb();
  const e = await ns.xoaNhanVien(db, 2).catch((x) => x);
  assert.equal(e.extra.code, 'DA_PHAT_SINH');
  assert.equal(e.extra.goiY, 'nghi-viec');
  for (const tu of ['ca làm', 'tài khoản', 'hóa đơn']) assert.match(e.message, new RegExp(tu));
  const moi = await ns.themNhanVien(db, nv(), NOW);
  assert.match((await ns.xoaNhanVien(db, moi.maNv)).message, /Đã xóa hồ sơ/);
  assert.equal(await dem(db, 'NhanVien', `ma_nv = ${moi.maNv}`), 0);
  await rejects(ns.xoaNhanVien(db, moi.maNv), 'KHONG_TIM_THAY', 404);
});

// ------------------------------------------------------------------ UC18
test('UC18 lịch tuần: 7 ngày, ca, phân công, giờ làm, cảnh báo thiếu người chỉ cho ngày từ hôm nay', async () => {
  const db = await createTestDb();
  const cu = await ns.layLichTuan(db, '2026-11-25', NOW);                    // một ngày giữa tuần, phải quy về thứ Hai 23/11
  assert.equal(cu.tuNgay, '2026-11-23');
  assert.equal(cu.denNgay, '2026-11-29');
  assert.deepEqual(cu.ngay.map((n) => n.thu), ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật']);
  assert.deepEqual(cu.ca.map((c) => c.tenCa), ['Sáng', 'Chiều', 'Tối']);
  assert.equal(cu.phanCa.length, 42);
  assert.deepEqual(cu.thieu, [], 'các ca mẫu đều đủ 2 người');
  assert.ok(cu.nhanVien.every((n) => n.hoTen) && cu.nhanVien.find((n) => n.maNv === 2).gioTuan > 30);
  assert.ok(!cu.nhanVien.some((n) => n.maNv === 8), 'chỉ nhân viên đang làm việc');

  const moi = await ns.layLichTuan(db, '2026-11-30', NOW);                   // tuần chưa có lịch
  assert.equal(moi.phanCa.length, 0);
  assert.equal(moi.thieu.length, 21, '7 ngày x 3 ca');
  const hom = await ns.layLichTuan(db, undefined, NOW);
  assert.equal(hom.tuNgay, '2026-11-23');
  await rejects(ns.layLichTuan(db, '31/12/2026', NOW), null, 400);
});

test('UC18 phân ca: 3b cảnh báo thiếu người, 3a trùng ca, giới hạn giờ, ngày đã qua, nhân viên nghỉ việc', async () => {
  const db = await createTestDb();
  const a = await ns.themPhanCa(db, { maNv: 2, maCa: 1, ngay: '2026-12-01' }, NOW);
  assert.match(a.canhBao, /Ca Sáng ngày 01\/12 mới có 1\/2/);
  const b = await ns.themPhanCa(db, { maNv: 3, maCa: 1, ngay: '2026-12-01' }, NOW);
  assert.equal(b.canhBao, null, 'đủ người thì hết cảnh báo');

  await rejects(ns.themPhanCa(db, { maNv: 2, maCa: 1, ngay: '2026-12-01' }, NOW), 'TRUNG_CA', 409);                  // 3a
  await rejects(ns.themPhanCa(db, { maNv: 2, maCa: 2, ngay: '2026-12-01' }, NOW), 'QUA_GIO_NGAY', 409);             // Sáng + Chiều = 11 giờ
  await rejects(ns.themPhanCa(db, { maNv: 2, maCa: 1, ngay: '2026-11-28' }, NOW), 'LICH_DA_QUA', 400);
  await rejects(ns.themPhanCa(db, { maNv: 8, maCa: 1, ngay: '2026-12-03' }, NOW), 'NV_DA_NGHI', 409);
  await rejects(ns.themPhanCa(db, { maNv: 999, maCa: 1, ngay: '2026-12-03' }, NOW), 'KHONG_TIM_THAY', 404);
  await rejects(ns.themPhanCa(db, { maNv: 2, maCa: 99, ngay: '2026-12-03' }, NOW), 'KHONG_TIM_THAY', 404);
  await rejects(ns.themPhanCa(db, { maNv: 2, maCa: 1, ngay: 'hôm nay' }, NOW), 'DU_LIEU_KHONG_HOP_LE', 400);
  await rejects(ns.themPhanCa(db, { maNv: '', maCa: 1, ngay: '2026-12-03' }, NOW), 'DU_LIEU_KHONG_HOP_LE');
  assert.equal(await dem(db, 'PhanCa', `ngay_lam >= '2026-12-01'`), 2, 'các lần bị từ chối không để lại dòng nào');
});

test('UC18 giới hạn giờ làm trong tuần', async () => {
  const db = await createTestDb();
  await db.query(`UPDATE CaLam SET gio_ket_thuc = '14:30:00' WHERE ten_ca = 'Sáng'`);       // ca sáng 8 giờ: 6 ngày vừa đủ 48 giờ
  for (const ngay of ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']) {
    await ns.themPhanCa(db, { maNv: 9, maCa: 1, ngay }, NOW);
  }
  const e = await ns.themPhanCa(db, { maNv: 9, maCa: 1, ngay: '2026-12-06' }, NOW).catch((x) => x);
  assert.equal(e.extra.code, 'QUA_GIO_TUAN');
  assert.match(e.message, /56 giờ trong tuần/);
  await ns.themPhanCa(db, { maNv: 9, maCa: 1, ngay: '2026-12-07' }, NOW);                  // sang tuần khác thì tính lại
});

test('UC18 gỡ ca: cảnh báo thiếu, không gỡ ca đã qua', async () => {
  const db = await createTestDb();
  const a = await ns.themPhanCa(db, { maNv: 2, maCa: 3, ngay: '2026-12-02' }, NOW);
  const b = await ns.themPhanCa(db, { maNv: 3, maCa: 3, ngay: '2026-12-02' }, NOW);
  const g = await ns.goPhanCa(db, b.maPc, NOW);
  assert.match(g.canhBao, /Ca Tối ngày 02\/12 mới có 1\/2/);
  assert.equal((await ns.goPhanCa(db, a.maPc, NOW)).canhBao, 'Ca Tối ngày 02/12 mới có 0/2 nhân viên');
  const [qua] = await db.query(`SELECT ma_pc FROM PhanCa WHERE ngay_lam < '2026-11-29' LIMIT 1`);
  await rejects(ns.goPhanCa(db, qua.ma_pc, NOW), 'LICH_DA_QUA', 400);
  await rejects(ns.goPhanCa(db, 99999, NOW), 'KHONG_TIM_THAY', 404);
});

test('UC18 sao chép tuần trước: bỏ qua ca trùng và nhân viên đã nghỉ', async () => {
  const db = await createTestDb();
  const r = await ns.saoChepTuan(db, '2026-11-30', NOW);                                    // sao chép tuần 23/11 sang tuần 30/11
  assert.equal(r.tongNguon, 42);
  assert.equal(r.daTao, 42);
  assert.equal(r.boQua.length, 0);
  assert.equal((await ns.layLichTuan(db, '2026-11-30', NOW)).thieu.length, 0);
  const lai = await ns.saoChepTuan(db, '2026-11-30', NOW);
  assert.equal(lai.daTao, 0);
  assert.equal(lai.boQua.length, 42);
  assert.ok(lai.boQua.every((b) => /đã được phân vào ca/.test(b.lyDo)));

  await db.query(`UPDATE NhanVien SET trang_thai = 'Đã nghỉ việc' WHERE ma_nv = 4`);
  const tiep = await ns.saoChepTuan(db, '2026-12-07', NOW);
  assert.ok(tiep.daTao > 0 && tiep.boQua.length > 0);
  assert.ok(tiep.boQua.every((b) => b.hoTen === 'Phạm Ngọc Anh' && /nghỉ việc/.test(b.lyDo)));
  await rejects(ns.saoChepTuan(db, 'sai', NOW), null, 400);
});

test('UC18 ca của tôi: 14 ngày tới theo thứ tự', async () => {
  const db = await createTestDb();
  await ns.themPhanCa(db, { maNv: 2, maCa: 3, ngay: '2026-12-02' }, NOW);
  await ns.themPhanCa(db, { maNv: 2, maCa: 1, ngay: '2026-12-02' }, NOW).catch(() => {});
  await ns.themPhanCa(db, { maNv: 2, maCa: 2, ngay: '2026-12-10' }, NOW);
  await ns.themPhanCa(db, { maNv: 2, maCa: 2, ngay: '2026-12-20' }, NOW);                    // ngoài 14 ngày
  const ca = await ns.caCuaToi(db, 2, NOW);
  assert.ok(ca.some((c) => c.ngay === '2026-11-29'), 'ca hôm nay có trong danh sách');
  const sau = ca.filter((c) => c.ngay > '2026-11-29');
  assert.deepEqual(sau.map((c) => [c.ngay, c.thu, c.tenCa]), [['2026-12-02', 'Thứ Tư', 'Tối'], ['2026-12-10', 'Thứ Năm', 'Chiều']]);
  assert.ok(!ca.some((c) => c.ngay === '2026-12-20'));
  assert.deepEqual(await ns.caCuaToi(db, 8, NOW), []);
});

// ------------------------------------------------------------------ UC19
test('UC19 tạo tài khoản: quyền mặc định theo vai trò, đăng nhập được, 4a các lỗi', async () => {
  const db = await createTestDb();
  assert.deepEqual(await tk.nhanVienChuaCoTaiKhoan(db), [], 'dữ liệu mẫu: ai cũng có tài khoản');
  const n = await ns.themNhanVien(db, nv({ chucVu: 'Thủ kho' }), NOW);
  assert.deepEqual((await tk.nhanVienChuaCoTaiKhoan(db)).map((x) => x.maNv), [n.maNv]);

  const t = await tk.taoTaiKhoan(db, { maNv: n.maNv, tenDangNhap: ' Kho.Long ', matKhau: 'KhoMoi2026', vaiTro: 'Kho' });
  assert.equal(t.tenDangNhap, 'kho.long');
  assert.equal(t.soQuyen, 4);
  assert.deepEqual((await xt.dangNhap(db, { tenDangNhap: 'kho.long', matKhau: 'KhoMoi2026' }, NOW)).user.ucs, [9, 10, 11, 12]);
  assert.deepEqual(await tk.nhanVienChuaCoTaiKhoan(db), []);

  const sai = await tk.taoTaiKhoan(db, { maNv: '', tenDangNhap: 'Ten Có Dấu', matKhau: '123', vaiTro: 'Khác' }).catch((e) => e);
  assert.deepEqual(sai.extra.loi.map((l) => l.truong).sort(), ['maNv', 'matKhau', 'tenDangNhap', 'vaiTro']);
  const n2 = await ns.themNhanVien(db, nv({ hoTen: 'Hà Thu', sdt: '0944555666' }), NOW);
  await rejects(tk.taoTaiKhoan(db, { maNv: n2.maNv, tenDangNhap: 'KHO.LONG', matKhau: 'MatKhau2026', vaiTro: 'Nhân viên' }), 'TRUNG_TEN_DANG_NHAP', 409);
  await rejects(tk.taoTaiKhoan(db, { maNv: n2.maNv, tenDangNhap: 'hathu', matKhau: 'hathu1234', vaiTro: 'Nhân viên' }), 'DU_LIEU_KHONG_HOP_LE', 400);  // chứa tên đăng nhập
  await rejects(tk.taoTaiKhoan(db, { maNv: n.maNv, tenDangNhap: 'khac', matKhau: 'MatKhau2026', vaiTro: 'Kho' }), 'NV_DA_CO_TAI_KHOAN', 409);
  await rejects(tk.taoTaiKhoan(db, { maNv: 8, tenDangNhap: 'tam.moi', matKhau: 'MatKhau2026', vaiTro: 'Nhân viên' }), 'NV_DA_NGHI', 409);
  await rejects(tk.taoTaiKhoan(db, { maNv: 999, tenDangNhap: 'khong.ai', matKhau: 'MatKhau2026', vaiTro: 'Nhân viên' }), 'KHONG_TIM_THAY', 404);
  assert.equal(await dem(db, 'TaiKhoan'), 10);
});

test('UC19 đặt lại mật khẩu: kiểm tra độ mạnh, mật khẩu tạm tự sinh, phiên cũ hết hiệu lực', async () => {
  const db = await createTestDb();
  const truoc = (await xt.layNguoiDung(db, 5)).pv;
  await rejects(tk.datLaiMatKhau(db, 5, { matKhau: 'yeu' }), 'DU_LIEU_KHONG_HOP_LE', 400);
  await rejects(tk.datLaiMatKhau(db, 5, { matKhau: 'kho.dat123' }), 'DU_LIEU_KHONG_HOP_LE');
  await rejects(tk.datLaiMatKhau(db, 999, { matKhau: 'MatKhauMoi9' }), 'KHONG_TIM_THAY', 404);
  assert.equal((await xt.layNguoiDung(db, 5)).pv, truoc, 'lỗi thì không đổi gì');

  const r = await tk.datLaiMatKhau(db, 5, { tuDong: true });
  assert.match(r.matKhauTam, /^[A-Za-z0-9]{10}$/);
  await rejects(xt.dangNhap(db, { tenDangNhap: 'kho.dat', matKhau: 'Cafe@123' }, NOW), 'SAI_THONG_TIN');
  assert.equal((await xt.dangNhap(db, { tenDangNhap: 'kho.dat', matKhau: r.matKhauTam }, NOW)).user.id, 5);
  const sau = await xt.layNguoiDung(db, 5);
  assert.notEqual(sau.pv, truoc, 'dấu vân tay mật khẩu đổi nên token cũ bị loại');
  assert.ok(!JSON.stringify(sau).includes('pv'), 'dấu vân tay không lộ ra JSON');
  const tay = await tk.datLaiMatKhau(db, 5, { matKhau: 'DatTay2026' });
  assert.equal(tay.matKhauTam, undefined);
});

test('UC19 khóa / mở khóa: 4b không tự khóa, không khóa quản trị cuối cùng', async () => {
  const db = await createTestDb();
  await rejects(tk.khoaTaiKhoan(db, 2, THU_NGAN), 'TU_KHOA', 409);
  const k = await tk.khoaTaiKhoan(db, 4, QL);
  assert.equal(k.trangThai, 'Bị khóa');
  await rejects(xt.dangNhap(db, { tenDangNhap: 'phucvu.anh', matKhau: 'Cafe@123' }, NOW), 'TAI_KHOAN_BI_KHOA', 403);
  assert.equal(await xt.layNguoiDung(db, 4), null, 'khóa có hiệu lực ngay với phiên đang mở');
  await rejects(tk.khoaTaiKhoan(db, 4, QL), 'DA_KHOA', 409);
  assert.equal((await tk.moKhoaTaiKhoan(db, 4)).trangThai, 'Hoạt động');
  await rejects(tk.moKhoaTaiKhoan(db, 4), 'DA_MO', 409);
  await rejects(tk.moKhoaTaiKhoan(db, 8), 'NV_DA_NGHI', 409);                               // phucvu.tam: nhân viên đã nghỉ

  await rejects(tk.khoaTaiKhoan(db, 1, THU_NGAN), 'QL_CUOI_CUNG', 409);                      // quản trị duy nhất
  await tk.luuPhanQuyen(db, 2, { quyen: [1, 2, 3, 4, 5, 6, 7, 8, 19, 20] }, QL);              // có thêm một quản trị viên
  assert.equal((await tk.khoaTaiKhoan(db, 1, THU_NGAN)).trangThai, 'Bị khóa');
  await rejects(tk.khoaTaiKhoan(db, 2, QL), 'QL_CUOI_CUNG', 409);                             // giờ Thu ngân là người cuối
  await rejects(tk.khoaTaiKhoan(db, 999, QL), 'KHONG_TIM_THAY', 404);
});

// ------------------------------------------------------------------ UC20
test('UC20 xem và lưu phân quyền: có hiệu lực ngay, đổi được vai trò', async () => {
  const db = await createTestDb();
  const x = await tk.layPhanQuyen(db, 5);
  assert.equal(x.chucNang.length, 23);
  assert.deepEqual(x.chucNang.filter((c) => c.coQuyen).map((c) => c.uc), [9, 10, 11, 12]);
  assert.equal(x.chucNang[0].maUc, 'UC01');
  assert.deepEqual(x.macDinh['Kho'], [9, 10, 11, 12]);
  assert.equal(x.taiKhoan.tenDangNhap, 'kho.dat');

  const luu = await tk.luuPhanQuyen(db, 5, { quyen: [9, 10, 11, 12, 21, 22, 23, 12], vaiTro: 'Kho' }, QL);   // trùng số 12 được bỏ
  assert.deepEqual(luu.chucNang.filter((c) => c.coQuyen).map((c) => c.uc), [9, 10, 11, 12, 21, 22, 23]);
  assert.deepEqual((await xt.layNguoiDung(db, 5)).ucs, [9, 10, 11, 12, 21, 22, 23]);
  const ds = await tk.dsTaiKhoan(db);
  assert.equal(ds.find((t) => t.maTk === 5).soQuyen, 7);
  assert.equal((await tk.luuPhanQuyen(db, 5, { quyen: [], vaiTro: 'Nhân viên' }, QL)).taiKhoan.vaiTro, 'Nhân viên');
  assert.deepEqual((await xt.layNguoiDung(db, 5)).ucs, [], 'không quyền nào vẫn được lưu');
});

test('UC20 kiểm tra dữ liệu và 4a: không tự gỡ quyền quản trị, không gỡ của quản trị cuối', async () => {
  const db = await createTestDb();
  await rejects(tk.luuPhanQuyen(db, 5, { quyen: 'tất cả' }, QL), 'DU_LIEU_KHONG_HOP_LE', 400);
  await rejects(tk.luuPhanQuyen(db, 5, {}, QL), 'DU_LIEU_KHONG_HOP_LE');
  for (const rac of [[24], [0], ['x'], [1.5], [null]]) await rejects(tk.luuPhanQuyen(db, 5, { quyen: rac }, QL), 'DU_LIEU_KHONG_HOP_LE', 400);
  await rejects(tk.luuPhanQuyen(db, 5, { quyen: [9], vaiTro: 'Chủ quán' }, QL), 'DU_LIEU_KHONG_HOP_LE');
  await rejects(tk.luuPhanQuyen(db, 999, { quyen: [1] }, QL), 'KHONG_TIM_THAY', 404);
  assert.deepEqual((await xt.layNguoiDung(db, 5)).ucs, [9, 10, 11, 12], 'lỗi thì không đổi quyền');

  const quyenQl = Array.from({ length: 23 }, (_, i) => i + 1);
  await rejects(tk.luuPhanQuyen(db, 1, { quyen: quyenQl.filter((n) => n !== 20) }, QL), 'TU_GO_QUYEN_QUAN_TRI', 409);   // tự gỡ UC20
  await rejects(tk.luuPhanQuyen(db, 1, { quyen: quyenQl.filter((n) => n !== 19) }, QL), 'TU_GO_QUYEN_QUAN_TRI');        // tự gỡ UC19
  await rejects(tk.luuPhanQuyen(db, 1, { quyen: quyenQl.filter((n) => n !== 20) }, THU_NGAN), 'QL_CUOI_CUNG', 409);      // người khác gỡ quản trị cuối
  assert.equal((await xt.layNguoiDung(db, 1)).ucs.length, 23);
  // có quản trị viên thứ hai thì gỡ được
  await tk.luuPhanQuyen(db, 2, { quyen: [19, 20] }, QL);
  await tk.luuPhanQuyen(db, 1, { quyen: quyenQl.filter((n) => n !== 20) }, THU_NGAN);
  assert.ok(!(await xt.layNguoiDung(db, 1)).ucs.includes(20));
  // quản trị viên giữ nguyên quyền của mình khi sửa các quyền khác
  await tk.luuPhanQuyen(db, 2, { quyen: [19, 20, 1, 2] }, THU_NGAN);
});
