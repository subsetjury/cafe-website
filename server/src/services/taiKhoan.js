import { AppError, loiNhap, docSoNguyen, fmtDateTime, placeholders } from './util.js';
import { bam, loiDoManh, taoMatKhauNgauNhien } from './matKhau.js';

export const VAI_TRO = ['Quản lý', 'Nhân viên', 'Kho'];
const dai = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
// Quyền mặc định theo vai trò (số thứ tự use case)
export const QUYEN_MAC_DINH = { 'Quản lý': dai(1, 23), 'Nhân viên': dai(1, 8), 'Kho': dai(9, 12) };
const vi = new Intl.Collator('vi');

const SQL_TK = `SELECT tk.ma_tk, tk.ma_nv, tk.ten_dang_nhap, tk.vai_tro, tk.trang_thai, tk.ngay_tao, tk.lan_dang_nhap_cuoi,
    nv.ho_ten, nv.chuc_vu, nv.trang_thai AS nv_tt,
    (SELECT COUNT(*) FROM PhanQuyen p WHERE p.ma_tk = tk.ma_tk) AS so_quyen
  FROM TaiKhoan tk JOIN NhanVien nv ON nv.ma_nv = tk.ma_nv`;

const tkCua = (r) => ({
  maTk: r.ma_tk, maNv: r.ma_nv, tenDangNhap: r.ten_dang_nhap, hoTen: r.ho_ten, chucVu: r.chuc_vu, vaiTro: r.vai_tro,
  trangThai: r.trang_thai, nhanVienNghiViec: r.nv_tt !== 'Đang làm việc', ngayTao: r.ngay_tao,
  lanDangNhapCuoi: r.lan_dang_nhap_cuoi, soQuyen: Number(r.so_quyen),
});

async function layTk(q, maTk) {
  const [r] = await q.query(`${SQL_TK} WHERE tk.ma_tk = ?`, [Number(maTk)]);
  if (!r) throw new AppError(404, 'Không tìm thấy tài khoản', { code: 'KHONG_TIM_THAY' });
  return tkCua(r);
}

// ---- quản trị: tài khoản đang hoạt động, của nhân viên đang làm việc, có đồng thời UC19 (tài khoản) và UC20 (phân quyền)
const TU_QUAN_TRI = `FROM TaiKhoan tk JOIN NhanVien nv ON nv.ma_nv = tk.ma_nv
  WHERE tk.trang_thai = 'Hoạt động' AND nv.trang_thai = 'Đang làm việc'
    AND EXISTS (SELECT 1 FROM PhanQuyen p JOIN ChucNang c ON c.ma_cn = p.ma_cn WHERE p.ma_tk = tk.ma_tk AND c.ma_uc = 'UC19')
    AND EXISTS (SELECT 1 FROM PhanQuyen p JOIN ChucNang c ON c.ma_cn = p.ma_cn WHERE p.ma_tk = tk.ma_tk AND c.ma_uc = 'UC20')`;
export async function laQuanTri(q, maTk) {
  return Number((await q.query(`SELECT COUNT(*) AS n ${TU_QUAN_TRI} AND tk.ma_tk = ?`, [Number(maTk)]))[0].n) > 0;
}
export async function soQuanTriKhac(q, maTk) {
  return Number((await q.query(`SELECT COUNT(*) AS n ${TU_QUAN_TRI} AND tk.ma_tk <> ?`, [Number(maTk)]))[0].n);
}

// ================================================================ UC19 – quản lý tài khoản
export async function dsTaiKhoan(db) {
  return (await db.query(`${SQL_TK} ORDER BY tk.ma_tk`)).map(tkCua);
}

export async function nhanVienChuaCoTaiKhoan(db) {
  const rows = await db.query(
    `SELECT nv.ma_nv, nv.ho_ten, nv.chuc_vu FROM NhanVien nv
     WHERE nv.trang_thai = 'Đang làm việc' AND NOT EXISTS (SELECT 1 FROM TaiKhoan tk WHERE tk.ma_nv = nv.ma_nv)`);
  return rows.sort((a, b) => vi.compare(a.ho_ten, b.ho_ten)).map((r) => ({ maNv: r.ma_nv, hoTen: r.ho_ten, chucVu: r.chuc_vu }));
}

async function quyenMacDinh(q, vaiTro) {
  const cn = await q.query('SELECT ma_cn, ma_uc FROM ChucNang');
  const can = new Set(QUYEN_MAC_DINH[vaiTro]);
  return cn.filter((c) => can.has(Number(String(c.ma_uc).replace(/\D/g, '')))).map((c) => c.ma_cn);
}

export async function taoTaiKhoan(db, body) {
  const loi = [];
  const them = (truong, thongBao) => loi.push({ truong, thongBao });
  const maNv = docSoNguyen(body.maNv);
  if (!Number.isInteger(maNv)) them('maNv', 'Vui lòng chọn nhân viên');
  const ten = String(body.tenDangNhap ?? '').trim().toLowerCase();
  if (!ten) them('tenDangNhap', 'Vui lòng nhập tên đăng nhập');
  else if (!/^[a-z0-9][a-z0-9._-]{2,49}$/.test(ten)) them('tenDangNhap', 'Tên đăng nhập gồm 3 đến 50 ký tự: chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang');
  const vaiTro = body.vaiTro;
  if (!VAI_TRO.includes(vaiTro)) them('vaiTro', 'Vui lòng chọn vai trò');
  const matKhau = String(body.matKhau ?? '');
  const loiMk = loiDoManh(matKhau, ten);
  if (loiMk.length) them('matKhau', loiMk.join('. '));                                                    // 4a
  if (loi.length) throw loiNhap(loi);

  return db.tx(async (tx) => {
    const [nv] = await tx.query('SELECT ma_nv, ho_ten, trang_thai FROM NhanVien WHERE ma_nv = ?', [maNv]);
    if (!nv) throw new AppError(404, 'Không tìm thấy nhân viên', { code: 'KHONG_TIM_THAY' });
    if (nv.trang_thai !== 'Đang làm việc') throw new AppError(409, `${nv.ho_ten} đã nghỉ việc, không tạo tài khoản được`, { code: 'NV_DA_NGHI' });
    const [co] = await tx.query('SELECT ma_tk FROM TaiKhoan WHERE ma_nv = ?', [maNv]);
    if (co) throw new AppError(409, `${nv.ho_ten} đã có tài khoản`, { code: 'NV_DA_CO_TAI_KHOAN' });
    const [trung] = await tx.query('SELECT ma_tk FROM TaiKhoan WHERE LOWER(ten_dang_nhap) = ?', [ten]);
    if (trung) throw new AppError(409, `Tên đăng nhập "${ten}" đã được dùng`, { code: 'TRUNG_TEN_DANG_NHAP' }); // 4a
    const r = await tx.query(
      `INSERT INTO TaiKhoan (ma_nv, ten_dang_nhap, mat_khau_ma_hoa, vai_tro, trang_thai) VALUES (?,?,?,?, 'Hoạt động')`,
      [maNv, ten, await bam(matKhau), vaiTro]);
    for (const maCn of await quyenMacDinh(tx, vaiTro)) await tx.query('INSERT INTO PhanQuyen (ma_tk, ma_cn) VALUES (?,?)', [r.insertId, maCn]);
    return layTk(tx, r.insertId);
  });
}

// tuDong = true: hệ thống sinh mật khẩu tạm và trả về một lần duy nhất để quản lý chuyển cho nhân viên
export async function datLaiMatKhau(db, maTk, body = {}) {
  const tuDong = body.tuDong === true;
  const mk = tuDong ? taoMatKhauNgauNhien() : String(body.matKhau ?? '');
  return db.tx(async (tx) => {
    const tk = await layTk(tx, maTk);
    const loi = loiDoManh(mk, tk.tenDangNhap);
    if (loi.length) throw loiNhap([{ truong: 'matKhau', thongBao: loi.join('. ') }]);                       // 4a
    await tx.query('UPDATE TaiKhoan SET mat_khau_ma_hoa = ? WHERE ma_tk = ?', [await bam(mk), tk.maTk]);
    return { message: `Đã đặt lại mật khẩu cho ${tk.tenDangNhap}. Các phiên đăng nhập cũ của tài khoản này hết hiệu lực.`, ...(tuDong ? { matKhauTam: mk } : {}) };
  });
}

// 4b: không tự khóa mình, không khóa quản trị viên cuối cùng
export async function khoaTaiKhoan(db, maTk, user) {
  return db.tx(async (tx) => {
    const tk = await layTk(tx, maTk);
    if (tk.maTk === user.maTk) throw new AppError(409, 'Bạn không thể tự khóa tài khoản của chính mình', { code: 'TU_KHOA' });
    if (tk.trangThai === 'Bị khóa') throw new AppError(409, 'Tài khoản này đã bị khóa', { code: 'DA_KHOA' });
    if (await laQuanTri(tx, tk.maTk) && await soQuanTriKhac(tx, tk.maTk) === 0) {
      throw new AppError(409, 'Đây là tài khoản quản trị cuối cùng, khóa sẽ làm hệ thống không còn ai quản lý tài khoản', { code: 'QL_CUOI_CUNG' });
    }
    await tx.query(`UPDATE TaiKhoan SET trang_thai = 'Bị khóa' WHERE ma_tk = ?`, [tk.maTk]);
    return layTk(tx, tk.maTk);
  });
}

export async function moKhoaTaiKhoan(db, maTk) {
  return db.tx(async (tx) => {
    const tk = await layTk(tx, maTk);
    if (tk.trangThai === 'Hoạt động') throw new AppError(409, 'Tài khoản này đang hoạt động', { code: 'DA_MO' });
    if (tk.nhanVienNghiViec) throw new AppError(409, `${tk.hoTen} đã nghỉ việc. Hãy cho nhân viên làm lại ở mục Hồ sơ nhân viên trước khi mở khóa.`, { code: 'NV_DA_NGHI' });
    await tx.query(`UPDATE TaiKhoan SET trang_thai = 'Hoạt động' WHERE ma_tk = ?`, [tk.maTk]);
    return layTk(tx, tk.maTk);
  });
}

// ================================================================ UC20 – phân quyền
export async function layPhanQuyen(q, maTk) {
  const tk = await layTk(q, maTk);
  const cn = await q.query('SELECT ma_cn, ma_uc, ten_chuc_nang, nhom_chuc_nang FROM ChucNang ORDER BY ma_cn');
  const co = new Set((await q.query('SELECT ma_cn FROM PhanQuyen WHERE ma_tk = ?', [tk.maTk])).map((r) => r.ma_cn));
  return {
    taiKhoan: tk,
    chucNang: cn.map((c) => ({ uc: Number(String(c.ma_uc).replace(/\D/g, '')), maUc: c.ma_uc, ten: c.ten_chuc_nang, nhom: c.nhom_chuc_nang, coQuyen: co.has(c.ma_cn) })),
    macDinh: QUYEN_MAC_DINH,
  };
}

// Thay toàn bộ quyền của tài khoản. quyen: danh sách số thứ tự use case (1 đến 23).
export async function luuPhanQuyen(db, maTk, body, user) {
  if (!Array.isArray(body.quyen)) throw loiNhap([{ truong: 'quyen', thongBao: 'Thiếu danh sách quyền' }]);
  const uc = [...new Set(body.quyen.map(docSoNguyen))];
  const vaiTro = body.vaiTro;
  if (vaiTro !== undefined && !VAI_TRO.includes(vaiTro)) throw loiNhap([{ truong: 'vaiTro', thongBao: 'Vai trò không hợp lệ' }]);

  return db.tx(async (tx) => {
    const tk = await layTk(tx, maTk);
    const cn = await tx.query('SELECT ma_cn, ma_uc FROM ChucNang');
    const theoUc = new Map(cn.map((c) => [Number(String(c.ma_uc).replace(/\D/g, '')), c.ma_cn]));
    if (uc.some((n) => !theoUc.has(n))) throw loiNhap([{ truong: 'quyen', thongBao: 'Có chức năng không tồn tại trong danh sách' }]);

    const conQuanTri = uc.includes(19) && uc.includes(20);
    if (tk.maTk === user.maTk && !conQuanTri) {
      throw new AppError(409, 'Bạn không thể tự gỡ quyền Quản lý tài khoản (UC19) hoặc Phân quyền (UC20) của chính mình', { code: 'TU_GO_QUYEN_QUAN_TRI' });   // 4a
    }
    if (!conQuanTri && await laQuanTri(tx, tk.maTk) && await soQuanTriKhac(tx, tk.maTk) === 0) {
      throw new AppError(409, 'Đây là tài khoản quản trị cuối cùng, không thể gỡ quyền quản trị của tài khoản này', { code: 'QL_CUOI_CUNG' });                  // 4a
    }
    await tx.query('DELETE FROM PhanQuyen WHERE ma_tk = ?', [tk.maTk]);
    for (const n of uc) await tx.query('INSERT INTO PhanQuyen (ma_tk, ma_cn) VALUES (?,?)', [tk.maTk, theoUc.get(n)]);
    if (vaiTro) await tx.query('UPDATE TaiKhoan SET vai_tro = ? WHERE ma_tk = ?', [vaiTro, tk.maTk]);
    return layPhanQuyen(tx, tk.maTk);
  });
}
