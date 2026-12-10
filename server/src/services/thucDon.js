import { AppError, loiNhap, docSoNguyen, fmtDateTime, fmtDate, placeholders } from './util.js';
import { boDau } from './datBan.js';
import { giaHienHanh } from './pricing.js';
import { parseNgay, congNgay, dauNgay } from './ngay.js';

const PHONG_CACH = ['Ý', 'Anh', 'Pháp', 'Âu'];
const GIA_TOI_DA = 100_000_000;

const chuan = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');

// ================================================================ UC13 – quản lý món
const SQL_MON = `SELECT m.ma_mon, m.ten_mon, m.ma_nhom, nm.ten_nhom, m.mo_ta, m.phong_cach, m.hinh_anh, m.trang_thai,
    (SELECT COUNT(*) FROM KhauPhan kp WHERE kp.ma_mon = m.ma_mon) AS so_kp,
    (SELECT COUNT(*) FROM ChiTietHoaDon c JOIN KhauPhan kp ON kp.ma_kp = c.ma_kp WHERE kp.ma_mon = m.ma_mon) AS so_dong_hd
  FROM Mon m JOIN NhomMon nm ON nm.ma_nhom = m.ma_nhom`;

const monCua = (r) => ({
  maMon: r.ma_mon, tenMon: r.ten_mon, maNhom: r.ma_nhom, tenNhom: r.ten_nhom, moTa: r.mo_ta,
  phongCach: r.phong_cach, hinhAnh: r.hinh_anh, trangThai: r.trang_thai,
  soKhauPhan: Number(r.so_kp), daPhatSinh: Number(r.so_dong_hd) > 0,
});

async function layMon(q, maMon) {
  const [r] = await q.query(`${SQL_MON} WHERE m.ma_mon = ?`, [Number(maMon)]);
  if (!r) throw new AppError(404, 'Không tìm thấy món', { code: 'KHONG_TIM_THAY' });
  return monCua(r);
}

function docMon(body) {
  const loi = [];
  const them = (truong, thongBao) => loi.push({ truong, thongBao });
  const ten = chuan(body.tenMon);
  if (!ten) them('tenMon', 'Vui lòng nhập tên món'); else if (ten.length > 100) them('tenMon', 'Tên món tối đa 100 ký tự');
  const maNhom = docSoNguyen(body.maNhom);
  if (!Number.isInteger(maNhom)) them('maNhom', 'Vui lòng chọn nhóm món');
  const moTa = String(body.moTa ?? '').trim();
  if (moTa.length > 255) them('moTa', 'Mô tả tối đa 255 ký tự');
  const phongCach = String(body.phongCach ?? '').trim() || null;
  if (phongCach && !PHONG_CACH.includes(phongCach)) them('phongCach', 'Phong cách không hợp lệ');
  const hinhAnh = String(body.hinhAnh ?? '').trim() || null;
  if (hinhAnh && (hinhAnh.length > 500 || !/^https?:\/\/\S+$/i.test(hinhAnh))) them('hinhAnh', 'Đường dẫn ảnh phải bắt đầu bằng http:// hoặc https://');
  const trangThai = body.trangThai ?? 'Đang bán';
  if (!['Đang bán', 'Ngừng bán'].includes(trangThai)) them('trangThai', 'Trạng thái không hợp lệ');
  if (loi.length) throw loiNhap(loi);
  return { ten, maNhom, moTa: moTa || null, phongCach, hinhAnh, trangThai };
}

// 4a: so sánh không phân biệt hoa thường và dấu, để "Cà phê" và "ca phe" bị coi là trùng trên cả SQLite lẫn MySQL
async function kiemTraTrungTenMon(q, ten, boQua = null) {
  const rows = await q.query('SELECT ma_mon, ten_mon FROM Mon');
  const trung = rows.find((r) => r.ma_mon !== boQua && boDau(r.ten_mon) === boDau(ten));
  if (trung) throw new AppError(409, `Món "${trung.ten_mon}" đã có trong thực đơn`, { code: 'TRUNG_TEN' });
}
async function kiemTraNhom(q, maNhom) {
  const [n] = await q.query('SELECT ma_nhom FROM NhomMon WHERE ma_nhom = ?', [maNhom]);
  if (!n) throw new AppError(400, 'Nhóm món không tồn tại', { code: 'NHOM_KHONG_TON_TAI' });
}

export async function dsMon(db, { q = '', nhom = '', trangThai = '' } = {}) {
  const rows = await db.query(`${SQL_MON} ORDER BY m.ma_nhom, m.ma_mon`);
  const nhoms = await db.query('SELECT ma_nhom, ten_nhom FROM NhomMon ORDER BY ma_nhom');
  const key = boDau(q).trim();
  const mon = rows.map(monCua).filter((m) =>
    (!key || boDau(m.tenMon).includes(key)) && (!nhom || String(m.maNhom) === String(nhom)) && (!trangThai || m.trangThai === trangThai));
  return { mon, nhom: nhoms.map((n) => ({ maNhom: n.ma_nhom, tenNhom: n.ten_nhom })), phongCach: PHONG_CACH };
}

export async function themMon(db, body) {
  const v = docMon(body);
  return db.tx(async (tx) => {
    await kiemTraTrungTenMon(tx, v.ten);
    await kiemTraNhom(tx, v.maNhom);
    const r = await tx.query('INSERT INTO Mon (ten_mon, ma_nhom, mo_ta, phong_cach, hinh_anh, trang_thai) VALUES (?,?,?,?,?,?)',
      [v.ten, v.maNhom, v.moTa, v.phongCach, v.hinhAnh, v.trangThai]);
    return layMon(tx, r.insertId);
  });
}

export async function suaMon(db, maMon, body) {
  const v = docMon(body);
  return db.tx(async (tx) => {
    const cu = await layMon(tx, maMon);
    await kiemTraTrungTenMon(tx, v.ten, cu.maMon);
    await kiemTraNhom(tx, v.maNhom);
    await tx.query('UPDATE Mon SET ten_mon = ?, ma_nhom = ?, mo_ta = ?, phong_cach = ?, hinh_anh = ?, trang_thai = ? WHERE ma_mon = ?',
      [v.ten, v.maNhom, v.moTa, v.phongCach, v.hinhAnh, v.trangThai, cu.maMon]);
    return layMon(tx, cu.maMon);
  });
}

export async function doiTrangThaiMon(db, maMon, trangThai) {
  if (!['Đang bán', 'Ngừng bán'].includes(trangThai)) throw new AppError(400, 'Trạng thái không hợp lệ');
  return db.tx(async (tx) => {
    const m = await layMon(tx, maMon);
    await tx.query('UPDATE Mon SET trang_thai = ? WHERE ma_mon = ?', [trangThai, m.maMon]);
    return layMon(tx, m.maMon);
  });
}

// 4b: món đã có trong hóa đơn thì chỉ được ngừng bán; món đang dùng trong khuyến mãi cũng không xóa được
export async function xoaMon(db, maMon) {
  return db.tx(async (tx) => {
    const m = await layMon(tx, maMon);
    if (m.daPhatSinh) {
      throw new AppError(409, `Không thể xóa "${m.tenMon}" vì món đã có trong hóa đơn. Hãy chuyển sang "Ngừng bán".`, { code: 'DA_PHAT_SINH', goiY: 'ngung-ban' });
    }
    const km = await tx.query('SELECT ten_km FROM KhuyenMai WHERE ma_mon = ?', [m.maMon]);
    if (km.length) {
      throw new AppError(409, `Không thể xóa "${m.tenMon}" vì đang dùng trong khuyến mãi: ${km.map((k) => k.ten_km).join(', ')}.`, { code: 'DANG_DUNG_TRONG_KHUYEN_MAI', goiY: 'ngung-ban' });
    }
    const kps = (await tx.query('SELECT ma_kp FROM KhauPhan WHERE ma_mon = ?', [m.maMon])).map((k) => k.ma_kp);
    if (kps.length) {
      const ph = placeholders(kps);
      await tx.query(`DELETE FROM GiaBan WHERE ma_kp IN (${ph})`, kps);
      await tx.query(`DELETE FROM DinhMuc WHERE ma_kp IN (${ph})`, kps);
      await tx.query(`DELETE FROM KhauPhan WHERE ma_kp IN (${ph})`, kps);
    }
    await tx.query('DELETE FROM Mon WHERE ma_mon = ?', [m.maMon]);
    return { message: `Đã xóa "${m.tenMon}"` };
  });
}

export async function themNhom(db, body) {
  const ten = chuan(body.ten);
  if (!ten) throw loiNhap([{ truong: 'ten', thongBao: 'Vui lòng nhập tên nhóm' }]);
  if (ten.length > 50) throw loiNhap([{ truong: 'ten', thongBao: 'Tên nhóm tối đa 50 ký tự' }]);
  return db.tx(async (tx) => {
    const rows = await tx.query('SELECT ma_nhom, ten_nhom FROM NhomMon');
    const trung = rows.find((r) => boDau(r.ten_nhom) === boDau(ten));
    if (trung) throw new AppError(409, `Nhóm "${trung.ten_nhom}" đã có`, { code: 'TRUNG_TEN' });
    const r = await tx.query('INSERT INTO NhomMon (ten_nhom) VALUES (?)', [ten]);
    return { maNhom: r.insertId, tenNhom: ten };
  });
}

// ================================================================ UC14 – quản lý khẩu phần
function docKp(body) {
  const loi = [];
  const ten = chuan(body.tenKp);
  if (!ten) loi.push({ truong: 'tenKp', thongBao: 'Vui lòng nhập tên khẩu phần (ví dụ S, M, L)' });
  else if (ten.length > 20) loi.push({ truong: 'tenKp', thongBao: 'Tên khẩu phần tối đa 20 ký tự' });
  const quyCach = chuan(body.quyCach);
  if (quyCach.length > 50) loi.push({ truong: 'quyCach', thongBao: 'Quy cách tối đa 50 ký tự' });
  if (loi.length) throw loiNhap(loi);
  return { ten, quyCach: quyCach || null };
}

async function kiemTraTrungKp(q, maMon, ten, boQua = null) {
  const rows = await q.query('SELECT ma_kp, ten_kp FROM KhauPhan WHERE ma_mon = ?', [maMon]);
  const trung = rows.find((r) => r.ma_kp !== boQua && boDau(r.ten_kp) === boDau(ten));
  if (trung) throw new AppError(409, `Món này đã có khẩu phần "${trung.ten_kp}"`, { code: 'TRUNG_TEN' });   // 4a
}

export async function dsKhauPhan(db, maMon, now = new Date()) {
  const mon = await layMon(db, maMon);
  const rows = await db.query(
    `SELECT kp.ma_kp, kp.ten_kp, kp.quy_cach,
        (SELECT COUNT(*) FROM DinhMuc d WHERE d.ma_kp = kp.ma_kp) AS so_nvl,
        (SELECT COUNT(*) FROM ChiTietHoaDon c WHERE c.ma_kp = kp.ma_kp) AS so_dong,
        (SELECT COUNT(*) FROM ChiTietHoaDon c JOIN HoaDon h ON h.ma_hd = c.ma_hd
          WHERE c.ma_kp = kp.ma_kp AND h.trang_thai = 'Chưa thanh toán' AND c.trang_thai IN ('Chờ chế biến','Đã chế biến')) AS so_dong_mo
     FROM KhauPhan kp WHERE kp.ma_mon = ? ORDER BY kp.ma_kp`, [mon.maMon]);
  const gia = await giaHienHanh(db, rows.map((r) => r.ma_kp), now);
  return {
    mon,
    khauPhan: rows.map((r) => ({
      maKp: r.ma_kp, tenKp: r.ten_kp, quyCach: r.quy_cach, gia: gia.get(r.ma_kp) ?? null,
      soNguyenLieu: Number(r.so_nvl), daPhatSinh: Number(r.so_dong) > 0, dangTrongHoaDonMo: Number(r.so_dong_mo) > 0,
    })),
  };
}

function docGia(v, truong = 'gia') {
  const n = docSoNguyen(v);
  if (!Number.isInteger(n) || n <= 0 || n > GIA_TOI_DA) {
    throw loiNhap([{ truong, thongBao: 'Giá bán phải là số nguyên (đồng), lớn hơn 0 và không quá 100.000.000' }]);   // 4a (UC15)
  }
  return n;
}

// Thêm khẩu phần; có thể kèm giá bán ban đầu (hiệu lực từ hôm nay). Các lần đổi giá sau dùng UC15.
export async function themKhauPhan(db, maMon, body, user, now = new Date()) {
  const v = docKp(body);
  const coGia = body.gia !== undefined && body.gia !== null && body.gia !== '';
  const gia = coGia ? docGia(body.gia) : null;
  return db.tx(async (tx) => {
    const mon = await layMon(tx, maMon);
    await kiemTraTrungKp(tx, mon.maMon, v.ten);
    const r = await tx.query('INSERT INTO KhauPhan (ma_mon, ten_kp, quy_cach) VALUES (?,?,?)', [mon.maMon, v.ten, v.quyCach]);
    if (gia) {
      await tx.query('INSERT INTO GiaBan (ma_kp, gia, ngay_ap_dung, ngay_tao, ma_nv) VALUES (?,?,?,?,?)',
        [r.insertId, gia, fmtDate(now), fmtDateTime(now), user.id]);
    }
    return (await dsKhauPhan(tx, mon.maMon, now)).khauPhan.find((k) => k.maKp === r.insertId);
  });
}

export async function suaKhauPhan(db, maKp, body, now = new Date()) {
  const v = docKp(body);
  return db.tx(async (tx) => {
    const [kp] = await tx.query('SELECT ma_kp, ma_mon FROM KhauPhan WHERE ma_kp = ?', [Number(maKp)]);
    if (!kp) throw new AppError(404, 'Không tìm thấy khẩu phần', { code: 'KHONG_TIM_THAY' });
    await kiemTraTrungKp(tx, kp.ma_mon, v.ten, kp.ma_kp);
    await tx.query('UPDATE KhauPhan SET ten_kp = ?, quy_cach = ? WHERE ma_kp = ?', [v.ten, v.quyCach, kp.ma_kp]);
    return (await dsKhauPhan(tx, kp.ma_mon, now)).khauPhan.find((k) => k.maKp === kp.ma_kp);
  });
}

// 4b: đang nằm trong hóa đơn chưa thanh toán, hoặc đã từng bán, thì không xóa
export async function xoaKhauPhan(db, maKp, now = new Date()) {
  return db.tx(async (tx) => {
    const [kp] = await tx.query('SELECT ma_kp, ma_mon, ten_kp FROM KhauPhan WHERE ma_kp = ?', [Number(maKp)]);
    if (!kp) throw new AppError(404, 'Không tìm thấy khẩu phần', { code: 'KHONG_TIM_THAY' });
    const info = (await dsKhauPhan(tx, kp.ma_mon, now)).khauPhan.find((k) => k.maKp === kp.ma_kp);
    if (info.dangTrongHoaDonMo) throw new AppError(409, `Khẩu phần "${kp.ten_kp}" đang có trong hóa đơn chưa thanh toán, không thể xóa`, { code: 'DANG_TRONG_HOA_DON' });
    if (info.daPhatSinh) throw new AppError(409, `Khẩu phần "${kp.ten_kp}" đã có trong hóa đơn nên không thể xóa. Nếu không bán nữa, hãy ngừng bán cả món.`, { code: 'DA_PHAT_SINH', goiY: 'ngung-ban' });
    await tx.query('DELETE FROM GiaBan WHERE ma_kp = ?', [kp.ma_kp]);
    await tx.query('DELETE FROM DinhMuc WHERE ma_kp = ?', [kp.ma_kp]);
    await tx.query('DELETE FROM KhauPhan WHERE ma_kp = ?', [kp.ma_kp]);
    return { message: `Đã xóa khẩu phần "${kp.ten_kp}"` };
  });
}

// ================================================================ UC15 – cập nhật giá bán
export async function dsGiaBan(db, now = new Date()) {
  const rows = await db.query(
    `SELECT kp.ma_kp, kp.ten_kp, m.ma_mon, m.ten_mon, m.trang_thai, nm.ma_nhom, nm.ten_nhom
     FROM KhauPhan kp JOIN Mon m ON m.ma_mon = kp.ma_mon JOIN NhomMon nm ON nm.ma_nhom = m.ma_nhom
     ORDER BY nm.ma_nhom, m.ma_mon, kp.ma_kp`);
  const hienTai = await giaHienHanh(db, rows.map((r) => r.ma_kp), now);
  const sap = new Map();
  for (const g of await db.query('SELECT ma_kp, gia, ngay_ap_dung FROM GiaBan WHERE ngay_ap_dung > ? ORDER BY ngay_ap_dung', [fmtDate(now)])) {
    if (!sap.has(g.ma_kp)) sap.set(g.ma_kp, { gia: Number(g.gia), ngayApDung: g.ngay_ap_dung });
  }
  const nhom = new Map();
  const mon = new Map();
  for (const r of rows) {
    if (!nhom.has(r.ma_nhom)) nhom.set(r.ma_nhom, { maNhom: r.ma_nhom, tenNhom: r.ten_nhom, mon: [] });
    if (!mon.has(r.ma_mon)) {
      const m = { maMon: r.ma_mon, tenMon: r.ten_mon, dangBan: r.trang_thai === 'Đang bán', khauPhan: [] };
      mon.set(r.ma_mon, m);
      nhom.get(r.ma_nhom).mon.push(m);
    }
    mon.get(r.ma_mon).khauPhan.push({ maKp: r.ma_kp, tenKp: r.ten_kp, gia: hienTai.get(r.ma_kp) ?? null, giaSapToi: sap.get(r.ma_kp) ?? null });
  }
  return [...nhom.values()];
}

export async function lichSuGia(q, maKp, now = new Date()) {
  const [kp] = await q.query('SELECT kp.ma_kp, kp.ten_kp, m.ten_mon FROM KhauPhan kp JOIN Mon m ON m.ma_mon = kp.ma_mon WHERE kp.ma_kp = ?', [Number(maKp)]);
  if (!kp) throw new AppError(404, 'Khẩu phần chưa tồn tại. Hãy tạo khẩu phần ở mục Quản lý khẩu phần trước.', { code: 'KHONG_TIM_THAY' });
  const rows = await q.query(
    `SELECT g.ma_gia, g.gia, g.ngay_ap_dung, g.ngay_tao, nv.ho_ten FROM GiaBan g JOIN NhanVien nv ON nv.ma_nv = g.ma_nv
     WHERE g.ma_kp = ? ORDER BY g.ngay_ap_dung DESC`, [kp.ma_kp]);
  const homNay = fmtDate(now);
  const hienHanh = rows.find((r) => r.ngay_ap_dung <= homNay)?.ma_gia;
  return {
    maKp: kp.ma_kp, tenKp: kp.ten_kp, tenMon: kp.ten_mon,
    lichSu: rows.map((r) => ({
      maGia: r.ma_gia, gia: Number(r.gia), ngayApDung: r.ngay_ap_dung, ngayTao: r.ngay_tao, nguoiCapNhat: r.ho_ten,
      trangThai: r.ma_gia === hienHanh ? 'Đang áp dụng' : r.ngay_ap_dung > homNay ? 'Hẹn áp dụng' : 'Đã thay thế',
    })),
  };
}

// Đặt giá mới từ một ngày (mặc định hôm nay). Hóa đơn đã lập giữ nguyên giá cũ vì dòng hóa đơn lưu giá tại lúc gọi món.
export async function datGia(db, maKp, body, user, now = new Date()) {
  const gia = docGia(body.gia);
  const homNay = dauNgay(now);
  let ngay = homNay;
  if (body.ngayApDung) {
    ngay = parseNgay(body.ngayApDung);
    if (!ngay) throw loiNhap([{ truong: 'ngayApDung', thongBao: 'Ngày áp dụng không hợp lệ' }]);
    if (ngay < homNay) throw loiNhap([{ truong: 'ngayApDung', thongBao: 'Ngày áp dụng không được ở quá khứ' }]);
    if (ngay > congNgay(homNay, 365)) throw loiNhap([{ truong: 'ngayApDung', thongBao: 'Ngày áp dụng tối đa 1 năm kể từ hôm nay' }]);
  }
  const ngayStr = fmtDate(ngay);
  return db.tx(async (tx) => {
    await lichSuGia(tx, maKp, now);                                                   // 404 nếu khẩu phần chưa tồn tại
    const [cu] = await tx.query('SELECT ma_gia FROM GiaBan WHERE ma_kp = ? AND ngay_ap_dung = ?', [Number(maKp), ngayStr]);
    if (cu) {
      if (ngayStr <= fmtDate(homNay)) {
        throw new AppError(409, 'Đã có mức giá áp dụng từ ngày này. Hãy chọn một ngày sau hôm nay để hẹn giá mới.', { code: 'TRUNG_NGAY' });
      }
      await tx.query('UPDATE GiaBan SET gia = ?, ma_nv = ?, ngay_tao = ? WHERE ma_gia = ?', [gia, user.id, fmtDateTime(now), cu.ma_gia]);  // sửa mức giá đã hẹn
    } else {
      const [hl] = await tx.query('SELECT gia FROM GiaBan WHERE ma_kp = ? AND ngay_ap_dung <= ? ORDER BY ngay_ap_dung DESC LIMIT 1', [Number(maKp), ngayStr]);
      if (hl && Number(hl.gia) === gia) throw new AppError(400, 'Giá mới trùng với giá đang áp dụng, không có gì để thay đổi', { code: 'KHONG_THAY_DOI' });
      await tx.query('INSERT INTO GiaBan (ma_kp, gia, ngay_ap_dung, ngay_tao, ma_nv) VALUES (?,?,?,?,?)',
        [Number(maKp), gia, ngayStr, fmtDateTime(now), user.id]);
    }
    return lichSuGia(tx, maKp, now);
  });
}

export async function xoaGiaHenTruoc(db, maGia, now = new Date()) {
  return db.tx(async (tx) => {
    const [g] = await tx.query('SELECT ma_gia, ma_kp, ngay_ap_dung FROM GiaBan WHERE ma_gia = ?', [Number(maGia)]);
    if (!g) throw new AppError(404, 'Không tìm thấy mức giá', { code: 'KHONG_TIM_THAY' });
    if (g.ngay_ap_dung <= fmtDate(now)) throw new AppError(409, 'Mức giá này đã có hiệu lực nên được giữ làm lịch sử. Chỉ xóa được mức giá hẹn áp dụng trong tương lai.', { code: 'GIA_DA_HIEU_LUC' });
    await tx.query('DELETE FROM GiaBan WHERE ma_gia = ?', [g.ma_gia]);
    return lichSuGia(tx, g.ma_kp, now);
  });
}
