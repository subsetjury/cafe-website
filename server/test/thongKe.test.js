import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from '../testing/sqliteDb.js';
import * as tk from '../src/services/thongKe.js';
import * as kho from '../src/services/kho.js';

const NOW = new Date(2026, 10, 30, 12, 0, 0); // 30/11/2026

const rejects = (p, code, status) => assert.rejects(p, (e) => {
  if (code) assert.equal(e.extra?.code, code, e.message);
  if (status) assert.equal(e.status, status, e.message);
  return true;
});

// ------------------------------------------------------------------ UC21
test('UC21 thống kê doanh thu: khớp tổng hóa đơn, theo món, hình thức thanh toán và kiểm tra ngày', async () => {
  const db = await createTestDb();
  const r = await tk.thongKeDoanhThu(db, { tuNgay: '2026-11-01', denNgay: '2026-11-30', nhomTheo: 'ngay' }, NOW);

  assert.equal(r.coDuLieu, true);
  assert.equal(r.tongQuan.soHoaDon, 58);
  assert.equal(r.tongQuan.soHoaDonHuy, 2);
  assert.equal(r.tongQuan.doanhThu, 6887900);
  assert.equal(r.tongQuan.tamTinh, 7273000);
  assert.equal(r.theoMon.reduce((s, m) => s + m.doanhThu, 0), r.tongQuan.tamTinh);
  assert.equal(r.theoHinhThuc.reduce((s, g) => s + g.tongTien, 0), r.tongQuan.doanhThu);
  assert.equal(r.theoNhanVien.reduce((s, n) => s + n.doanhThu, 0), r.tongQuan.doanhThu);

  const theoThang = await tk.thongKeDoanhThu(db, { tuNgay: '2026-11-01', denNgay: '2026-11-30', nhomTheo: 'thang' }, NOW);
  assert.equal(theoThang.theoThoiGian.length, 1);
  assert.equal(theoThang.theoThoiGian[0].moc, '2026-11');

  const rong = await tk.thongKeDoanhThu(db, { tuNgay: '2025-01-01', denNgay: '2025-01-31' }, NOW);
  assert.equal(rong.coDuLieu, false);
  assert.equal(rong.tongQuan.doanhThu, 0);

  await rejects(tk.thongKeDoanhThu(db, { tuNgay: '2026-11-30', denNgay: '2026-11-01' }, NOW), 'KHOANG_THOI_GIAN_KHONG_HOP_LE', 400);
  await rejects(tk.thongKeDoanhThu(db, { tuNgay: 'sai-ngay', denNgay: '2026-11-30' }, NOW), 'KHOANG_THOI_GIAN_KHONG_HOP_LE', 400);
  await rejects(tk.thongKeDoanhThu(db, { tuNgay: '2026-11-01', denNgay: '2026-11-30', nhomTheo: 'tuan' }, NOW), 'TIEU_CHI_KHONG_HOP_LE', 400);
});

// ------------------------------------------------------------------ UC22
test('UC22 báo cáo nhập kho: tổng hợp theo phiếu, nhà cung cấp và nguyên vật liệu', async () => {
  const db = await createTestDb();
  const r = await tk.baoCaoNhapKho(db, { tuNgay: '2026-11-01', denNgay: '2026-11-30' }, NOW);

  assert.equal(r.coDuLieu, true);
  assert.equal(r.tongQuan.soPhieu, 8);
  assert.equal(r.tongQuan.tongGiaTri, 14106500);
  assert.equal(r.theoNhaCungCap.reduce((s, n) => s + n.tongGiaTri, 0), r.tongQuan.tongGiaTri);
  assert.equal(r.theoNguyenVatLieu.reduce((s, v) => s + v.tongGiaTri, 0), r.tongQuan.tongGiaTri);

  const ncc1 = await tk.baoCaoNhapKho(db, { tuNgay: '2026-11-01', denNgay: '2026-11-30', maNcc: r.theoNhaCungCap[0].maNcc }, NOW);
  assert.ok(ncc1.phieu.every((p) => p.maNcc === r.theoNhaCungCap[0].maNcc));
});

// ------------------------------------------------------------------ UC23
test('UC23 báo cáo tồn kho tại thời điểm: khớp tồn hiện tại và tái dựng đúng tồn lịch sử', async () => {
  const db = await createTestDb();
  const hienTai = await kho.tonKho(db);
  const bc = await tk.baoCaoTonKho(db, { taiNgay: '2026-11-30' }, NOW);

  assert.equal(bc.tongQuan.tong, hienTai.tongQuan.tong);
  assert.equal(bc.tongQuan.duoiMuc, 2);
  assert.equal(bc.tongQuan.quaNhieu, 1);

  for (const n of hienTai.nvl) {
    const tuongUng = bc.nvl.find((x) => x.maNvl === n.maNvl);
    assert.ok(tuongUng);
    assert.ok(Math.abs(tuongUng.ton - n.ton) < 1e-4, `Lệch tồn ${n.ten}`);
  }

  // Tại 16/11/2026 (sau đợt nhập đầu tiên, trước khi bán từ 17/11): Robusta = 6 kg
  const quaKhu = await tk.baoCaoTonKho(db, { taiNgay: '2026-11-16' }, NOW);
  const robusta = quaKhu.nvl.find((x) => x.maNvl === 1);
  assert.equal(robusta.ton, 6);

  await rejects(tk.baoCaoTonKho(db, { taiNgay: '2026-99-99' }, NOW), 'NGAY_KHONG_HOP_LE', 400);
});
