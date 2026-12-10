import { AppError, setTrangThaiBan, fmtDateTime } from './util.js';
import { layHoaDon } from './hoaDon.js';
import { dongBoTrangThaiBan } from './datBan.js';

const HINH_THUC = ['Tiền mặt', 'Chuyển khoản', 'Thẻ'];
export const CUA_HANG = { ten: 'Quán Café Nhóm 8', diaChi: '25 Nguyễn Huệ, Quận 1, TP.HCM', dienThoai: '028 3822 0000' };

// Dữ liệu để xem trước / in bill: chỉ gồm các dòng còn tính tiền
export async function layBill(db, maHd) {
  const hd = await layHoaDon(db, Number(maHd));
  return {
    ...hd,
    dong: hd.dong.filter((d) => d.trangThai === 'Chờ chế biến' || d.trangThai === 'Đã chế biến'),
    cuaHang: CUA_HANG,
  };
}

// UC02: thanh toán. Tiền thiếu và giao dịch điện tử lỗi đều trả lỗi để nhân viên chọn lại.
export async function thanhToan(db, maHd, body, user, now = new Date()) {
  const hinh = body.hinhThuc;
  if (!HINH_THUC.includes(hinh)) throw new AppError(400, 'Hình thức thanh toán không hợp lệ');
  const dienTu = hinh !== 'Tiền mặt';
  const khachNhap = Number(body.soTienKhachDua ?? 0);
  if (!dienTu && (!Number.isFinite(khachNhap) || khachNhap < 0)) throw new AppError(400, 'Số tiền khách đưa không hợp lệ');

  const kiemTra = async (q, lock) => {
    const [hd] = await q.query(`SELECT ma_hd, ma_ban, trang_thai, tong_tien FROM HoaDon WHERE ma_hd = ?${lock ? q.forUpdate : ''}`, [Number(maHd)]);
    if (!hd) throw new AppError(404, 'Không tìm thấy hóa đơn');
    if (hd.trang_thai === 'Đã thanh toán') throw new AppError(409, 'Hóa đơn đã được thanh toán', { code: 'DA_THANH_TOAN' });
    if (hd.trang_thai === 'Đã hủy') throw new AppError(409, 'Hóa đơn đã bị hủy', { code: 'DA_HUY' });
    if (Number(hd.tong_tien) <= 0) throw new AppError(409, 'Hóa đơn không còn món nào để thu tiền. Hãy hủy hóa đơn nếu khách không dùng nữa.');
    return { ...hd, tong: Number(hd.tong_tien) };
  };

  const hd0 = await kiemTra(db, false);

  // 4a: tiền mặt không đủ
  if (!dienTu && khachNhap < hd0.tong) {
    throw new AppError(422, `Số tiền khách đưa còn thiếu ${hd0.tong - khachNhap} đ`, { code: 'THIEU_TIEN', thieu: hd0.tong - khachNhap });
  }
  // 5a: thanh toán điện tử lỗi (giaLapLoi dùng để demo; khi tích hợp cổng thanh toán thật, thay bằng kết quả của cổng)
  if (dienTu && body.giaLapLoi && process.env.NODE_ENV !== 'production') {
    await db.tx(async (tx) => {
      await tx.query(
        `INSERT INTO GiaoDich (ma_hd, ma_nv, hinh_thuc, so_tien_thanh_toan, so_tien_khach_dua, tien_thua, trang_thai, ma_tham_chieu, ghi_chu, thoi_gian)
         VALUES (?,?,?,?,0,0,'Thất bại',NULL,?,?)`,
        [hd0.ma_hd, user.id, hinh, hd0.tong, 'Giao dịch điện tử không thành công', fmtDateTime(now)]);
    });
    throw new AppError(422, 'Thanh toán điện tử không thành công. Hãy chọn lại hình thức thanh toán.', { code: 'GIAO_DICH_LOI' });
  }

  return db.tx(async (tx) => {
    const hd = await kiemTra(tx, true);
    const khach = dienTu ? hd.tong : khachNhap;
    if (khach < hd.tong) throw new AppError(422, `Số tiền khách đưa còn thiếu ${hd.tong - khach} đ`, { code: 'THIEU_TIEN', thieu: hd.tong - khach });
    const tienThua = khach - hd.tong;
    const ref = dienTu ? `${hinh === 'Thẻ' ? 'POS' : 'VCB'}${String(now.getTime()).slice(-10)}` : null;

    await tx.query(
      `INSERT INTO GiaoDich (ma_hd, ma_nv, hinh_thuc, so_tien_thanh_toan, so_tien_khach_dua, tien_thua, trang_thai, ma_tham_chieu, thoi_gian)
       VALUES (?,?,?,?,?,?,'Thành công',?,?)`,
      [hd.ma_hd, user.id, hinh, hd.tong, khach, tienThua, ref, fmtDateTime(now)]);
    await tx.query(`UPDATE HoaDon SET trang_thai = 'Đã thanh toán', thoi_gian_thanh_toan = ? WHERE ma_hd = ?`, [fmtDateTime(now), hd.ma_hd]);
    const ghep = await tx.query('SELECT ma_ban FROM HoaDonBan WHERE ma_hd = ?', [hd.ma_hd]);
    const cacBan = [hd.ma_ban, ...ghep.map((g) => g.ma_ban)];
    await setTrangThaiBan(tx, cacBan, 'Trống');
    await dongBoTrangThaiBan(tx, cacBan, now);
    // Tồn kho đã được trừ khi xác nhận hóa đơn (UC01), nên không trừ lại ở đây.
    return { tienThua, hoaDon: await layBill(tx, hd.ma_hd) };
  });
}

// 7a: máy in lỗi -> in lại hoặc xuất bill điện tử
export async function inBill(db, maHd, kieu) {
  const [hd] = await db.query('SELECT trang_thai FROM HoaDon WHERE ma_hd = ?', [Number(maHd)]);
  if (!hd) throw new AppError(404, 'Không tìm thấy hóa đơn');
  if (hd.trang_thai !== 'Đã thanh toán') throw new AppError(409, 'Chỉ in bill cho hóa đơn đã thanh toán');
  if (kieu === 'in') await db.query('UPDATE HoaDon SET so_lan_in = so_lan_in + 1 WHERE ma_hd = ?', [Number(maHd)]);
  else if (kieu === 'dien-tu') await db.query('UPDATE HoaDon SET bill_dien_tu = 1 WHERE ma_hd = ?', [Number(maHd)]);
  else throw new AppError(400, 'Kiểu bill không hợp lệ');
  return layBill(db, maHd);
}
