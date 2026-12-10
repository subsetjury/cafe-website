export class AppError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const ACTIVE = ['Chờ chế biến', 'Đã chế biến']; // trạng thái dòng còn tính tiền
export const ACTIVE_SQL = "('Chờ chế biến','Đã chế biến')";

export const round4 = (x) => Math.round((x + Number.EPSILON) * 1e4) / 1e4;
export const placeholders = (arr) => arr.map(() => '?').join(',');

const p2 = (n) => String(n).padStart(2, '0');
export function fmtDateTime(d) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
}
export const fmtDate = (d) => fmtDateTime(d).slice(0, 10);

export async function setTrangThaiBan(db, maBans, trangThai) {
  if (!maBans.length) return;
  await db.query(`UPDATE Ban SET trang_thai = ? WHERE ma_ban IN (${placeholders(maBans)})`, [trangThai, ...maBans]);
}

// Vi phạm ràng buộc UNIQUE (MySQL: ER_DUP_ENTRY; SQLite khi chạy bằng node:sqlite)
export const isDuplicate = (e) => e?.code === 'ER_DUP_ENTRY' || /UNIQUE constraint failed/i.test(e?.message ?? '');

// Gom nhiều lỗi nhập liệu thành một AppError 400 (mỗi lỗi gắn với một trường để giao diện tô đúng ô)
export const loiNhap = (loi) => new AppError(400, loi.map((l) => l.thongBao).join('. '), { code: 'DU_LIEU_KHONG_HOP_LE', loi });

// Đọc số nguyên từ số hoặc chuỗi chỉ gồm chữ số. Không nhận chuỗi rỗng, '50.000' (kiểu Việt) hay '1,5'
// vì Number() sẽ đọc sai thành 0, 50 và NaN. Trả về NaN nếu không hợp lệ.
export function docSoNguyen(v) {
  if (typeof v === 'number') return Number.isInteger(v) ? v : NaN;
  const s = String(v ?? '').trim();
  return /^-?\d+$/.test(s) ? Number(s) : NaN;
}
