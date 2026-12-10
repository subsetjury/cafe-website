import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from '../testing/sqliteDb.js';
import { layThucDon } from '../src/services/menu.js';
import { danhSachBan, ghepBan, chuyenBan, timHoaDonMo } from '../src/services/ban.js';
import { xemTruoc, taoHoaDon, themMon, huyHoaDon, doiTra, danhDauCheBien, layHoaDon } from '../src/services/hoaDon.js';
import { thanhToan, inBill, layBill } from '../src/services/thanhToan.js';

const NOW = new Date(2026, 10, 28, 18, 0, 0); // 28/11/2026 18:00
const NV = { id: 2 };

async function kpIds(db) {
  const menu = await layThucDon(db, NOW);
  const map = {};
  for (const g of menu) for (const m of g.mon) for (const k of m.khauPhan) map[`${m.tenMon}|${k.tenKp}`] = k.maKp;
  return { menu, kp: (ten, size) => map[`${ten}|${size}`] };
}
const ton = async (db, maNvl) => (await db.query('SELECT so_luong_ton AS t FROM NguyenVatLieu WHERE ma_nvl = ?', [maNvl]))[0].t;
const banTT = async (db, maBan) => (await db.query('SELECT trang_thai AS t FROM Ban WHERE ma_ban = ?', [maBan]))[0].t;
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg ?? ''} ${a} != ${b}`);
const rejects = (p, code) => assert.rejects(p, (e) => { assert.equal(e.extra?.code, code, e.message); return true; });

// Bất biến: tồn kho = tổng sổ biến động; tạm tính/tổng tiền khớp dòng chi tiết
async function invariants(db) {
  const lech = await db.query(
    `SELECT n.ma_nvl FROM NguyenVatLieu n WHERE ABS(n.so_luong_ton - COALESCE((SELECT SUM(b.so_luong) FROM BienDongKho b WHERE b.ma_nvl = n.ma_nvl), 0)) > 0.00005`);
  assert.deepEqual(lech, [], 'tồn kho lệch sổ biến động');
  const sai = await db.query(
    `SELECT h.ma_hd FROM HoaDon h WHERE h.trang_thai <> 'Đã hủy' AND (h.tam_tinh <>
       (SELECT COALESCE(SUM(c.thanh_tien), 0) FROM ChiTietHoaDon c WHERE c.ma_hd = h.ma_hd AND c.trang_thai IN ('Chờ chế biến','Đã chế biến'))
       OR h.tong_tien <> h.tam_tinh - h.tien_giam)`);
  assert.deepEqual(sai, [], 'tạm tính / tổng tiền lệch');
}

test('dữ liệu mẫu nạp được và thỏa bất biến', async () => {
  const db = await createTestDb();
  await invariants(db);
});

test('UC03 sơ đồ bàn: trạng thái, hóa đơn, bàn ghép, phiếu đặt', async () => {
  const db = await createTestDb();
  const ds = await danhSachBan(db);
  const b = (n) => ds.find((x) => x.maBan === n);
  assert.equal(b(1).trangThai, 'Trống');
  assert.equal(b(7).trangThai, 'Đang phục vụ');
  assert.equal(b(7).hoaDon.vaiTro, 'chinh');
  assert.deepEqual(b(7).hoaDon.cacBan.sort(), [7, 8]);
  assert.equal(b(8).hoaDon.vaiTro, 'ghep');
  assert.equal(b(9).trangThai, 'Đã đặt');
  assert.equal(b(9).phieuDat.tenKhach, 'Trần Văn Khoa');
});

test('thực đơn: giá hiện hành, số phần còn lại, món ngừng bán', async () => {
  const db = await createTestDb();
  const { menu, kp } = await kpIds(db);
  const all = menu.flatMap((g) => g.mon);
  const caPheSua = all.find((m) => m.tenMon === 'Caffè Latte').khauPhan.find((k) => k.tenKp === 'M');
  assert.equal(caPheSua.gia, 29000);
  assert.ok(caPheSua.soPhanConLai > 0);
  assert.equal(all.find((m) => m.tenMon === 'Rose Lychee Tea').dangBan, false);
  const capp = all.find((m) => m.tenMon === 'Cappuccino').khauPhan.find((k) => k.tenKp === 'M');
  assert.equal(capp.gia, 45000, 'giá 47.000 chỉ có hiệu lực từ 01/12');
  assert.ok(kp('Matcha Latte', 'M'));
});

test('UC01 lập hóa đơn: kiểm tra định mức, trừ kho, bàn Đang phục vụ', async () => {
  const db = await createTestDb();
  const { kp } = await kpIds(db);
  const robusta0 = await ton(db, 1), sua0 = await ton(db, 3);
  const hd = await taoHoaDon(db, { maBan: 1, lines: [{ maKp: kp('Caffè Latte', 'M'), soLuong: 2 }] }, NV, NOW);
  assert.equal(hd.trangThai, 'Chưa thanh toán');
  assert.equal(hd.tamTinh, 58000);
  assert.equal(hd.tongTien, 58000);
  assert.equal(await banTT(db, 1), 'Đang phục vụ');
  near(await ton(db, 1), robusta0 - 0.04);
  near(await ton(db, 3), sua0 - 0.06);
  const bd = await db.query(`SELECT loai, so_luong FROM BienDongKho WHERE ma_hd = ?`, [hd.maHd]);
  assert.equal(bd.length, 2);
  assert.ok(bd.every((r) => r.loai === 'Xuất bán' && r.so_luong < 0));
  await invariants(db);
});

test('UC01 4a: hết nguyên liệu bị từ chối và không đổi dữ liệu nào', async () => {
  const db = await createTestDb();
  const { kp } = await kpIds(db);
  const matcha0 = await ton(db, 10), sua0 = await ton(db, 4);
  const nHd = (await db.query('SELECT COUNT(*) AS n FROM HoaDon'))[0].n;
  await rejects(
    taoHoaDon(db, { maBan: 3, lines: [{ maKp: kp('Caffè Latte', 'M'), soLuong: 1 }, { maKp: kp('Matcha Latte', 'M'), soLuong: 40 }] }, NV, NOW),
    'THIEU_NGUYEN_LIEU');
  assert.equal(await ton(db, 10), matcha0);
  assert.equal(await ton(db, 4), sua0);
  assert.equal(await banTT(db, 3), 'Trống');
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM HoaDon'))[0].n, nHd);
});

test('UC01 xem trước: kiểm tra cộng dồn cả giỏ và áp dụng khuyến mãi', async () => {
  const db = await createTestDb();
  const { kp } = await kpIds(db);
  // Matcha còn 0.2624 kg: 20 M (0.16) ổn, 10 L (0.104) ổn riêng, cộng lại 0.264 thì thiếu
  const m = kp('Matcha Latte', 'M'), l = kp('Matcha Latte', 'L');
  assert.equal((await xemTruoc(db, { lines: [{ maKp: m, soLuong: 20 }] }, NOW)).ok, true);
  assert.equal((await xemTruoc(db, { lines: [{ maKp: l, soLuong: 10 }] }, NOW)).ok, true);
  const r = await xemTruoc(db, { lines: [{ maKp: m, soLuong: 20 }], them: { maKp: l, soLuong: 10 } }, NOW);
  assert.equal(r.ok, false);
  assert.equal(r.thieu[0].ten, 'Bột matcha');
  // Khuyến mãi: 6 x Croissant (35.000) = 210.000. KM1 10% = 21.000; KM2 20% = 42.000 -> chọn KM2
  const c = await xemTruoc(db, { lines: [{ maKp: kp('Butter Croissant', 'Phần'), soLuong: 6 }] }, NOW);
  assert.equal(c.tamTinh, 210000);
  assert.equal(c.tienGiam, 42000);
  assert.match(c.khuyenMai.ten, /Croissant/);
  // Tổng tiền giỏ rỗng
  assert.equal((await xemTruoc(db, { lines: [] }, NOW)).tongTien, 0);
});

test('UC01 bàn Đã đặt: nhận bàn gắn phiếu đặt và đánh dấu Đã sử dụng', async () => {
  const db = await createTestDb();
  const { kp } = await kpIds(db);
  const hd = await taoHoaDon(db, { maBan: 9, lines: [{ maKp: kp('Americano', 'M'), soLuong: 1 }] }, NV, NOW);
  const [h] = await db.query('SELECT ma_phieu_dat FROM HoaDon WHERE ma_hd = ?', [hd.maHd]);
  assert.equal(h.ma_phieu_dat, 4);
  assert.equal((await db.query('SELECT trang_thai AS t FROM PhieuDatBan WHERE ma_phieu = 4'))[0].t, 'Đã sử dụng');
  assert.equal(await banTT(db, 9), 'Đang phục vụ');
});

test('UC01 không mở hóa đơn mới trên bàn đang phục vụ; gọi thêm thì được', async () => {
  const db = await createTestDb();
  const { kp } = await kpIds(db);
  await rejects(taoHoaDon(db, { maBan: 2, lines: [{ maKp: kp('Americano', 'M'), soLuong: 1 }] }, NV, NOW), 'BAN_DA_CO_HOA_DON');
  const maHd = await timHoaDonMo(db, 2);
  const truoc = await layHoaDon(db, maHd);
  const sau = await themMon(db, maHd, [{ maKp: kp('Americano', 'M'), soLuong: 2 }], NOW);
  assert.equal(sau.tamTinh, truoc.tamTinh + 2 * 39000);
  await invariants(db);
});

test('UC01 H1/AD01b: hủy hóa đơn hoàn kho đúng phần còn tính tiền và trả bàn', async () => {
  const db = await createTestDb();
  const { kp } = await kpIds(db);
  const truoc = { r: await ton(db, 1), s: await ton(db, 3), a: await ton(db, 2) };
  const hd = await taoHoaDon(db, { maBan: 4, lines: [{ maKp: kp('Caffè Latte', 'L'), soLuong: 1 }, { maKp: kp('Cappuccino', 'M'), soLuong: 2 }] }, NV, NOW);
  assert.ok((await ton(db, 1)) < truoc.r);
  await assert.rejects(huyHoaDon(db, hd.maHd, { lyDo: '  ' }, NV, NOW), /lý do/);
  const huy = await huyHoaDon(db, hd.maHd, { lyDo: 'Khách đổi ý' }, NV, NOW);
  assert.equal(huy.trangThai, 'Đã hủy');
  assert.equal(huy.lyDoHuy, 'Khách đổi ý');
  assert.equal(await banTT(db, 4), 'Trống');
  near(await ton(db, 1), truoc.r); near(await ton(db, 3), truoc.s); near(await ton(db, 2), truoc.a);
  await rejects(huyHoaDon(db, hd.maHd, { lyDo: 'x' }, NV, NOW), 'DA_HUY');
  await invariants(db);
});

test('UC01 H2: hóa đơn đã thanh toán không được hủy', async () => {
  const db = await createTestDb();
  const [p] = await db.query(`SELECT ma_hd FROM HoaDon WHERE trang_thai = 'Đã thanh toán' LIMIT 1`);
  await assert.rejects(huyHoaDon(db, p.ma_hd, { lyDo: 'x' }, NV, NOW), (e) => e.extra.code === 'DA_THANH_TOAN' && /UC04/.test(e.message));
});

test('UC01 hủy hóa đơn bàn ghép: trả cả các bàn ghép về Trống; dòng đã trả không hoàn kho lần hai', async () => {
  const db = await createTestDb();
  const maHd = await timHoaDonMo(db, 7); // hóa đơn mẫu: bàn 07 + ghép bàn 08
  await huyHoaDon(db, maHd, { lyDo: 'Khách rời quán' }, NV, NOW);
  assert.equal(await banTT(db, 7), 'Trống');
  assert.equal(await banTT(db, 8), 'Trống');
  const maHd3 = await timHoaDonMo(db, 11); // hóa đơn mẫu có 1 dòng Matcha đã trả (đã hoàn kho từ trước)
  const matcha0 = await ton(db, 10);
  await huyHoaDon(db, maHd3, { lyDo: 'Khách hủy' }, NV, NOW);
  near(await ton(db, 10), matcha0, 'matcha không được hoàn thêm');
  await invariants(db);
});

test('UC04 trả món chưa chế biến (một phần): tách dòng, hoàn kho, tính lại tiền', async () => {
  const db = await createTestDb();
  const { kp } = await kpIds(db);
  const hd = await taoHoaDon(db, { maBan: 5, lines: [{ maKp: kp('Espresso', 'M'), soLuong: 3 }] }, NV, NOW);
  const robusta = await ton(db, 1);
  const r = await doiTra(db, hd.maHd, { maCt: hd.dong[0].maCt, loai: 'Trả', soLuong: 1, lyDo: 'Khách gọi nhầm' }, NV, NOW);
  assert.equal(r.chenhLech, -25000);
  assert.equal(r.hoaDon.tamTinh, 50000);
  assert.deepEqual(r.hoaDon.dong.map((d) => [d.soLuong, d.trangThai]), [[2, 'Chờ chế biến'], [1, 'Đã trả']]);
  near(await ton(db, 1), robusta + 0.02);
  assert.equal(r.hoaDon.lichSuDoiTra.length, 1);
  await assert.rejects(doiTra(db, hd.maHd, { maCt: hd.dong[0].maCt, loai: 'Trả', soLuong: 5, lyDo: 'x' }, NV, NOW), /chỉ có 2 phần/);
  await invariants(db);
});

test('UC04 đổi món: món mới trừ kho, chênh lệch đúng; món ngừng bán bị từ chối', async () => {
  const db = await createTestDb();
  const { kp } = await kpIds(db);
  const hd = await taoHoaDon(db, { maBan: 6, lines: [{ maKp: kp('Espresso', 'M'), soLuong: 1 }] }, NV, NOW);
  const robusta = await ton(db, 1), sua = await ton(db, 4);
  const r = await doiTra(db, hd.maHd, { maCt: hd.dong[0].maCt, loai: 'Đổi', soLuong: 1, lyDo: 'Đổi sang bạc xỉu', maKpMoi: kp('Flat White', 'M') }, NV, NOW);
  assert.equal(r.chenhLech, 32000 - 25000);
  assert.equal(r.hoaDon.tamTinh, 32000);
  assert.deepEqual(r.hoaDon.dong.map((d) => d.trangThai), ['Đã đổi', 'Chờ chế biến']);
  near(await ton(db, 1), robusta + 0.02 - 0.012, 'hoàn 0.020 cà phê đen, trừ 0.012 bạc xỉu');
  near(await ton(db, 4), sua - 0.06, 'bạc xỉu trừ sữa tươi');
  await invariants(db);

  // món thay thế đã ngừng bán: từ chối, dữ liệu giữ nguyên
  const hienTai = await layHoaDon(db, hd.maHd);
  const maCt = hienTai.dong[1].maCt;
  const nLs = (await db.query('SELECT COUNT(*) AS n FROM LichSuDoiTra'))[0].n;
  await rejects(doiTra(db, hd.maHd, { maCt, loai: 'Đổi', soLuong: 1, lyDo: 'x', maKpMoi: kp('Rose Lychee Tea', 'M') }, NV, NOW), 'MON_NGUNG_BAN');
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM LichSuDoiTra'))[0].n, nLs);
  assert.equal((await layHoaDon(db, hd.maHd)).dong[1].trangThai, 'Chờ chế biến');
  await invariants(db);
});

test('UC04 4b: món thay thế hết nguyên liệu thì từ chối và hoàn tác toàn bộ', async () => {
  const db = await createTestDb();
  const { kp } = await kpIds(db);
  // Dùng gần hết matcha (còn 0.0224 kg) bằng một hóa đơn khác
  await taoHoaDon(db, { maBan: 5, lines: [{ maKp: kp('Matcha Latte', 'M'), soLuong: 30 }] }, NV, NOW);
  const hd = await taoHoaDon(db, { maBan: 6, lines: [{ maKp: kp('Espresso', 'M'), soLuong: 5 }] }, NV, NOW);
  const robusta = await ton(db, 1);
  await rejects(
    doiTra(db, hd.maHd, { maCt: hd.dong[0].maCt, loai: 'Đổi', soLuong: 5, lyDo: 'Đổi sang matcha', maKpMoi: kp('Matcha Latte', 'M') }, NV, NOW),
    'THIEU_NGUYEN_LIEU');
  const sau = await layHoaDon(db, hd.maHd);
  assert.deepEqual(sau.dong.map((d) => [d.soLuong, d.trangThai]), [[5, 'Chờ chế biến']]);
  assert.equal(sau.lichSuDoiTra.length, 0);
  near(await ton(db, 1), robusta, 'hoàn kho tạm thời trong giao dịch phải được rollback');
  await invariants(db);
});

test('UC04 4a: món đã chế biến cần quản lý duyệt, không hoàn kho', async () => {
  const db = await createTestDb();
  const { kp } = await kpIds(db);
  const hd = await taoHoaDon(db, { maBan: 3, lines: [{ maKp: kp('Americano', 'M'), soLuong: 1 }] }, NV, NOW);
  await danhDauCheBien(db, hd.maHd, hd.dong[0].maCt);
  const arabica = await ton(db, 2);
  await rejects(doiTra(db, hd.maHd, { maCt: hd.dong[0].maCt, loai: 'Trả', soLuong: 1, lyDo: 'Khách chê' }, NV, NOW), 'CAN_QL_DUYET');
  await rejects(doiTra(db, hd.maHd, { maCt: hd.dong[0].maCt, loai: 'Trả', soLuong: 1, lyDo: 'Khách chê', duyet: true }, NV, NOW), 'CAN_QL_DUYET');
  const r = await doiTra(db, hd.maHd, { maCt: hd.dong[0].maCt, loai: 'Trả', soLuong: 1, lyDo: 'Khách chê', quanLyDuyet: { tenDangNhap: 'quanly.quan', matKhau: 'Cafe@123' } }, NV, NOW);
  assert.equal(r.hoaDon.lichSuDoiTra[0].coQuanLyDuyet, true);
  assert.equal(r.hoaDon.tongTien, 0);
  near(await ton(db, 2), arabica, 'món đã làm xong thì không hoàn nguyên liệu');
  await invariants(db);
});

test('UC04 5a: hóa đơn đã thanh toán chưa hỗ trợ đổi/trả', async () => {
  const db = await createTestDb();
  const [p] = await db.query(`SELECT h.ma_hd, c.ma_cthd FROM HoaDon h JOIN ChiTietHoaDon c ON c.ma_hd = h.ma_hd WHERE h.trang_thai = 'Đã thanh toán' LIMIT 1`);
  await rejects(doiTra(db, p.ma_hd, { maCt: p.ma_cthd, loai: 'Trả', lyDo: 'x' }, NV, NOW), 'DA_THANH_TOAN');
});

test('UC03 ghép / chuyển bàn và các luồng ngoại lệ 4a, 4b', async () => {
  const db = await createTestDb();
  // 4b: bàn nguồn chưa có hóa đơn
  await rejects(ghepBan(db, { maBanNguon: 6, maBanDich: 5 }, NOW), 'NGUON_CHUA_CO_HOA_DON');
  await rejects(chuyenBan(db, { maBanNguon: 6, maBanDich: 5 }), 'NGUON_CHUA_CO_HOA_DON');
  // 4a: đích đã đặt / đang có khách
  await rejects(ghepBan(db, { maBanNguon: 2, maBanDich: 9 }, NOW), 'DICH_DA_DAT');
  await rejects(chuyenBan(db, { maBanNguon: 2, maBanDich: 11 }), 'DICH_CO_KHACH');
  await assert.rejects(ghepBan(db, { maBanNguon: 2, maBanDich: 2 }, NOW), /khác/);
  // ghép bàn 05 vào hóa đơn của bàn 02
  const maHd = await timHoaDonMo(db, 2);
  await ghepBan(db, { maBanNguon: 2, maBanDich: 5 }, NOW);
  assert.equal(await banTT(db, 5), 'Đang phục vụ');
  assert.equal(await timHoaDonMo(db, 5), maHd);
  // chuyển bàn chính 02 -> 03
  await chuyenBan(db, { maBanNguon: 2, maBanDich: 3 });
  assert.equal(await banTT(db, 2), 'Trống');
  assert.equal(await banTT(db, 3), 'Đang phục vụ');
  assert.equal((await layHoaDon(db, maHd)).maBan, 3);
  // chuyển bàn ghép (08) -> 04 của hóa đơn mẫu bàn 07
  const hd7 = await timHoaDonMo(db, 7);
  await chuyenBan(db, { maBanNguon: 8, maBanDich: 4 });
  assert.deepEqual((await layHoaDon(db, hd7)).banGhep.map((b) => b.maBan), [4]);
  assert.equal(await banTT(db, 8), 'Trống');
});

test('UC02 thanh toán: thiếu tiền, lỗi điện tử, tiền thừa, trả bàn, in bill', async () => {
  const db = await createTestDb();
  const { kp } = await kpIds(db);
  const hd = await taoHoaDon(db, { maBan: 1, lines: [{ maKp: kp('Caffè Latte', 'M'), soLuong: 2 }] }, NV, NOW); // 58.000
  await ghepBan(db, { maBanNguon: 1, maBanDich: 3 }, NOW);
  const robusta = await ton(db, 1);

  await rejects(thanhToan(db, hd.maHd, { hinhThuc: 'Tiền mặt', soTienKhachDua: 50000 }, NV, NOW), 'THIEU_TIEN'); // 4a
  await rejects(thanhToan(db, hd.maHd, { hinhThuc: 'Thẻ', giaLapLoi: true }, NV, NOW), 'GIAO_DICH_LOI');         // 5a
  const gdLoi = await db.query(`SELECT trang_thai FROM GiaoDich WHERE ma_hd = ?`, [hd.maHd]);
  assert.deepEqual(gdLoi.map((g) => g.trang_thai), ['Thất bại']);
  assert.equal((await layHoaDon(db, hd.maHd)).trangThai, 'Chưa thanh toán');

  const ok = await thanhToan(db, hd.maHd, { hinhThuc: 'Tiền mặt', soTienKhachDua: 100000 }, NV, NOW);
  assert.equal(ok.tienThua, 42000);
  assert.equal(ok.hoaDon.trangThai, 'Đã thanh toán');
  assert.equal(await banTT(db, 1), 'Trống');
  assert.equal(await banTT(db, 3), 'Trống', 'bàn ghép cũng được trả');
  near(await ton(db, 1), robusta, 'không trừ kho lần hai khi thanh toán');
  await rejects(thanhToan(db, hd.maHd, { hinhThuc: 'Tiền mặt', soTienKhachDua: 100000 }, NV, NOW), 'DA_THANH_TOAN');

  const bill = await inBill(db, hd.maHd, 'in');
  assert.equal(bill.soLanIn, 1);
  assert.equal((await inBill(db, hd.maHd, 'dien-tu')).billDienTu, true);
  assert.equal((await layBill(db, hd.maHd)).cuaHang.ten, 'Quán Café Nhóm 8');
  await invariants(db);
});

test('UC02 chuyển khoản: số tiền chính xác, có mã tham chiếu; hóa đơn 0 đồng bị từ chối', async () => {
  const db = await createTestDb();
  const { kp } = await kpIds(db);
  const hd = await taoHoaDon(db, { maBan: 4, lines: [{ maKp: kp('Americano', 'M'), soLuong: 1 }] }, NV, NOW);
  const r = await thanhToan(db, hd.maHd, { hinhThuc: 'Chuyển khoản' }, NV, NOW);
  assert.equal(r.tienThua, 0);
  assert.match(r.hoaDon.giaoDich[0].maThamChieu, /^VCB\d+$/);

  const hd2 = await taoHoaDon(db, { maBan: 5, lines: [{ maKp: kp('Americano', 'M'), soLuong: 1 }] }, NV, NOW);
  await doiTra(db, hd2.maHd, { maCt: hd2.dong[0].maCt, loai: 'Trả', lyDo: 'Khách không dùng nữa' }, NV, NOW);
  await assert.rejects(thanhToan(db, hd2.maHd, { hinhThuc: 'Tiền mặt', soTienKhachDua: 0 }, NV, NOW), /không còn món/);
  await invariants(db);
});

test('Thực đơn: mọi món đều có ảnh Unsplash và phong cách Ý / Anh / Pháp / Âu', async () => {
  const db = await createTestDb();
  const mon = (await layThucDon(db, NOW)).flatMap((g) => g.mon);
  assert.ok(mon.length >= 20);
  for (const m of mon) {
    assert.match(m.hinhAnh, /^https:\/\/images\.unsplash\.com\//, m.tenMon);
    assert.ok(['Ý', 'Anh', 'Pháp', 'Âu'].includes(m.phongCach), m.tenMon);
  }
  for (const ten of ['Espresso', 'Cappuccino', 'Tiramisu', 'Butter Croissant', 'English Breakfast Tea', 'Spaghetti Carbonara', 'Beef Wellington', 'Scones kem đông']) {
    assert.ok(mon.some((m) => m.tenMon === ten), ten);
  }
});
