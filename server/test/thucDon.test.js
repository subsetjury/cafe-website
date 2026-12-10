import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from '../testing/sqliteDb.js';
import { invariants } from '../testing/invariants.js';
import * as td from '../src/services/thucDon.js';
import * as km from '../src/services/khuyenMai.js';
import { giaHienHanh } from '../src/services/pricing.js';
import { layThucDon } from '../src/services/menu.js';
import { xemTruoc, taoHoaDon } from '../src/services/hoaDon.js';

const N1 = new Date(2026, 10, 29, 9, 0, 0);      // 29/11/2026 09:00
const QL = { id: 1 };                              // Nguyễn Minh Quân, quản lý
const rejects = (p, code, status) => assert.rejects(p, (e) => {
  if (code) assert.equal(e.extra?.code, code, e.message);
  if (status) assert.equal(e.status, status, e.message);
  return true;
});
const dem = async (db, bang, dk = '1=1') => (await db.query(`SELECT COUNT(*) AS n FROM ${bang} WHERE ${dk}`))[0].n;
const monMoi = (o = {}) => ({ tenMon: 'Mocha Caramel', maNhom: 1, moTa: 'Cà phê sô cô la caramel', phongCach: 'Ý', hinhAnh: '', trangThai: 'Đang bán', ...o });
async function kpId(db, mon, size) {
  return (await db.query('SELECT kp.ma_kp FROM KhauPhan kp JOIN Mon m ON m.ma_mon = kp.ma_mon WHERE m.ten_mon = ? AND kp.ten_kp = ?', [mon, size]))[0].ma_kp;
}

// ------------------------------------------------------------------ UC13
test('UC13 danh sách món: lọc không dấu, theo nhóm, trạng thái; đánh dấu món đã phát sinh', async () => {
  const db = await createTestDb();
  const all = await td.dsMon(db);
  assert.equal(all.mon.length, 20);
  assert.ok(all.nhom.length >= 5 && all.phongCach.includes('Ý'));
  assert.deepEqual((await td.dsMon(db, { q: 'caffe latte' })).mon.map((m) => m.tenMon), ['Caffè Latte']);
  assert.ok((await td.dsMon(db, { nhom: '1' })).mon.every((m) => m.maNhom === 1));
  const ngung = (await td.dsMon(db, { trangThai: 'Ngừng bán' })).mon;
  assert.ok(ngung.every((m) => m.trangThai === 'Ngừng bán'));
  assert.equal(all.mon.find((m) => m.tenMon === 'Espresso').daPhatSinh, true);
  assert.equal((await td.dsMon(db, { q: 'không-có-món-này' })).mon.length, 0);
});

test('UC13 thêm món: chuẩn hóa dữ liệu, 4a trùng tên (kể cả khác hoa thường và dấu), kiểm tra từng trường', async () => {
  const db = await createTestDb();
  const m = await td.themMon(db, monMoi({ tenMon: '  Mocha   Caramel ', hinhAnh: 'https://example.com/a.jpg' }));
  assert.equal(m.tenMon, 'Mocha Caramel');
  assert.equal(m.soKhauPhan, 0);
  assert.equal(m.daPhatSinh, false);
  assert.equal(m.hinhAnh, 'https://example.com/a.jpg');
  assert.equal((await td.themMon(db, monMoi({ tenMon: 'Món không ảnh', phongCach: '' }))).phongCach, null);

  for (const ten of ['mocha caramel', 'ESPRESSO', 'caffe latte', 'Caffè  Latte']) await rejects(td.themMon(db, monMoi({ tenMon: ten })), 'TRUNG_TEN', 409);
  const sai = await td.themMon(db, monMoi({ tenMon: '', maNhom: '', phongCach: 'Mỹ', hinhAnh: 'ftp://x', trangThai: 'Khác', moTa: 'x'.repeat(256) })).catch((e) => e);
  assert.deepEqual(sai.extra.loi.map((l) => l.truong).sort(), ['hinhAnh', 'maNhom', 'moTa', 'phongCach', 'tenMon', 'trangThai']);
  await rejects(td.themMon(db, monMoi({ tenMon: 'Món lạ', maNhom: 999 })), 'NHOM_KHONG_TON_TAI', 400);
  assert.equal(await dem(db, 'Mon'), 22);
});

test('UC13 sửa món và đổi trạng thái: món ngừng bán không còn bán được ở UC01', async () => {
  const db = await createTestDb();
  const m = await td.themMon(db, monMoi());
  const s = await td.suaMon(db, m.maMon, monMoi({ tenMon: 'Mocha Caramel Đá', maNhom: 2, phongCach: 'Pháp', moTa: '' }));
  assert.equal(s.tenMon, 'Mocha Caramel Đá');
  assert.equal(s.maNhom, 2);
  assert.equal(s.moTa, null);
  assert.equal((await td.suaMon(db, m.maMon, monMoi({ tenMon: 'Mocha Caramel Đá', maNhom: 2 }))).maMon, m.maMon, 'giữ nguyên tên của chính mình thì không báo trùng');
  await rejects(td.suaMon(db, m.maMon, monMoi({ tenMon: 'espresso' })), 'TRUNG_TEN');
  await rejects(td.suaMon(db, 9999, monMoi()), 'KHONG_TIM_THAY', 404);

  // món có sẵn: ngừng bán thì UC01 từ chối, bán lại thì được
  const kp = await kpId(db, 'Espresso', 'M');
  assert.equal((await xemTruoc(db, { lines: [{ maKp: kp, soLuong: 1 }] }, N1)).ok, true);
  assert.equal((await td.doiTrangThaiMon(db, 1, 'Ngừng bán')).trangThai, 'Ngừng bán');
  await rejects(xemTruoc(db, { lines: [{ maKp: kp, soLuong: 1 }] }, N1), 'MON_NGUNG_BAN');
  const menu = (await layThucDon(db, N1)).flatMap((g) => g.mon);
  assert.equal(menu.find((x) => x.tenMon === 'Espresso').dangBan, false);
  await td.doiTrangThaiMon(db, 1, 'Đang bán');
  assert.equal((await xemTruoc(db, { lines: [{ maKp: kp, soLuong: 1 }] }, N1)).ok, true);
  await rejects(td.doiTrangThaiMon(db, 1, 'Hỏng'), null, 400);
});

test('UC13 4b xóa món: món đã bán hoặc đang trong khuyến mãi bị chặn, món mới xóa sạch cả khẩu phần, giá, định mức', async () => {
  const db = await createTestDb();
  const daBan = await td.xoaMon(db, 1).catch((e) => e);
  assert.equal(daBan.extra.code, 'DA_PHAT_SINH');
  assert.equal(daBan.extra.goiY, 'ngung-ban');

  const [kmMon] = await db.query(`SELECT ma_mon FROM KhuyenMai WHERE ma_mon IS NOT NULL LIMIT 1`);
  await db.query(`DELETE FROM ChiTietHoaDon WHERE ma_kp IN (SELECT ma_kp FROM KhauPhan WHERE ma_mon = ${kmMon.ma_mon})`).catch(() => {});
  const dang = await td.xoaMon(db, kmMon.ma_mon).catch((e) => e);
  assert.ok(['DANG_DUNG_TRONG_KHUYEN_MAI', 'DA_PHAT_SINH'].includes(dang.extra.code), dang.message);

  const m = await td.themMon(db, monMoi({ tenMon: 'Món thử xóa' }));
  const kp = await td.themKhauPhan(db, m.maMon, { tenKp: 'M', gia: 45000 }, QL, N1);
  await db.query('INSERT INTO DinhMuc (ma_kp, ma_nvl, so_luong) VALUES (?, 1, 0.02)', [kp.maKp]);
  assert.equal((await td.xoaMon(db, m.maMon)).message, 'Đã xóa "Món thử xóa"');
  assert.equal(await dem(db, 'Mon', `ma_mon = ${m.maMon}`), 0);
  assert.equal(await dem(db, 'KhauPhan', `ma_kp = ${kp.maKp}`), 0);
  assert.equal(await dem(db, 'GiaBan', `ma_kp = ${kp.maKp}`), 0);
  assert.equal(await dem(db, 'DinhMuc', `ma_kp = ${kp.maKp}`), 0);
  await rejects(td.xoaMon(db, m.maMon), 'KHONG_TIM_THAY', 404);
});

test('UC13 thêm nhóm món: không trùng (không phân biệt dấu), kiểm tra dữ liệu', async () => {
  const db = await createTestDb();
  const n = await td.themNhom(db, { ten: '  Món  Nhật ' });
  assert.equal(n.tenNhom, 'Món Nhật');
  assert.ok((await td.dsMon(db)).nhom.some((x) => x.tenNhom === 'Món Nhật'));
  await rejects(td.themNhom(db, { ten: 'mon nhat' }), 'TRUNG_TEN', 409);
  await rejects(td.themNhom(db, { ten: 'CÀ PHÊ' }), 'TRUNG_TEN');
  await rejects(td.themNhom(db, { ten: '' }), 'DU_LIEU_KHONG_HOP_LE', 400);
  await rejects(td.themNhom(db, { ten: 'x'.repeat(51) }), 'DU_LIEU_KHONG_HOP_LE');
});

// ------------------------------------------------------------------ UC14
test('UC14 khẩu phần: thêm (kèm giá ban đầu), 4a trùng tên, sửa', async () => {
  const db = await createTestDb();
  const m = await td.themMon(db, monMoi());
  const cs = await td.themKhauPhan(db, m.maMon, { tenKp: 'M', quyCach: 'Ly 360ml', gia: 49000 }, QL, N1);
  assert.equal(cs.tenKp, 'M');
  assert.equal(cs.gia, 49000);
  assert.equal(cs.daPhatSinh, false);
  const khongGia = await td.themKhauPhan(db, m.maMon, { tenKp: 'L' }, QL, N1);
  assert.equal(khongGia.gia, null, 'chưa có giá thì chưa bán được, UC15 sẽ đặt giá');
  assert.deepEqual((await td.dsKhauPhan(db, m.maMon, N1)).khauPhan.map((k) => k.tenKp), ['M', 'L']);

  await rejects(td.themKhauPhan(db, m.maMon, { tenKp: ' m ' }, QL, N1), 'TRUNG_TEN', 409);
  await rejects(td.themKhauPhan(db, m.maMon, { tenKp: '' }, QL, N1), 'DU_LIEU_KHONG_HOP_LE', 400);
  await rejects(td.themKhauPhan(db, m.maMon, { tenKp: 'x'.repeat(21) }, QL, N1), 'DU_LIEU_KHONG_HOP_LE');
  await rejects(td.themKhauPhan(db, m.maMon, { tenKp: 'S', gia: 0 }, QL, N1), 'DU_LIEU_KHONG_HOP_LE');
  assert.equal(await dem(db, 'KhauPhan', `ma_mon = ${m.maMon}`), 2, 'giá sai thì không tạo khẩu phần');
  await rejects(td.themKhauPhan(db, 9999, { tenKp: 'M' }, QL, N1), 'KHONG_TIM_THAY', 404);

  const s = await td.suaKhauPhan(db, cs.maKp, { tenKp: 'Lớn', quyCach: '' }, N1);
  assert.equal(s.tenKp, 'Lớn');
  assert.equal(s.quyCach, null);
  await rejects(td.suaKhauPhan(db, cs.maKp, { tenKp: 'L' }, N1), 'TRUNG_TEN');
  assert.equal((await td.suaKhauPhan(db, cs.maKp, { tenKp: 'Lớn', quyCach: 'Ly 480ml' }, N1)).quyCach, 'Ly 480ml');
});

test('UC14 4b xóa khẩu phần: đang trong hóa đơn mở hoặc đã bán thì chặn, khẩu phần mới xóa được', async () => {
  const db = await createTestDb();
  const [mo] = await db.query(`SELECT c.ma_kp FROM ChiTietHoaDon c JOIN HoaDon h ON h.ma_hd = c.ma_hd WHERE h.trang_thai = 'Chưa thanh toán' AND c.trang_thai IN ('Chờ chế biến','Đã chế biến') LIMIT 1`);
  await rejects(td.xoaKhauPhan(db, mo.ma_kp, N1), 'DANG_TRONG_HOA_DON', 409);
  const [cu] = await db.query(`SELECT c.ma_kp FROM ChiTietHoaDon c WHERE c.ma_kp NOT IN (
      SELECT c2.ma_kp FROM ChiTietHoaDon c2 JOIN HoaDon h ON h.ma_hd = c2.ma_hd WHERE h.trang_thai = 'Chưa thanh toán' AND c2.trang_thai IN ('Chờ chế biến','Đã chế biến')) LIMIT 1`);
  const e = await td.xoaKhauPhan(db, cu.ma_kp, N1).catch((x) => x);
  assert.equal(e.extra.code, 'DA_PHAT_SINH');
  assert.equal(e.extra.goiY, 'ngung-ban');

  const m = await td.themMon(db, monMoi());
  const kp = await td.themKhauPhan(db, m.maMon, { tenKp: 'M', gia: 40000 }, QL, N1);
  await td.xoaKhauPhan(db, kp.maKp, N1);
  assert.equal((await td.dsKhauPhan(db, m.maMon, N1)).khauPhan.length, 0);
  assert.equal(await dem(db, 'GiaBan', `ma_kp = ${kp.maKp}`), 0);
  await rejects(td.xoaKhauPhan(db, kp.maKp, N1), 'KHONG_TIM_THAY', 404);
});

// ------------------------------------------------------------------ UC15
test('UC15 đặt giá: hẹn ngày, giá cũ vẫn áp dụng tới hôm đó, hóa đơn đã lập không đổi giá', async () => {
  const db = await createTestDb();
  const kp = await kpId(db, 'Espresso', 'M');
  const truoc = (await giaHienHanh(db, [kp], N1)).get(kp);
  const hd = await taoHoaDon(db, { maBan: 1, lines: [{ maKp: kp, soLuong: 1 }] }, { id: 2 }, N1);
  assert.equal(hd.dong[0].donGia, truoc);

  const ls = await td.datGia(db, kp, { gia: truoc + 5000, ngayApDung: '2026-12-01' }, QL, N1);
  assert.equal(ls.lichSu[0].gia, truoc + 5000);
  assert.equal(ls.lichSu[0].trangThai, 'Hẹn áp dụng');
  assert.equal(ls.lichSu.find((l) => l.trangThai === 'Đang áp dụng').gia, truoc);
  assert.equal((await giaHienHanh(db, [kp], N1)).get(kp), truoc, 'chưa tới ngày thì giá cũ');
  const sau = new Date(2026, 11, 1, 9, 0, 0);
  assert.equal((await giaHienHanh(db, [kp], sau)).get(kp), truoc + 5000, 'tới ngày thì giá mới');
  assert.equal((await td.lichSuGia(db, kp, sau)).lichSu[0].trangThai, 'Đang áp dụng');

  const hdCu = await db.query('SELECT don_gia FROM ChiTietHoaDon WHERE ma_hd = ?', [hd.maHd]);
  assert.equal(Number(hdCu[0].don_gia), truoc, 'hóa đơn đã lập giữ giá cũ');
  const hdMoi = await taoHoaDon(db, { maBan: 3, lines: [{ maKp: kp, soLuong: 1 }] }, { id: 2 }, sau);
  assert.equal(hdMoi.dong[0].donGia, truoc + 5000, 'hóa đơn mới theo giá mới');
  await invariants(db);
});

test('UC15 4a và các quy tắc: giá sai, ngày quá khứ, trùng ngày, giá không đổi', async () => {
  const db = await createTestDb();
  const kp = await kpId(db, 'Espresso', 'M');
  const hienTai = (await giaHienHanh(db, [kp], N1)).get(kp);
  for (const gia of [0, -1, 1.5, '50.000', 'abc', '', null, 100_000_001]) await rejects(td.datGia(db, kp, { gia }, QL, N1), 'DU_LIEU_KHONG_HOP_LE', 400);
  await rejects(td.datGia(db, kp, { gia: 50000, ngayApDung: '2026-11-28' }, QL, N1), 'DU_LIEU_KHONG_HOP_LE');   // quá khứ
  await rejects(td.datGia(db, kp, { gia: 50000, ngayApDung: '2026-02-30' }, QL, N1), 'DU_LIEU_KHONG_HOP_LE');
  await rejects(td.datGia(db, kp, { gia: 50000, ngayApDung: '2028-01-01' }, QL, N1), 'DU_LIEU_KHONG_HOP_LE');
  await rejects(td.datGia(db, kp, { gia: hienTai }, QL, N1), 'KHONG_THAY_DOI', 400);
  await rejects(td.datGia(db, 9999, { gia: 50000 }, QL, N1), 'KHONG_TIM_THAY', 404);

  // đổi giá có hiệu lực ngay hôm nay
  const ls = await td.datGia(db, kp, { gia: hienTai + 1000 }, QL, N1);
  assert.equal(ls.lichSu[0].ngayApDung, '2026-11-29');
  assert.equal((await giaHienHanh(db, [kp], N1)).get(kp), hienTai + 1000);
  await rejects(td.datGia(db, kp, { gia: hienTai + 2000 }, QL, N1), 'TRUNG_NGAY', 409);                  // hôm nay đã có mức giá

  // hẹn giá tương lai rồi sửa lại cùng ngày: cập nhật chứ không thêm dòng
  await td.datGia(db, kp, { gia: 60000, ngayApDung: '2026-12-10' }, QL, N1);
  const n = await dem(db, 'GiaBan', `ma_kp = ${kp}`);
  const lai = await td.datGia(db, kp, { gia: 62000, ngayApDung: '2026-12-10' }, QL, N1);
  assert.equal(await dem(db, 'GiaBan', `ma_kp = ${kp}`), n);
  assert.equal(lai.lichSu[0].gia, 62000);
});

test('UC15 danh sách giá bán và xóa mức giá hẹn trước', async () => {
  const db = await createTestDb();
  const kp = await kpId(db, 'Americano', 'M');
  await td.datGia(db, kp, { gia: 55000, ngayApDung: '2026-12-05' }, QL, N1);
  const ds = (await td.dsGiaBan(db, N1)).flatMap((g) => g.mon).flatMap((m) => m.khauPhan);
  const k = ds.find((x) => x.maKp === kp);
  assert.deepEqual(k.giaSapToi, { gia: 55000, ngayApDung: '2026-12-05' });
  assert.ok(k.gia > 0);

  const ls = await td.lichSuGia(db, kp, N1);
  const hen = ls.lichSu.find((l) => l.trangThai === 'Hẹn áp dụng');
  const sau = await td.xoaGiaHenTruoc(db, hen.maGia, N1);
  assert.ok(!sau.lichSu.some((l) => l.trangThai === 'Hẹn áp dụng'));
  const dangAd = ls.lichSu.find((l) => l.trangThai === 'Đang áp dụng');
  await rejects(td.xoaGiaHenTruoc(db, dangAd.maGia, N1), 'GIA_DA_HIEU_LUC', 409);
  await rejects(td.xoaGiaHenTruoc(db, 99999, N1), 'KHONG_TIM_THAY', 404);
});

// ------------------------------------------------------------------ UC16
const kmMoi = (o = {}) => ({
  ten: 'Thứ Sáu vui vẻ', hinhThuc: 'Phần trăm', giaTri: 15, phamVi: 'Toàn hóa đơn', maMon: null, donToiThieu: 100000, giamToiDa: 40000,
  ngayBatDau: '2026-12-04', ngayKetThuc: '2026-12-04', trangThai: 'Đang áp dụng', ...o,
});

test('UC16 danh sách và trạng thái hiệu lực', async () => {
  const db = await createTestDb();
  const ds = await km.dsKhuyenMai(db, N1);
  assert.ok(ds.length >= 4);
  assert.ok(ds.every((k) => ['Sắp diễn ra', 'Đang hiệu lực', 'Hết hạn', 'Đã kết thúc'].includes(k.hieuLuc)));
  assert.equal(ds.find((k) => k.ten.includes('Chào hè')).hieuLuc, 'Đã kết thúc');
  assert.equal(ds.find((k) => k.ten.includes('Giáng sinh')).hieuLuc, 'Sắp diễn ra');
  assert.equal(ds.find((k) => k.ten.includes('từ 150.000đ')).hieuLuc, 'Đang hiệu lực');
});

test('UC16 tạo khuyến mãi: 4a dữ liệu sai, trùng tên, theo món', async () => {
  const db = await createTestDb();
  const k = await km.taoKhuyenMai(db, kmMoi({ xacNhan: true }), N1);
  assert.equal(k.hieuLuc, 'Sắp diễn ra');
  assert.equal(k.giaTri, 15);
  assert.equal(k.giamToiDa, 40000);

  const theoMon = await km.taoKhuyenMai(db, kmMoi({ ten: 'Giảm Espresso', hinhThuc: 'Số tiền', giaTri: 5000, phamVi: 'Theo món', maMon: 1, giamToiDa: 9999, donToiThieu: '' }), N1);
  assert.equal(theoMon.tenMon, 'Espresso');
  assert.equal(theoMon.giamToiDa, null, 'giảm tối đa chỉ dùng cho giảm phần trăm');
  assert.equal(theoMon.donToiThieu, 0);

  const loi = async (o) => (await km.taoKhuyenMai(db, kmMoi({ ten: `Thử ${Math.random()}`, ...o }), N1).catch((e) => e)).extra?.loi?.map((l) => l.truong);
  assert.deepEqual(await loi({ giaTri: 0 }), ['giaTri']);
  assert.deepEqual(await loi({ giaTri: 101 }), ['giaTri']);
  assert.deepEqual(await loi({ giaTri: 12.345 }), ['giaTri']);
  assert.deepEqual(await loi({ hinhThuc: 'Số tiền', giaTri: 1500.5 }), ['giaTri']);
  assert.deepEqual(await loi({ hinhThuc: 'Khác' }), ['hinhThuc']);
  assert.deepEqual(await loi({ phamVi: 'Theo món', maMon: null }), ['maMon']);
  assert.deepEqual(await loi({ ngayBatDau: '2026-12-10', ngayKetThuc: '2026-12-05' }), ['ngayKetThuc']);                // 4a
  assert.deepEqual(await loi({ ngayBatDau: '2026-11-01', ngayKetThuc: '2026-11-20' }), ['ngayKetThuc']);                // đã hết hạn
  assert.deepEqual(await loi({ ngayBatDau: '', ngayKetThuc: 'x' }), ['ngayBatDau', 'ngayKetThuc']);
  assert.deepEqual(await loi({ donToiThieu: -5 }), ['donToiThieu']);
  assert.deepEqual(await loi({ giamToiDa: 0 }), ['giamToiDa']);
  assert.deepEqual(await loi({ ten: '' }).then((x) => x?.includes('ten')), true);
  await rejects(km.taoKhuyenMai(db, kmMoi({ ten: 'THỨ SÁU VUI VẺ' }), N1), 'TRUNG_TEN', 409);
  await rejects(km.taoKhuyenMai(db, kmMoi({ ten: 'Món lạ', phamVi: 'Theo món', maMon: 9999 }), N1), 'MON_KHONG_TON_TAI', 400);
});

test('UC16 4b trùng thời gian cùng đối tượng: cảnh báo, quản lý xác nhận thì vẫn lưu', async () => {
  const db = await createTestDb();
  // "Giảm 10% hóa đơn từ 150.000đ" đang áp dụng 01/11 đến 31/12 cho toàn hóa đơn
  const e = await km.taoKhuyenMai(db, kmMoi({ ten: 'Trùng toàn hóa đơn' }), N1).catch((x) => x);
  assert.equal(e.extra.code, 'TRUNG_KHUYEN_MAI');
  assert.equal(e.status, 409);
  assert.ok(e.extra.trung.some((t) => /150\.000/.test(t.ten)));
  assert.equal(await dem(db, 'KhuyenMai', `ten_km = 'Trùng toàn hóa đơn'`), 0, 'chưa xác nhận thì chưa lưu');
  const ok = await km.taoKhuyenMai(db, kmMoi({ ten: 'Trùng toàn hóa đơn', xacNhan: true }), N1);
  assert.equal(ok.ten, 'Trùng toàn hóa đơn');
  // khác đối tượng (theo món) hoặc khác thời gian thì không báo
  await km.taoKhuyenMai(db, kmMoi({ ten: 'Theo món khác', phamVi: 'Theo món', maMon: 2 }), N1);
  await km.taoKhuyenMai(db, kmMoi({ ten: 'Sang năm', ngayBatDau: '2027-01-05', ngayKetThuc: '2027-01-06' }), N1);
  // chương trình đã kết thúc thì không tính là trùng
  const trongHe = await km.taoKhuyenMai(db, kmMoi({ ten: 'Đã kết thúc sẵn', trangThai: 'Đã kết thúc' }), N1);
  assert.equal(trongHe.hieuLuc, 'Đã kết thúc');
});

test('UC16 khuyến mãi ảnh hưởng đúng tới tính tiền ở UC01, và dừng khi kết thúc', async () => {
  const db = await createTestDb();
  const kp = await kpId(db, 'Espresso', 'M');
  const cu = await xemTruoc(db, { lines: [{ maKp: kp, soLuong: 4 }] }, N1);
  const k = await km.taoKhuyenMai(db, kmMoi({ ten: 'Giảm lớn', giaTri: 50, giamToiDa: '', donToiThieu: 0, ngayBatDau: '2026-11-29', ngayKetThuc: '2026-11-30', xacNhan: true }), N1);
  const moi = await xemTruoc(db, { lines: [{ maKp: kp, soLuong: 4 }] }, N1);
  assert.equal(moi.khuyenMai.maKm, k.maKm);
  assert.equal(moi.tienGiam, Math.floor(moi.tamTinh / 2));
  assert.ok(moi.tienGiam > cu.tienGiam);
  const ngoai = await xemTruoc(db, { lines: [{ maKp: kp, soLuong: 4 }] }, new Date(2026, 11, 2, 9, 0, 0));
  assert.notEqual(ngoai.khuyenMai?.maKm, k.maKm, 'ngoài thời gian áp dụng');

  const ket = await km.ketThucKhuyenMai(db, k.maKm, N1);
  assert.equal(ket.trangThai, 'Đã kết thúc');
  assert.equal(ket.hieuLuc, 'Đã kết thúc');
  assert.notEqual((await xemTruoc(db, { lines: [{ maKp: kp, soLuong: 4 }] }, N1)).khuyenMai?.maKm, k.maKm);
  await rejects(km.ketThucKhuyenMai(db, k.maKm, N1), 'DA_KET_THUC', 409);
  await rejects(km.ketThucKhuyenMai(db, 9999, N1), 'KHONG_TIM_THAY', 404);
});

test('UC16 sửa khuyến mãi: đổi nội dung, kích hoạt lại, kiểm tra như khi tạo', async () => {
  const db = await createTestDb();
  const k = await km.taoKhuyenMai(db, kmMoi({ xacNhan: true }), N1);
  const s = await km.suaKhuyenMai(db, k.maKm, kmMoi({ ten: 'Thứ Sáu đổi tên', giaTri: 20, xacNhan: true }), N1);
  assert.equal(s.ten, 'Thứ Sáu đổi tên');
  assert.equal(s.giaTri, 20);
  await rejects(km.suaKhuyenMai(db, k.maKm, kmMoi({ ten: 'Thứ Sáu đổi tên', giaTri: 150 }), N1), 'DU_LIEU_KHONG_HOP_LE', 400);
  await rejects(km.suaKhuyenMai(db, k.maKm, kmMoi({ ten: 'Chào hè 2026 - giảm 15% toàn menu' }), N1), 'TRUNG_TEN');
  await rejects(km.suaKhuyenMai(db, 9999, kmMoi(), N1), 'KHONG_TIM_THAY', 404);
  await km.ketThucKhuyenMai(db, k.maKm, N1);
  const lai = await km.suaKhuyenMai(db, k.maKm, kmMoi({ ten: 'Thứ Sáu đổi tên', giaTri: 20, trangThai: 'Đang áp dụng', xacNhan: true }), N1);
  assert.equal(lai.trangThai, 'Đang áp dụng');
  const [a] = await db.query(`SELECT COUNT(*) AS n FROM KhuyenMai WHERE ten_km = 'Thứ Sáu vui vẻ'`);
  assert.equal(a.n, 0, 'sửa chứ không tạo thêm');
});
