import { AppError, ACTIVE, ACTIVE_SQL, placeholders, setTrangThaiBan, fmtDateTime } from './util.js';
import { loadRecipes, needOf, checkStock, ghiBienDong } from './inventory.js';
import { giaHienHanh, tinhTien } from './pricing.js';
import { dongBoTrangThaiBan } from './datBan.js';
import { kiemTra } from './matKhau.js';

// ---------------------------------------------------------------- đọc dữ liệu
export async function layHoaDon(db, maHd) {
  const [h] = await db.query(
    `SELECT h.*, b.ten_ban, nv.ho_ten AS ten_nv, kh.ho_ten AS ten_kh, km.ten_km
     FROM HoaDon h
     JOIN Ban b ON b.ma_ban = h.ma_ban
     JOIN NhanVien nv ON nv.ma_nv = h.ma_nv
     LEFT JOIN KhachHang kh ON kh.ma_kh = h.ma_kh
     LEFT JOIN KhuyenMai km ON km.ma_km = h.ma_km
     WHERE h.ma_hd = ?`, [maHd]);
  if (!h) throw new AppError(404, 'Không tìm thấy hóa đơn');

  const dong = await db.query(
    `SELECT c.ma_cthd, c.ma_kp, c.so_luong, c.don_gia, c.thanh_tien, c.trang_thai, m.ten_mon, kp.ten_kp
     FROM ChiTietHoaDon c
     JOIN KhauPhan kp ON kp.ma_kp = c.ma_kp
     JOIN Mon m ON m.ma_mon = kp.ma_mon
     WHERE c.ma_hd = ? ORDER BY c.ma_cthd`, [maHd]);
  const banGhep = await db.query(
    `SELECT b.ma_ban, b.ten_ban FROM HoaDonBan hb JOIN Ban b ON b.ma_ban = hb.ma_ban
     WHERE hb.ma_hd = ? ORDER BY b.ma_ban`, [maHd]);
  const giaoDich = await db.query(
    `SELECT ma_gd, hinh_thuc, so_tien_thanh_toan, so_tien_khach_dua, tien_thua, trang_thai, ma_tham_chieu, ghi_chu, thoi_gian
     FROM GiaoDich WHERE ma_hd = ? ORDER BY ma_gd`, [maHd]);
  const lichSu = await db.query(
    `SELECT ls.ma_ls, ls.loai, ls.ma_cthd, ls.ma_cthd_moi, ls.so_luong, ls.ly_do, ls.chenh_lech, ls.thoi_gian,
            m.ten_mon, kp.ten_kp, ls.ma_nv_duyet
     FROM LichSuDoiTra ls
     JOIN ChiTietHoaDon c ON c.ma_cthd = ls.ma_cthd
     JOIN KhauPhan kp ON kp.ma_kp = c.ma_kp
     JOIN Mon m ON m.ma_mon = kp.ma_mon
     WHERE ls.ma_hd = ? ORDER BY ls.ma_ls`, [maHd]);

  return {
    maHd: h.ma_hd, maBan: h.ma_ban, tenBan: h.ten_ban,
    banGhep: banGhep.map((b) => ({ maBan: b.ma_ban, tenBan: b.ten_ban })),
    trangThai: h.trang_thai, thoiGianLap: h.thoi_gian_lap, thoiGianThanhToan: h.thoi_gian_thanh_toan,
    nhanVien: h.ten_nv, khachHang: h.ten_kh,
    khuyenMai: h.ma_km ? { maKm: h.ma_km, ten: h.ten_km } : null,
    tamTinh: Number(h.tam_tinh), tienGiam: Number(h.tien_giam), tongTien: Number(h.tong_tien),
    lyDoHuy: h.ly_do_huy, soLanIn: h.so_lan_in, billDienTu: !!h.bill_dien_tu,
    dong: dong.map((c) => ({
      maCt: c.ma_cthd, maKp: c.ma_kp, tenMon: c.ten_mon, tenKp: c.ten_kp,
      soLuong: c.so_luong, donGia: Number(c.don_gia), thanhTien: Number(c.thanh_tien), trangThai: c.trang_thai,
    })),
    giaoDich: giaoDich.map((g) => ({
      maGd: g.ma_gd, hinhThuc: g.hinh_thuc, soTien: Number(g.so_tien_thanh_toan), khachDua: Number(g.so_tien_khach_dua),
      tienThua: Number(g.tien_thua), trangThai: g.trang_thai, maThamChieu: g.ma_tham_chieu, ghiChu: g.ghi_chu, thoiGian: g.thoi_gian,
    })),
    lichSuDoiTra: lichSu.map((l) => ({
      maLs: l.ma_ls, loai: l.loai, tenMon: l.ten_mon, tenKp: l.ten_kp, soLuong: l.so_luong, lyDo: l.ly_do,
      chenhLech: Number(l.chenh_lech), thoiGian: l.thoi_gian, coQuanLyDuyet: l.ma_nv_duyet != null,
    })),
  };
}

// ---------------------------------------------------------------- tiện ích nội bộ
function chuanHoaDong(lines) {
  if (!Array.isArray(lines) || !lines.length) throw new AppError(400, 'Chưa chọn món nào');
  const gop = new Map();
  for (const l of lines) {
    const maKp = Number(l.maKp);
    const soLuong = Number(l.soLuong);
    if (!Number.isInteger(maKp) || !Number.isInteger(soLuong) || soLuong < 1 || soLuong > 99) {
      throw new AppError(400, 'Dòng món không hợp lệ (số lượng từ 1 đến 99)');
    }
    gop.set(maKp, (gop.get(maKp) ?? 0) + soLuong);
  }
  return [...gop].map(([maKp, soLuong]) => ({ maKp, soLuong }));
}

async function thongTinKp(db, maKps) {
  const rows = await db.query(
    `SELECT kp.ma_kp, kp.ten_kp, m.ma_mon, m.ten_mon, m.trang_thai
     FROM KhauPhan kp JOIN Mon m ON m.ma_mon = kp.ma_mon WHERE kp.ma_kp IN (${placeholders(maKps)})`, maKps);
  const map = new Map(rows.map((r) => [r.ma_kp, r]));
  for (const id of maKps) {
    const r = map.get(id);
    if (!r) throw new AppError(404, `Không tìm thấy khẩu phần #${id}`);
    if (r.trang_thai !== 'Đang bán') throw new AppError(409, `Món "${r.ten_mon}" đã ngừng bán`, { code: 'MON_NGUNG_BAN' });
  }
  return map;
}

function loiHetNguyenLieu(thieu, info) {
  const mon = info ? [...info.values()].map((i) => `${i.ten_mon} (${i.ten_kp})`).join(', ') : 'món đã chọn';
  const chiTiet = thieu.map((t) => `${t.ten}: cần ${t.can} ${t.donVi}, còn ${t.ton}`).join('; ');
  return new AppError(409, `Hết nguyên liệu cho ${mon}. ${chiTiet}`, { code: 'THIEU_NGUYEN_LIEU', thieu });
}

async function dongDangTinh(db, maHd) {
  const rows = await db.query(
    `SELECT c.so_luong, c.don_gia, kp.ma_mon FROM ChiTietHoaDon c
     JOIN KhauPhan kp ON kp.ma_kp = c.ma_kp
     WHERE c.ma_hd = ? AND c.trang_thai IN ${ACTIVE_SQL}`, [maHd]);
  return rows.map((r) => ({ maMon: r.ma_mon, soLuong: r.so_luong, donGia: Number(r.don_gia) }));
}

// tinhTamTinh(): tính lại tạm tính, khuyến mãi, tổng tiền và lưu vào hóa đơn
async function capNhatTongTien(db, maHd, now) {
  const t = await tinhTien(db, await dongDangTinh(db, maHd), now);
  await db.query('UPDATE HoaDon SET tam_tinh = ?, tien_giam = ?, tong_tien = ?, ma_km = ? WHERE ma_hd = ?',
    [t.tamTinh, t.tienGiam, t.tongTien, t.khuyenMai?.maKm ?? null, maHd]);
  return t;
}

async function khoaHoaDon(tx, maHd) {
  const [hd] = await tx.query(`SELECT ma_hd, ma_ban, trang_thai FROM HoaDon WHERE ma_hd = ?${tx.forUpdate}`, [maHd]);
  if (!hd) throw new AppError(404, 'Không tìm thấy hóa đơn');
  return hd;
}

function phaiChuaThanhToan(hd) {
  if (hd.trang_thai === 'Đã thanh toán') throw new AppError(409, 'Hóa đơn đã thanh toán', { code: 'DA_THANH_TOAN' });
  if (hd.trang_thai === 'Đã hủy') throw new AppError(409, 'Hóa đơn đã bị hủy', { code: 'DA_HUY' });
}

// ---------------------------------------------------------------- UC01: xem trước khi gọi món
// Kiểm tra nguyên liệu cho cả giỏ (kể cả món vừa thêm `them`) và tính tạm tính + khuyến mãi.
export async function xemTruoc(db, { maHd, lines = [], them } = {}, now = new Date()) {
  const all = [...lines, ...(them ? [them] : [])];
  const gop = all.length ? chuanHoaDong(all) : [];
  const kpIds = gop.map((l) => l.maKp);
  const info = gop.length ? await thongTinKp(db, kpIds) : new Map();
  const recipes = await loadRecipes(db, kpIds);
  const thieu = await checkStock(db, needOf(gop, recipes));
  const gia = await giaHienHanh(db, kpIds, now);

  const dong = gop.map((l) => {
    const donGia = gia.get(l.maKp);
    if (donGia == null) throw new AppError(409, `Chưa có giá bán cho "${info.get(l.maKp).ten_mon}"`);
    const i = info.get(l.maKp);
    return { maKp: l.maKp, maMon: i.ma_mon, tenMon: i.ten_mon, tenKp: i.ten_kp, soLuong: l.soLuong, donGia, thanhTien: l.soLuong * donGia };
  });
  const daCo = maHd ? await dongDangTinh(db, maHd) : [];
  const t = await tinhTien(db, [...daCo, ...dong], now);
  return { ok: thieu.length === 0, thieu, dong, ...t };
}

// ---------------------------------------------------------------- UC01: xác nhận hóa đơn
export async function taoHoaDon(db, { maBan, lines, maKh = null }, user, now = new Date()) {
  const gop = chuanHoaDong(lines);
  const kpIds = gop.map((l) => l.maKp);
  return db.tx(async (tx) => {
    const [ban] = await tx.query(`SELECT ma_ban, ten_ban, trang_thai FROM Ban WHERE ma_ban = ?${tx.forUpdate}`, [Number(maBan)]);
    if (!ban) throw new AppError(404, 'Không tìm thấy bàn');
    if (ban.trang_thai === 'Đang phục vụ') {
      throw new AppError(409, `${ban.ten_ban} đã có hóa đơn, hãy dùng "Gọi thêm" trên hóa đơn đó`, { code: 'BAN_DA_CO_HOA_DON' });
    }
    const info = await thongTinKp(tx, kpIds);
    const recipes = await loadRecipes(tx, kpIds);
    const need = needOf(gop, recipes);
    const thieu = await checkStock(tx, need, { lock: true });
    if (thieu.length) throw loiHetNguyenLieu(thieu, info);

    const gia = await giaHienHanh(tx, kpIds, now);
    for (const l of gop) if (gia.get(l.maKp) == null) throw new AppError(409, `Chưa có giá bán cho "${info.get(l.maKp).ten_mon}"`);

    let maPhieu = null;
    if (ban.trang_thai === 'Đã đặt') {
      const mai = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const [p] = await tx.query(
        `SELECT ma_phieu FROM PhieuDatBan WHERE ma_ban = ? AND trang_thai = 'Đã đặt' AND thoi_gian_het > ? AND thoi_gian_den < ? ORDER BY thoi_gian_den LIMIT 1`,
        [ban.ma_ban, fmtDateTime(now), fmtDateTime(mai)]);
      maPhieu = p?.ma_phieu ?? null;
    }
    const ins = await tx.query(
      'INSERT INTO HoaDon (ma_ban, ma_nv, ma_kh, ma_phieu_dat, thoi_gian_lap) VALUES (?,?,?,?,?)',
      [ban.ma_ban, user.id, maKh, maPhieu, fmtDateTime(now)]);
    const maHd = ins.insertId;
    for (const l of gop) {
      await tx.query(
        `INSERT INTO ChiTietHoaDon (ma_hd, ma_kp, so_luong, don_gia, trang_thai) VALUES (?,?,?,?, 'Chờ chế biến')`,
        [maHd, l.maKp, l.soLuong, gia.get(l.maKp)]);
    }
    await ghiBienDong(tx, need, -1, 'Xuất bán', maHd, 'Trừ kho theo định mức khi xác nhận hóa đơn', now);
    await capNhatTongTien(tx, maHd, now);
    await setTrangThaiBan(tx, [ban.ma_ban], 'Đang phục vụ');
    if (maPhieu) await tx.query(`UPDATE PhieuDatBan SET trang_thai = 'Đã sử dụng' WHERE ma_phieu = ?`, [maPhieu]);
    return layHoaDon(tx, maHd);
  });
}

// Gọi thêm món cho hóa đơn đang mở
export async function themMon(db, maHd, lines, now = new Date()) {
  const gop = chuanHoaDong(lines);
  const kpIds = gop.map((l) => l.maKp);
  return db.tx(async (tx) => {
    const hd = await khoaHoaDon(tx, Number(maHd));
    phaiChuaThanhToan(hd);
    const info = await thongTinKp(tx, kpIds);
    const recipes = await loadRecipes(tx, kpIds);
    const need = needOf(gop, recipes);
    const thieu = await checkStock(tx, need, { lock: true });
    if (thieu.length) throw loiHetNguyenLieu(thieu, info);

    const gia = await giaHienHanh(tx, kpIds, now);
    for (const l of gop) {
      const donGia = gia.get(l.maKp);
      if (donGia == null) throw new AppError(409, `Chưa có giá bán cho "${info.get(l.maKp).ten_mon}"`);
      const [cu] = await tx.query(
        `SELECT ma_cthd FROM ChiTietHoaDon WHERE ma_hd = ? AND ma_kp = ? AND don_gia = ? AND trang_thai = 'Chờ chế biến' LIMIT 1`,
        [hd.ma_hd, l.maKp, donGia]);
      if (cu) await tx.query('UPDATE ChiTietHoaDon SET so_luong = so_luong + ? WHERE ma_cthd = ?', [l.soLuong, cu.ma_cthd]);
      else await tx.query(
        `INSERT INTO ChiTietHoaDon (ma_hd, ma_kp, so_luong, don_gia, trang_thai) VALUES (?,?,?,?, 'Chờ chế biến')`,
        [hd.ma_hd, l.maKp, l.soLuong, donGia]);
    }
    await ghiBienDong(tx, need, -1, 'Xuất bán', hd.ma_hd, 'Trừ kho theo định mức khi gọi thêm món', now);
    await capNhatTongTien(tx, hd.ma_hd, now);
    return layHoaDon(tx, hd.ma_hd);
  });
}

// Quầy pha chế báo món đã làm xong (điều kiện để UC04 từ chối đổi/trả)
export async function danhDauCheBien(db, maHd, maCt) {
  return db.tx(async (tx) => {
    const hd = await khoaHoaDon(tx, Number(maHd));
    phaiChuaThanhToan(hd);
    const r = await tx.query(
      `UPDATE ChiTietHoaDon SET trang_thai = 'Đã chế biến' WHERE ma_cthd = ? AND ma_hd = ? AND trang_thai = 'Chờ chế biến'`,
      [Number(maCt), hd.ma_hd]);
    if (!r.affectedRows) throw new AppError(409, 'Món không còn ở trạng thái chờ chế biến');
    return layHoaDon(tx, hd.ma_hd);
  });
}

// ---------------------------------------------------------------- UC01 (H1 / AD01b): hủy hóa đơn + hoàn kho
export async function huyHoaDon(db, maHd, { lyDo }, user, now = new Date()) {
  const ly = String(lyDo ?? '').trim();
  if (!ly) throw new AppError(400, 'Vui lòng nhập lý do hủy');
  return db.tx(async (tx) => {
    const hd = await khoaHoaDon(tx, Number(maHd));
    if (hd.trang_thai === 'Đã thanh toán') {
      throw new AppError(409, 'Hóa đơn đã thanh toán nên không thể hủy. Hãy dùng chức năng Đổi / trả món (UC04).', { code: 'DA_THANH_TOAN' }); // H2
    }
    if (hd.trang_thai === 'Đã hủy') throw new AppError(409, 'Hóa đơn này đã bị hủy trước đó', { code: 'DA_HUY' });

    const dong = await tx.query(
      `SELECT ma_kp, so_luong FROM ChiTietHoaDon WHERE ma_hd = ? AND trang_thai = 'Chờ chế biến'`, [hd.ma_hd]);
    const lines = dong.map((d) => ({ maKp: d.ma_kp, soLuong: d.so_luong }));
    const recipes = await loadRecipes(tx, lines.map((l) => l.maKp));
    await ghiBienDong(tx, needOf(lines, recipes), +1, 'Hoàn kho', hd.ma_hd, 'Hoàn kho do hủy hóa đơn', now);

    await tx.query(
      `UPDATE HoaDon SET trang_thai = 'Đã hủy', ly_do_huy = ?, thoi_gian_huy = ?, ma_nv_huy = ? WHERE ma_hd = ?`,
      [ly, fmtDateTime(now), user.id, hd.ma_hd]);
    const ghep = await tx.query('SELECT ma_ban FROM HoaDonBan WHERE ma_hd = ?', [hd.ma_hd]);
    const cacBan = [hd.ma_ban, ...ghep.map((g) => g.ma_ban)];
    await setTrangThaiBan(tx, cacBan, 'Trống');
    await dongBoTrangThaiBan(tx, cacBan, now);
    return layHoaDon(tx, hd.ma_hd);
  });
}

// ---------------------------------------------------------------- UC04: đổi / trả món
export async function doiTra(db, maHd, body, user, now = new Date()) {
  const loai = body.loai;
  const soLuong = Number(body.soLuong ?? 1);
  const lyDo = String(body.lyDo ?? '').trim();
  if (!['Đổi', 'Trả'].includes(loai)) throw new AppError(400, 'Thao tác phải là Đổi hoặc Trả');
  if (!lyDo) throw new AppError(400, 'Vui lòng nhập lý do');
  if (!Number.isInteger(soLuong) || soLuong < 1) throw new AppError(400, 'Số lượng không hợp lệ');

  return db.tx(async (tx) => {
    const hd = await khoaHoaDon(tx, Number(maHd));
    if (hd.trang_thai === 'Đã thanh toán') {
      throw new AppError(409, 'Hóa đơn đã thanh toán: phần chênh lệch hoàn / thu phải xử lý theo quy định của quán (bản này chưa hỗ trợ).', { code: 'DA_THANH_TOAN' }); // 5a
    }
    if (hd.trang_thai === 'Đã hủy') throw new AppError(409, 'Hóa đơn đã bị hủy', { code: 'DA_HUY' });

    const [line] = await tx.query(
      'SELECT ma_cthd, ma_kp, so_luong, don_gia, trang_thai FROM ChiTietHoaDon WHERE ma_cthd = ? AND ma_hd = ?',
      [Number(body.maCt), hd.ma_hd]);
    if (!line) throw new AppError(404, 'Món này không nằm trong hóa đơn');
    if (!ACTIVE.includes(line.trang_thai)) throw new AppError(409, 'Món này đã được đổi / trả trước đó');
    if (soLuong > line.so_luong) throw new AppError(400, `Hóa đơn chỉ có ${line.so_luong} phần món này`);

    // 4a: món đã chế biến không đủ điều kiện, cần quản lý duyệt
    const daCheBien = line.trang_thai === 'Đã chế biến';
    let maNvDuyet = null;
    if (daCheBien) {
      if (user?.role === 'quanly') {
        maNvDuyet = user.id;
      } else {
        const ql = body.quanLyDuyet;
        if (!ql?.tenDangNhap || !ql?.matKhau) {
          throw new AppError(409, 'Món đã chế biến nên không đủ điều kiện đổi / trả. Cần Quản lý xác nhận để thực hiện.', { code: 'CAN_QL_DUYET', canDuyet: true });
        }
        const [tk] = await tx.query(
          `SELECT tk.ma_nv, tk.mat_khau_ma_hoa, tk.trang_thai, nv.chuc_vu, nv.trang_thai AS nv_tt
           FROM TaiKhoan tk JOIN NhanVien nv ON nv.ma_nv = tk.ma_nv
           WHERE LOWER(tk.ten_dang_nhap) = ?`, [String(ql.tenDangNhap).trim().toLowerCase()]);
        const hopLe = tk && tk.trang_thai === 'Hoạt động' && tk.nv_tt === 'Đang làm việc'
          && tk.chuc_vu === 'Quản lý' && (await kiemTra(ql.matKhau, tk.mat_khau_ma_hoa)).dung;
        if (!hopLe) {
          throw new AppError(403, 'Thông tin xác nhận của Quản lý không hợp lệ', { code: 'CAN_QL_DUYET', canDuyet: true });
        }
        maNvDuyet = tk.ma_nv;
      }
    }

    // Tách dòng khi chỉ đổi / trả một phần số lượng
    const trangThaiMoi = loai === 'Đổi' ? 'Đã đổi' : 'Đã trả';
    let maCtDoi = line.ma_cthd;
    if (soLuong < line.so_luong) {
      await tx.query('UPDATE ChiTietHoaDon SET so_luong = so_luong - ? WHERE ma_cthd = ?', [soLuong, line.ma_cthd]);
      const ins = await tx.query(
        'INSERT INTO ChiTietHoaDon (ma_hd, ma_kp, so_luong, don_gia, trang_thai) VALUES (?,?,?,?,?)',
        [hd.ma_hd, line.ma_kp, soLuong, line.don_gia, trangThaiMoi]);
      maCtDoi = ins.insertId;
    } else {
      await tx.query('UPDATE ChiTietHoaDon SET trang_thai = ? WHERE ma_cthd = ?', [trangThaiMoi, line.ma_cthd]);
    }

    // Món chưa chế biến thì hoàn nguyên liệu về kho
    if (!daCheBien) {
      const recipes = await loadRecipes(tx, [line.ma_kp]);
      await ghiBienDong(tx, needOf([{ maKp: line.ma_kp, soLuong }], recipes), +1, 'Hoàn kho', hd.ma_hd,
        `Hoàn kho do ${loai === 'Đổi' ? 'đổi' : 'trả'} món`, now);
    }

    let maCtMoi = null;
    let chenhLech = -(soLuong * Number(line.don_gia));
    if (loai === 'Đổi') {
      const kpMoi = Number(body.maKpMoi);
      if (!Number.isInteger(kpMoi)) throw new AppError(400, 'Hãy chọn món thay thế');
      if (kpMoi === line.ma_kp) throw new AppError(400, 'Món thay thế phải khác món đang đổi');
      const info = await thongTinKp(tx, [kpMoi]);
      const recipes = await loadRecipes(tx, [kpMoi]);
      const need = needOf([{ maKp: kpMoi, soLuong }], recipes);
      const thieu = await checkStock(tx, need, { lock: true });
      if (thieu.length) throw loiHetNguyenLieu(thieu, info); // 4b (giao dịch tự rollback)
      const gia = (await giaHienHanh(tx, [kpMoi], now)).get(kpMoi);
      if (gia == null) throw new AppError(409, 'Món thay thế chưa có giá bán');
      const ins = await tx.query(
        `INSERT INTO ChiTietHoaDon (ma_hd, ma_kp, so_luong, don_gia, trang_thai) VALUES (?,?,?,?, 'Chờ chế biến')`,
        [hd.ma_hd, kpMoi, soLuong, gia]);
      maCtMoi = ins.insertId;
      await ghiBienDong(tx, need, -1, 'Xuất bán', hd.ma_hd, 'Trừ kho món thay thế', now);
      chenhLech = soLuong * gia - soLuong * Number(line.don_gia);
    }

    await tx.query(
      `INSERT INTO LichSuDoiTra (ma_hd, ma_cthd, loai, ma_cthd_moi, so_luong, ly_do, chenh_lech, ma_nv, ma_nv_duyet, thoi_gian)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [hd.ma_hd, maCtDoi, loai, maCtMoi, soLuong, lyDo, chenhLech, user.id, maNvDuyet, fmtDateTime(now)]);
    await capNhatTongTien(tx, hd.ma_hd, now);
    return { hoaDon: await layHoaDon(tx, hd.ma_hd), chenhLech };
  });
}
