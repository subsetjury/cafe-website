import { AppError, setTrangThaiBan, fmtDateTime } from './util.js';

// Hóa đơn chưa thanh toán đang gắn với bàn (bàn chính hoặc bàn ghép)
export async function timHoaDonMo(db, maBan) {
  const rows = await db.query(
    `SELECT h.ma_hd FROM HoaDon h
     WHERE h.trang_thai = 'Chưa thanh toán'
       AND (h.ma_ban = ? OR h.ma_hd IN (SELECT hb.ma_hd FROM HoaDonBan hb WHERE hb.ma_ban = ?))
     LIMIT 1`, [maBan, maBan]);
  return rows[0]?.ma_hd ?? null;
}

// Sơ đồ bàn: trạng thái từng bàn kèm hóa đơn đang mở / phiếu đặt sắp tới
export async function danhSachBan(db) {
  const bans = await db.query('SELECT ma_ban, ten_ban, khu_vuc, suc_chua, trang_thai FROM Ban ORDER BY ma_ban');
  const hds = await db.query(
    `SELECT h.ma_hd, h.ma_ban, h.tam_tinh, h.tong_tien, h.thoi_gian_lap,
            (SELECT COALESCE(SUM(c.so_luong), 0) FROM ChiTietHoaDon c
             WHERE c.ma_hd = h.ma_hd AND c.trang_thai IN ('Chờ chế biến','Đã chế biến')) AS so_mon
     FROM HoaDon h WHERE h.trang_thai = 'Chưa thanh toán'`);
  const ghep = await db.query(
    `SELECT hb.ma_hd, hb.ma_ban FROM HoaDonBan hb
     JOIN HoaDon h ON h.ma_hd = hb.ma_hd WHERE h.trang_thai = 'Chưa thanh toán'`);
  const dat = await db.query(
    `SELECT p.ma_phieu, p.ma_ban, p.thoi_gian_den, p.so_nguoi, kh.ho_ten, kh.so_dien_thoai
     FROM PhieuDatBan p JOIN KhachHang kh ON kh.ma_kh = p.ma_kh
     WHERE p.trang_thai = 'Đã đặt' ORDER BY p.thoi_gian_den`);

  const tenBan = new Map(bans.map((b) => [b.ma_ban, b.ten_ban]));
  const hdInfo = new Map(hds.map((h) => [h.ma_hd, {
    maHd: h.ma_hd, banChinh: h.ma_ban, tamTinh: Number(h.tam_tinh), tongTien: Number(h.tong_tien),
    soMon: Number(h.so_mon), thoiGianLap: h.thoi_gian_lap, cacBan: [h.ma_ban],
  }]));
  for (const g of ghep) hdInfo.get(g.ma_hd)?.cacBan.push(g.ma_ban);

  const hdCuaBan = new Map();
  for (const info of hdInfo.values()) {
    for (const mb of info.cacBan) {
      hdCuaBan.set(mb, { ...info, vaiTro: mb === info.banChinh ? 'chinh' : 'ghep',
        tenCacBan: info.cacBan.map((x) => tenBan.get(x)) });
    }
  }
  const phieuCuaBan = new Map();
  for (const p of dat) {
    if (!phieuCuaBan.has(p.ma_ban)) {
      phieuCuaBan.set(p.ma_ban, { maPhieu: p.ma_phieu, tenKhach: p.ho_ten, sdt: p.so_dien_thoai,
        thoiGianDen: p.thoi_gian_den, soNguoi: p.so_nguoi });
    }
  }
  return bans.map((b) => ({
    maBan: b.ma_ban, tenBan: b.ten_ban, khuVuc: b.khu_vuc, sucChua: b.suc_chua, trangThai: b.trang_thai,
    hoaDon: hdCuaBan.get(b.ma_ban) ?? null,
    phieuDat: b.trang_thai === 'Đã đặt' ? phieuCuaBan.get(b.ma_ban) ?? null : null,
  }));
}

async function kiemTraNguonVaDich(tx, maBanNguon, maBanDich) {
  if (!Number.isInteger(maBanNguon) || !Number.isInteger(maBanDich)) throw new AppError(400, 'Chưa chọn đủ bàn nguồn và bàn đích');
  if (maBanNguon === maBanDich) throw new AppError(400, 'Bàn đích phải khác bàn nguồn');
  const maHd = await timHoaDonMo(tx, maBanNguon);
  if (!maHd) throw new AppError(409, 'Bàn nguồn chưa có hóa đơn, không thể ghép / chuyển', { code: 'NGUON_CHUA_CO_HOA_DON' }); // 4b
  const [dich] = await tx.query(`SELECT ma_ban, ten_ban, trang_thai FROM Ban WHERE ma_ban = ?${tx.forUpdate}`, [maBanDich]);
  if (!dich) throw new AppError(404, 'Không tìm thấy bàn đích');
  if (dich.trang_thai === 'Đã đặt') throw new AppError(409, `${dich.ten_ban} đã được đặt trước, hãy chọn bàn khác`, { code: 'DICH_DA_DAT' }); // 4a
  if (dich.trang_thai === 'Đang phục vụ') throw new AppError(409, `${dich.ten_ban} đang có khách, hãy chọn bàn khác`, { code: 'DICH_CO_KHACH' }); // 4a
  return { maHd, dich };
}

// Ghép bàn: bàn đích (đang trống) được gộp vào hóa đơn của bàn nguồn
export async function ghepBan(db, { maBanNguon, maBanDich }, now) {
  return db.tx(async (tx) => {
    const { maHd, dich } = await kiemTraNguonVaDich(tx, Number(maBanNguon), Number(maBanDich));
    await tx.query('INSERT INTO HoaDonBan (ma_hd, ma_ban, thoi_gian_ghep) VALUES (?,?,?)', [maHd, dich.ma_ban, fmtDateTime(now)]);
    await setTrangThaiBan(tx, [dich.ma_ban], 'Đang phục vụ');
    return { maHd, message: `Đã ghép ${dich.ten_ban} vào hóa đơn #${maHd}` };
  });
}

// Chuyển bàn: hóa đơn chuyển sang bàn đích, bàn nguồn thành Trống
export async function chuyenBan(db, { maBanNguon, maBanDich }) {
  return db.tx(async (tx) => {
    const nguon = Number(maBanNguon);
    const { maHd, dich } = await kiemTraNguonVaDich(tx, nguon, Number(maBanDich));
    const [hd] = await tx.query('SELECT ma_ban FROM HoaDon WHERE ma_hd = ?', [maHd]);
    if (hd.ma_ban === nguon) {
      await tx.query('UPDATE HoaDon SET ma_ban = ? WHERE ma_hd = ?', [dich.ma_ban, maHd]);
    } else {
      await tx.query('UPDATE HoaDonBan SET ma_ban = ? WHERE ma_hd = ? AND ma_ban = ?', [dich.ma_ban, maHd, nguon]);
    }
    await setTrangThaiBan(tx, [nguon], 'Trống');
    await setTrangThaiBan(tx, [dich.ma_ban], 'Đang phục vụ');
    return { maHd, message: `Đã chuyển hóa đơn #${maHd} sang ${dich.ten_ban}` };
  });
}
