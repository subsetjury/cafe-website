import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET = 'khoa-ky-dung-cho-kiem-thu-khong-dung-that-0123456789';
const { createTestDb } = await import('../testing/sqliteDb.js');
const xt = await import('../src/services/xacThuc.js');
const { kyToken, xacThuc, layBiMat } = await import('../src/services/token.js');
const mk = await import('../src/services/matKhau.js');
const { requireAuth, cauHinhXacThuc, requireUc } = await import('../src/middleware/auth.js');
const tkSvc = await import('../src/services/taiKhoan.js');

const NOW = new Date(2026, 10, 29, 9, 0, 0);
const rejects = (p, code, status) => assert.rejects(p, (e) => {
  if (code) assert.equal(e.extra?.code, code, e.message);
  if (status) assert.equal(e.status, status, e.message);
  return true;
});
const hashCua = async (db, ten) => (await db.query('SELECT mat_khau_ma_hoa AS h FROM TaiKhoan WHERE ten_dang_nhap = ?', [ten]))[0].h;

test.beforeEach(() => xt.datLaiGioiHanDangNhap());

test('mật khẩu: băm scrypt, đọc được dạng SHA-256 cũ, chính sách độ mạnh', async () => {
  const h = await mk.bam('Cafe@123');
  assert.match(h, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  assert.notEqual(h, await mk.bam('Cafe@123'), 'mỗi lần băm có muối khác nhau');
  assert.deepEqual(await mk.kiemTra('Cafe@123', h), { dung: true, canNangCap: false });
  assert.equal((await mk.kiemTra('sai', h)).dung, false);
  const cu = 'ebfe71e0595571db6a1d7fba9a25d499ccc07ea0285391344f8278490de5e857';   // SHA-256 của Cafe@123 trong dữ liệu mẫu
  assert.deepEqual(await mk.kiemTra('Cafe@123', cu), { dung: true, canNangCap: true });
  assert.equal((await mk.kiemTra('khac', cu)).dung, false);
  assert.equal((await mk.kiemTra('x', 'rác')).dung, false);
  assert.equal((await mk.kiemTra('x', null)).dung, false);

  assert.deepEqual(mk.loiDoManh('Cafe@123', 'ai'), []);
  assert.ok(mk.loiDoManh('abc1').length >= 1);                                    // quá ngắn
  assert.ok(mk.loiDoManh('chicochu').some((l) => /chữ và số/.test(l)));
  assert.ok(mk.loiDoManh('12345678').some((l) => /chữ và số/.test(l)));
  assert.ok(mk.loiDoManh('Hung12345', 'hung').some((l) => /tên đăng nhập/.test(l)));
  assert.ok(mk.loiDoManh('password1').some((l) => /phổ biến/.test(l)));
  for (let i = 0; i < 20; i++) assert.deepEqual(mk.loiDoManh(mk.taoMatKhauNgauNhien()), []);
});

test('token: ký, kiểm chữ ký, hết hạn, bị sửa', () => {
  const bm = layBiMat();
  const t = kyToken({ sub: 7 }, bm, NOW.getTime());
  assert.equal(xacThuc(t, bm, NOW.getTime() + 1000).sub, 7);
  assert.equal(xacThuc(t, bm, NOW.getTime() + 9 * 3600 * 1000), null, 'quá 8 giờ thì hết hạn');
  assert.equal(xacThuc(t, 'khoa-khac', NOW.getTime()), null);
  const [a, b, c] = t.split('.');
  const sua = Buffer.from(JSON.stringify({ sub: 1, exp: 9999999999 })).toString('base64url');
  assert.equal(xacThuc(`${a}.${sua}.${c}`, bm, NOW.getTime()), null, 'đổi nội dung thì sai chữ ký');
  for (const rac of ['', 'a.b', 'a.b.c.d', 'x.y.z']) assert.equal(xacThuc(rac, bm, NOW.getTime()), null);
});

test('đăng nhập đúng: có token, quyền theo bảng PhanQuyen, tự nâng cấp dạng băm', async () => {
  const db = await createTestDb();
  assert.match(await hashCua(db, 'thungan.ha'), /^[0-9a-f]{64}$/);
  const r = await xt.dangNhap(db, { tenDangNhap: ' Thungan.HA ', matKhau: 'Cafe@123' }, NOW);
  assert.equal(r.user.id, 2, 'id vẫn là mã nhân viên để các phân hệ cũ dùng làm người lập');
  assert.equal(r.user.maTk, 2);
  assert.equal(r.user.role, 'nhanvien');
  assert.deepEqual(r.user.ucs, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(xacThuc(r.token, layBiMat(), NOW.getTime()).sub, 2);
  assert.match(await hashCua(db, 'thungan.ha'), /^scrypt\$/, 'dạng SHA-256 cũ được đổi sang scrypt');
  const lai = await xt.dangNhap(db, { tenDangNhap: 'thungan.ha', matKhau: 'Cafe@123' }, NOW);
  assert.equal(lai.user.id, 2);
  const [tk] = await db.query('SELECT lan_dang_nhap_cuoi AS l FROM TaiKhoan WHERE ma_tk = 2');
  assert.equal(tk.l, '2026-11-29 09:00:00');
  const ql = await xt.dangNhap(db, { tenDangNhap: 'quanly.quan', matKhau: 'Cafe@123' }, NOW);
  assert.equal(ql.user.ucs.length, 23);
  assert.deepEqual((await xt.dangNhap(db, { tenDangNhap: 'kho.dat', matKhau: 'Cafe@123' }, NOW)).user.ucs, [9, 10, 11, 12]);
});

test('đăng nhập sai: cùng một thông báo cho sai mật khẩu và không có tài khoản', async () => {
  const db = await createTestDb();
  const a = await xt.dangNhap(db, { tenDangNhap: 'thungan.ha', matKhau: 'sai' }, NOW).catch((e) => e);
  const b = await xt.dangNhap(db, { tenDangNhap: 'khong.co', matKhau: 'sai' }, NOW).catch((e) => e);
  assert.equal(a.status, 401);
  assert.equal(a.message, b.message, 'không để lộ tên đăng nhập nào tồn tại');
  assert.equal(a.extra.code, 'SAI_THONG_TIN');
  await rejects(xt.dangNhap(db, { tenDangNhap: '', matKhau: 'x' }, NOW), null, 400);
  await rejects(xt.dangNhap(db, { tenDangNhap: 'thungan.ha' }, NOW), null, 400);
});

test('tài khoản bị khóa hoặc nhân viên nghỉ việc không đăng nhập được', async () => {
  const db = await createTestDb();
  await rejects(xt.dangNhap(db, { tenDangNhap: 'phucvu.tam', matKhau: 'Cafe@123' }, NOW), 'TAI_KHOAN_BI_KHOA', 403);   // mẫu: bị khóa
  assert.equal((await xt.dangNhap(db, { tenDangNhap: 'phucvu.tam', matKhau: 'sai' }, NOW).catch((e) => e)).status, 401, 'sai mật khẩu thì không tiết lộ trạng thái khóa');
  await db.query(`UPDATE NhanVien SET trang_thai = 'Đã nghỉ việc' WHERE ma_nv = 3`);
  await rejects(xt.dangNhap(db, { tenDangNhap: 'phucvu.nam', matKhau: 'Cafe@123' }, NOW), 'TAI_KHOAN_BI_KHOA', 403);
  assert.equal(await xt.layNguoiDung(db, 3), null);
});

test('sai 5 lần thì tạm khóa theo tên đăng nhập, đúng lại sau khi hết cửa sổ', async () => {
  const db = await createTestDb();
  for (let i = 0; i < 5; i++) await xt.dangNhap(db, { tenDangNhap: 'kho.dat', matKhau: 'sai' }, NOW).catch(() => {});
  await rejects(xt.dangNhap(db, { tenDangNhap: 'kho.dat', matKhau: 'Cafe@123' }, NOW), 'DANG_NHAP_QUA_NHIEU', 429);
  await xt.dangNhap(db, { tenDangNhap: 'thungan.ha', matKhau: 'Cafe@123' }, NOW);          // người khác không bị ảnh hưởng
  const sau = new Date(NOW.getTime() + 11 * 60 * 1000);
  assert.equal((await xt.dangNhap(db, { tenDangNhap: 'kho.dat', matKhau: 'Cafe@123' }, sau)).user.id, 5);
});

test('quyền và trạng thái được đọc lại mỗi lần: đổi quyền hoặc khóa có hiệu lực ngay', async () => {
  const db = await createTestDb();
  assert.deepEqual((await xt.layNguoiDung(db, 5)).ucs, [9, 10, 11, 12]);
  await db.query(`DELETE FROM PhanQuyen WHERE ma_tk = 5 AND ma_cn = (SELECT ma_cn FROM ChucNang WHERE ma_uc = 'UC12')`);
  assert.deepEqual((await xt.layNguoiDung(db, 5)).ucs, [9, 10, 11]);
  await db.query(`UPDATE TaiKhoan SET trang_thai = 'Bị khóa' WHERE ma_tk = 5`);
  assert.equal(await xt.layNguoiDung(db, 5), null);
});

test('middleware requireAuth: không token, token sai, tài khoản bị khóa sau khi đăng nhập, thiếu quyền', async () => {
  const db = await createTestDb();
  cauHinhXacThuc(db);
  const chay = async (mw, authorization) => {
    const req = { headers: authorization ? { authorization } : {} };
    const res = { code: null, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    let tiep = false;
    await mw(req, res, () => { tiep = true; });
    return { req, res, tiep };
  };
  assert.equal((await chay(requireAuth)).res.code, 401);
  assert.equal((await chay(requireAuth, 'Bearer rac.rac.rac')).res.code, 401);
  assert.equal((await chay(requireAuth, 'Bearer mock.quanly')).res.code, 401, 'token giả lập cũ không còn hiệu lực');

  const { token } = await xt.dangNhap(db, { tenDangNhap: 'kho.dat', matKhau: 'Cafe@123' }, new Date());
  const ok = await chay(requireAuth, `Bearer ${token}`);
  assert.equal(ok.tiep, true);
  assert.equal(ok.req.user.id, 5);
  const thieu = { user: { ucs: [9] } };
  const res2 = { code: null, status(c) { this.code = c; return this; }, json() { return this; } };
  requireUc(13)(thieu, res2, () => assert.fail('phải bị chặn'));
  assert.equal(res2.code, 403);

  await db.query(`UPDATE TaiKhoan SET trang_thai = 'Bị khóa' WHERE ma_tk = 5`);
  const khoa = await chay(requireAuth, `Bearer ${token}`);
  assert.equal(khoa.res.code, 401);
  assert.equal(khoa.res.body.code, 'TAI_KHOAN_BI_KHOA');
});

test('đổi mật khẩu: kiểm tra mật khẩu cũ, độ mạnh, rồi đăng nhập bằng mật khẩu mới', async () => {
  const db = await createTestDb();
  const u = (await xt.dangNhap(db, { tenDangNhap: 'thungan.ha', matKhau: 'Cafe@123' }, NOW)).user;
  await rejects(xt.doiMatKhau(db, u, { matKhauCu: 'sai', matKhauMoi: 'MoiMoi123' }), 'SAI_MAT_KHAU_CU', 400);
  await rejects(xt.doiMatKhau(db, u, { matKhauCu: 'Cafe@123', matKhauMoi: 'ngan' }), 'MAT_KHAU_YEU', 400);
  await rejects(xt.doiMatKhau(db, u, { matKhauCu: 'Cafe@123', matKhauMoi: 'Cafe@123' }), null, 400);
  await xt.doiMatKhau(db, u, { matKhauCu: 'Cafe@123', matKhauMoi: 'MatKhauMoi9' });
  await rejects(xt.dangNhap(db, { tenDangNhap: 'thungan.ha', matKhau: 'Cafe@123' }, NOW), 'SAI_THONG_TIN');
  assert.equal((await xt.dangNhap(db, { tenDangNhap: 'thungan.ha', matKhau: 'MatKhauMoi9' }, NOW)).user.id, 2);
});

test('đăng nhập nhanh (demo): theo vai trò, tắt được bằng DEMO_LOGIN=0', async () => {
  const db = await createTestDb();
  const ds = await xt.dsDemo(db);
  assert.deepEqual(ds.map((r) => [r.key, r.ucs.length]), [['nhanvien', 8], ['kho', 4], ['quanly', 23]]);
  const r = await xt.dangNhapDemo(db, 'quanly', NOW);
  assert.equal(r.user.id, 1);
  await rejects(xt.dangNhapDemo(db, 'khong-co', NOW), null, 400);
  process.env.DEMO_LOGIN = '0';
  try {
    await rejects(xt.dangNhapDemo(db, 'quanly', NOW), 'DEMO_TAT', 403);
  } finally { delete process.env.DEMO_LOGIN; }
});

test('đổi hoặc đặt lại mật khẩu làm các phiên cũ hết hiệu lực; đổi mật khẩu của chính mình nhận token mới', async () => {
  const db = await createTestDb();
  cauHinhXacThuc(db);
  const chay = async (token) => {
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = { code: null, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    let tiep = false;
    await requireAuth(req, res, () => { tiep = true; });
    return { tiep, res, req };
  };
  const dn = await xt.dangNhap(db, { tenDangNhap: 'kho.dat', matKhau: 'Cafe@123' }, new Date());
  assert.equal((await chay(dn.token)).tiep, true);

  await tkSvc.datLaiMatKhau(db, 5, { matKhau: 'QuanLyDat1' });                       // quản lý đặt lại
  const hetHan = await chay(dn.token);
  assert.equal(hetHan.res.code, 401);
  assert.equal(hetHan.res.body.code, 'HET_PHIEN');

  const moi = await xt.dangNhap(db, { tenDangNhap: 'kho.dat', matKhau: 'QuanLyDat1' }, new Date());
  const doi = await xt.doiMatKhau(db, moi.user, { matKhauCu: 'QuanLyDat1', matKhauMoi: 'TuDoiMoi22' });
  assert.equal((await chay(moi.token)).res.code, 401, 'token trước khi đổi bị loại');
  assert.equal((await chay(doi.token)).tiep, true, 'token mới trả về sau khi đổi dùng được');
});
