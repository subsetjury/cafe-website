import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from '../testing/sqliteDb.js';
import { invariants } from '../testing/invariants.js';
import * as kho from '../src/services/kho.js';
import { xemTruoc } from '../src/services/hoaDon.js';

const NOW = new Date(2026, 10, 29, 9, 0, 0); // 29/11/2026 09:00
const KHO = { id: 5 };                        // Võ Thành Đạt, Thủ kho
const MATCHA = 10, ROBUSTA = 1, CROISSANT = 14;

const rejects = (p, code, status) => assert.rejects(p, (e) => {
  if (code) assert.equal(e.extra?.code, code, e.message);
  if (status) assert.equal(e.status, status, e.message);
  return true;
});
const ton = async (db, id) => (await db.query('SELECT so_luong_ton AS t FROM NguyenVatLieu WHERE ma_nvl = ?', [id]))[0].t;
const dem = async (db, bang) => (await db.query(`SELECT COUNT(*) AS n FROM ${bang}`))[0].n;
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, `${m ?? ''} ${a} != ${b}`);
async function kpId(db, mon, size) {
  return (await db.query('SELECT kp.ma_kp FROM KhauPhan kp JOIN Mon m ON m.ma_mon = kp.ma_mon WHERE m.ten_mon = ? AND kp.ten_kp = ?', [mon, size]))[0].ma_kp;
}

test('dữ liệu mẫu thỏa bất biến (kể cả phiếu nhập)', async () => {
  await invariants(await createTestDb());
});

// ------------------------------------------------------------------ UC12
test('UC12 tra cứu tồn kho: tìm kiếm, lọc nhóm, đánh dấu dưới mức tối thiểu', async () => {
  const db = await createTestDb();
  const all = await kho.tonKho(db);
  assert.equal(all.nvl.length, all.tongQuan.tong);
  assert.equal(all.tongQuan.duoiMuc, 2, 'bột matcha và syrup đào dưới mức tối thiểu');
  assert.equal(all.tongQuan.quaNhieu, 1, 'bánh croissant tồn quá nhiều');

  const duoi = await kho.tonKho(db, { canhBao: 'Dưới mức tối thiểu' });
  assert.deepEqual(duoi.nvl.map((n) => n.ten).sort(), ['Bột matcha', 'Syrup đào']);
  assert.ok(duoi.nvl.every((n) => n.ton < n.toiThieu));

  const sua = await kho.tonKho(db, { q: 'sữa' });
  assert.ok(sua.nvl.length >= 2 && sua.nvl.every((n) => n.ten.toLowerCase().includes('sữa')));
  const nhom = all.nhom[0];
  assert.ok((await kho.tonKho(db, { nhom })).nvl.every((n) => n.nhom === nhom));

  assert.deepEqual((await kho.tonKho(db, { q: 'không-có-món-này' })).nvl, []); // 3a: "Không tìm thấy"
});

test('UC12 lịch sử biến động: mới nhất trước, có nguồn phiếu / hóa đơn', async () => {
  const db = await createTestDb();
  const r = await kho.bienDongNvl(db, ROBUSTA);
  assert.ok(r.dong.length > 0 && r.dong.length <= 30);
  const tg = r.dong.map((d) => d.thoiGian);
  assert.deepEqual(tg, [...tg].sort().reverse());
  assert.ok(r.dong.some((d) => d.nguon.startsWith('Hóa đơn #')));
  const day = await kho.bienDongNvl(db, ROBUSTA, 200);               // phiếu nhập đầu kỳ nằm ngoài 30 dòng gần nhất
  assert.ok(day.dong.some((d) => d.nguon.startsWith('Phiếu nhập #')));
  assert.ok(day.dong.length > r.dong.length);
  await rejects(kho.bienDongNvl(db, 9999), null, 404);
});

// ------------------------------------------------------------------ UC09
test('UC09 nhập kho: tính thành tiền, cộng tồn, ghi sổ; nhờ vậy UC01 bán lại được món đã hết', async () => {
  const db = await createTestDb();
  const matchaM = await kpId(db, 'Matcha Latte', 'M');
  const truoc = await xemTruoc(db, { lines: [{ maKp: matchaM, soLuong: 40 }] }, NOW);
  assert.equal(truoc.ok, false, 'trước khi nhập: 40 ly matcha báo hết nguyên liệu');

  const t0 = { matcha: await ton(db, MATCHA), robusta: await ton(db, ROBUSTA) };
  const r = await kho.luuPhieuNhap(db, {
    maNcc: 2, ghiChu: 'Bổ sung matcha',
    dong: [{ maNvl: MATCHA, soLuong: 1, donGia: 950000 }, { maNvl: ROBUSTA, soLuong: 2.5, donGia: 165000 }],
  }, KHO, NOW);
  assert.equal(r.phieu.tong, 950000 + 412500);
  assert.equal(r.phieu.dong.length, 2);
  assert.equal(r.phieu.ngayNhap, '2026-11-29 09:00:00');
  near(await ton(db, MATCHA), t0.matcha + 1);
  near(await ton(db, ROBUSTA), t0.robusta + 2.5);
  const bd = await db.query(`SELECT loai, so_luong, ma_phieu_nhap, ma_hd FROM BienDongKho WHERE ma_phieu_nhap = ?`, [r.phieu.maPhieu]);
  assert.equal(bd.length, 2);
  assert.ok(bd.every((b) => b.loai === 'Nhập kho' && b.so_luong > 0 && b.ma_hd === null));
  await invariants(db);

  const sau = await xemTruoc(db, { lines: [{ maKp: matchaM, soLuong: 40 }] }, NOW);
  assert.equal(sau.ok, true, 'sau khi nhập: bán được lại');
  assert.equal((await kho.bienDongNvl(db, MATCHA)).dong[0].nguon, `Phiếu nhập #${r.phieu.maPhieu}`);
});

test('UC09 cảnh báo khi tồn vượt mức tối đa; ngày nhập lùi được, ngày tương lai bị từ chối', async () => {
  const db = await createTestDb();
  const r = await kho.luuPhieuNhap(db, { maNcc: 4, ngayNhap: '2026-11-20', dong: [{ maNvl: CROISSANT, soLuong: 5, donGia: 12000 }] }, KHO, NOW);
  assert.equal(r.canhBao.length, 1);
  assert.match(r.canhBao[0], /Bánh croissant/);
  assert.match(r.phieu.ngayNhap, /^2026-11-20 /);
  await rejects(kho.luuPhieuNhap(db, { maNcc: 4, ngayNhap: '2026-12-25', dong: [{ maNvl: CROISSANT, soLuong: 1, donGia: 12000 }] }, KHO, NOW), null, 400);
  await rejects(kho.luuPhieuNhap(db, { maNcc: 4, ngayNhap: '2026-02-30', dong: [{ maNvl: CROISSANT, soLuong: 1, donGia: 12000 }] }, KHO, NOW), null, 400);
});

test('UC09 các luồng lỗi không để lại dữ liệu nào', async () => {
  const db = await createTestDb();
  const n0 = { pn: await dem(db, 'PhieuNhap'), bd: await dem(db, 'BienDongKho'), t: await ton(db, MATCHA) };
  const dong = (d) => ({ maNcc: 2, dong: [{ maNvl: MATCHA, soLuong: 1, donGia: 950000, ...d }] });

  await rejects(kho.luuPhieuNhap(db, { maNcc: 2, dong: [] }, KHO, NOW), 'PHIEU_TRONG');                 // phiếu trống
  await rejects(kho.luuPhieuNhap(db, dong({ soLuong: 0 }), KHO, NOW), null, 400);                       // 3b
  await rejects(kho.luuPhieuNhap(db, dong({ soLuong: -2 }), KHO, NOW), null, 400);                      // 3b
  await rejects(kho.luuPhieuNhap(db, dong({ soLuong: 'abc' }), KHO, NOW), null, 400);
  await rejects(kho.luuPhieuNhap(db, dong({ donGia: 0 }), KHO, NOW), null, 400);                        // 3b
  await rejects(kho.luuPhieuNhap(db, dong({ donGia: 1500.5 }), KHO, NOW), null, 400);
  await rejects(kho.luuPhieuNhap(db, { maNcc: 2, dong: [{ maNvl: MATCHA, soLuong: 1, donGia: 1000 }, { maNvl: MATCHA, soLuong: 2, donGia: 1000 }] }, KHO, NOW), 'TRUNG_DONG');
  await rejects(kho.luuPhieuNhap(db, { maNcc: 999, dong: [{ maNvl: MATCHA, soLuong: 1, donGia: 1000 }] }, KHO, NOW), null, 400);
  await rejects(kho.luuPhieuNhap(db, dong({ maNvl: 9999 }), KHO, NOW), 'CHUA_CO_DANH_MUC');            // 3a
  // dòng hợp lệ đứng trước dòng lỗi: toàn bộ phiếu phải bị hoàn tác
  await rejects(kho.luuPhieuNhap(db, { maNcc: 2, dong: [{ maNvl: MATCHA, soLuong: 1, donGia: 1000 }, { maNvl: 9999, soLuong: 1, donGia: 1000 }] }, KHO, NOW), 'CHUA_CO_DANH_MUC');

  const moi = (await kho.themNguyenVatLieu(db, { ten: 'Nguyên liệu đã ngừng', nhom: 'Khác', donVi: 'kg', toiThieu: 0, toiDa: 10 }));
  await kho.suaNguyenVatLieu(db, moi.maNvl, { ten: moi.ten, nhom: 'Khác', donVi: 'kg', toiThieu: 0, toiDa: 10, trangThai: 'Ngừng sử dụng' });
  await rejects(kho.luuPhieuNhap(db, { maNcc: 2, dong: [{ maNvl: moi.maNvl, soLuong: 1, donGia: 1000 }] }, KHO, NOW), 'NVL_NGUNG');

  assert.equal(await dem(db, 'PhieuNhap'), n0.pn);
  assert.equal(await dem(db, 'BienDongKho'), n0.bd);
  assert.equal(await ton(db, MATCHA), n0.t);
  await invariants(db);
});

test('UC09 danh sách / chi tiết phiếu nhập và nhà cung cấp', async () => {
  const db = await createTestDb();
  const ds = await kho.dsPhieuNhap(db);
  assert.ok(ds.length >= 8);
  const ngay = ds.map((p) => p.ngayNhap);
  assert.deepEqual(ngay, [...ngay].sort().reverse());
  const ct = await kho.chiTietPhieuNhap(db, ds[0].maPhieu);
  assert.equal(ct.tong, ct.dong.reduce((s, d) => s + d.thanhTien, 0));
  await rejects(kho.chiTietPhieuNhap(db, 9999), null, 404);

  const ncc = await kho.themNhaCungCap(db, { ten: 'Nhà cung cấp thử', sdt: '0901234567' });
  assert.ok(ncc.maNcc > 0);
  assert.ok((await kho.dsNhaCungCap(db)).some((n) => n.ten === 'Nhà cung cấp thử'));
  await rejects(kho.themNhaCungCap(db, { ten: 'Nhà cung cấp thử' }), 'TRUNG_TEN');
  await rejects(kho.themNhaCungCap(db, { ten: 'Khác', sdt: 'abc' }), null, 400);
  await rejects(kho.themNhaCungCap(db, { ten: '  ' }), null, 400);
});

// ------------------------------------------------------------------ UC10
test('UC10 thêm nguyên vật liệu: tồn ban đầu 0, 4a trùng tên, kiểm tra dữ liệu', async () => {
  const db = await createTestDb();
  const n = await kho.themNguyenVatLieu(db, { ten: 'Siro caramel', nhom: 'Đường & syrup', donVi: 'lít', toiThieu: 1, toiDa: 6 });
  assert.equal(n.ton, 0);
  assert.equal(n.trangThai, 'Đang sử dụng');
  assert.equal(n.canhBao, 'Dưới mức tối thiểu');
  await rejects(kho.themNguyenVatLieu(db, { ten: 'SIRO CARAMEL', nhom: 'x', donVi: 'lít', toiThieu: 0, toiDa: 1 }), 'TRUNG_TEN');
  await rejects(kho.themNguyenVatLieu(db, { ten: 'cà phê robusta rang xay', nhom: 'x', donVi: 'kg', toiThieu: 0, toiDa: 1 }), 'TRUNG_TEN');
  await rejects(kho.themNguyenVatLieu(db, { ten: '', nhom: 'x', donVi: 'kg', toiThieu: 0, toiDa: 1 }), null, 400);
  await rejects(kho.themNguyenVatLieu(db, { ten: 'A', nhom: 'x', donVi: '', toiThieu: 0, toiDa: 1 }), null, 400);
  await rejects(kho.themNguyenVatLieu(db, { ten: 'B', nhom: 'x', donVi: 'kg', toiThieu: 5, toiDa: 2 }), null, 400);
  await rejects(kho.themNguyenVatLieu(db, { ten: 'C', nhom: 'x', donVi: 'kg', toiThieu: -1, toiDa: 2 }), null, 400);
  await rejects(kho.themNguyenVatLieu(db, { ten: 'D', nhom: 'x', donVi: 'kg', toiThieu: 0, toiDa: '' }), null, 400);
});

test('UC10 sửa: không trùng tên, không đổi đơn vị khi đã dùng; ngừng sử dụng làm món báo hết nguyên liệu', async () => {
  const db = await createTestDb();
  const form = (o) => ({ ten: 'Cà phê Robusta rang xay', nhom: 'Cà phê', donVi: 'kg', toiThieu: 2, toiDa: 15, ...o });
  const s = await kho.suaNguyenVatLieu(db, ROBUSTA, form({ toiThieu: 3, toiDa: 20 }));
  assert.equal(s.nvl.toiThieu, 3);
  assert.equal(s.canhBao, null);
  await rejects(kho.suaNguyenVatLieu(db, ROBUSTA, form({ ten: 'Cà phê Arabica rang xay' })), 'TRUNG_TEN');
  await rejects(kho.suaNguyenVatLieu(db, ROBUSTA, form({ donVi: 'g' })), 'KHONG_DOI_DON_VI');
  await rejects(kho.suaNguyenVatLieu(db, 9999, form()), null, 404);

  const moi = await kho.themNguyenVatLieu(db, { ten: 'Siro caramel', nhom: 'Đường & syrup', donVi: 'lít', toiThieu: 1, toiDa: 6 });
  const doi = await kho.suaNguyenVatLieu(db, moi.maNvl, { ten: 'Siro caramel', nhom: 'Đường & syrup', donVi: 'ml', toiThieu: 1, toiDa: 6 });
  assert.equal(doi.nvl.donVi, 'ml', 'chưa dùng thì đổi được đơn vị');

  // Món dùng Robusta bán được; khi Robusta "Ngừng sử dụng" thì báo hết nguyên liệu
  const kpDungRobusta = (await db.query('SELECT ma_kp FROM DinhMuc WHERE ma_nvl = ? ORDER BY ma_kp LIMIT 1', [ROBUSTA]))[0].ma_kp;
  assert.equal((await xemTruoc(db, { lines: [{ maKp: kpDungRobusta, soLuong: 1 }] }, NOW)).ok, true);
  const ngung = await kho.suaNguyenVatLieu(db, ROBUSTA, form({ trangThai: 'Ngừng sử dụng' }));
  assert.match(ngung.canhBao, /khẩu phần/);
  assert.ok(!(await kho.dsNguyenVatLieu(db)).nvl.some((n) => n.maNvl === ROBUSTA), 'mặc định ẩn nguyên liệu đã ngừng');
  assert.ok((await kho.dsNguyenVatLieu(db, { hienNgung: true })).nvl.some((n) => n.maNvl === ROBUSTA));
  const sau = await xemTruoc(db, { lines: [{ maKp: kpDungRobusta, soLuong: 1 }] }, NOW);
  assert.equal(sau.ok, false);
  assert.equal(sau.thieu[0].maNvl, ROBUSTA);
  await invariants(db);
});

test('UC10 4b: không xóa nguyên liệu đang có trong định mức, còn tồn hoặc đã có lịch sử', async () => {
  const db = await createTestDb();
  await rejects(kho.xoaNguyenVatLieu(db, ROBUSTA), 'KHONG_XOA_DUOC');
  await rejects(kho.xoaNguyenVatLieu(db, 9999), null, 404);

  const moi = await kho.themNguyenVatLieu(db, { ten: 'Siro caramel', nhom: 'Đường & syrup', donVi: 'lít', toiThieu: 1, toiDa: 6 });
  await kho.luuPhieuNhap(db, { maNcc: 2, dong: [{ maNvl: moi.maNvl, soLuong: 2, donGia: 90000 }] }, KHO, NOW);
  const loi = await kho.xoaNguyenVatLieu(db, moi.maNvl).catch((e) => e);
  assert.equal(loi.extra.code, 'KHONG_XOA_DUOC');
  assert.equal(loi.extra.goiY, 'ngung-su-dung');
  assert.match(loi.message, /còn tồn/);
  assert.match(loi.message, /lịch sử/);

  const trang = await kho.themNguyenVatLieu(db, { ten: 'Nguyên liệu mới tinh', nhom: 'Khác', donVi: 'kg', toiThieu: 0, toiDa: 5 });
  await kho.xoaNguyenVatLieu(db, trang.maNvl);
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM NguyenVatLieu WHERE ma_nvl = ?', [trang.maNvl]))[0].n, 0);
  await invariants(db);
});

// ------------------------------------------------------------------ UC11
test('UC11 định mức: xem, sửa, và UC01 dùng định mức mới ngay', async () => {
  const db = await createTestDb();
  const ds = await kho.dsDinhMuc(db);
  const kps = ds.flatMap((g) => g.mon.flatMap((m) => m.khauPhan));
  assert.ok(kps.length >= 38);
  assert.ok(kps.every((k) => k.soNvl >= 0));

  const espresso = await kpId(db, 'Espresso', 'M');
  const cu = await kho.layDinhMuc(db, espresso);
  assert.ok(cu.dong.length >= 1);
  assert.equal(cu.tenMon, 'Espresso');

  // đổi định mức Espresso M: 1 kg Robusta cho mỗi ly -> tồn 4,83 kg chỉ đủ 4 ly
  const moi = await kho.luuDinhMuc(db, espresso, { dong: [{ maNvl: ROBUSTA, soLuong: 1 }] });
  assert.deepEqual(moi.dong.map((d) => [d.maNvl, d.soLuong]), [[ROBUSTA, 1]]);
  assert.equal((await xemTruoc(db, { lines: [{ maKp: espresso, soLuong: 4 }] }, NOW)).ok, true);
  const het = await xemTruoc(db, { lines: [{ maKp: espresso, soLuong: 5 }] }, NOW);
  assert.equal(het.ok, false);
  assert.equal(het.thieu[0].maNvl, ROBUSTA);

  // định mức rỗng: được phép (khẩu phần không bị kiểm tra nguyên liệu)
  const rong = await kho.luuDinhMuc(db, espresso, { dong: [] });
  assert.deepEqual(rong.dong, []);
  assert.equal((await xemTruoc(db, { lines: [{ maKp: espresso, soLuong: 50 }] }, NOW)).ok, true);
});

test('UC11 5a/2a: số lượng không hợp lệ, trùng dòng, nguyên liệu ngừng, món chưa tồn tại', async () => {
  const db = await createTestDb();
  const espresso = await kpId(db, 'Espresso', 'M');
  const truoc = JSON.stringify(await kho.layDinhMuc(db, espresso));
  await rejects(kho.luuDinhMuc(db, espresso, { dong: [{ maNvl: ROBUSTA, soLuong: 0 }] }), null, 400);
  await rejects(kho.luuDinhMuc(db, espresso, { dong: [{ maNvl: ROBUSTA, soLuong: -1 }] }), null, 400);
  await rejects(kho.luuDinhMuc(db, espresso, { dong: [{ maNvl: ROBUSTA, soLuong: 'x' }] }), null, 400);
  await rejects(kho.luuDinhMuc(db, espresso, { dong: [{ maNvl: ROBUSTA, soLuong: 1 }, { maNvl: ROBUSTA, soLuong: 2 }] }), 'TRUNG_DONG');
  await rejects(kho.luuDinhMuc(db, espresso, { dong: [{ maNvl: 9999, soLuong: 1 }] }), null, 400);
  await rejects(kho.luuDinhMuc(db, espresso, { dong: [{ maNvl: ROBUSTA, soLuong: 1 }] }).then(() => kho.luuDinhMuc(db, 9999, { dong: [] })), 'MON_CHUA_CO', 404);
  await kho.luuDinhMuc(db, espresso, JSON.parse(JSON.stringify({ dong: JSON.parse(truoc).dong.map((d) => ({ maNvl: d.maNvl, soLuong: d.soLuong })) })));

  const moi = await kho.themNguyenVatLieu(db, { ten: 'Siro caramel', nhom: 'Đường & syrup', donVi: 'lít', toiThieu: 1, toiDa: 6 });
  await kho.suaNguyenVatLieu(db, moi.maNvl, { ten: 'Siro caramel', nhom: 'Đường & syrup', donVi: 'lít', toiThieu: 1, toiDa: 6, trangThai: 'Ngừng sử dụng' });
  await rejects(kho.luuDinhMuc(db, espresso, { dong: [{ maNvl: moi.maNvl, soLuong: 1 }] }), 'NVL_NGUNG');
  assert.equal(JSON.stringify(await kho.layDinhMuc(db, espresso)), truoc, 'lưu lỗi thì định mức giữ nguyên');
  await invariants(db);
});
