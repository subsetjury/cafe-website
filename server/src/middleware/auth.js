import { xacThuc, layBiMat } from '../services/token.js';
import { layNguoiDung } from '../services/xacThuc.js';

let nguon = null;
// app.js gọi một lần để middleware biết dùng CSDL nào khi kiểm tra tài khoản
export function cauHinhXacThuc(db) { nguon = db; }

// Token Bearer (JWT). Mỗi yêu cầu đọc lại tài khoản: tài khoản bị khóa hoặc đổi quyền có hiệu lực ngay.
export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const payload = xacThuc(token, layBiMat());
    if (!payload) return res.status(401).json({ message: 'Chưa đăng nhập hoặc phiên đăng nhập đã hết hạn', code: 'HET_PHIEN' });
    const user = await layNguoiDung(nguon, payload.sub);
    if (user && user.pv !== payload.pv) return res.status(401).json({ message: 'Mật khẩu đã thay đổi, vui lòng đăng nhập lại', code: 'HET_PHIEN' });
    if (!user) return res.status(401).json({ message: 'Tài khoản đã bị khóa hoặc không còn hiệu lực', code: 'TAI_KHOAN_BI_KHOA' });
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

// Dùng cho route cố định một UC: router.post('/hoa-don', requireAuth, requireUc(1), handler)
export function requireUc(ucId) {
  return (req, res, next) => {
    if (!req.user.ucs.includes(ucId)) {
      return res.status(403).json({ message: 'Tài khoản của bạn không có quyền dùng chức năng này' });
    }
    next();
  };
}

// Cho phép nếu có ít nhất một trong các UC
export function requireAnyUc(ucIds) {
  return (req, res, next) => {
    if (!ucIds.some((id) => req.user.ucs.includes(id))) {
      return res.status(403).json({ message: 'Tài khoản của bạn không có quyền dùng chức năng này' });
    }
    next();
  };
}
