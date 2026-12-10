import { scrypt, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const KEY_LEN = 32;
const PHO_BIEN = new Set(['12345678', '123456789', '1234567890', 'password', 'password1', 'matkhau123', 'qwerty123', 'abc12345', 'cafe1234', 'cafe12345']);

// Băm bằng scrypt (có muối ngẫu nhiên), định dạng: scrypt$<muối hex>$<khóa hex>
export async function bam(matKhau) {
  const salt = randomBytes(16);
  const key = await scryptAsync(String(matKhau), salt, KEY_LEN);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

const soSanhGia = () => scryptAsync('khong-ai-dung-mat-khau-nay', Buffer.alloc(16), KEY_LEN);

// Kiểm tra mật khẩu. Hỗ trợ cả định dạng cũ SHA-256 (dữ liệu mẫu) và báo canNangCap để đổi sang scrypt khi đăng nhập đúng.
export async function kiemTra(matKhau, daBam) {
  const s = String(daBam ?? '');
  if (s.startsWith('scrypt$')) {
    const [, saltHex, keyHex] = s.split('$');
    if (!saltHex || !keyHex) return { dung: false, canNangCap: false };
    const key = await scryptAsync(String(matKhau), Buffer.from(saltHex, 'hex'), KEY_LEN);
    const goc = Buffer.from(keyHex, 'hex');
    return { dung: goc.length === key.length && timingSafeEqual(key, goc), canNangCap: false };
  }
  if (/^[0-9a-f]{64}$/.test(s)) {
    const h = createHash('sha256').update(String(matKhau)).digest();
    return { dung: timingSafeEqual(h, Buffer.from(s, 'hex')), canNangCap: true };
  }
  await soSanhGia();                                                   // tốn thời gian tương đương khi không có tài khoản
  return { dung: false, canNangCap: false };
}

// Trả về danh sách lý do mật khẩu chưa đủ mạnh (rỗng = đạt)
export function loiDoManh(matKhau, tenDangNhap = '') {
  const s = String(matKhau ?? '');
  const loi = [];
  if (s.length < 8) loi.push('Mật khẩu phải có ít nhất 8 ký tự');
  if (s.length > 72) loi.push('Mật khẩu tối đa 72 ký tự');
  if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) loi.push('Mật khẩu phải có cả chữ và số');
  if (tenDangNhap && s.toLowerCase().includes(String(tenDangNhap).toLowerCase())) loi.push('Mật khẩu không được chứa tên đăng nhập');
  if (PHO_BIEN.has(s.toLowerCase())) loi.push('Mật khẩu quá phổ biến');
  return loi;
}

const KY_TU = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
export function taoMatKhauNgauNhien(doDai = 10) {
  for (;;) {
    const b = randomBytes(doDai);
    const s = Array.from(b, (x) => KY_TU[x % KY_TU.length]).join('');
    if (/[A-Za-z]/.test(s) && /\d/.test(s)) return s;
  }
}
