import { giaHienHanh } from './pricing.js';
import { soPhanToiDa } from './inventory.js';

// layThucDon(): món + khẩu phần + giá hiện hành + số phần còn làm được theo tồn kho
export async function layThucDon(db, now) {
  const rows = await db.query(
    `SELECT m.ma_mon, m.ten_mon, m.mo_ta, m.phong_cach, m.hinh_anh, m.trang_thai AS mon_tt, nm.ma_nhom, nm.ten_nhom, kp.ma_kp, kp.ten_kp, kp.quy_cach
     FROM Mon m
     JOIN NhomMon nm ON nm.ma_nhom = m.ma_nhom
     JOIN KhauPhan kp ON kp.ma_mon = m.ma_mon
     ORDER BY nm.ma_nhom, m.ma_mon, kp.ma_kp`);
  const gia = await giaHienHanh(db, rows.map((r) => r.ma_kp), now);
  const toiDa = await soPhanToiDa(db);

  const nhom = new Map();
  const mon = new Map();
  for (const r of rows) {
    if (!nhom.has(r.ma_nhom)) nhom.set(r.ma_nhom, { maNhom: r.ma_nhom, tenNhom: r.ten_nhom, mon: [] });
    if (!mon.has(r.ma_mon)) {
      const m = { maMon: r.ma_mon, tenMon: r.ten_mon, moTa: r.mo_ta, phongCach: r.phong_cach, hinhAnh: r.hinh_anh, dangBan: r.mon_tt === 'Đang bán', khauPhan: [] };
      mon.set(r.ma_mon, m);
      nhom.get(r.ma_nhom).mon.push(m);
    }
    const sl = toiDa.has(r.ma_kp) ? toiDa.get(r.ma_kp) : null; // null: không khai báo định mức
    mon.get(r.ma_mon).khauPhan.push({
      maKp: r.ma_kp, tenKp: r.ten_kp, quyCach: r.quy_cach,
      gia: gia.get(r.ma_kp) ?? null,
      soPhanConLai: sl,
      hetNguyenLieu: sl !== null && sl < 1,
    });
  }
  return [...nhom.values()];
}
