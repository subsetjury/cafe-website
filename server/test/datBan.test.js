import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from '../testing/sqliteDb.js';
import { invariants } from '../testing/invariants.js';
import * as d from '../src/services/datBan.js';
import { danhSachBan } from '../src/services/ban.js';
import { taoHoaDon } from '../src/services/hoaDon.js';

const N1 = new Date(2026, 10, 28, 12, 0, 0);   // 28/11/2026 12:00, trước các phiếu đặt tối hôm đó
const N2 = new Date(2026, 10, 29, 9, 0, 0);    // 29/11/2026 09:00, sau khi các phiếu mẫu đã qua giờ
const NV = { id: 2 };
const HOM_NAY = '2026-11-28';
const NGAY_SAU = '2026-12-05';

const rejects = (p, code, status) => assert.rejects(p, (e) => {
  if (code) assert.equal(e.extra?.code, code, e.message);
  if (status) assert.equal(e.status, status, e.message);
  return true;
});
const dem = async (db, bang) => (await db.query(`SELECT COUNT(*) AS n FROM ${bang}`))[0].n;
const banTT = async (db, id) => (await db.query('SELECT trang_thai AS t FROM Ban WHERE ma_ban = ?', [id]))[0].t;
const phieu = (o = {}) => ({ maKh: 5, maBan: 3, ngay: HOM_NAY, gioDen: '18:00', gioHet: '19:30', soNguoi: 3, ...o });

async function khongTrungLich(db) {
  const xung = await db.query(
    `SELECT a.ma_phieu FROM PhieuDatBan a JOIN PhieuDatBan b
       ON a.ma_ban = b.ma_ban AND a.ma_phieu < b.ma_phieu AND a.trang_thai = 'Đã đặt' AND b.trang_thai = 'Đã đặt'
      AND a.thoi_gian_den < b.thoi_gian_het AND a.thoi_gian_het > b.thoi_gian_den`);
  assert.deepEqual(xung, [], 'có hai phiếu đặt trùng lịch trên cùng một bàn');
}

// ------------------------------------------------------------------ UC07 / UC08
test('tìm khách hàng: không cần dấu, theo số điện thoại (kể cả +84), để trống thì lấy khách mới nhất', async () => {
  const db = await createTestDb();
  assert.deepEqual((await d.timKhachHang(db, 'tran van')).khach.map((k) => k.hoTen), ['Trần Văn Khoa']);
  assert.deepEqual((await d.timKhachHang(db, 'DO QUANG')).khach.map((k) => k.hoTen), ['Đỗ Quang Vinh']);
  assert.equal((await d.timKhachHang(db, '0918')).khach[0].hoTen, 'Trần Văn Khoa');
  assert.equal((await d.timKhachHang(db, '+84 918 223 344')).khach[0].hoTen, 'Trần Văn Khoa');
  assert.equal((await d.timKhachHang(db, 'khong-co-ai')).tong, 0);
  const moiNhat = await d.timKhachHang(db, '', 3);
  assert.equal(moiNhat.khach.length, 3);
  assert.ok(moiNhat.khach[0].maKh > moiNhat.khach[2].maKh);
});

test('UC07 thêm khách hàng: chuẩn hóa dữ liệu, 4a trùng số điện thoại, 4b dữ liệu sai', async () => {
  const db = await createTestDb();
  const k = await d.themKhachHang(db, { hoTen: '  Nguyễn   Văn  An ', sdt: '+84 912 111 222', email: ' an@example.com ' }, N1);
  assert.equal(k.hoTen, 'Nguyễn Văn An');
  assert.equal(k.sdt, '0912111222');
  assert.equal(k.email, 'an@example.com');
  assert.equal((await d.themKhachHang(db, { hoTen: 'Không email', sdt: '0933 444 555' }, N1)).email, null);

  const trung = await d.themKhachHang(db, { hoTen: 'Người khác', sdt: '0912.111.222' }, N1).catch((e) => e);
  assert.equal(trung.extra.code, 'TRUNG_SDT');
  assert.equal(trung.extra.khachCu.maKh, k.maKh, 'gợi ý mở hồ sơ cũ');

  const n = await dem(db, 'KhachHang');
  const sai = await d.themKhachHang(db, { hoTen: '', sdt: '12345', email: 'khong-hop-le' }, N1).catch((e) => e);
  assert.equal(sai.extra.code, 'DU_LIEU_KHONG_HOP_LE');
  assert.deepEqual(sai.extra.loi.map((l) => l.truong).sort(), ['email', 'hoTen', 'sdt']);
  await rejects(d.themKhachHang(db, { hoTen: 'A', sdt: '' }, N1), 'DU_LIEU_KHONG_HOP_LE', 400);
  await rejects(d.themKhachHang(db, { hoTen: 'A'.repeat(101), sdt: '0912000111' }, N1), 'DU_LIEU_KHONG_HOP_LE');
  assert.equal(await dem(db, 'KhachHang'), n, 'lỗi thì không thêm hồ sơ nào');
});

test('UC08 cập nhật khách hàng: giữ số của chính mình, 4a trùng số người khác, 1a không tìm thấy', async () => {
  const db = await createTestDb();
  const ct = await d.chiTietKhachHang(db, 1, N2);
  assert.equal(ct.khach.hoTen, 'Nguyễn Thị Lan Anh');
  assert.ok(ct.soPhieuDat >= 1);
  assert.ok(ct.soHoaDon >= 1 && ct.tongChiTieu > 0);

  const sua = await d.suaKhachHang(db, 1, { hoTen: 'Nguyễn Thị Lan Anh (VIP)', sdt: ct.khach.sdt, email: '' }, N2);
  assert.equal(sua.khach.hoTen, 'Nguyễn Thị Lan Anh (VIP)');
  assert.equal(sua.khach.email, null);
  const sdtKhac = (await d.chiTietKhachHang(db, 2)).khach.sdt;
  await rejects(d.suaKhachHang(db, 1, { hoTen: 'X', sdt: sdtKhac }, N2), 'TRUNG_SDT', 409);
  assert.equal((await d.chiTietKhachHang(db, 1)).khach.sdt, ct.khach.sdt, 'sửa lỗi thì giữ nguyên');
  await rejects(d.suaKhachHang(db, 1, { hoTen: 'X', sdt: '999' }, N2), 'DU_LIEU_KHONG_HOP_LE');
  await rejects(d.suaKhachHang(db, 9999, { hoTen: 'X', sdt: '0900000000' }, N2), 'KHONG_TIM_THAY', 404);
  await rejects(d.chiTietKhachHang(db, 9999), 'KHONG_TIM_THAY', 404);
});

// ------------------------------------------------------------------ UC05: bàn trống
test('UC05 tìm bàn trống: đủ chỗ, không trùng lịch, bàn vừa vặn lên trước', async () => {
  const db = await createTestDb();
  const q = { ngay: HOM_NAY, gioDen: '19:30', gioHet: '21:00', soNguoi: 4 };
  const r = await d.timBanTrong(db, q, N1);
  const ten = (x) => x.map((b) => b.tenBan);
  assert.ok(!ten(r.ban).includes('Bàn 09'), 'Bàn 09 có phiếu #4 từ 19:00 đến 21:00');
  assert.ok(!ten(r.ban).includes('Bàn 12'), 'Bàn 12 có phiếu #5 từ 20:30');
  assert.ok(!ten(r.ban).includes('Bàn 01'), 'Bàn 01 chỉ 2 chỗ');
  assert.match(r.khongPhuHop.find((b) => b.tenBan === 'Bàn 09').lyDo, /phiếu #4 từ 19:00 đến 21:00/);
  assert.match(r.khongPhuHop.find((b) => b.tenBan === 'Bàn 01').lyDo, /2 chỗ/);
  const suc = r.ban.map((b) => b.sucChua);
  assert.deepEqual(suc, [...suc].sort((a, b) => a - b), 'bàn nhỏ vừa đủ lên trước');
  assert.equal(r.hetBan, false);
  // hai khung giờ chỉ chạm nhau (21:00) thì không coi là trùng
  assert.ok((await d.timBanTrong(db, { ...q, gioDen: '21:00', gioHet: '22:00', soNguoi: 5 }, N1)).ban.some((b) => b.tenBan === 'Bàn 09'));
  // 4a: không bàn nào chứa nổi 9 người
  const het = await d.timBanTrong(db, { ...q, soNguoi: 9 }, N1);
  assert.equal(het.hetBan, true);
  assert.deepEqual(het.ban, []);
});

test('UC05 bàn đang có khách chưa trống trong 2 giờ tới', async () => {
  const db = await createTestDb();
  const N = new Date(2026, 10, 28, 17, 30, 0); // lúc này Bàn 02, 07, 08, 11 đang có hóa đơn
  const sap = await d.timBanTrong(db, { ngay: HOM_NAY, gioDen: '18:00', gioHet: '19:00', soNguoi: 2 }, N);
  assert.match(sap.khongPhuHop.find((b) => b.tenBan === 'Bàn 02').lyDo, /Đang có khách/);
  const xa = await d.timBanTrong(db, { ngay: HOM_NAY, gioDen: '20:00', gioHet: '21:30', soNguoi: 2 }, N);
  assert.ok(xa.ban.some((b) => b.tenBan === 'Bàn 02'), 'sau 2 giờ thì coi như đã trống');
  await rejects(d.taoPhieuDat(await createTestDb(), phieu({ maBan: 2, gioDen: '18:00', gioHet: '19:00', soNguoi: 2 }), NV, N), 'BAN_DANG_CO_KHACH');
});

test('UC05 5a kiểm tra thông tin: báo đủ các lỗi một lượt', async () => {
  const db = await createTestDb();
  const loi = async (q, now = N1) => (await d.timBanTrong(db, q, now).catch((e) => e)).extra.loi.map((l) => l.truong);
  assert.deepEqual((await loi({})).sort(), ['gioDen', 'gioHet', 'ngay', 'soNguoi']);
  assert.deepEqual(await loi({ ngay: HOM_NAY, gioDen: '19:00', gioHet: '18:00', soNguoi: 2 }), ['gioHet']);       // kết thúc trước bắt đầu
  assert.deepEqual(await loi({ ngay: HOM_NAY, gioDen: '10:00', gioHet: '11:00', soNguoi: 2 }), ['gioDen']);       // đã qua (12:00)
  assert.deepEqual(await loi({ ngay: NGAY_SAU, gioDen: '10:00', gioHet: '17:00', soNguoi: 2 }), ['gioHet']);      // dài hơn 6 giờ
  assert.deepEqual(await loi({ ngay: NGAY_SAU, gioDen: '05:00', gioHet: '07:00', soNguoi: 2 }), ['gioDen']);      // chưa mở cửa
  assert.deepEqual(await loi({ ngay: NGAY_SAU, gioDen: '21:00', gioHet: '23:30', soNguoi: 2 }), ['gioHet']);      // quá giờ đóng cửa
  assert.deepEqual(await loi({ ngay: '2027-03-01', gioDen: '10:00', gioHet: '11:00', soNguoi: 2 }), ['ngay']);    // quá 60 ngày
  assert.deepEqual(await loi({ ngay: '2026-02-30', gioDen: '10:00', gioHet: '11:00', soNguoi: 2 }), ['ngay']);
  assert.deepEqual(await loi({ ngay: NGAY_SAU, gioDen: '25:00', gioHet: '11:00', soNguoi: 2 }), ['gioDen']);
  assert.deepEqual(await loi({ ngay: NGAY_SAU, gioDen: '10:00', gioHet: '11:00', soNguoi: 0 }), ['soNguoi']);
  assert.deepEqual(await loi({ ngay: NGAY_SAU, gioDen: '10:00', gioHet: '11:00', soNguoi: 2.5 }), ['soNguoi']);
  assert.deepEqual(await loi({ ngay: NGAY_SAU, gioDen: '10:00', gioHet: '11:00', soNguoi: 51 }), ['soNguoi']);
});

// ------------------------------------------------------------------ UC05: tạo phiếu
test('UC05 tạo phiếu: trong ngày thì giữ bàn "Đã đặt", ngày khác thì bàn vẫn bán được', async () => {
  const db = await createTestDb();
  const p = await d.taoPhieuDat(db, phieu({ ghiChu: 'Cần ghế trẻ em' }), NV, N1);
  assert.equal(p.trangThai, 'Đã đặt');
  assert.equal(p.ban.tenBan, 'Bàn 03');
  assert.equal(p.khach.hoTen, 'Võ Thị Hồng Nhung');
  assert.equal(p.thoiGianDen, '2026-11-28 18:00:00');
  assert.equal(p.cuaHang.ten, 'Quán Café Nhóm 8');
  assert.equal(await banTT(db, 3), 'Đã đặt');
  const map = (await danhSachBan(db)).find((b) => b.maBan === 3);
  assert.equal(map.trangThai, 'Đã đặt');
  assert.equal(map.phieuDat.tenKhach, 'Võ Thị Hồng Nhung', 'sơ đồ bàn (UC03) thấy phiếu mới');

  const sau = await d.taoPhieuDat(db, phieu({ maBan: 4, ngay: NGAY_SAU }), NV, N1);
  assert.equal(sau.trangThai, 'Đã đặt');
  assert.equal(await banTT(db, 4), 'Trống');
  await khongTrungLich(db);
  await invariants(db);
});

test('UC05 4a: trùng lịch, thiếu chỗ, không tồn tại đều bị từ chối và không để lại dữ liệu', async () => {
  const db = await createTestDb();
  const n = await dem(db, 'PhieuDatBan');
  await rejects(d.taoPhieuDat(db, phieu({ maBan: 9, gioDen: '20:00', gioHet: '22:00', soNguoi: 4 }), NV, N1), 'TRUNG_LICH', 409);   // phiếu #4 19:00-21:00
  await rejects(d.taoPhieuDat(db, phieu({ maBan: 9, gioDen: '18:00', gioHet: '19:01', soNguoi: 4 }), NV, N1), 'TRUNG_LICH');
  await rejects(d.taoPhieuDat(db, phieu({ maBan: 1, soNguoi: 3 }), NV, N1), 'KHONG_DU_CHO', 409);                                    // bàn 2 chỗ
  await rejects(d.taoPhieuDat(db, phieu({ maKh: 9999 }), NV, N1), 'KHACH_CHUA_CO', 400);
  await rejects(d.taoPhieuDat(db, phieu({ maBan: 9999 }), NV, N1), null, 404);
  await rejects(d.taoPhieuDat(db, { maKh: 5 }, NV, N1), 'DU_LIEU_KHONG_HOP_LE', 400);                                               // 5a
  const thieu = await d.taoPhieuDat(db, { ngay: HOM_NAY }, NV, N1).catch((e) => e);
  assert.deepEqual(thieu.extra.loi.map((l) => l.truong).sort(), ['gioDen', 'gioHet', 'maBan', 'maKh', 'soNguoi']);
  assert.equal(await dem(db, 'PhieuDatBan'), n);
  // liền kề vẫn được
  await d.taoPhieuDat(db, phieu({ maBan: 9, gioDen: '21:00', gioHet: '22:00', soNguoi: 4 }), NV, N1);
  await khongTrungLich(db);
});

test('UC05 hai nhân viên cùng đặt một bàn một giờ: chỉ một phiếu được lưu', async () => {
  const db = await createTestDb();
  const kq = await Promise.allSettled([
    d.taoPhieuDat(db, phieu({ maKh: 1 }), NV, N1),
    d.taoPhieuDat(db, phieu({ maKh: 2 }), NV, N1),
  ]);
  assert.equal(kq.filter((k) => k.status === 'fulfilled').length, 1);
  assert.equal(kq.find((k) => k.status === 'rejected').reason.extra.code, 'TRUNG_LICH');
  await khongTrungLich(db);
});

// ------------------------------------------------------------------ UC06
test('UC06 tìm phiếu: theo mã, tên, số điện thoại, trạng thái, ngày; đánh dấu quá giờ', async () => {
  const db = await createTestDb();
  const tatCa = await d.dsPhieuDat(db, {}, N2);
  assert.ok(tatCa.tong >= 5);
  assert.deepEqual((await d.dsPhieuDat(db, { q: '4' }, N2)).phieu.map((p) => p.maPhieu).includes(4), true, 'theo mã phiếu');
  assert.ok((await d.dsPhieuDat(db, { q: 'tran van' }, N2)).phieu.every((p) => p.khach.hoTen === 'Trần Văn Khoa'));
  assert.ok((await d.dsPhieuDat(db, { q: '0918223344' }, N2)).phieu.length >= 1);
  const daDat = await d.dsPhieuDat(db, { trangThai: 'Đã đặt' }, N2);
  assert.ok(daDat.phieu.every((p) => p.trangThai === 'Đã đặt'));
  const gio = daDat.phieu.map((p) => p.thoiGianDen);
  assert.deepEqual(gio, [...gio].sort(), 'phiếu sắp tới xếp theo giờ tăng dần');
  assert.equal((await d.dsPhieuDat(db, { ngay: '2026-11-21' }, N2)).phieu.length, 1);
  assert.equal((await d.dsPhieuDat(db, { q: 'không có ai' }, N2)).tong, 0);                       // 1a
  assert.equal((await d.dsPhieuDat(db, { trangThai: 'Đã đặt' }, N2)).phieu.find((p) => p.maPhieu === 4).quaGio, true);
  assert.equal((await d.dsPhieuDat(db, { trangThai: 'Đã đặt' }, N1)).phieu.find((p) => p.maPhieu === 4).quaGio, false);
  await rejects(d.dsPhieuDat(db, { trangThai: 'Sai' }, N2), null, 400);
  await rejects(d.dsPhieuDat(db, { ngay: '31/12/2026' }, N2), null, 400);
});

test('UC06 sửa phiếu: đổi giờ, bàn, số người; 4a không còn trống thì giữ nguyên', async () => {
  const db = await createTestDb();
  const p = await d.taoPhieuDat(db, phieu({ ngay: NGAY_SAU, maBan: 3, gioDen: '18:00', gioHet: '19:00', soNguoi: 3 }), NV, N1);
  const khac = await d.taoPhieuDat(db, phieu({ ngay: NGAY_SAU, maBan: 4, gioDen: '18:00', gioHet: '20:00', soNguoi: 2, maKh: 6 }), NV, N1);

  const s = await d.suaPhieuDat(db, p.maPhieu, { gioDen: '17:00', gioHet: '18:30', soNguoi: 4, ghiChu: 'Đổi giờ' }, N1);
  assert.equal(s.thoiGianDen, '2026-12-05 17:00:00');
  assert.equal(s.soNguoi, 4);
  assert.equal(s.ghiChu, 'Đổi giờ');
  assert.equal(s.khach.maKh, 5, 'không đổi khách');
  await d.suaPhieuDat(db, p.maPhieu, { ghiChu: 'Chỉ sửa ghi chú' }, N1);                       // tự trùng với chính mình thì không sao

  await rejects(d.suaPhieuDat(db, p.maPhieu, { maBan: 4 }, N1), 'TRUNG_LICH', 409);           // bàn 04 đã có phiếu 18:00-20:00, chồng lên 17:00-18:30
  await rejects(d.suaPhieuDat(db, p.maPhieu, { soNguoi: 6 }, N1), 'KHONG_DU_CHO');
  await rejects(d.suaPhieuDat(db, p.maPhieu, { gioDen: '19:00', gioHet: '18:00' }, N1), 'DU_LIEU_KHONG_HOP_LE');
  const sau = await d.chiTietPhieu(db, p.maPhieu, N1);
  assert.equal(sau.ban.maBan, 3);
  assert.equal(sau.ghiChu, 'Chỉ sửa ghi chú');
  assert.equal(khac.ban.maBan, 4);

  const doiBan = await d.suaPhieuDat(db, p.maPhieu, { maBan: 5 }, N1);
  assert.equal(doiBan.ban.maBan, 5);
  await khongTrungLich(db);
});

test('UC06 sửa phiếu trong ngày chuyển trạng thái bàn đúng: bàn cũ được giải phóng, bàn mới được giữ', async () => {
  const db = await createTestDb();
  const p = await d.taoPhieuDat(db, phieu({ maBan: 3 }), NV, N1);
  assert.equal(await banTT(db, 3), 'Đã đặt');
  await d.suaPhieuDat(db, p.maPhieu, { maBan: 4 }, N1);
  assert.equal(await banTT(db, 3), 'Trống');
  assert.equal(await banTT(db, 4), 'Đã đặt');
  await d.suaPhieuDat(db, p.maPhieu, { ngay: NGAY_SAU }, N1);                                  // dời sang ngày khác thì không còn giữ bàn
  assert.equal(await banTT(db, 4), 'Trống');
});

test('UC06 4b / 1a: phiếu đã sử dụng hoặc đã hủy không sửa được, không tìm thấy', async () => {
  const db = await createTestDb();
  await rejects(d.suaPhieuDat(db, 1, { soNguoi: 2 }, N2), 'DA_SU_DUNG', 409);   // phiếu mẫu #1 đã sử dụng
  await rejects(d.huyPhieuDat(db, 3, {}, N2), 'DA_SU_DUNG', 409);               // phiếu mẫu #3 đã sử dụng
  await rejects(d.suaPhieuDat(db, 2, { soNguoi: 2 }, N2), 'DA_HUY', 409);       // phiếu mẫu #2 đã hủy
  await rejects(d.huyPhieuDat(db, 2, {}, N2), 'DA_HUY');
  await rejects(d.suaPhieuDat(db, 9999, {}, N2), 'KHONG_TIM_THAY', 404);
  await rejects(d.huyPhieuDat(db, 9999, {}, N2), 'KHONG_TIM_THAY', 404);
  await rejects(d.nhanBan(db, 1, N2), 'DA_SU_DUNG');
});

test('UC06 sửa ghi chú phiếu đã qua giờ vẫn được (không bắt chọn lại giờ)', async () => {
  const db = await createTestDb();
  const s = await d.suaPhieuDat(db, 4, { ghiChu: 'Khách báo đến muộn' }, N2);               // phiếu mẫu #4 đã qua giờ (28/11 19:00)
  assert.equal(s.ghiChu, 'Khách báo đến muộn');
  assert.equal(s.quaGio, true);
});

test('UC06 hủy phiếu: ghi lý do, giải phóng bàn nếu không còn phiếu nào giữ', async () => {
  const db = await createTestDb();
  const a = await d.taoPhieuDat(db, phieu({ maBan: 3, gioDen: '18:00', gioHet: '19:00' }), NV, N1);
  const b = await d.taoPhieuDat(db, phieu({ maBan: 3, gioDen: '20:00', gioHet: '21:00', maKh: 6 }), NV, N1);
  const h = await d.huyPhieuDat(db, a.maPhieu, { lyDo: 'Khách bận' }, N1);
  assert.equal(h.trangThai, 'Đã hủy');
  assert.match(h.ghiChu, /Hủy: Khách bận/);
  assert.equal(await banTT(db, 3), 'Đã đặt', 'vẫn còn phiếu thứ hai trong ngày');
  await d.huyPhieuDat(db, b.maPhieu, {}, N1);
  assert.equal(await banTT(db, 3), 'Trống');
  await rejects(d.huyPhieuDat(db, a.maPhieu, {}, N1), 'DA_HUY');
  // bàn đã hủy thì đặt lại được cùng khung giờ
  await d.taoPhieuDat(db, phieu({ maBan: 3, gioDen: '18:00', gioHet: '19:00', maKh: 7 }), NV, N1);
  await khongTrungLich(db);
});

test('UC06 khách đến: giữ bàn và lập hóa đơn thì phiếu chuyển "Đã sử dụng"', async () => {
  const db = await createTestDb();
  const p = await d.taoPhieuDat(db, phieu({ ngay: NGAY_SAU, maBan: 3, soNguoi: 2 }), NV, N1);
  assert.equal(await banTT(db, 3), 'Trống');
  const r = await d.nhanBan(db, p.maPhieu, N1);
  assert.equal(r.maBan, 3);
  assert.equal(await banTT(db, 3), 'Đã đặt');
  const kp = (await db.query(`SELECT kp.ma_kp FROM KhauPhan kp JOIN Mon m ON m.ma_mon = kp.ma_mon WHERE m.ten_mon = 'Espresso' AND kp.ten_kp = 'M'`))[0].ma_kp;
  const hd = await taoHoaDon(db, { maBan: 3, lines: [{ maKp: kp, soLuong: 1 }] }, NV, N1);
  const [h] = await db.query('SELECT ma_phieu_dat FROM HoaDon WHERE ma_hd = ?', [hd.maHd]);
  assert.equal(h.ma_phieu_dat, p.maPhieu);
  assert.equal((await d.chiTietPhieu(db, p.maPhieu)).trangThai, 'Đã sử dụng');
  await rejects(d.nhanBan(db, p.maPhieu, N1), 'DA_SU_DUNG');
  // bàn đang có khách thì chưa nhận được
  const p2 = await d.taoPhieuDat(db, phieu({ ngay: NGAY_SAU, maBan: 3, soNguoi: 2, maKh: 6 }), NV, N1);
  await rejects(d.nhanBan(db, p2.maPhieu, N1), 'BAN_DANG_CO_KHACH', 409);
  await invariants(db);
});
