import { placeholders, fmtDate } from './util.js';

// Giá bán hiện hành tại một thời điểm: Map<maKp, giá>
export async function giaHienHanh(db, kpIds, now) {
  const map = new Map();
  if (!kpIds.length) return map;
  const rows = await db.query(
    `SELECT g.ma_kp, g.gia FROM GiaBan g
     WHERE g.ma_kp IN (${placeholders(kpIds)})
       AND g.ngay_ap_dung = (SELECT MAX(g2.ngay_ap_dung) FROM GiaBan g2
                             WHERE g2.ma_kp = g.ma_kp AND g2.ngay_ap_dung <= ?)`,
    [...kpIds, fmtDate(now)]);
  for (const r of rows) map.set(r.ma_kp, Number(r.gia));
  return map;
}

// tinhTamTinh + áp dụng khuyến mãi. lines: [{maMon, soLuong, donGia}]
// Mỗi hóa đơn chỉ áp dụng 1 khuyến mãi: chọn chương trình giảm nhiều nhất.
export async function tinhTien(db, lines, now) {
  const tamTinh = lines.reduce((s, l) => s + l.soLuong * l.donGia, 0);
  const ngay = fmtDate(now);
  const kms = await db.query(
    `SELECT ma_km, ten_km, hinh_thuc_giam, gia_tri_giam, pham_vi_ap_dung, ma_mon, gia_tri_don_toi_thieu, giam_toi_da
     FROM KhuyenMai WHERE trang_thai = 'Đang áp dụng' AND ngay_bat_dau <= ? AND ngay_ket_thuc >= ?`, [ngay, ngay]);

  let best = { tien: 0, km: null };
  for (const km of kms) {
    if (tamTinh < Number(km.gia_tri_don_toi_thieu)) continue;
    const base = km.pham_vi_ap_dung === 'Toàn hóa đơn'
      ? tamTinh
      : lines.filter((l) => l.maMon === km.ma_mon).reduce((s, l) => s + l.soLuong * l.donGia, 0);
    if (base <= 0) continue;
    let tien = km.hinh_thuc_giam === 'Phần trăm'
      ? Math.floor((base * Number(km.gia_tri_giam)) / 100)
      : Number(km.gia_tri_giam);
    if (km.giam_toi_da) tien = Math.min(tien, Number(km.giam_toi_da));
    tien = Math.min(tien, tamTinh);
    if (tien > best.tien) best = { tien, km: { maKm: km.ma_km, ten: km.ten_km } };
  }
  return { tamTinh, tienGiam: best.tien, tongTien: tamTinh - best.tien, khuyenMai: best.km };
}
