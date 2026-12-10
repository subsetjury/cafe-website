import { AppError, loiNhap, docSoNguyen, fmtDate } from './util.js';
import { boDau } from './datBan.js';
import { parseNgay, dauNgay } from './ngay.js';

const HINH_THUC = ['Phần trăm', 'Số tiền'];
const PHAM_VI = ['Toàn hóa đơn', 'Theo món'];
const TRANG_THAI = ['Đang áp dụng', 'Đã kết thúc'];

const SQL_KM = `SELECT k.*, m.ten_mon, (SELECT COUNT(*) FROM HoaDon h WHERE h.ma_km = k.ma_km) AS so_hd
  FROM KhuyenMai k LEFT JOIN Mon m ON m.ma_mon = k.ma_mon`;

function hieuLuc(r, now) {
  if (r.trang_thai === 'Đã kết thúc') return 'Đã kết thúc';
  const h = fmtDate(now);
  if (h < r.ngay_bat_dau) return 'Sắp diễn ra';
  if (h > r.ngay_ket_thuc) return 'Hết hạn';
  return 'Đang hiệu lực';
}

const kmCua = (r, now) => ({
  maKm: r.ma_km, ten: r.ten_km, hinhThuc: r.hinh_thuc_giam, giaTri: Number(r.gia_tri_giam), phamVi: r.pham_vi_ap_dung,
  maMon: r.ma_mon, tenMon: r.ten_mon ?? null, donToiThieu: Number(r.gia_tri_don_toi_thieu),
  giamToiDa: r.giam_toi_da == null ? null : Number(r.giam_toi_da),
  ngayBatDau: r.ngay_bat_dau, ngayKetThuc: r.ngay_ket_thuc, trangThai: r.trang_thai,
  hieuLuc: hieuLuc(r, now), soHoaDon: Number(r.so_hd),
});

async function layKm(q, maKm, now) {
  const [r] = await q.query(`${SQL_KM} WHERE k.ma_km = ?`, [Number(maKm)]);
  if (!r) throw new AppError(404, 'Không tìm thấy khuyến mãi', { code: 'KHONG_TIM_THAY' });
  return kmCua(r, now);
}

export async function dsKhuyenMai(db, now = new Date()) {
  const rows = await db.query(`${SQL_KM} ORDER BY k.ngay_bat_dau DESC, k.ma_km DESC`);
  return rows.map((r) => kmCua(r, now));
}

function docKm(body, { now, taoMoi }) {
  const loi = [];
  const them = (truong, thongBao) => loi.push({ truong, thongBao });
  const ten = String(body.ten ?? '').trim().replace(/\s+/g, ' ');
  if (!ten) them('ten', 'Vui lòng nhập tên chương trình'); else if (ten.length > 120) them('ten', 'Tên chương trình tối đa 120 ký tự');

  const hinhThuc = body.hinhThuc;
  if (!HINH_THUC.includes(hinhThuc)) them('hinhThuc', 'Vui lòng chọn hình thức giảm');
  const giaTri = Number(body.giaTri);
  if (body.giaTri === '' || body.giaTri == null || !Number.isFinite(giaTri) || giaTri <= 0) them('giaTri', 'Mức giảm phải lớn hơn 0');
  else if (hinhThuc === 'Phần trăm' && (giaTri > 100 || Math.round(giaTri * 100) !== giaTri * 100)) them('giaTri', 'Giảm theo phần trăm phải từ 0 đến 100 (tối đa 2 chữ số thập phân)');
  else if (hinhThuc === 'Số tiền' && (!Number.isInteger(docSoNguyen(body.giaTri)) || giaTri > 1e9)) them('giaTri', 'Giảm theo số tiền phải là số nguyên (đồng)');

  const phamVi = body.phamVi;
  if (!PHAM_VI.includes(phamVi)) them('phamVi', 'Vui lòng chọn phạm vi áp dụng');
  const maMon = phamVi === 'Theo món' ? docSoNguyen(body.maMon) : null;
  if (phamVi === 'Theo món' && !Number.isInteger(maMon)) them('maMon', 'Vui lòng chọn món được giảm');

  const donToiThieu = body.donToiThieu === '' || body.donToiThieu == null ? 0 : docSoNguyen(body.donToiThieu);
  if (!Number.isInteger(donToiThieu) || donToiThieu < 0 || donToiThieu > 1e9) them('donToiThieu', 'Giá trị đơn tối thiểu phải là số nguyên không âm');
  let giamToiDa = null;
  if (hinhThuc === 'Phần trăm' && body.giamToiDa !== '' && body.giamToiDa != null) {
    giamToiDa = docSoNguyen(body.giamToiDa);
    if (!Number.isInteger(giamToiDa) || giamToiDa <= 0 || giamToiDa > 1e9) them('giamToiDa', 'Mức giảm tối đa phải là số nguyên lớn hơn 0');
  }

  const bd = parseNgay(body.ngayBatDau);
  const kt = parseNgay(body.ngayKetThuc);
  if (!bd) them('ngayBatDau', 'Vui lòng chọn ngày bắt đầu hợp lệ');
  if (!kt) them('ngayKetThuc', 'Vui lòng chọn ngày kết thúc hợp lệ');
  if (bd && kt && kt < bd) them('ngayKetThuc', 'Ngày kết thúc phải từ ngày bắt đầu trở đi');                   // 4a
  else if (kt && taoMoi && kt < dauNgay(now)) them('ngayKetThuc', 'Ngày kết thúc đã qua, không thể tạo chương trình đã hết hạn');

  const trangThai = body.trangThai ?? 'Đang áp dụng';
  if (!TRANG_THAI.includes(trangThai)) them('trangThai', 'Trạng thái không hợp lệ');
  if (loi.length) throw loiNhap(loi);
  return { ten, hinhThuc, giaTri, phamVi, maMon, donToiThieu, giamToiDa, ngayBatDau: fmtDate(bd), ngayKetThuc: fmtDate(kt), trangThai };
}

async function kiemTraTen(q, ten, boQua = null) {
  const rows = await q.query('SELECT ma_km, ten_km FROM KhuyenMai');
  const trung = rows.find((r) => r.ma_km !== boQua && boDau(r.ten_km) === boDau(ten));
  if (trung) throw new AppError(409, `Chương trình "${trung.ten_km}" đã có`, { code: 'TRUNG_TEN' });
}

async function kiemTraMon(q, v) {
  if (v.phamVi !== 'Theo món') return;
  const [m] = await q.query('SELECT ma_mon FROM Mon WHERE ma_mon = ?', [v.maMon]);
  if (!m) throw new AppError(400, 'Món được giảm không tồn tại', { code: 'MON_KHONG_TON_TAI' });
}

// 4b: chương trình khác đang áp dụng cùng đối tượng và trùng thời gian. Quản lý có thể xác nhận vẫn lưu
// (mỗi hóa đơn chỉ áp dụng chương trình giảm nhiều nhất) hoặc quay lại chỉnh.
async function kiemTraTrungLich(q, v, boQua, xacNhan, now) {
  if (v.trangThai !== 'Đang áp dụng' || xacNhan) return;
  const rows = await q.query(
    `${SQL_KM} WHERE k.trang_thai = 'Đang áp dụng' AND k.pham_vi_ap_dung = ? AND COALESCE(k.ma_mon, 0) = ?
       AND k.ngay_bat_dau <= ? AND k.ngay_ket_thuc >= ? AND k.ma_km <> ?`,
    [v.phamVi, v.maMon ?? 0, v.ngayKetThuc, v.ngayBatDau, boQua ?? -1]);
  if (rows.length) {
    const ds = rows.map((r) => kmCua(r, now));
    throw new AppError(409, `Trùng thời gian với chương trình đang áp dụng cho cùng đối tượng: ${ds.map((k) => `"${k.ten}"`).join(', ')}. Hệ thống chỉ áp dụng một chương trình cho mỗi hóa đơn (chương trình giảm nhiều nhất).`,
      { code: 'TRUNG_KHUYEN_MAI', trung: ds.map((k) => ({ maKm: k.maKm, ten: k.ten, ngayBatDau: k.ngayBatDau, ngayKetThuc: k.ngayKetThuc })) });
  }
}

const COT_GHI = (v) => [v.ten, v.hinhThuc, v.giaTri, v.phamVi, v.maMon, v.donToiThieu, v.giamToiDa, v.ngayBatDau, v.ngayKetThuc, v.trangThai];

export async function taoKhuyenMai(db, body, now = new Date()) {
  const v = docKm(body, { now, taoMoi: true });
  return db.tx(async (tx) => {
    await kiemTraTen(tx, v.ten);
    await kiemTraMon(tx, v);
    await kiemTraTrungLich(tx, v, null, body.xacNhan === true, now);
    const r = await tx.query(
      `INSERT INTO KhuyenMai (ten_km, hinh_thuc_giam, gia_tri_giam, pham_vi_ap_dung, ma_mon, gia_tri_don_toi_thieu, giam_toi_da, ngay_bat_dau, ngay_ket_thuc, trang_thai)
       VALUES (?,?,?,?,?,?,?,?,?,?)`, COT_GHI(v));
    return layKm(tx, r.insertId, now);
  });
}

export async function suaKhuyenMai(db, maKm, body, now = new Date()) {
  const v = docKm(body, { now, taoMoi: false });
  return db.tx(async (tx) => {
    const cu = await layKm(tx, maKm, now);
    await kiemTraTen(tx, v.ten, cu.maKm);
    await kiemTraMon(tx, v);
    await kiemTraTrungLich(tx, v, cu.maKm, body.xacNhan === true, now);
    await tx.query(
      `UPDATE KhuyenMai SET ten_km = ?, hinh_thuc_giam = ?, gia_tri_giam = ?, pham_vi_ap_dung = ?, ma_mon = ?, gia_tri_don_toi_thieu = ?,
         giam_toi_da = ?, ngay_bat_dau = ?, ngay_ket_thuc = ?, trang_thai = ? WHERE ma_km = ?`, [...COT_GHI(v), cu.maKm]);
    return layKm(tx, cu.maKm, now);
  });
}

// Kết thúc sớm: chương trình thôi được áp dụng cho hóa đơn mới; hóa đơn đã lập giữ nguyên số tiền giảm
export async function ketThucKhuyenMai(db, maKm, now = new Date()) {
  return db.tx(async (tx) => {
    const cu = await layKm(tx, maKm, now);
    if (cu.trangThai === 'Đã kết thúc') throw new AppError(409, 'Chương trình này đã kết thúc', { code: 'DA_KET_THUC' });
    await tx.query(`UPDATE KhuyenMai SET trang_thai = 'Đã kết thúc' WHERE ma_km = ?`, [cu.maKm]);
    return layKm(tx, cu.maKm, now);
  });
}
