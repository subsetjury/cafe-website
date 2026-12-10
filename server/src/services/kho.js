import { AppError, isDuplicate, docSoNguyen, fmtDateTime, fmtDate, placeholders, round4 } from './util.js';

const vi = new Intl.Collator('vi');
const theoTen = (a, b) => vi.compare(a, b);

// ---------------------------------------------------------------- kiểm tra dữ liệu vào
function chuoi(v, ten, max) {
  const s = String(v ?? '').trim();
  if (!s) throw new AppError(400, `Vui lòng nhập ${ten}`);
  if (s.length > max) throw new AppError(400, `${ten} tối đa ${max} ký tự`);
  return s;
}
function soDuong(v, ten) {
  const n = Number(v);
  if (v === '' || v == null || !Number.isFinite(n) || n <= 0 || n > 1e9) throw new AppError(400, `${ten} phải là số lớn hơn 0`);
  return round4(n);
}
function soKhongAm(v, ten) {
  const n = Number(v);
  if (v === '' || v == null || !Number.isFinite(n) || n < 0 || n > 1e9) throw new AppError(400, `${ten} phải là số không âm`);
  return round4(n);
}

function canhBaoCua(r) {
  if (r.trang_thai !== 'Đang sử dụng') return 'Ngừng sử dụng';
  const ton = Number(r.so_luong_ton);
  if (ton < Number(r.muc_ton_toi_thieu)) return 'Dưới mức tối thiểu';
  if (ton > Number(r.muc_ton_toi_da)) return 'Tồn quá nhiều';
  return 'Bình thường';
}
const dongNvl = (r) => ({
  maNvl: r.ma_nvl, ten: r.ten_nvl, nhom: r.nhom_nvl, donVi: r.don_vi_tinh,
  ton: Number(r.so_luong_ton), toiThieu: Number(r.muc_ton_toi_thieu), toiDa: Number(r.muc_ton_toi_da),
  trangThai: r.trang_thai, canhBao: canhBaoCua(r), soKhauPhan: Number(r.so_kp ?? 0),
});

// ================================================================ UC10 – quản lý nguyên vật liệu
export async function dsNguyenVatLieu(db, { q = '', nhom = '', hienNgung = false } = {}) {
  const cond = [];
  const params = [];
  if (!hienNgung) cond.push("n.trang_thai = 'Đang sử dụng'");
  if (String(q).trim()) { cond.push('LOWER(n.ten_nvl) LIKE ?'); params.push(`%${String(q).trim().toLowerCase()}%`); }
  if (nhom) { cond.push('n.nhom_nvl = ?'); params.push(nhom); }
  const rows = await db.query(
    `SELECT n.*, (SELECT COUNT(*) FROM DinhMuc d WHERE d.ma_nvl = n.ma_nvl) AS so_kp
     FROM NguyenVatLieu n ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''}`, params);
  rows.sort((a, b) => theoTen(a.nhom_nvl, b.nhom_nvl) || theoTen(a.ten_nvl, b.ten_nvl));
  const goiY = await db.query('SELECT DISTINCT nhom_nvl, don_vi_tinh FROM NguyenVatLieu');
  return {
    nvl: rows.map(dongNvl),
    nhom: [...new Set(goiY.map((g) => g.nhom_nvl))].sort(theoTen),
    donVi: [...new Set(goiY.map((g) => g.don_vi_tinh))].sort(theoTen),
  };
}

async function layNvl(q, maNvl, lock = false) {
  const [r] = await q.query(
    `SELECT n.*, (SELECT COUNT(*) FROM DinhMuc d WHERE d.ma_nvl = n.ma_nvl) AS so_kp
     FROM NguyenVatLieu n WHERE n.ma_nvl = ?${lock ? q.forUpdate : ''}`, [Number(maNvl)]);
  if (!r) throw new AppError(404, 'Không tìm thấy nguyên vật liệu');
  return r;
}

async function kiemTraTrungTen(q, ten, boQua = null) {
  const rows = await q.query('SELECT ma_nvl FROM NguyenVatLieu WHERE LOWER(ten_nvl) = LOWER(?)', [ten]);
  if (rows.some((r) => r.ma_nvl !== boQua)) throw new AppError(409, `Nguyên vật liệu "${ten}" đã có trong danh mục`, { code: 'TRUNG_TEN' }); // 4a
}

function docNvl(body) {
  const toiThieu = soKhongAm(body.toiThieu ?? 0, 'Mức tồn tối thiểu');
  const toiDa = soKhongAm(body.toiDa, 'Mức tồn tối đa');
  if (toiDa < toiThieu) throw new AppError(400, 'Mức tồn tối đa không được nhỏ hơn mức tối thiểu');
  return {
    ten: chuoi(body.ten, 'tên nguyên vật liệu', 100),
    nhom: chuoi(body.nhom, 'nhóm nguyên vật liệu', 40),
    donVi: chuoi(body.donVi, 'đơn vị tính', 15),
    toiThieu, toiDa,
  };
}

// Tồn kho ban đầu luôn là 0; tồn chỉ tăng qua phiếu nhập kho (UC09) và giảm qua bán hàng
export async function themNguyenVatLieu(db, body) {
  const v = docNvl(body);
  try {
    return await db.tx(async (tx) => {
      await kiemTraTrungTen(tx, v.ten);
      const r = await tx.query(
        `INSERT INTO NguyenVatLieu (ten_nvl, nhom_nvl, don_vi_tinh, so_luong_ton, muc_ton_toi_thieu, muc_ton_toi_da, trang_thai)
         VALUES (?,?,?,0,?,?, 'Đang sử dụng')`, [v.ten, v.nhom, v.donVi, v.toiThieu, v.toiDa]);
      return dongNvl(await layNvl(tx, r.insertId));
    });
  } catch (e) {
    if (isDuplicate(e)) throw new AppError(409, `Nguyên vật liệu "${v.ten}" đã có trong danh mục`, { code: 'TRUNG_TEN' });
    throw e;
  }
}

export async function suaNguyenVatLieu(db, maNvl, body) {
  const v = docNvl(body);
  const trangThai = body.trangThai ?? 'Đang sử dụng';
  if (!['Đang sử dụng', 'Ngừng sử dụng'].includes(trangThai)) throw new AppError(400, 'Trạng thái không hợp lệ');
  try {
    return await db.tx(async (tx) => {
      const cu = await layNvl(tx, maNvl, true);
      await kiemTraTrungTen(tx, v.ten, cu.ma_nvl);
      if (v.donVi !== cu.don_vi_tinh) {
        const [bd] = await tx.query('SELECT COUNT(*) AS n FROM BienDongKho WHERE ma_nvl = ?', [cu.ma_nvl]);
        if (Number(bd.n) > 0 || Number(cu.so_kp) > 0) {
          throw new AppError(409, 'Không đổi được đơn vị tính vì nguyên vật liệu đã có định mức hoặc lịch sử nhập / xuất', { code: 'KHONG_DOI_DON_VI' });
        }
      }
      await tx.query(
        `UPDATE NguyenVatLieu SET ten_nvl = ?, nhom_nvl = ?, don_vi_tinh = ?, muc_ton_toi_thieu = ?, muc_ton_toi_da = ?, trang_thai = ?
         WHERE ma_nvl = ?`, [v.ten, v.nhom, v.donVi, v.toiThieu, v.toiDa, trangThai, cu.ma_nvl]);
      const moi = dongNvl(await layNvl(tx, cu.ma_nvl));
      const canhBao = trangThai === 'Ngừng sử dụng' && Number(cu.so_kp) > 0
        ? `Nguyên vật liệu đang nằm trong định mức của ${cu.so_kp} khẩu phần; các món này sẽ báo hết nguyên liệu cho tới khi sửa định mức.` : null;
      return { nvl: moi, canhBao };
    });
  } catch (e) {
    if (isDuplicate(e)) throw new AppError(409, `Nguyên vật liệu "${v.ten}" đã có trong danh mục`, { code: 'TRUNG_TEN' });
    throw e;
  }
}

// 4b: không xóa nguyên vật liệu đang có trong định mức, còn tồn hoặc đã có lịch sử; gợi ý ngừng sử dụng
export async function xoaNguyenVatLieu(db, maNvl) {
  return db.tx(async (tx) => {
    const n = await layNvl(tx, maNvl, true);
    const lyDo = [];
    if (Number(n.so_kp) > 0) lyDo.push(`đang nằm trong định mức của ${n.so_kp} khẩu phần`);
    if (Number(n.so_luong_ton) > 0) lyDo.push(`còn tồn ${Number(n.so_luong_ton)} ${n.don_vi_tinh}`);
    const [ls] = await tx.query('SELECT (SELECT COUNT(*) FROM BienDongKho WHERE ma_nvl = ?) + (SELECT COUNT(*) FROM ChiTietPhieuNhap WHERE ma_nvl = ?) AS n', [n.ma_nvl, n.ma_nvl]);
    if (Number(ls.n) > 0) lyDo.push('đã có lịch sử nhập / xuất');
    if (lyDo.length) {
      throw new AppError(409, `Không thể xóa "${n.ten_nvl}" vì ${lyDo.join(', ')}. Hãy chuyển sang "Ngừng sử dụng".`, { code: 'KHONG_XOA_DUOC', goiY: 'ngung-su-dung' });
    }
    await tx.query('DELETE FROM NguyenVatLieu WHERE ma_nvl = ?', [n.ma_nvl]);
    return { message: `Đã xóa "${n.ten_nvl}"` };
  });
}

// ================================================================ UC12 – tra cứu tồn kho
export async function tonKho(db, { q = '', nhom = '', canhBao = '' } = {}) {
  const { nvl: tatCa, nhom: dsNhom } = await dsNguyenVatLieu(db);
  const key = String(q).trim().toLowerCase();
  const loc = tatCa.filter((n) =>
    (!key || n.ten.toLowerCase().includes(key)) && (!nhom || n.nhom === nhom) && (!canhBao || n.canhBao === canhBao));
  return {
    nvl: loc,
    nhom: dsNhom,
    tongQuan: {
      tong: tatCa.length,
      duoiMuc: tatCa.filter((n) => n.canhBao === 'Dưới mức tối thiểu').length,
      quaNhieu: tatCa.filter((n) => n.canhBao === 'Tồn quá nhiều').length,
    },
  };
}

export async function bienDongNvl(db, maNvl, gioiHan = 30) {
  const n = dongNvl(await layNvl(db, maNvl));
  const rows = await db.query(
    `SELECT ma_bd, loai, so_luong, thoi_gian, ma_phieu_nhap, ma_hd, ghi_chu FROM BienDongKho
     WHERE ma_nvl = ? ORDER BY thoi_gian DESC, ma_bd DESC LIMIT ${Math.min(Math.max(Number(gioiHan) || 30, 1), 200)}`, [n.maNvl]);
  return {
    nvl: n,
    dong: rows.map((r) => ({
      maBd: r.ma_bd, loai: r.loai, soLuong: Number(r.so_luong), thoiGian: r.thoi_gian,
      nguon: r.ma_phieu_nhap ? `Phiếu nhập #${r.ma_phieu_nhap}` : r.ma_hd ? `Hóa đơn #${r.ma_hd}` : 'Điều chỉnh',
      ghiChu: r.ghi_chu,
    })),
  };
}

// ================================================================ UC09 – nhà cung cấp & phiếu nhập kho
export async function dsNhaCungCap(db) {
  const rows = await db.query('SELECT ma_ncc, ten_ncc, so_dien_thoai, dia_chi FROM NhaCungCap');
  rows.sort((a, b) => theoTen(a.ten_ncc, b.ten_ncc));
  return rows.map((r) => ({ maNcc: r.ma_ncc, ten: r.ten_ncc, sdt: r.so_dien_thoai, diaChi: r.dia_chi }));
}

export async function themNhaCungCap(db, body) {
  const ten = chuoi(body.ten, 'tên nhà cung cấp', 120);
  const sdt = String(body.sdt ?? '').trim() || null;
  if (sdt && !/^[0-9 +.()-]{8,15}$/.test(sdt)) throw new AppError(400, 'Số điện thoại không hợp lệ');
  const diaChi = String(body.diaChi ?? '').trim().slice(0, 200) || null;
  try {
    const r = await db.query('INSERT INTO NhaCungCap (ten_ncc, so_dien_thoai, dia_chi) VALUES (?,?,?)', [ten, sdt, diaChi]);
    return { maNcc: r.insertId, ten, sdt, diaChi };
  } catch (e) {
    if (isDuplicate(e)) throw new AppError(409, `Nhà cung cấp "${ten}" đã có`, { code: 'TRUNG_TEN' });
    throw e;
  }
}

export async function dsPhieuNhap(db, gioiHan = 20) {
  const rows = await db.query(
    `SELECT p.ma_phieu_nhap, p.ngay_nhap, p.tong_gia_tri, p.ghi_chu, ncc.ten_ncc, nv.ho_ten,
            (SELECT COUNT(*) FROM ChiTietPhieuNhap c WHERE c.ma_phieu_nhap = p.ma_phieu_nhap) AS so_dong
     FROM PhieuNhap p
     JOIN NhaCungCap ncc ON ncc.ma_ncc = p.ma_ncc
     JOIN NhanVien nv ON nv.ma_nv = p.ma_nv
     ORDER BY p.ngay_nhap DESC, p.ma_phieu_nhap DESC LIMIT ${Math.min(Math.max(Number(gioiHan) || 20, 1), 100)}`);
  return rows.map((r) => ({
    maPhieu: r.ma_phieu_nhap, ngayNhap: r.ngay_nhap, tong: Number(r.tong_gia_tri), ghiChu: r.ghi_chu,
    nhaCungCap: r.ten_ncc, nguoiLap: r.ho_ten, soDong: Number(r.so_dong),
  }));
}

export async function chiTietPhieuNhap(db, maPhieu) {
  const [p] = await db.query(
    `SELECT p.ma_phieu_nhap, p.ngay_nhap, p.tong_gia_tri, p.ghi_chu, ncc.ten_ncc, nv.ho_ten
     FROM PhieuNhap p JOIN NhaCungCap ncc ON ncc.ma_ncc = p.ma_ncc JOIN NhanVien nv ON nv.ma_nv = p.ma_nv
     WHERE p.ma_phieu_nhap = ?`, [Number(maPhieu)]);
  if (!p) throw new AppError(404, 'Không tìm thấy phiếu nhập');
  const dong = await db.query(
    `SELECT c.ma_nvl, n.ten_nvl, n.don_vi_tinh, c.so_luong, c.don_gia, c.thanh_tien
     FROM ChiTietPhieuNhap c JOIN NguyenVatLieu n ON n.ma_nvl = c.ma_nvl
     WHERE c.ma_phieu_nhap = ? ORDER BY n.ten_nvl`, [p.ma_phieu_nhap]);
  return {
    maPhieu: p.ma_phieu_nhap, ngayNhap: p.ngay_nhap, tong: Number(p.tong_gia_tri), ghiChu: p.ghi_chu,
    nhaCungCap: p.ten_ncc, nguoiLap: p.ho_ten,
    dong: dong.map((d) => ({ maNvl: d.ma_nvl, ten: d.ten_nvl, donVi: d.don_vi_tinh, soLuong: Number(d.so_luong), donGia: Number(d.don_gia), thanhTien: Number(d.thanh_tien) })),
  };
}

function ngayNhapHopLe(s, now) {
  if (!s) return now;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
  if (!m) throw new AppError(400, 'Ngày nhập không hợp lệ');
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(y, mo - 1, d, now.getHours(), now.getMinutes(), now.getSeconds());
  if (dt.getMonth() !== mo - 1) throw new AppError(400, 'Ngày nhập không hợp lệ');
  if (fmtDate(dt) > fmtDate(now)) throw new AppError(400, 'Ngày nhập không được ở tương lai');
  return fmtDate(dt) === fmtDate(now) ? now : dt;
}

// luuPhieu: lưu phiếu, tính thành tiền / tổng giá trị, cộng tồn kho, ghi sổ biến động
export async function luuPhieuNhap(db, body, user, now = new Date()) {
  const dong = Array.isArray(body.dong) ? body.dong : [];
  if (!dong.length) throw new AppError(400, 'Phiếu nhập chưa có nguyên vật liệu nào. Hãy thêm ít nhất một dòng trước khi lưu.', { code: 'PHIEU_TRONG' });

  const chuan = [];
  const da = new Set();
  for (const d of dong) {
    const maNvl = docSoNguyen(d.maNvl);
    if (!Number.isInteger(maNvl)) throw new AppError(400, 'Có dòng chưa chọn nguyên vật liệu');
    if (da.has(maNvl)) throw new AppError(400, 'Một nguyên vật liệu chỉ nhập một dòng trong mỗi phiếu', { code: 'TRUNG_DONG' });
    da.add(maNvl);
    const soLuong = soDuong(d.soLuong, 'Số lượng');                       // 3b
    const donGia = docSoNguyen(d.donGia);
    if (!Number.isInteger(donGia) || donGia <= 0 || donGia > 1e12) throw new AppError(400, 'Đơn giá phải là số nguyên (đồng) lớn hơn 0'); // 3b
    chuan.push({ maNvl, soLuong, donGia, thanhTien: Math.round(soLuong * donGia) });
  }
  const tong = chuan.reduce((s, d) => s + d.thanhTien, 0);
  const ngay = ngayNhapHopLe(body.ngayNhap, now);

  return db.tx(async (tx) => {
    const [ncc] = await tx.query('SELECT ma_ncc FROM NhaCungCap WHERE ma_ncc = ?', [Number(body.maNcc)]);
    if (!ncc) throw new AppError(400, 'Vui lòng chọn nhà cung cấp');

    const nvls = await tx.query(
      `SELECT ma_nvl, ten_nvl, trang_thai, muc_ton_toi_da FROM NguyenVatLieu WHERE ma_nvl IN (${placeholders(chuan)})${tx.forUpdate}`,
      chuan.map((d) => d.maNvl));
    const theoId = new Map(nvls.map((n) => [n.ma_nvl, n]));
    for (const d of chuan) {
      const n = theoId.get(d.maNvl);
      if (!n) throw new AppError(409, 'Nguyên vật liệu chưa có trong danh mục. Hãy thêm mới ở mục Quản lý nguyên vật liệu.', { code: 'CHUA_CO_DANH_MUC' }); // 3a
      if (n.trang_thai !== 'Đang sử dụng') throw new AppError(409, `"${n.ten_nvl}" đã ngừng sử dụng, không nhập kho được`, { code: 'NVL_NGUNG' });
    }

    const ins = await tx.query(
      'INSERT INTO PhieuNhap (ma_ncc, ma_nv, ngay_nhap, tong_gia_tri, ghi_chu) VALUES (?,?,?,?,?)',
      [ncc.ma_ncc, user.id, fmtDateTime(ngay), tong, String(body.ghiChu ?? '').trim().slice(0, 200) || null]);
    const maPhieu = ins.insertId;
    for (const d of chuan) {
      await tx.query('INSERT INTO ChiTietPhieuNhap (ma_phieu_nhap, ma_nvl, so_luong, don_gia) VALUES (?,?,?,?)', [maPhieu, d.maNvl, d.soLuong, d.donGia]);
      await tx.query('UPDATE NguyenVatLieu SET so_luong_ton = ROUND(so_luong_ton + ?, 4) WHERE ma_nvl = ?', [d.soLuong, d.maNvl]);
      await tx.query(
        `INSERT INTO BienDongKho (ma_nvl, loai, so_luong, thoi_gian, ma_phieu_nhap, ghi_chu) VALUES (?, 'Nhập kho', ?, ?, ?, ?)`,
        [d.maNvl, d.soLuong, fmtDateTime(ngay), maPhieu, `Nhập kho theo phiếu #${maPhieu}`]);
    }
    const sau = await tx.query(
      `SELECT ten_nvl, so_luong_ton, muc_ton_toi_da, don_vi_tinh FROM NguyenVatLieu WHERE ma_nvl IN (${placeholders(chuan)})`, chuan.map((d) => d.maNvl));
    const canhBao = sau.filter((n) => Number(n.so_luong_ton) > Number(n.muc_ton_toi_da))
      .map((n) => `${n.ten_nvl}: tồn ${Number(n.so_luong_ton)} ${n.don_vi_tinh}, vượt mức tối đa ${Number(n.muc_ton_toi_da)}`);
    return { phieu: await chiTietPhieuNhap(tx, maPhieu), canhBao };
  });
}

// ================================================================ UC11 – định mức
export async function dsDinhMuc(db) {
  const rows = await db.query(
    `SELECT kp.ma_kp, kp.ten_kp, m.ma_mon, m.ten_mon, m.trang_thai AS mon_tt, nm.ma_nhom, nm.ten_nhom,
            (SELECT COUNT(*) FROM DinhMuc d WHERE d.ma_kp = kp.ma_kp) AS so_nvl
     FROM KhauPhan kp JOIN Mon m ON m.ma_mon = kp.ma_mon JOIN NhomMon nm ON nm.ma_nhom = m.ma_nhom
     ORDER BY nm.ma_nhom, m.ma_mon, kp.ma_kp`);
  const nhom = new Map();
  const mon = new Map();
  for (const r of rows) {
    if (!nhom.has(r.ma_nhom)) nhom.set(r.ma_nhom, { maNhom: r.ma_nhom, tenNhom: r.ten_nhom, mon: [] });
    if (!mon.has(r.ma_mon)) {
      const m = { maMon: r.ma_mon, tenMon: r.ten_mon, dangBan: r.mon_tt === 'Đang bán', khauPhan: [] };
      mon.set(r.ma_mon, m);
      nhom.get(r.ma_nhom).mon.push(m);
    }
    mon.get(r.ma_mon).khauPhan.push({ maKp: r.ma_kp, tenKp: r.ten_kp, soNvl: Number(r.so_nvl) });
  }
  return [...nhom.values()];
}

async function layKhauPhan(q, maKp) {
  const [kp] = await q.query(
    `SELECT kp.ma_kp, kp.ten_kp, m.ten_mon FROM KhauPhan kp JOIN Mon m ON m.ma_mon = kp.ma_mon WHERE kp.ma_kp = ?`, [Number(maKp)]);
  if (!kp) throw new AppError(404, 'Món hoặc khẩu phần chưa tồn tại. Hãy nhờ quản lý tạo món ở mục Quản lý món (UC13) trước.', { code: 'MON_CHUA_CO' }); // 2a
  return kp;
}

export async function layDinhMuc(db, maKp) {
  const kp = await layKhauPhan(db, maKp);
  const dong = await db.query(
    `SELECT d.ma_nvl, d.so_luong, n.ten_nvl, n.don_vi_tinh, n.so_luong_ton, n.trang_thai
     FROM DinhMuc d JOIN NguyenVatLieu n ON n.ma_nvl = d.ma_nvl WHERE d.ma_kp = ?`, [kp.ma_kp]);
  dong.sort((a, b) => theoTen(a.ten_nvl, b.ten_nvl));
  return {
    maKp: kp.ma_kp, tenKp: kp.ten_kp, tenMon: kp.ten_mon,
    dong: dong.map((d) => ({ maNvl: d.ma_nvl, ten: d.ten_nvl, donVi: d.don_vi_tinh, soLuong: Number(d.so_luong), ton: Number(d.so_luong_ton), ngung: d.trang_thai !== 'Đang sử dụng' })),
  };
}

// Lưu định mức mới của một khẩu phần (thay toàn bộ). Chỉ ảnh hưởng các giao dịch bán sau đó.
export async function luuDinhMuc(db, maKp, body) {
  const dong = Array.isArray(body.dong) ? body.dong : [];
  const chuan = [];
  const da = new Set();
  for (const d of dong) {
    const maNvl = Number(d.maNvl);
    if (!Number.isInteger(maNvl)) throw new AppError(400, 'Có dòng chưa chọn nguyên vật liệu');
    if (da.has(maNvl)) throw new AppError(400, 'Mỗi nguyên vật liệu chỉ xuất hiện một lần trong định mức', { code: 'TRUNG_DONG' });
    da.add(maNvl);
    const soLuong = soDuong(d.soLuong, 'Số lượng định mức');             // 5a
    if (soLuong > 99999) throw new AppError(400, 'Số lượng định mức quá lớn, hãy kiểm tra lại đơn vị');
    chuan.push({ maNvl, soLuong });
  }
  return db.tx(async (tx) => {
    const kp = await layKhauPhan(tx, maKp);
    if (chuan.length) {
      const rows = await tx.query(`SELECT ma_nvl, ten_nvl, trang_thai FROM NguyenVatLieu WHERE ma_nvl IN (${placeholders(chuan)})`, chuan.map((d) => d.maNvl));
      const theoId = new Map(rows.map((r) => [r.ma_nvl, r]));
      for (const d of chuan) {
        const n = theoId.get(d.maNvl);
        if (!n) throw new AppError(400, 'Nguyên vật liệu không tồn tại trong danh mục');
        if (n.trang_thai !== 'Đang sử dụng') throw new AppError(409, `"${n.ten_nvl}" đã ngừng sử dụng, không đưa vào định mức được`, { code: 'NVL_NGUNG' });
      }
    }
    await tx.query('DELETE FROM DinhMuc WHERE ma_kp = ?', [kp.ma_kp]);
    for (const d of chuan) await tx.query('INSERT INTO DinhMuc (ma_kp, ma_nvl, so_luong) VALUES (?,?,?)', [kp.ma_kp, d.maNvl, d.soLuong]);
    return layDinhMuc(tx, kp.ma_kp);
  });
}
