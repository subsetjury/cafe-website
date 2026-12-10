import { placeholders, round4, fmtDateTime } from './util.js';

// Định mức của các khẩu phần: Map<maKp, [{maNvl, soLuong}]>
export async function loadRecipes(db, kpIds) {
  const map = new Map();
  if (!kpIds.length) return map;
  const rows = await db.query(
    `SELECT ma_kp, ma_nvl, so_luong FROM DinhMuc WHERE ma_kp IN (${placeholders(kpIds)})`, kpIds);
  for (const r of rows) {
    if (!map.has(r.ma_kp)) map.set(r.ma_kp, []);
    map.get(r.ma_kp).push({ maNvl: r.ma_nvl, soLuong: Number(r.so_luong) });
  }
  return map;
}

// Tổng nguyên vật liệu cần cho danh sách [{maKp, soLuong}] -> Map<maNvl, số lượng>
export function needOf(lines, recipes) {
  const need = new Map();
  for (const l of lines) {
    for (const r of recipes.get(l.maKp) ?? []) {
      need.set(r.maNvl, round4((need.get(r.maNvl) ?? 0) + r.soLuong * l.soLuong));
    }
  }
  return need;
}

// kiemTraNguyenLieu: trả về danh sách nguyên vật liệu không đủ (rỗng = đủ)
export async function checkStock(db, need, { lock = false } = {}) {
  const ids = [...need.keys()];
  if (!ids.length) return [];
  const rows = await db.query(
    `SELECT ma_nvl, ten_nvl, don_vi_tinh, so_luong_ton, trang_thai FROM NguyenVatLieu
     WHERE ma_nvl IN (${placeholders(ids)})${lock ? db.forUpdate : ''}`, ids);
  const thieu = [];
  for (const r of rows) {
    const can = need.get(r.ma_nvl);
    if (r.trang_thai !== 'Đang sử dụng' || Number(r.so_luong_ton) + 1e-9 < can) {
      thieu.push({ maNvl: r.ma_nvl, ten: r.ten_nvl, donVi: r.don_vi_tinh, can, ton: Number(r.so_luong_ton) });
    }
  }
  return thieu;
}

// truNguyenLieu (sign = -1, 'Xuất bán') / hoanTraNguyenLieu (sign = +1, 'Hoàn kho'): cập nhật tồn và ghi sổ BienDongKho
export async function ghiBienDong(db, need, sign, loai, maHd, ghiChu, now) {
  for (const [maNvl, qty] of need) {
    if (qty <= 0) continue;
    const delta = round4(sign * qty);
    await db.query('UPDATE NguyenVatLieu SET so_luong_ton = ROUND(so_luong_ton + ?, 4) WHERE ma_nvl = ?', [delta, maNvl]);
    await db.query(
      'INSERT INTO BienDongKho (ma_nvl, loai, so_luong, thoi_gian, ma_hd, ghi_chu) VALUES (?,?,?,?,?,?)',
      [maNvl, loai, delta, fmtDateTime(now), maHd, ghiChu]);
  }
}

// Số phần tối đa còn làm được của mỗi khẩu phần theo tồn kho hiện tại: Map<maKp, số phần | null (không có định mức)>
export async function soPhanToiDa(db) {
  const rows = await db.query(
    `SELECT dm.ma_kp, dm.so_luong AS dinh_muc, n.so_luong_ton, n.trang_thai
     FROM DinhMuc dm JOIN NguyenVatLieu n ON n.ma_nvl = dm.ma_nvl`);
  const map = new Map();
  for (const r of rows) {
    const n = r.trang_thai !== 'Đang sử dụng' ? 0 : Math.floor((Number(r.so_luong_ton) + 1e-9) / Number(r.dinh_muc));
    map.set(r.ma_kp, Math.min(map.get(r.ma_kp) ?? Infinity, n));
  }
  return map;
}
