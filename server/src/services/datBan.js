import { AppError, isDuplicate, docSoNguyen, fmtDateTime, fmtDate, setTrangThaiBan } from './util.js';
import { timHoaDonMo } from './ban.js';
import { CUA_HANG } from './thanhToan.js';

const GIU_BAN_PHUT = 120;     // bàn đang có hóa đơn mở thì chưa trống trong 2 giờ tới
const MAX_NGAY_TRUOC = 60;    // chỉ đặt trước tối đa 60 ngày
const MAX_THOI_LUONG = 360;   // một phiếu tối đa 6 giờ
const MAX_SO_NGUOI = 50;

const vi = new Intl.Collator('vi');
// Bỏ dấu, hạ chữ thường để tìm "tran van" ra "Trần Văn" (so sánh trong JS để SQLite và MySQL cho cùng kết quả)
export const boDau = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();

const loiNhap = (loi) => new AppError(400, loi.map((l) => l.thongBao).join('. '), { code: 'DU_LIEU_KHONG_HOP_LE', loi });

// ================================================================ UC07 / UC08 – khách hàng
export function chuanHoaSdt(v) {
  let s = String(v ?? '').replace(/[\s.\-()]/g, '');
  if (s.startsWith('+84')) s = `0${s.slice(3)}`;
  else if (/^84\d{9}$/.test(s)) s = `0${s.slice(2)}`;
  return s;
}

const khachCua = (r) => ({ maKh: r.ma_kh, hoTen: r.ho_ten, sdt: r.so_dien_thoai, email: r.email, ngayTao: r.ngay_tao });
const COT_KHACH = 'ma_kh, ho_ten, so_dien_thoai, email, ngay_tao';

function docKhach(body) {
  const loi = [];
  const hoTen = String(body.hoTen ?? '').trim().replace(/\s+/g, ' ');
  if (!hoTen) loi.push({ truong: 'hoTen', thongBao: 'Vui lòng nhập họ tên' });
  else if (hoTen.length > 100) loi.push({ truong: 'hoTen', thongBao: 'Họ tên tối đa 100 ký tự' });
  const sdt = chuanHoaSdt(body.sdt);
  if (!sdt) loi.push({ truong: 'sdt', thongBao: 'Vui lòng nhập số điện thoại' });
  else if (!/^0\d{9}$/.test(sdt)) loi.push({ truong: 'sdt', thongBao: 'Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0' });   // 4b
  const email = String(body.email ?? '').trim() || null;
  if (email && (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) loi.push({ truong: 'email', thongBao: 'Email không hợp lệ' });
  if (loi.length) throw loiNhap(loi);
  return { hoTen, sdt, email };
}

const trungSdt = (cu) => new AppError(409, `Số điện thoại ${cu.so_dien_thoai} đã thuộc về khách hàng ${cu.ho_ten}`, { code: 'TRUNG_SDT', khachCu: khachCua(cu) }); // 4a

// Tìm theo tên (không cần dấu) hoặc số điện thoại; để trống thì trả về các khách mới nhất
export async function timKhachHang(db, q = '', gioiHan = 10) {
  const rows = await db.query(`SELECT ${COT_KHACH} FROM KhachHang`);
  const key = boDau(q).trim();
  const so = String(q).replace(/\D/g, '');
  const dsSo = so.length >= 3 ? [so, ...(so.startsWith('84') ? [`0${so.slice(2)}`] : [])] : [];
  const kq = key
    ? rows.filter((r) => boDau(r.ho_ten).includes(key) || dsSo.some((s) => r.so_dien_thoai.includes(s)))
    : [...rows].sort((a, b) => b.ma_kh - a.ma_kh);
  if (key) kq.sort((a, b) => (dsSo.includes(b.so_dien_thoai) - dsSo.includes(a.so_dien_thoai)) || vi.compare(a.ho_ten, b.ho_ten));
  return { khach: kq.slice(0, Math.min(Math.max(Number(gioiHan) || 10, 1), 100)).map(khachCua), tong: kq.length };
}

export async function themKhachHang(db, body, now = new Date()) {
  const v = docKhach(body);
  try {
    return await db.tx(async (tx) => {
      const [cu] = await tx.query(`SELECT ${COT_KHACH} FROM KhachHang WHERE so_dien_thoai = ?`, [v.sdt]);
      if (cu) throw trungSdt(cu);
      const r = await tx.query('INSERT INTO KhachHang (ho_ten, so_dien_thoai, email, ngay_tao) VALUES (?,?,?,?)', [v.hoTen, v.sdt, v.email, fmtDateTime(now)]);
      const [moi] = await tx.query(`SELECT ${COT_KHACH} FROM KhachHang WHERE ma_kh = ?`, [r.insertId]);
      return khachCua(moi);
    });
  } catch (e) {
    if (isDuplicate(e)) {
      const [cu] = await db.query(`SELECT ${COT_KHACH} FROM KhachHang WHERE so_dien_thoai = ?`, [v.sdt]);
      if (cu) throw trungSdt(cu);
    }
    throw e;
  }
}

export async function chiTietKhachHang(db, maKh, now = new Date()) {
  const [k] = await db.query(`SELECT ${COT_KHACH} FROM KhachHang WHERE ma_kh = ?`, [Number(maKh)]);
  if (!k) throw new AppError(404, 'Không tìm thấy khách hàng', { code: 'KHONG_TIM_THAY' });                  // 1a
  const [p] = await db.query('SELECT COUNT(*) AS n FROM PhieuDatBan WHERE ma_kh = ?', [k.ma_kh]);
  const [h] = await db.query(`SELECT COUNT(*) AS n, COALESCE(SUM(tong_tien), 0) AS tong FROM HoaDon WHERE ma_kh = ? AND trang_thai = 'Đã thanh toán'`, [k.ma_kh]);
  const sapToi = await db.query(
    `SELECT p.ma_phieu, p.thoi_gian_den, p.thoi_gian_het, p.so_nguoi, b.ten_ban FROM PhieuDatBan p JOIN Ban b ON b.ma_ban = p.ma_ban
     WHERE p.ma_kh = ? AND p.trang_thai = 'Đã đặt' AND p.thoi_gian_het >= ? ORDER BY p.thoi_gian_den LIMIT 5`, [k.ma_kh, fmtDateTime(now)]);
  return {
    khach: khachCua(k), soPhieuDat: Number(p.n), soHoaDon: Number(h.n), tongChiTieu: Number(h.tong),
    phieuSapToi: sapToi.map((r) => ({ maPhieu: r.ma_phieu, thoiGianDen: r.thoi_gian_den, thoiGianHet: r.thoi_gian_het, soNguoi: r.so_nguoi, tenBan: r.ten_ban })),
  };
}

export async function suaKhachHang(db, maKh, body, now = new Date()) {
  const v = docKhach(body);
  try {
    await db.tx(async (tx) => {
      const [k] = await tx.query('SELECT ma_kh FROM KhachHang WHERE ma_kh = ?', [Number(maKh)]);
      if (!k) throw new AppError(404, 'Không tìm thấy khách hàng', { code: 'KHONG_TIM_THAY' });
      const [cu] = await tx.query(`SELECT ${COT_KHACH} FROM KhachHang WHERE so_dien_thoai = ? AND ma_kh <> ?`, [v.sdt, k.ma_kh]);
      if (cu) throw trungSdt(cu);                                                                             // 4a
      await tx.query('UPDATE KhachHang SET ho_ten = ?, so_dien_thoai = ?, email = ? WHERE ma_kh = ?', [v.hoTen, v.sdt, v.email, k.ma_kh]);
    });
  } catch (e) {
    if (isDuplicate(e)) throw new AppError(409, `Số điện thoại ${v.sdt} đã thuộc về khách hàng khác`, { code: 'TRUNG_SDT' });
    throw e;
  }
  return chiTietKhachHang(db, maKh, now);
}

// ================================================================ UC05 / UC06 – thời gian và bàn trống
function parseNgay(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s ?? ''));
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? dt : null;
}
function parseGio(s) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(s ?? ''));
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return { h: Number(m[1]), mi: Number(m[2]) };
}

async function gioMoCua(q) {
  const [r] = await q.query('SELECT MIN(gio_bat_dau) AS mo, MAX(gio_ket_thuc) AS dong FROM CaLam');
  return { mo: (r?.mo ?? '06:00').slice(0, 5), dong: (r?.dong ?? '23:00').slice(0, 5) };
}

// Kiểm tra và đọc dữ liệu phiếu. Gom mọi lỗi để báo một lượt (5a: thiếu thông tin bắt buộc).
function docPhieu(body, { now, caLam, canBan = false, canKhach = false, kiemTraQuaKhu = true }) {
  const loi = [];
  const them = (truong, thongBao) => loi.push({ truong, thongBao });
  const maKh = docSoNguyen(body.maKh);
  const maBan = docSoNguyen(body.maBan);
  if (canKhach && !Number.isInteger(maKh)) them('maKh', 'Vui lòng chọn khách hàng');
  if (canBan && !Number.isInteger(maBan)) them('maBan', 'Vui lòng chọn bàn');

  const ngay = parseNgay(body.ngay);
  const gioDen = parseGio(body.gioDen);
  const gioHet = parseGio(body.gioHet);
  if (!body.ngay) them('ngay', 'Vui lòng chọn ngày'); else if (!ngay) them('ngay', 'Ngày không hợp lệ');
  if (!body.gioDen) them('gioDen', 'Vui lòng nhập giờ đến'); else if (!gioDen) them('gioDen', 'Giờ đến không hợp lệ');
  if (!body.gioHet) them('gioHet', 'Vui lòng nhập giờ kết thúc'); else if (!gioHet) them('gioHet', 'Giờ kết thúc không hợp lệ');

  const soNguoi = Number(body.soNguoi);
  if (body.soNguoi === undefined || body.soNguoi === null || body.soNguoi === '') them('soNguoi', 'Vui lòng nhập số người');
  else if (!Number.isInteger(soNguoi) || soNguoi < 1 || soNguoi > MAX_SO_NGUOI) them('soNguoi', `Số người phải từ 1 đến ${MAX_SO_NGUOI}`);

  const ghiChu = String(body.ghiChu ?? '').trim();
  if (ghiChu.length > 200) them('ghiChu', 'Ghi chú tối đa 200 ký tự');

  let den = null;
  let het = null;
  if (ngay && gioDen && gioHet) {
    den = new Date(ngay.getFullYear(), ngay.getMonth(), ngay.getDate(), gioDen.h, gioDen.mi);
    het = new Date(ngay.getFullYear(), ngay.getMonth(), ngay.getDate(), gioHet.h, gioHet.mi);
    const hhmm = (g) => `${String(g.h).padStart(2, '0')}:${String(g.mi).padStart(2, '0')}`;
    const phut = (het - den) / 60000;
    if (phut <= 0) them('gioHet', 'Giờ kết thúc phải sau giờ đến');
    else if (phut > MAX_THOI_LUONG) them('gioHet', `Một phiếu đặt tối đa ${MAX_THOI_LUONG / 60} giờ`);
    if (hhmm(gioDen) < caLam.mo) them('gioDen', `Quán mở cửa từ ${caLam.mo}`);
    if (hhmm(gioHet) > caLam.dong) them('gioHet', `Quán đóng cửa lúc ${caLam.dong}`);
    const dauPhut = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes());
    if (kiemTraQuaKhu && den < dauPhut) them('gioDen', 'Thời gian đến đã qua, hãy chọn giờ khác');
    if (den > new Date(now.getTime() + MAX_NGAY_TRUOC * 86400000)) them('ngay', `Chỉ nhận đặt trước tối đa ${MAX_NGAY_TRUOC} ngày`);
  }
  if (loi.length) throw loiNhap(loi);
  return { maKh, maBan, den, het, soNguoi, ghiChu: ghiChu || null };
}

const hhmm = (s) => String(s).slice(11, 16);

// Trả về { ban: bàn còn trống phù hợp, khongPhuHop: bàn bị loại kèm lý do }
async function locBanTrong(q, { den, het, soNguoi, boQua = null }, now) {
  const bans = await q.query('SELECT ma_ban, ten_ban, khu_vuc, suc_chua FROM Ban ORDER BY ma_ban');
  const trung = await q.query(
    `SELECT ma_phieu, ma_ban, thoi_gian_den, thoi_gian_het FROM PhieuDatBan
     WHERE trang_thai = 'Đã đặt' AND thoi_gian_den < ? AND thoi_gian_het > ?`, [fmtDateTime(het), fmtDateTime(den)]);
  const coKhach = new Set((await q.query(
    `SELECT h.ma_ban FROM HoaDon h WHERE h.trang_thai = 'Chưa thanh toán'
     UNION SELECT hb.ma_ban FROM HoaDonBan hb JOIN HoaDon h ON h.ma_hd = hb.ma_hd WHERE h.trang_thai = 'Chưa thanh toán'`)).map((r) => r.ma_ban));
  const sapToi = den.getTime() < now.getTime() + GIU_BAN_PHUT * 60000;

  const ban = [];
  const khongPhuHop = [];
  for (const b of bans) {
    const xung = trung.find((p) => p.ma_ban === b.ma_ban && p.ma_phieu !== boQua);
    let lyDo = null;
    if (b.suc_chua < soNguoi) lyDo = `Chỉ có ${b.suc_chua} chỗ, cần ${soNguoi}`;
    else if (xung) lyDo = `Đã có phiếu #${xung.ma_phieu} từ ${hhmm(xung.thoi_gian_den)} đến ${hhmm(xung.thoi_gian_het)}`;
    else if (sapToi && coKhach.has(b.ma_ban)) lyDo = 'Đang có khách, chưa trống trong khung giờ này';
    if (lyDo) khongPhuHop.push({ maBan: b.ma_ban, tenBan: b.ten_ban, lyDo });
    else ban.push({ maBan: b.ma_ban, tenBan: b.ten_ban, khuVuc: b.khu_vuc, sucChua: b.suc_chua, duCho: b.suc_chua - soNguoi });
  }
  ban.sort((a, b) => a.sucChua - b.sucChua || a.maBan - b.maBan);   // bàn vừa vặn nhất lên trước
  return { ban, khongPhuHop };
}

// timBanTrong(khungGio, soNguoi): dùng cho màn hình đặt bàn và sửa phiếu
export async function timBanTrong(db, query, now = new Date()) {
  const v = docPhieu(query, { now, caLam: await gioMoCua(db), kiemTraQuaKhu: !query.boQua });
  const kq = await locBanTrong(db, { den: v.den, het: v.het, soNguoi: v.soNguoi, boQua: query.boQua ? Number(query.boQua) : null }, now);
  return { ...kq, hetBan: kq.ban.length === 0 };                    // 4a: hết bàn phù hợp
}

// Kiểm tra một bàn cụ thể có nhận được phiếu này không (chạy trong transaction sau khi khóa bàn)
async function kiemTraBanChoPhieu(tx, ban, v, boQua, now) {
  if (ban.suc_chua < v.soNguoi) {
    throw new AppError(409, `${ban.ten_ban} chỉ có ${ban.suc_chua} chỗ, không đủ cho ${v.soNguoi} người`, { code: 'KHONG_DU_CHO' });
  }
  const [xung] = await tx.query(
    `SELECT ma_phieu, thoi_gian_den, thoi_gian_het FROM PhieuDatBan
     WHERE ma_ban = ? AND trang_thai = 'Đã đặt' AND ma_phieu <> ? AND thoi_gian_den < ? AND thoi_gian_het > ? ORDER BY thoi_gian_den LIMIT 1`,
    [ban.ma_ban, boQua ?? -1, fmtDateTime(v.het), fmtDateTime(v.den)]);
  if (xung) {
    throw new AppError(409, `${ban.ten_ban} đã có phiếu #${xung.ma_phieu} từ ${hhmm(xung.thoi_gian_den)} đến ${hhmm(xung.thoi_gian_het)}, hãy chọn bàn hoặc giờ khác`, { code: 'TRUNG_LICH' }); // 4a
  }
  if (v.den.getTime() < now.getTime() + GIU_BAN_PHUT * 60000 && await timHoaDonMo(tx, ban.ma_ban)) {
    throw new AppError(409, `${ban.ten_ban} đang có khách, chưa trống trong khung giờ này`, { code: 'BAN_DANG_CO_KHACH' });
  }
}

// "Giữ bàn" (UC05 hậu điều kiện): bàn có phiếu đặt trong NGÀY HÔM NAY, chưa hết giờ thì ở trạng thái "Đã đặt".
// Phiếu đặt cho ngày khác không khóa bàn, để bàn vẫn bán được cho tới ngày đó.
export async function dongBoTrangThaiBan(tx, maBans, now) {
  const mai = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  for (const maBan of [...new Set(maBans)]) {
    const [ban] = await tx.query('SELECT trang_thai FROM Ban WHERE ma_ban = ?', [maBan]);
    if (!ban) continue;
    const [g] = await tx.query(
      `SELECT COUNT(*) AS n FROM PhieuDatBan WHERE ma_ban = ? AND trang_thai = 'Đã đặt' AND thoi_gian_het > ? AND thoi_gian_den < ?`,
      [maBan, fmtDateTime(now), fmtDateTime(mai)]);
    if (Number(g.n) > 0 && ban.trang_thai === 'Trống') await setTrangThaiBan(tx, [maBan], 'Đã đặt');
    if (Number(g.n) === 0 && ban.trang_thai === 'Đã đặt') await setTrangThaiBan(tx, [maBan], 'Trống');
  }
}

async function khoaBan(tx, maBan) {
  const [ban] = await tx.query(`SELECT ma_ban, ten_ban, suc_chua, trang_thai FROM Ban WHERE ma_ban = ?${tx.forUpdate}`, [maBan]);
  if (!ban) throw new AppError(404, 'Không tìm thấy bàn');
  return ban;
}

// ================================================================ UC05 / UC06 – phiếu đặt bàn
const COT_PHIEU = `p.ma_phieu, p.thoi_gian_den, p.thoi_gian_het, p.so_nguoi, p.ghi_chu, p.trang_thai, p.ngay_tao,
  kh.ma_kh, kh.ho_ten, kh.so_dien_thoai, kh.email, b.ma_ban, b.ten_ban, b.khu_vuc, b.suc_chua, nv.ho_ten AS ten_nv`;
const TU_PHIEU = `FROM PhieuDatBan p JOIN KhachHang kh ON kh.ma_kh = p.ma_kh JOIN Ban b ON b.ma_ban = p.ma_ban JOIN NhanVien nv ON nv.ma_nv = p.ma_nv`;

const phieuCua = (r, now) => ({
  maPhieu: r.ma_phieu,
  khach: { maKh: r.ma_kh, hoTen: r.ho_ten, sdt: r.so_dien_thoai, email: r.email },
  ban: { maBan: r.ma_ban, tenBan: r.ten_ban, khuVuc: r.khu_vuc, sucChua: r.suc_chua },
  thoiGianDen: r.thoi_gian_den, thoiGianHet: r.thoi_gian_het, soNguoi: r.so_nguoi, ghiChu: r.ghi_chu,
  trangThai: r.trang_thai, nguoiLap: r.ten_nv, ngayTao: r.ngay_tao,
  quaGio: r.trang_thai === 'Đã đặt' && r.thoi_gian_het < fmtDateTime(now),      // đã qua giờ mà khách chưa đến
});

export async function chiTietPhieu(q, maPhieu, now = new Date()) {
  const [r] = await q.query(`SELECT ${COT_PHIEU} ${TU_PHIEU} WHERE p.ma_phieu = ?`, [Number(maPhieu)]);
  if (!r) throw new AppError(404, 'Không tìm thấy phiếu đặt bàn', { code: 'KHONG_TIM_THAY' });   // 1a
  return { ...phieuCua(r, now), cuaHang: CUA_HANG };
}

export async function taoPhieuDat(db, body, user, now = new Date()) {
  const v = docPhieu(body, { now, caLam: await gioMoCua(db), canBan: true, canKhach: true });
  return db.tx(async (tx) => {
    const [kh] = await tx.query('SELECT ma_kh FROM KhachHang WHERE ma_kh = ?', [v.maKh]);
    if (!kh) throw new AppError(400, 'Khách hàng không tồn tại. Hãy thêm khách hàng trước khi đặt bàn.', { code: 'KHACH_CHUA_CO' });
    const ban = await khoaBan(tx, v.maBan);
    await kiemTraBanChoPhieu(tx, ban, v, null, now);
    const r = await tx.query(
      `INSERT INTO PhieuDatBan (ma_kh, ma_ban, ma_nv, thoi_gian_den, thoi_gian_het, so_nguoi, ghi_chu, trang_thai, ngay_tao)
       VALUES (?,?,?,?,?,?,?, 'Đã đặt', ?)`,
      [v.maKh, ban.ma_ban, user.id, fmtDateTime(v.den), fmtDateTime(v.het), v.soNguoi, v.ghiChu, fmtDateTime(now)]);
    await dongBoTrangThaiBan(tx, [ban.ma_ban], now);
    return chiTietPhieu(tx, r.insertId, now);
  });
}

// Tìm phiếu theo mã, tên hoặc số điện thoại; lọc theo trạng thái và ngày
export async function dsPhieuDat(db, { q = '', trangThai = '', ngay = '' } = {}, now = new Date()) {
  const cond = [];
  const params = [];
  if (trangThai) {
    if (!['Đã đặt', 'Đã sử dụng', 'Đã hủy'].includes(trangThai)) throw new AppError(400, 'Trạng thái không hợp lệ');
    cond.push('p.trang_thai = ?'); params.push(trangThai);
  }
  if (ngay) {
    if (!parseNgay(ngay)) throw new AppError(400, 'Ngày không hợp lệ');
    cond.push('p.thoi_gian_den >= ? AND p.thoi_gian_den <= ?'); params.push(`${ngay} 00:00:00`, `${ngay} 23:59:59`);
  }
  const rows = await db.query(
    `SELECT ${COT_PHIEU} ${TU_PHIEU} ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''}
     ORDER BY p.thoi_gian_den ${trangThai === 'Đã đặt' ? 'ASC' : 'DESC'}, p.ma_phieu DESC LIMIT 500`, params);

  const key = boDau(q).trim();
  const so = String(q).replace(/\D/g, '');
  const kq = key
    ? rows.filter((r) => boDau(r.ho_ten).includes(key)
        || (so && (String(r.ma_phieu) === so || (so.length >= 3 && r.so_dien_thoai.includes(so)))))
    : rows;
  return { phieu: kq.slice(0, 100).map((r) => phieuCua(r, now)), tong: kq.length };
}

async function khoaPhieu(tx, maPhieu) {
  const [p] = await tx.query(`SELECT * FROM PhieuDatBan WHERE ma_phieu = ?${tx.forUpdate}`, [Number(maPhieu)]);
  if (!p) throw new AppError(404, 'Không tìm thấy phiếu đặt bàn', { code: 'KHONG_TIM_THAY' });    // 1a
  if (p.trang_thai === 'Đã sử dụng') throw new AppError(409, 'Phiếu đặt này đã được sử dụng nên không thể sửa hoặc hủy', { code: 'DA_SU_DUNG' }); // 4b
  if (p.trang_thai === 'Đã hủy') throw new AppError(409, 'Phiếu đặt này đã bị hủy trước đó', { code: 'DA_HUY' });
  return p;
}

// Sửa giờ, bàn, số người, ghi chú. Bàn / giờ mới phải còn trống (4a).
export async function suaPhieuDat(db, maPhieu, body, now = new Date()) {
  const caLam = await gioMoCua(db);
  return db.tx(async (tx) => {
    const p = await khoaPhieu(tx, maPhieu);
    const cu = { ngay: p.thoi_gian_den.slice(0, 10), gioDen: hhmm(p.thoi_gian_den), gioHet: hhmm(p.thoi_gian_het) };
    const gop = {
      ngay: body.ngay ?? cu.ngay, gioDen: body.gioDen ?? cu.gioDen, gioHet: body.gioHet ?? cu.gioHet,
      soNguoi: body.soNguoi ?? p.so_nguoi, maBan: body.maBan ?? p.ma_ban, ghiChu: body.ghiChu ?? p.ghi_chu,
    };
    const doiGio = gop.ngay !== cu.ngay || gop.gioDen !== cu.gioDen;
    const v = docPhieu(gop, { now, caLam, canBan: true, kiemTraQuaKhu: doiGio });
    const ban = await khoaBan(tx, v.maBan);
    await kiemTraBanChoPhieu(tx, ban, v, p.ma_phieu, now);
    await tx.query(
      'UPDATE PhieuDatBan SET ma_ban = ?, thoi_gian_den = ?, thoi_gian_het = ?, so_nguoi = ?, ghi_chu = ? WHERE ma_phieu = ?',
      [ban.ma_ban, fmtDateTime(v.den), fmtDateTime(v.het), v.soNguoi, v.ghiChu, p.ma_phieu]);
    await dongBoTrangThaiBan(tx, [p.ma_ban, ban.ma_ban], now);
    return chiTietPhieu(tx, p.ma_phieu, now);
  });
}

// Hủy phiếu: bàn được giải phóng nếu không còn phiếu nào giữ bàn hôm nay
export async function huyPhieuDat(db, maPhieu, { lyDo } = {}, now = new Date()) {
  const ly = String(lyDo ?? '').trim();
  return db.tx(async (tx) => {
    const p = await khoaPhieu(tx, maPhieu);
    const ghiChu = ly ? `${p.ghi_chu ? `${p.ghi_chu} | ` : ''}Hủy: ${ly}`.slice(0, 200) : p.ghi_chu;
    await tx.query(`UPDATE PhieuDatBan SET trang_thai = 'Đã hủy', ghi_chu = ? WHERE ma_phieu = ?`, [ghiChu, p.ma_phieu]);
    await dongBoTrangThaiBan(tx, [p.ma_ban], now);
    return chiTietPhieu(tx, p.ma_phieu, now);
  });
}

// Khách đã đến: giữ bàn ở trạng thái "Đã đặt" để màn hình gọi món gắn đúng phiếu khi lập hóa đơn
export async function nhanBan(db, maPhieu, now = new Date()) {
  return db.tx(async (tx) => {
    const p = await khoaPhieu(tx, maPhieu);
    const ban = await khoaBan(tx, p.ma_ban);
    if (ban.trang_thai === 'Đang phục vụ') {
      throw new AppError(409, `${ban.ten_ban} đang có khách, hãy chuyển khách cũ sang bàn khác hoặc thanh toán trước`, { code: 'BAN_DANG_CO_KHACH' });
    }
    if (ban.trang_thai === 'Trống') await setTrangThaiBan(tx, [ban.ma_ban], 'Đã đặt');
    return { maBan: ban.ma_ban, tenBan: ban.ten_ban, maPhieu: p.ma_phieu };
  });
}
