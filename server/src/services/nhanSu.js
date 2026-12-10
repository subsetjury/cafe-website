import { AppError, loiNhap, docSoNguyen, fmtDate, placeholders } from './util.js';
import { boDau, chuanHoaSdt } from './datBan.js';
import { parseNgay, congNgay, dauNgay, dauTuan, gioSoPhut } from './ngay.js';
import { laQuanTri, soQuanTriKhac } from './taiKhoan.js';

const CHUC_VU = ['Quản lý', 'Thu ngân', 'Phục vụ', 'Pha chế', 'Thủ kho'];
const vi = new Intl.Collator('vi');
const THU = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];

// ================================================================ UC17 – hồ sơ nhân viên
const SQL_NV = `SELECT nv.*, tk.ma_tk, tk.ten_dang_nhap, tk.trang_thai AS tk_tt
  FROM NhanVien nv LEFT JOIN TaiKhoan tk ON tk.ma_nv = nv.ma_nv`;

const nvCua = (r) => ({
  maNv: r.ma_nv, hoTen: r.ho_ten, ngaySinh: r.ngay_sinh, sdt: r.so_dien_thoai, diaChi: r.dia_chi, chucVu: r.chuc_vu,
  ngayVaoLam: r.ngay_vao_lam, trangThai: r.trang_thai,
  taiKhoan: r.ma_tk ? { maTk: r.ma_tk, tenDangNhap: r.ten_dang_nhap, trangThai: r.tk_tt } : null,
});

async function layNv(q, maNv) {
  const [r] = await q.query(`${SQL_NV} WHERE nv.ma_nv = ?`, [Number(maNv)]);
  if (!r) throw new AppError(404, 'Không tìm thấy nhân viên', { code: 'KHONG_TIM_THAY' });
  return nvCua(r);
}

function docNv(body, now) {
  const loi = [];
  const them = (truong, thongBao) => loi.push({ truong, thongBao });
  const hoTen = String(body.hoTen ?? '').trim().replace(/\s+/g, ' ');
  if (!hoTen) them('hoTen', 'Vui lòng nhập họ tên'); else if (hoTen.length > 100) them('hoTen', 'Họ tên tối đa 100 ký tự');
  const sdt = chuanHoaSdt(body.sdt);
  if (!sdt) them('sdt', 'Vui lòng nhập số điện thoại'); else if (!/^0\d{9}$/.test(sdt)) them('sdt', 'Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0');
  const diaChi = String(body.diaChi ?? '').trim();
  if (diaChi.length > 200) them('diaChi', 'Địa chỉ tối đa 200 ký tự');
  if (!CHUC_VU.includes(body.chucVu)) them('chucVu', 'Vui lòng chọn chức vụ');

  const homNay = dauNgay(now);
  let ngaySinh = null;
  if (body.ngaySinh) {
    const d = parseNgay(body.ngaySinh);
    if (!d) them('ngaySinh', 'Ngày sinh không hợp lệ');
    else if (d > new Date(homNay.getFullYear() - 16, homNay.getMonth(), homNay.getDate())) them('ngaySinh', 'Nhân viên phải đủ 16 tuổi');
    else if (d < new Date(homNay.getFullYear() - 80, homNay.getMonth(), homNay.getDate())) them('ngaySinh', 'Ngày sinh không hợp lý');
    else ngaySinh = fmtDate(d);
  }
  const vao = parseNgay(body.ngayVaoLam);
  if (!body.ngayVaoLam) them('ngayVaoLam', 'Vui lòng chọn ngày vào làm');
  else if (!vao) them('ngayVaoLam', 'Ngày vào làm không hợp lệ');
  else if (vao > congNgay(homNay, 30)) them('ngayVaoLam', 'Ngày vào làm không được quá 30 ngày kể từ hôm nay');
  else if (vao.getFullYear() < 2000) them('ngayVaoLam', 'Ngày vào làm không hợp lý');
  if (loi.length) throw loiNhap(loi);
  return { hoTen, sdt, diaChi: diaChi || null, chucVu: body.chucVu, ngaySinh, ngayVaoLam: fmtDate(vao) };
}

async function kiemTraTrungSdt(q, sdt, boQua = null) {
  const [t] = await q.query('SELECT ma_nv, ho_ten FROM NhanVien WHERE so_dien_thoai = ? AND ma_nv <> ?', [sdt, boQua ?? -1]);
  if (t) throw new AppError(409, `Số điện thoại ${sdt} đã thuộc về nhân viên ${t.ho_ten}`, { code: 'TRUNG_SDT', nhanVienCu: { maNv: t.ma_nv, hoTen: t.ho_ten } }); // 4a
}

export async function dsNhanVien(db, { q = '', trangThai = '', chucVu = '' } = {}) {
  const rows = await db.query(`${SQL_NV} ORDER BY nv.ma_nv`);
  const key = boDau(q).trim();
  const so = String(q).replace(/\D/g, '');
  const nv = rows.map(nvCua).filter((n) =>
    (!key || boDau(n.hoTen).includes(key) || (so.length >= 3 && n.sdt.includes(so)))
    && (!trangThai || n.trangThai === trangThai) && (!chucVu || n.chucVu === chucVu));
  return { nhanVien: nv, chucVu: CHUC_VU };
}

export const chiTietNhanVien = (db, maNv) => layNv(db, maNv);

export async function themNhanVien(db, body, now = new Date()) {
  const v = docNv(body, now);
  return db.tx(async (tx) => {
    await kiemTraTrungSdt(tx, v.sdt);
    const r = await tx.query(
      `INSERT INTO NhanVien (ho_ten, ngay_sinh, so_dien_thoai, dia_chi, chuc_vu, ngay_vao_lam, trang_thai) VALUES (?,?,?,?,?,?, 'Đang làm việc')`,
      [v.hoTen, v.ngaySinh, v.sdt, v.diaChi, v.chucVu, v.ngayVaoLam]);
    return layNv(tx, r.insertId);
  });
}

export async function suaNhanVien(db, maNv, body, now = new Date()) {
  const v = docNv(body, now);
  return db.tx(async (tx) => {
    const cu = await layNv(tx, maNv);
    await kiemTraTrungSdt(tx, v.sdt, cu.maNv);
    await tx.query('UPDATE NhanVien SET ho_ten = ?, ngay_sinh = ?, so_dien_thoai = ?, dia_chi = ?, chuc_vu = ?, ngay_vao_lam = ? WHERE ma_nv = ?',
      [v.hoTen, v.ngaySinh, v.sdt, v.diaChi, v.chucVu, v.ngayVaoLam, cu.maNv]);
    return layNv(tx, cu.maNv);
  });
}

// Cho nghỉ việc: khóa tài khoản và gỡ các ca từ ngày mai trở đi
export async function choNghiViec(db, maNv, user, now = new Date()) {
  return db.tx(async (tx) => {
    const nv = await layNv(tx, maNv);
    if (nv.trangThai === 'Đã nghỉ việc') throw new AppError(409, `${nv.hoTen} đã nghỉ việc`, { code: 'DA_NGHI' });
    if (nv.taiKhoan && nv.taiKhoan.maTk === user.maTk) throw new AppError(409, 'Bạn không thể tự cho mình nghỉ việc', { code: 'TU_NGHI_VIEC' });
    if (nv.taiKhoan && await laQuanTri(tx, nv.taiKhoan.maTk) && await soQuanTriKhac(tx, nv.taiKhoan.maTk) === 0) {
      throw new AppError(409, `${nv.hoTen} giữ tài khoản quản trị cuối cùng, hãy giao quyền quản trị cho người khác trước`, { code: 'QL_CUOI_CUNG' });
    }
    await tx.query(`UPDATE NhanVien SET trang_thai = 'Đã nghỉ việc' WHERE ma_nv = ?`, [nv.maNv]);
    if (nv.taiKhoan) await tx.query(`UPDATE TaiKhoan SET trang_thai = 'Bị khóa' WHERE ma_tk = ?`, [nv.taiKhoan.maTk]);
    const [c] = await tx.query('SELECT COUNT(*) AS n FROM PhanCa WHERE ma_nv = ? AND ngay_lam > ?', [nv.maNv, fmtDate(now)]);
    await tx.query('DELETE FROM PhanCa WHERE ma_nv = ? AND ngay_lam > ?', [nv.maNv, fmtDate(now)]);
    return { nhanVien: await layNv(tx, nv.maNv), daKhoaTaiKhoan: !!nv.taiKhoan, soCaDaGo: Number(c.n) };
  });
}

// Làm lại: tài khoản (nếu có) vẫn bị khóa, quản lý mở khóa ở mục Tài khoản
export async function choLamLai(db, maNv) {
  return db.tx(async (tx) => {
    const nv = await layNv(tx, maNv);
    if (nv.trangThai === 'Đang làm việc') throw new AppError(409, `${nv.hoTen} đang làm việc`, { code: 'DANG_LAM' });
    await tx.query(`UPDATE NhanVien SET trang_thai = 'Đang làm việc' WHERE ma_nv = ?`, [nv.maNv]);
    return { nhanVien: await layNv(tx, nv.maNv), taiKhoanConKhoa: nv.taiKhoan?.trangThai === 'Bị khóa' };
  });
}

// 4b: nhân viên đã có ca, tài khoản hoặc giao dịch thì chỉ cho nghỉ việc, không xóa
export async function xoaNhanVien(db, maNv) {
  return db.tx(async (tx) => {
    const nv = await layNv(tx, maNv);
    const id = nv.maNv;
    const [r] = await tx.query(
      `SELECT (SELECT COUNT(*) FROM PhanCa WHERE ma_nv = ?) AS ca, (SELECT COUNT(*) FROM TaiKhoan WHERE ma_nv = ?) AS tk,
        (SELECT COUNT(*) FROM HoaDon WHERE ma_nv = ? OR ma_nv_huy = ?) AS hd, (SELECT COUNT(*) FROM PhieuNhap WHERE ma_nv = ?) AS pn,
        (SELECT COUNT(*) FROM PhieuDatBan WHERE ma_nv = ?) AS pd, (SELECT COUNT(*) FROM GiaBan WHERE ma_nv = ?) AS gb,
        (SELECT COUNT(*) FROM GiaoDich WHERE ma_nv = ?) AS gd, (SELECT COUNT(*) FROM LichSuDoiTra WHERE ma_nv = ? OR ma_nv_duyet = ?) AS dt`,
      [id, id, id, id, id, id, id, id, id, id]);
    const co = [['ca', 'ca làm'], ['tk', 'tài khoản'], ['hd', 'hóa đơn'], ['pn', 'phiếu nhập kho'], ['pd', 'phiếu đặt bàn'], ['gb', 'lịch sử giá'], ['gd', 'giao dịch'], ['dt', 'đổi / trả món']]
      .filter(([k]) => Number(r[k]) > 0).map(([, t]) => t);
    if (co.length) {
      throw new AppError(409, `Không thể xóa ${nv.hoTen} vì đã có ${co.join(', ')}. Hãy chuyển sang "Đã nghỉ việc".`, { code: 'DA_PHAT_SINH', goiY: 'nghi-viec' });
    }
    await tx.query('DELETE FROM NhanVien WHERE ma_nv = ?', [id]);
    return { message: `Đã xóa hồ sơ ${nv.hoTen}` };
  });
}

// ================================================================ UC18 – phân ca làm việc
const MAX_GIO_NGAY = 8;
const MAX_GIO_TUAN = 48;
const gioCua = (c) => (gioSoPhut(c.gio_ket_thuc) - gioSoPhut(c.gio_bat_dau)) / 60;
const ddmm = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;

const dsCa = (q) => q.query('SELECT ma_ca, ten_ca, gio_bat_dau, gio_ket_thuc, so_nv_toi_thieu FROM CaLam ORDER BY gio_bat_dau');

async function demTrongCa(q, maCa, ngay) {
  return Number((await q.query('SELECT COUNT(*) AS n FROM PhanCa WHERE ma_ca = ? AND ngay_lam = ?', [maCa, ngay]))[0].n);
}

export async function layLichTuan(db, tuNgay, now = new Date()) {
  const goc = tuNgay ? parseNgay(tuNgay) : dauNgay(now);
  if (!goc) throw new AppError(400, 'Ngày không hợp lệ');
  const thu2 = dauTuan(goc);
  const ngay = Array.from({ length: 7 }, (_, i) => fmtDate(congNgay(thu2, i)));
  const cas = await dsCa(db);
  const pc = await db.query(
    `SELECT pc.ma_pc, pc.ma_nv, pc.ma_ca, pc.ngay_lam, nv.ho_ten, nv.chuc_vu FROM PhanCa pc JOIN NhanVien nv ON nv.ma_nv = pc.ma_nv
     WHERE pc.ngay_lam >= ? AND pc.ngay_lam <= ? ORDER BY pc.ngay_lam, pc.ma_ca`, [ngay[0], ngay[6]]);
  pc.sort((a, b) => vi.compare(a.ho_ten, b.ho_ten));
  const homNay = fmtDate(now);
  const thieu = [];
  for (const n of ngay) {
    if (n < homNay) continue;
    for (const c of cas) {
      const co = pc.filter((p) => p.ngay_lam === n && p.ma_ca === c.ma_ca).length;
      if (co < c.so_nv_toi_thieu) thieu.push({ ngay: n, maCa: c.ma_ca, can: c.so_nv_toi_thieu, co });                // 3b
    }
  }
  const gio = new Map();
  for (const p of pc) gio.set(p.ma_nv, (gio.get(p.ma_nv) ?? 0) + gioCua(cas.find((c) => c.ma_ca === p.ma_ca)));
  const nv = await db.query(`SELECT ma_nv, ho_ten, chuc_vu FROM NhanVien WHERE trang_thai = 'Đang làm việc'`);
  nv.sort((a, b) => vi.compare(a.ho_ten, b.ho_ten));
  return {
    tuNgay: ngay[0], denNgay: ngay[6], homNay,
    ngay: ngay.map((n, i) => ({ ngay: n, thu: THU[i] })),
    ca: cas.map((c) => ({ maCa: c.ma_ca, tenCa: c.ten_ca, gioBatDau: c.gio_bat_dau.slice(0, 5), gioKetThuc: c.gio_ket_thuc.slice(0, 5), soNvToiThieu: c.so_nv_toi_thieu })),
    phanCa: pc.map((p) => ({ maPc: p.ma_pc, maNv: p.ma_nv, hoTen: p.ho_ten, chucVu: p.chuc_vu, maCa: p.ma_ca, ngay: p.ngay_lam })),
    thieu,
    nhanVien: nv.map((n) => ({ maNv: n.ma_nv, hoTen: n.ho_ten, chucVu: n.chuc_vu, gioTuan: gio.get(n.ma_nv) ?? 0 })),
    gioiHan: { ngay: MAX_GIO_NGAY, tuan: MAX_GIO_TUAN },
  };
}

async function canhBaoThieu(q, ca, ngay) {
  const co = await demTrongCa(q, ca.ma_ca, ngay);
  return co < ca.so_nv_toi_thieu ? `Ca ${ca.ten_ca} ngày ${ddmm(ngay)} mới có ${co}/${ca.so_nv_toi_thieu} nhân viên` : null;     // 3b
}

export async function themPhanCa(db, body, now = new Date()) {
  const maNv = docSoNguyen(body.maNv);
  const maCa = docSoNguyen(body.maCa);
  const ngay = parseNgay(body.ngay);
  if (!Number.isInteger(maNv) || !Number.isInteger(maCa) || !ngay) throw loiNhap([{ truong: 'phanCa', thongBao: 'Vui lòng chọn nhân viên, ca và ngày hợp lệ' }]);
  if (ngay < dauNgay(now)) throw new AppError(400, 'Không thể sửa lịch ca của ngày đã qua', { code: 'LICH_DA_QUA' });
  const ngayStr = fmtDate(ngay);

  return db.tx(async (tx) => {
    const [nv] = await tx.query('SELECT ma_nv, ho_ten, trang_thai FROM NhanVien WHERE ma_nv = ?', [maNv]);
    if (!nv) throw new AppError(404, 'Không tìm thấy nhân viên', { code: 'KHONG_TIM_THAY' });
    if (nv.trang_thai !== 'Đang làm việc') throw new AppError(409, `${nv.ho_ten} đã nghỉ việc, không phân ca được`, { code: 'NV_DA_NGHI' });
    const cas = await dsCa(tx);
    const ca = cas.find((c) => c.ma_ca === maCa);
    if (!ca) throw new AppError(404, 'Không tìm thấy ca làm', { code: 'KHONG_TIM_THAY' });

    const [trung] = await tx.query('SELECT ma_pc FROM PhanCa WHERE ma_nv = ? AND ma_ca = ? AND ngay_lam = ?', [maNv, maCa, ngayStr]);
    if (trung) throw new AppError(409, `${nv.ho_ten} đã được phân vào ca ${ca.ten_ca} ngày ${ddmm(ngayStr)}`, { code: 'TRUNG_CA' });   // 3a

    const trongNgay = await tx.query('SELECT c.gio_bat_dau, c.gio_ket_thuc FROM PhanCa pc JOIN CaLam c ON c.ma_ca = pc.ma_ca WHERE pc.ma_nv = ? AND pc.ngay_lam = ?', [maNv, ngayStr]);
    const gioNgay = trongNgay.reduce((s, c) => s + gioCua(c), 0) + gioCua(ca);
    if (gioNgay > MAX_GIO_NGAY) throw new AppError(409, `${nv.ho_ten} sẽ làm ${gioNgay} giờ trong ngày ${ddmm(ngayStr)}, vượt giới hạn ${MAX_GIO_NGAY} giờ/ngày`, { code: 'QUA_GIO_NGAY' });
    const thu2 = dauTuan(ngay);
    const trongTuan = await tx.query(
      'SELECT c.gio_bat_dau, c.gio_ket_thuc FROM PhanCa pc JOIN CaLam c ON c.ma_ca = pc.ma_ca WHERE pc.ma_nv = ? AND pc.ngay_lam >= ? AND pc.ngay_lam <= ?',
      [maNv, fmtDate(thu2), fmtDate(congNgay(thu2, 6))]);
    const gioTuan = trongTuan.reduce((s, c) => s + gioCua(c), 0) + gioCua(ca);
    if (gioTuan > MAX_GIO_TUAN) throw new AppError(409, `${nv.ho_ten} sẽ làm ${gioTuan} giờ trong tuần, vượt giới hạn ${MAX_GIO_TUAN} giờ/tuần`, { code: 'QUA_GIO_TUAN' });

    const r = await tx.query('INSERT INTO PhanCa (ma_nv, ma_ca, ngay_lam) VALUES (?,?,?)', [maNv, maCa, ngayStr]);
    return { maPc: r.insertId, canhBao: await canhBaoThieu(tx, ca, ngayStr) };
  });
}

export async function goPhanCa(db, maPc, now = new Date()) {
  return db.tx(async (tx) => {
    const [p] = await tx.query('SELECT ma_pc, ma_ca, ngay_lam FROM PhanCa WHERE ma_pc = ?', [Number(maPc)]);
    if (!p) throw new AppError(404, 'Không tìm thấy phân ca', { code: 'KHONG_TIM_THAY' });
    if (p.ngay_lam < fmtDate(now)) throw new AppError(400, 'Không thể sửa lịch ca của ngày đã qua', { code: 'LICH_DA_QUA' });
    await tx.query('DELETE FROM PhanCa WHERE ma_pc = ?', [p.ma_pc]);
    const ca = (await dsCa(tx)).find((c) => c.ma_ca === p.ma_ca);
    return { canhBao: await canhBaoThieu(tx, ca, p.ngay_lam) };
  });
}

// Sao chép lịch của tuần trước sang tuần này (chỉ các ngày từ hôm nay trở đi, bỏ qua những ca vi phạm quy tắc)
export async function saoChepTuan(db, tuNgay, now = new Date()) {
  const goc = parseNgay(tuNgay);
  if (!goc) throw new AppError(400, 'Ngày không hợp lệ');
  const thu2 = dauTuan(goc);
  const truoc = congNgay(thu2, -7);
  const nguon = await db.query(
    `SELECT pc.ma_nv, pc.ma_ca, pc.ngay_lam, nv.ho_ten FROM PhanCa pc JOIN NhanVien nv ON nv.ma_nv = pc.ma_nv
     WHERE pc.ngay_lam >= ? AND pc.ngay_lam <= ? ORDER BY pc.ngay_lam, pc.ma_ca`, [fmtDate(truoc), fmtDate(congNgay(truoc, 6))]);
  let daTao = 0;
  const boQua = [];
  for (const p of nguon) {
    const dich = fmtDate(congNgay(parseNgay(p.ngay_lam), 7));
    if (dich < fmtDate(now)) continue;
    try {
      await themPhanCa(db, { maNv: p.ma_nv, maCa: p.ma_ca, ngay: dich }, now);
      daTao++;
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      boQua.push({ hoTen: p.ho_ten, ngay: dich, lyDo: e.message });
    }
  }
  return { daTao, boQua, tongNguon: nguon.length };
}

// Ca làm của một nhân viên trong 14 ngày tới (UC18 hậu điều kiện: nhân viên xem được ca của mình)
export async function caCuaToi(db, maNv, now = new Date()) {
  const tu = fmtDate(now);
  const den = fmtDate(congNgay(dauNgay(now), 13));
  const rows = await db.query(
    `SELECT pc.ngay_lam, c.ten_ca, c.gio_bat_dau, c.gio_ket_thuc FROM PhanCa pc JOIN CaLam c ON c.ma_ca = pc.ma_ca
     WHERE pc.ma_nv = ? AND pc.ngay_lam >= ? AND pc.ngay_lam <= ? ORDER BY pc.ngay_lam, c.gio_bat_dau`, [Number(maNv), tu, den]);
  return rows.map((r) => ({ ngay: r.ngay_lam, thu: THU[(parseNgay(r.ngay_lam).getDay() + 6) % 7], tenCa: r.ten_ca, gioBatDau: r.gio_bat_dau.slice(0, 5), gioKetThuc: r.gio_ket_thuc.slice(0, 5) }));
}
