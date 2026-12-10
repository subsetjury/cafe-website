import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// Token dạng JWT (HS256) tự ký bằng crypto, không cần thư viện ngoài
const b64 = (x) => Buffer.from(x).toString('base64url');
const HAN_GIO = () => Number(process.env.TOKEN_TTL_HOURS || 8);

export function kyToken(payload, biMat, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const dau = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const than = b64(JSON.stringify({ ...payload, iat, exp: iat + Math.round(HAN_GIO() * 3600) }));
  const ky = createHmac('sha256', biMat).update(`${dau}.${than}`).digest('base64url');
  return `${dau}.${than}.${ky}`;
}

// Trả về payload nếu chữ ký đúng và chưa hết hạn, ngược lại null
export function xacThuc(token, biMat, now = Date.now()) {
  const p = String(token ?? '').split('.');
  if (p.length !== 3) return null;
  const mong = createHmac('sha256', biMat).update(`${p[0]}.${p[1]}`).digest();
  let co;
  try { co = Buffer.from(p[2], 'base64url'); } catch { return null; }
  if (co.length !== mong.length || !timingSafeEqual(co, mong)) return null;
  try {
    const t = JSON.parse(Buffer.from(p[1], 'base64url').toString('utf8'));
    return typeof t.exp === 'number' && t.exp > Math.floor(now / 1000) ? t : null;
  } catch { return null; }
}

// Khóa ký: biến môi trường JWT_SECRET; nếu chưa đặt thì tạo một lần và lưu vào server/data/jwt.secret để không bị đăng xuất mỗi lần khởi động lại
let boNho = null;
export function layBiMat() {
  if (boNho) return boNho;
  if (process.env.JWT_SECRET) return (boNho = process.env.JWT_SECRET);
  const file = new URL('../../data/jwt.secret', import.meta.url);
  try {
    boNho = readFileSync(file, 'utf8').trim();
    if (boNho.length >= 32) return boNho;
  } catch { /* chưa có file */ }
  boNho = randomBytes(48).toString('hex');
  try {
    mkdirSync(new URL('../../data/', import.meta.url), { recursive: true });
    writeFileSync(file, boNho, { mode: 0o600 });
  } catch { console.warn('Không lưu được khóa ký token; phiên đăng nhập sẽ mất khi khởi động lại server.'); }
  return boNho;
}
