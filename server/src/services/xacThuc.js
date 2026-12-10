import { createHash } from 'node:crypto';
import { AppError, fmtDateTime } from './util.js';
import { bam, kiemTra, loiDoManh } from './matKhau.js';
import { kyToken, layBiMat } from './token.js';
import { ROLES } from '../config/roles.js';

const VAI_TRO = {
  'Quản lý': { key: 'quanly', label: 'Người quản lý' },
  'Nhân viên': { key: 'nhanvien', label: 'Nhân viên phục vụ / Thu ngân' },
  'Kho': { key: 'kho', label: 'Bộ phận kho' },
};

async function dsQuyen(q, maTk) {
  const rows = await q.query('SELECT cn.ma_uc FROM PhanQuyen pq JOIN ChucNang cn ON cn.ma_cn = pq.ma_cn WHERE pq.ma_tk = ?', [maTk]);
  return rows.map((r) => Number(String(r.ma_uc).replace(/\D/g, ''))).filter(Number.isInteger).sort((a, b) => a - b);
}

// Người dùng hiện tại theo dữ liệu mới nhất: khóa tài khoản hoặc đổi quyền có hiệu lực ngay ở các yêu cầu sau.
export const dauVanTay = (hash) => createHash('sha256').update(String(hash ?? '')).digest('hex').slice(0, 16);

export async function layNguoiDung(q, maTk) {
  const [r] = await q.query(
    `SELECT tk.ma_tk, tk.ma_nv, tk.ten_dang_nhap, tk.vai_tro, tk.trang_thai, tk.mat_khau_ma_hoa, nv.ho_ten, nv.chuc_vu, nv.trang_thai AS nv_tt
     FROM TaiKhoan tk JOIN NhanVien nv ON nv.ma_nv = tk.ma_nv WHERE tk.ma_tk = ?`, [Number(maTk)]);
  if (!r || r.trang_thai !== 'Hoạt động' || r.nv_tt !== 'Đang làm việc') return null;
  const v = VAI_TRO[r.vai_tro] ?? { key: 'nhanvien', label: r.vai_tro };
  const user = {
    id: r.ma_nv, maTk: r.ma_tk, tenDangNhap: r.ten_dang_nhap, name: r.ho_ten, chucVu: r.chuc_vu,
    role: v.key, roleLabel: v.label, ucs: await dsQuyen(q, r.ma_tk),
  };
  Object.defineProperty(user, 'pv', { value: dauVanTay(r.mat_khau_ma_hoa), enumerable: false });   // không lộ ra JSON
  return user;
}

// Chống dò mật khẩu: sai 5 lần trong 10 phút thì tạm khóa theo tên đăng nhập
const SAI = new Map();
const TOI_DA_SAI = 5;
const CUA_SO_MS = 10 * 60 * 1000;
export const datLaiGioiHanDangNhap = () => SAI.clear();
function kiemTraGioiHan(ten, ms) {
  const cu = SAI.get(ten);
  if (!cu) return;
  const gan = cu.filter((t) => ms - t < CUA_SO_MS);
  if (!gan.length) { SAI.delete(ten); return; }
  SAI.set(ten, gan);
  if (gan.length >= TOI_DA_SAI) throw new AppError(429, 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau vài phút.', { code: 'DANG_NHAP_QUA_NHIEU' });
}
const ghiSai = (ten, ms) => SAI.set(ten, [...(SAI.get(ten) ?? []), ms]);

async function phatToken(db, maTk, now) {
  const user = await layNguoiDung(db, maTk);
  if (!user) throw new AppError(403, 'Tài khoản đã bị khóa hoặc nhân viên đã nghỉ việc. Hãy liên hệ quản lý.', { code: 'TAI_KHOAN_BI_KHOA' });
  await db.query('UPDATE TaiKhoan SET lan_dang_nhap_cuoi = ? WHERE ma_tk = ?', [fmtDateTime(now), maTk]);
  return { token: kyToken({ sub: maTk, pv: user.pv }, layBiMat(), now.getTime()), user };
}

export async function dangNhap(db, { tenDangNhap, matKhau } = {}, now = new Date()) {
  const ten = String(tenDangNhap ?? '').trim().toLowerCase();
  if (!ten || !matKhau) throw new AppError(400, 'Vui lòng nhập tên đăng nhập và mật khẩu');
  kiemTraGioiHan(ten, now.getTime());
  const [r] = await db.query(
    `SELECT tk.ma_tk, tk.mat_khau_ma_hoa, tk.trang_thai, nv.trang_thai AS nv_tt
     FROM TaiKhoan tk JOIN NhanVien nv ON nv.ma_nv = tk.ma_nv WHERE LOWER(tk.ten_dang_nhap) = ?`, [ten]);
  const kq = await kiemTra(matKhau, r?.mat_khau_ma_hoa);
  if (!r || !kq.dung) {
    ghiSai(ten, now.getTime());
    throw new AppError(401, 'Tên đăng nhập hoặc mật khẩu không đúng', { code: 'SAI_THONG_TIN' });
  }
  if (r.trang_thai !== 'Hoạt động' || r.nv_tt !== 'Đang làm việc') {
    throw new AppError(403, 'Tài khoản đã bị khóa hoặc nhân viên đã nghỉ việc. Hãy liên hệ quản lý.', { code: 'TAI_KHOAN_BI_KHOA' });
  }
  SAI.delete(ten);
  if (kq.canNangCap) await db.query('UPDATE TaiKhoan SET mat_khau_ma_hoa = ? WHERE ma_tk = ?', [await bam(matKhau), r.ma_tk]); // đổi dạng băm cũ sang scrypt
  return phatToken(db, r.ma_tk, now);
}

// ---- Đăng nhập nhanh theo vai trò (chỉ để demo; tắt bằng DEMO_LOGIN=0 hoặc NODE_ENV=production)
export const choPhepDemo = () => process.env.DEMO_LOGIN !== '0' && process.env.NODE_ENV !== 'production';

async function taiKhoanDemo(db, roleKey) {
  const role = ROLES[roleKey];
  if (!role) throw new AppError(400, 'Vai trò không hợp lệ');
  const [tk] = await db.query('SELECT ma_tk FROM TaiKhoan WHERE ma_nv = ?', [role.demoUser.id]);
  return tk?.ma_tk ?? null;
}

export async function dangNhapDemo(db, roleKey, now = new Date()) {
  if (!choPhepDemo()) throw new AppError(403, 'Đăng nhập nhanh đã tắt. Hãy nhập tên đăng nhập và mật khẩu.', { code: 'DEMO_TAT' });
  const maTk = await taiKhoanDemo(db, roleKey);
  if (!maTk) throw new AppError(403, 'Tài khoản demo của vai trò này không còn', { code: 'TAI_KHOAN_BI_KHOA' });
  return phatToken(db, maTk, now);
}

export async function dsDemo(db) {
  const out = [];
  for (const [key, role] of Object.entries(ROLES)) {
    const maTk = await taiKhoanDemo(db, key);
    const u = maTk ? await layNguoiDung(db, maTk) : null;
    if (u) out.push({ key, label: role.label, ucs: u.ucs });
  }
  return out;
}

export async function doiMatKhau(db, user, { matKhauCu, matKhauMoi } = {}) {
  const [r] = await db.query('SELECT mat_khau_ma_hoa FROM TaiKhoan WHERE ma_tk = ?', [user.maTk]);
  if (!(await kiemTra(matKhauCu ?? '', r?.mat_khau_ma_hoa)).dung) throw new AppError(400, 'Mật khẩu hiện tại không đúng', { code: 'SAI_MAT_KHAU_CU' });
  const loi = loiDoManh(matKhauMoi, user.tenDangNhap);
  if (loi.length) throw new AppError(400, loi.join('. '), { code: 'MAT_KHAU_YEU', loi });
  if (matKhauMoi === matKhauCu) throw new AppError(400, 'Mật khẩu mới phải khác mật khẩu hiện tại');
  await db.query('UPDATE TaiKhoan SET mat_khau_ma_hoa = ? WHERE ma_tk = ?', [await bam(matKhauMoi), user.maTk]);
  const { token } = await phatToken(db, user.maTk, new Date());     // phiên cũ hết hiệu lực, phiên này nhận token mới
  return { message: 'Đã đổi mật khẩu', token };
}
