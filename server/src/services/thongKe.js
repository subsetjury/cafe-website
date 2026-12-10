import { ACTIVE_SQL, AppError, docSoNguyen, fmtDate, round4 } from './util.js';
import { congNgay, parseNgay } from './ngay.js';

const theoTen = (a, b) => a.localeCompare(b, 'vi');
const NHOM_THEO = ['ngay', 'thang', 'nam'];

function docKhoangNgay(tuNgay, denNgay, now = new Date()) {
  const macDinhDen = fmtDate(now);
  const macDinhTu = fmtDate(congNgay(now, -30));
  const tu = String(tuNgay || macDinhTu).trim();
  const den = String(denNgay || macDinhDen).trim();
  const dTu = parseNgay(tu);
  const dDen = parseNgay(den);
  if (!dTu || !dDen) {
    throw new AppError(400, 'Ngày bắt đầu hoặc ngày kết thúc không đúng định dạng YYYY-MM-DD', {
      code: 'KHOANG_THOI_GIAN_KHONG_HOP_LE',
    });
  }
  if (dTu > dDen) {
    throw new AppError(400, 'Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc', {
      code: 'KHOANG_THOI_GIAN_KHONG_HOP_LE',
    });
  }
  return { tuNgay: tu, denNgay: den, tuTs: `${tu} 00:00:00`, denTs: `${den} 23:59:59` };
}

function docMaTuyChon(v, ten) {
  if (v == null || String(v).trim() === '') return null;
  const n = docSoNguyen(v);
  if (!Number.isInteger(n) || n <= 0) {
    throw new AppError(400, `${ten} không hợp lệ`, { code: 'DU_LIEU_KHONG_HOP_LE' });
  }
  return n;
}

function phanLoaiCanhBao(ton, toiThieu, toiDa, trangThai) {
  if (trangThai === 'Ngừng sử dụng') return 'Ngừng sử dụng';
  if (ton < toiThieu) return 'Dưới mức tối thiểu';
  if (ton > toiDa) return 'Tồn quá nhiều';
  return 'Bình thường';
}

// ============================================================ UC21 – Thống kê doanh thu
export async function thongKeDoanhThu(db, { tuNgay, denNgay, nhomTheo = 'ngay' } = {}, now = new Date()) {
  const ky = docKhoangNgay(tuNgay, denNgay, now);
  const nhom = String(nhomTheo || 'ngay').trim();
  if (!NHOM_THEO.includes(nhom)) {
    throw new AppError(400, 'Tiêu chí gom nhóm không hợp lệ (chỉ nhận ngay, thang, nam)', {
      code: 'TIEU_CHI_KHONG_HOP_LE',
    });
  }
  const doDaiKhoa = nhom === 'nam' ? 4 : nhom === 'thang' ? 7 : 10;

  // 1. Hóa đơn đã thanh toán trong kỳ (dựa trên thời điểm thanh toán)
  const hoaDon = await db.query(
    `SELECT h.ma_hd, h.ma_nv, nv.ho_ten, h.thoi_gian_thanh_toan, h.tam_tinh, h.tien_giam, h.tong_tien
     FROM HoaDon h
     JOIN NhanVien nv ON nv.ma_nv = h.ma_nv
     WHERE h.trang_thai = 'Đã thanh toán'
       AND h.thoi_gian_thanh_toan >= ? AND h.thoi_gian_thanh_toan <= ?
     ORDER BY h.thoi_gian_thanh_toan ASC`,
    [ky.tuTs, ky.denTs],
  );

  // Số hóa đơn bị hủy trong kỳ (để quản lý theo dõi)
  const [huyRow] = await db.query(
    `SELECT COUNT(*) AS so_huy
     FROM HoaDon
     WHERE trang_thai = 'Đã hủy'
       AND thoi_gian_huy >= ? AND thoi_gian_huy <= ?`,
    [ky.tuTs, ky.denTs],
  );

  const mapKy = new Map();
  const mapNv = new Map();
  let tongDoanhThu = 0;
  let tongTamTinh = 0;
  let tongTienGiam = 0;

  for (const h of hoaDon) {
    const dt = Number(h.tong_tien);
    const tt = Number(h.tam_tinh);
    const tg = Number(h.tien_giam);
    tongDoanhThu += dt;
    tongTamTinh += tt;
    tongTienGiam += tg;

    const moc = String(h.thoi_gian_thanh_toan).slice(0, doDaiKhoa);
    const gKy = mapKy.get(moc) ?? { moc, soHoaDon: 0, tamTinh: 0, tienGiam: 0, doanhThu: 0 };
    gKy.soHoaDon += 1;
    gKy.tamTinh += tt;
    gKy.tienGiam += tg;
    gKy.doanhThu += dt;
    mapKy.set(moc, gKy);

    const gNv = mapNv.get(h.ma_nv) ?? { maNv: h.ma_nv, hoTen: h.ho_ten, soHoaDon: 0, doanhThu: 0, tienGiam: 0 };
    gNv.soHoaDon += 1;
    gNv.doanhThu += dt;
    gNv.tienGiam += tg;
    mapNv.set(h.ma_nv, gNv);
  }

  // 2. Doanh thu theo món (chỉ tính các dòng còn hiệu lực của hóa đơn đã thanh toán)
  const dongMon = await db.query(
    `SELECT m.ma_mon, m.ten_mon, nm.ten_nhom,
            SUM(c.so_luong) AS so_luong,
            SUM(c.thanh_tien) AS doanh_thu
     FROM ChiTietHoaDon c
     JOIN HoaDon h ON h.ma_hd = c.ma_hd
     JOIN KhauPhan kp ON kp.ma_kp = c.ma_kp
     JOIN Mon m ON m.ma_mon = kp.ma_mon
     JOIN NhomMon nm ON nm.ma_nhom = m.ma_nhom
     WHERE h.trang_thai = 'Đã thanh toán'
       AND h.thoi_gian_thanh_toan >= ? AND h.thoi_gian_thanh_toan <= ?
       AND c.trang_thai IN ${ACTIVE_SQL}
     GROUP BY m.ma_mon, m.ten_mon, nm.ten_nhom
     ORDER BY doanh_thu DESC, so_luong DESC`,
    [ky.tuTs, ky.denTs],
  );

  // 3. Cơ cấu theo hình thức thanh toán
  const hinhThucRows = await db.query(
    `SELECT g.hinh_thuc, COUNT(*) AS so_giao_dich, SUM(g.so_tien_thanh_toan) AS tong_tien
     FROM GiaoDich g
     JOIN HoaDon h ON h.ma_hd = g.ma_hd
     WHERE g.trang_thai = 'Thành công'
       AND h.trang_thai = 'Đã thanh toán'
       AND h.thoi_gian_thanh_toan >= ? AND h.thoi_gian_thanh_toan <= ?
     GROUP BY g.hinh_thuc
     ORDER BY tong_tien DESC`,
    [ky.tuTs, ky.denTs],
  );

  const soHoaDon = hoaDon.length;
  return {
    boLoc: { tuNgay: ky.tuNgay, denNgay: ky.denNgay, nhomTheo: nhom },
    coDuLieu: soHoaDon > 0,
    tongQuan: {
      soHoaDon,
      soHoaDonHuy: Number(huyRow?.so_huy ?? 0),
      tamTinh: tongTamTinh,
      tienGiam: tongTienGiam,
      doanhThu: tongDoanhThu,
      trungBinhDon: soHoaDon ? Math.round(tongDoanhThu / soHoaDon) : 0,
    },
    theoThoiGian: [...mapKy.values()].sort((a, b) => a.moc.localeCompare(b.moc)),
    theoMon: dongMon.map((m) => ({
      maMon: m.ma_mon,
      tenMon: m.ten_mon,
      tenNhom: m.ten_nhom,
      soLuong: Number(m.so_luong),
      doanhThu: Number(m.doanh_thu),
    })),
    theoNhanVien: [...mapNv.values()].sort((a, b) => b.doanhThu - a.doanhThu),
    theoHinhThuc: hinhThucRows.map((g) => ({
      hinhThuc: g.hinh_thuc,
      soGiaoDich: Number(g.so_giao_dich),
      tongTien: Number(g.tong_tien),
    })),
  };
}

// ============================================================ UC22 – Báo cáo nhập kho
export async function baoCaoNhapKho(db, { tuNgay, denNgay, maNcc = '', maNvl = '' } = {}, now = new Date()) {
  const ky = docKhoangNgay(tuNgay, denNgay, now);
  const idNcc = docMaTuyChon(maNcc, 'Mã nhà cung cấp');
  const idNvl = docMaTuyChon(maNvl, 'Mã nguyên vật liệu');

  const cond = ['p.ngay_nhap >= ?', 'p.ngay_nhap <= ?'];
  const params = [ky.tuTs, ky.denTs];
  if (idNcc) { cond.push('p.ma_ncc = ?'); params.push(idNcc); }
  if (idNvl) { cond.push('c.ma_nvl = ?'); params.push(idNvl); }

  const chiTiet = await db.query(
    `SELECT p.ma_phieu_nhap, p.ngay_nhap, p.ma_ncc, ncc.ten_ncc,
            p.ma_nv, nv.ho_ten AS nguoi_lap, p.ghi_chu,
            c.ma_nvl, nvl.ten_nvl, nvl.nhom_nvl, nvl.don_vi_tinh,
            c.so_luong, c.don_gia, c.thanh_tien
     FROM PhieuNhap p
     JOIN ChiTietPhieuNhap c ON c.ma_phieu_nhap = p.ma_phieu_nhap
     JOIN NhaCungCap ncc ON ncc.ma_ncc = p.ma_ncc
     JOIN NhanVien nv ON nv.ma_nv = p.ma_nv
     JOIN NguyenVatLieu nvl ON nvl.ma_nvl = c.ma_nvl
     WHERE ${cond.join(' AND ')}
     ORDER BY p.ngay_nhap DESC, p.ma_phieu_nhap DESC`,
    params,
  );

  const mapPhieu = new Map();
  const mapNcc = new Map();
  const mapNvl = new Map();
  let tongGiaTri = 0;

  for (const r of chiTiet) {
    const sl = Number(r.so_luong);
    const tt = Number(r.thanh_tien);
    tongGiaTri += tt;

    const p = mapPhieu.get(r.ma_phieu_nhap) ?? {
      maPhieuNhap: r.ma_phieu_nhap,
      ngayNhap: r.ngay_nhap,
      maNcc: r.ma_ncc,
      tenNcc: r.ten_ncc,
      nguoiLap: r.nguoi_lap,
      ghiChu: r.ghi_chu,
      soMatHang: 0,
      tongGiaTri: 0,
      dong: [],
    };
    p.soMatHang += 1;
    p.tongGiaTri += tt;
    p.dong.push({
      maNvl: r.ma_nvl,
      tenNvl: r.ten_nvl,
      donVi: r.don_vi_tinh,
      soLuong: round4(sl),
      donGia: Number(r.don_gia),
      thanhTien: tt,
    });
    mapPhieu.set(r.ma_phieu_nhap, p);

    const gNcc = mapNcc.get(r.ma_ncc) ?? { maNcc: r.ma_ncc, tenNcc: r.ten_ncc, phieuIds: new Set(), tongGiaTri: 0 };
    gNcc.phieuIds.add(r.ma_phieu_nhap);
    gNcc.tongGiaTri += tt;
    mapNcc.set(r.ma_ncc, gNcc);

    const gNvl = mapNvl.get(r.ma_nvl) ?? {
      maNvl: r.ma_nvl,
      tenNvl: r.ten_nvl,
      nhom: r.nhom_nvl,
      donVi: r.don_vi_tinh,
      soLanNhap: 0,
      tongSoLuong: 0,
      tongGiaTri: 0,
    };
    gNvl.soLanNhap += 1;
    gNvl.tongSoLuong = round4(gNvl.tongSoLuong + sl);
    gNvl.tongGiaTri += tt;
    mapNvl.set(r.ma_nvl, gNvl);
  }

  const [dsNcc, dsNvl] = await Promise.all([
    db.query('SELECT ma_ncc, ten_ncc FROM NhaCungCap ORDER BY ten_ncc'),
    db.query('SELECT ma_nvl, ten_nvl, don_vi_tinh FROM NguyenVatLieu ORDER BY ten_nvl'),
  ]);

  const phieu = [...mapPhieu.values()];
  return {
    boLoc: { tuNgay: ky.tuNgay, denNgay: ky.denNgay, maNcc: idNcc, maNvl: idNvl },
    coDuLieu: phieu.length > 0,
    tongQuan: {
      soPhieu: phieu.length,
      soDongNhap: chiTiet.length,
      soNhaCungCap: mapNcc.size,
      tongGiaTri,
    },
    phieu,
    theoNhaCungCap: [...mapNcc.values()]
      .map((n) => ({ maNcc: n.maNcc, tenNcc: n.tenNcc, soPhieu: n.phieuIds.size, tongGiaTri: n.tongGiaTri }))
      .sort((a, b) => b.tongGiaTri - a.tongGiaTri),
    theoNguyenVatLieu: [...mapNvl.values()]
      .map((v) => ({
        ...v,
        donGiaBinhQuan: v.tongSoLuong > 0 ? Math.round(v.tongGiaTri / v.tongSoLuong) : 0,
      }))
      .sort((a, b) => b.tongGiaTri - a.tongGiaTri),
    danhMuc: {
      nhaCungCap: dsNcc.map((n) => ({ maNcc: n.ma_ncc, tenNcc: n.ten_ncc })),
      nguyenVatLieu: dsNvl.map((v) => ({ maNvl: v.ma_nvl, tenNvl: v.ten_nvl, donVi: v.don_vi_tinh })),
    },
  };
}

// ============================================================ UC23 – Báo cáo tồn kho tại thời điểm
export async function baoCaoTonKho(db, { taiNgay, q = '', nhom = '', canhBao = '', hienNgung = false } = {}, now = new Date()) {
  const ngay = String(taiNgay || fmtDate(now)).trim();
  if (!parseNgay(ngay)) {
    throw new AppError(400, 'Ngày mốc không đúng định dạng YYYY-MM-DD', { code: 'NGAY_KHONG_HOP_LE' });
  }
  const mocTs = `${ngay} 23:59:59`;

  const rows = await db.query(
    `SELECT n.ma_nvl, n.ten_nvl, n.nhom_nvl, n.don_vi_tinh,
            n.muc_ton_toi_thieu, n.muc_ton_toi_da, n.trang_thai,
            COALESCE(SUM(CASE WHEN b.thoi_gian <= ? THEN b.so_luong ELSE 0 END), 0) AS ton_tai_ngay,
            COALESCE(SUM(CASE WHEN b.thoi_gian <= ? AND b.loai = 'Nhập kho' THEN b.so_luong ELSE 0 END), 0) AS tong_nhap,
            COALESCE(SUM(CASE WHEN b.thoi_gian <= ? AND b.loai = 'Xuất bán' THEN -b.so_luong ELSE 0 END), 0) AS tong_xuat
     FROM NguyenVatLieu n
     LEFT JOIN BienDongKho b ON b.ma_nvl = n.ma_nvl
     GROUP BY n.ma_nvl, n.ten_nvl, n.nhom_nvl, n.don_vi_tinh, n.muc_ton_toi_thieu, n.muc_ton_toi_da, n.trang_thai
     ORDER BY n.nhom_nvl, n.ten_nvl`,
    [mocTs, mocTs, mocTs],
  );

  const tatCa = rows
    .filter((r) => hienNgung || r.trang_thai === 'Đang sử dụng')
    .map((r) => {
      const ton = Math.max(0, round4(Number(r.ton_tai_ngay)));
      const toiThieu = round4(Number(r.muc_ton_toi_thieu));
      const toiDa = round4(Number(r.muc_ton_toi_da));
      const cb = phanLoaiCanhBao(ton, toiThieu, toiDa, r.trang_thai);
      return {
        maNvl: r.ma_nvl,
        ten: r.ten_nvl,
        nhom: r.nhom_nvl,
        donVi: r.don_vi_tinh,
        ton,
        toiThieu,
        toiDa,
        tongNhap: round4(Number(r.tong_nhap)),
        tongXuat: round4(Number(r.tong_xuat)),
        canNhapThem: cb === 'Dưới mức tối thiểu' ? round4(toiThieu - ton) : 0,
        tonDuThua: cb === 'Tồn quá nhiều' ? round4(ton - toiDa) : 0,
        trangThai: r.trang_thai,
        canhBao: cb,
      };
    });

  const dsNhom = [...new Set(tatCa.map((x) => x.nhom))].sort(theoTen);
  const key = String(q).trim().toLowerCase();
  const loc = tatCa.filter((x) =>
    (!key || x.ten.toLowerCase().includes(key))
    && (!nhom || x.nhom === nhom)
    && (!canhBao || x.canhBao === canhBao));

  return {
    boLoc: { taiNgay: ngay, q: String(q).trim(), nhom, canhBao, hienNgung },
    nhom: dsNhom,
    tongQuan: {
      tong: tatCa.length,
      duoiMuc: tatCa.filter((x) => x.canhBao === 'Dưới mức tối thiểu').length,
      quaNhieu: tatCa.filter((x) => x.canhBao === 'Tồn quá nhiều').length,
      binhThuong: tatCa.filter((x) => x.canhBao === 'Bình thường').length,
    },
    nvl: loc,
  };
}
