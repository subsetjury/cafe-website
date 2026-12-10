// Smoke test toàn bộ luồng UC01-UC04 qua HTTP.
//   Chạy với server thật:  npm run smoke        (server phải đang chạy, mặc định http://localhost:4000)
//   Đổi địa chỉ:            API_URL=http://localhost:4001 npm run smoke
// Lưu ý: script TẠO dữ liệu thật (1 hóa đơn đã thanh toán, 1 hóa đơn đã hủy). Muốn trả về như ban đầu thì nạp lại database.sql.
import { pathToFileURL } from 'node:url';

const BH = '/ban-hang';

export async function runSmoke(base = process.env.API_URL || 'http://localhost:4000') {
  let passed = 0;
  let failed = 0;
  const check = (name, ok, detail = '') => {
    if (ok) passed++; else failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `   -> ${detail}`}`);
    return !!ok;
  };
  const call = async (method, path, body, token) => {
    const res = await fetch(`${base}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch { /* không có nội dung JSON */ }
    return { status: res.status, data };
  };

  try {
    check('API đang chạy (/api/health)', (await call('GET', '/health')).status === 200);

    const nv = (await call('POST', '/auth/login', { role: 'nhanvien' })).data.token;
    const kho = (await call('POST', '/auth/login', { role: 'kho' })).data.token;
    if (!check('Đăng nhập giả lập', nv && kho)) return { passed, failed };
    check('Không có token thì bị từ chối (401)', (await call('GET', `${BH}/ban`)).status === 401);
    const chan = await call('GET', `${BH}/ban`, null, kho);
    check('Vai trò Kho không dùng được API bán hàng (403)', chan.status === 403, `status ${chan.status}`);

    // ---- dữ liệu nền
    const layBan = async () => (await call('GET', `${BH}/ban`, null, nv)).data.ban;
    const layMenu = async () => (await call('GET', `${BH}/thuc-don`, null, nv)).data.nhom.flatMap((g) => g.mon);
    const kpOf = (mons, ten, size) => mons.find((m) => m.tenMon === ten)?.khauPhan.find((k) => k.tenKp === size);
    const trangThaiBan = async (id) => (await layBan()).find((b) => b.maBan === id)?.trangThai;

    const ban = await layBan();
    check('UC03: sơ đồ bàn có đủ 3 trạng thái', ['Trống', 'Đang phục vụ', 'Đã đặt'].every((t) => ban.some((b) => b.trangThai === t)),
      [...new Set(ban.map((b) => b.trangThai))].join(', '));
    const trong = ban.find((b) => b.trangThai === 'Trống');
    if (!check('Có bàn Trống để thử', trong)) return { passed, failed };
    const maBan = trong.maBan;

    let mons = await layMenu();
    const cpd = kpOf(mons, 'Espresso', 'M');
    const cps = kpOf(mons, 'Caffè Latte', 'M');
    const matcha = kpOf(mons, 'Matcha Latte', 'M');
    if (!check('Thực đơn có giá và số phần còn lại', cpd?.gia > 0 && cps?.gia > 0 && cpd.soPhanConLai > 0)) return { passed, failed };

    // ---- UC01: kiểm tra định mức
    const xt = await call('POST', `${BH}/hoa-don/xem-truoc`, { lines: [{ maKp: cpd.maKp, soLuong: 2 }] }, nv);
    check('UC01: xem trước tính đúng tạm tính', xt.data.ok && xt.data.tamTinh === cpd.gia * 2, JSON.stringify(xt.data).slice(0, 120));
    // Mỗi dòng tối đa 99 phần; 99 ly matcha cần 0,79 kg, hơn tồn kho mẫu (0,26 kg)
    const het = await call('POST', `${BH}/hoa-don/xem-truoc`, { lines: [{ maKp: matcha.maKp, soLuong: 99 }] }, nv);
    check('UC01 4a: 99 ly matcha báo hết nguyên liệu', het.status === 200 && het.data.ok === false && het.data.thieu.length > 0);

    // ---- UC01: lập hóa đơn
    const tao = await call('POST', `${BH}/hoa-don`, { maBan, lines: [{ maKp: cpd.maKp, soLuong: 2 }, { maKp: cps.maKp, soLuong: 1 }] }, nv);
    const hd = tao.data.hoaDon;
    if (!check('UC01: lập hóa đơn (201)', tao.status === 201 && hd?.trangThai === 'Chưa thanh toán', `${tao.status} ${tao.data.message ?? ''}`)) return { passed, failed };
    check('UC01: tạm tính đúng', hd.tamTinh === cpd.gia * 2 + cps.gia);
    check('UC01: bàn chuyển Đang phục vụ', (await trangThaiBan(maBan)) === 'Đang phục vụ');
    const trung = await call('POST', `${BH}/hoa-don`, { maBan, lines: [{ maKp: cpd.maKp, soLuong: 1 }] }, nv);
    check('UC01: không mở hóa đơn mới trên bàn đang phục vụ (409)', trung.status === 409 && trung.data.code === 'BAN_DA_CO_HOA_DON');
    const them = await call('POST', `${BH}/hoa-don/${hd.maHd}/mon`, { lines: [{ maKp: cps.maKp, soLuong: 1 }] }, nv);
    check('UC01: gọi thêm món', them.status === 200 && them.data.hoaDon.tamTinh === hd.tamTinh + cps.gia);

    // ---- UC03: ghép bàn rồi trả lại bằng chuyển bàn không cần: chỉ kiểm tra luồng ngoại lệ 4a/4b
    const bi = ban.find((b) => b.trangThai === 'Đang phục vụ' && b.maBan !== maBan);
    const dat = ban.find((b) => b.trangThai === 'Đã đặt');
    if (dat) {
      const r = await call('POST', `${BH}/ban/ghep`, { maBanNguon: maBan, maBanDich: dat.maBan }, nv);
      check('UC03 4a: không ghép vào bàn đã đặt (409)', r.status === 409 && r.data.code === 'DICH_DA_DAT', `${r.status} ${r.data.code}`);
    }
    if (bi) {
      const r = await call('POST', `${BH}/ban/chuyen`, { maBanNguon: maBan, maBanDich: bi.maBan }, nv);
      check('UC03 4a: không chuyển vào bàn đang có khách (409)', r.status === 409 && r.data.code === 'DICH_CO_KHACH');
    }

    // ---- UC04: trả một phần
    const dongCpd = them.data.hoaDon.dong.find((d) => d.maKp === cpd.maKp);
    const tra = await call('POST', `${BH}/hoa-don/${hd.maHd}/doi-tra`, { maCt: dongCpd.maCt, loai: 'Trả', soLuong: 1, lyDo: 'Smoke test' }, nv);
    check('UC04: trả 1 phần món chưa chế biến', tra.status === 200 && tra.data.chenhLech === -cpd.gia, `${tra.status} ${tra.data.message ?? ''}`);
    const tongSauTra = tra.data.hoaDon?.tongTien;

    // ---- UC02: thanh toán
    const thieu = await call('POST', `${BH}/hoa-don/${hd.maHd}/thanh-toan`, { hinhThuc: 'Tiền mặt', soTienKhachDua: 1000 }, nv);
    check('UC02 4a: thiếu tiền (422)', thieu.status === 422 && thieu.data.code === 'THIEU_TIEN');
    const loi = await call('POST', `${BH}/hoa-don/${hd.maHd}/thanh-toan`, { hinhThuc: 'Thẻ', giaLapLoi: true }, nv);
    check('UC02 5a: giao dịch điện tử lỗi (422), hóa đơn vẫn chưa thanh toán', loi.status === 422 && loi.data.code === 'GIAO_DICH_LOI');
    const khach = Math.ceil(tongSauTra / 10000) * 10000 + 10000;
    const ok = await call('POST', `${BH}/hoa-don/${hd.maHd}/thanh-toan`, { hinhThuc: 'Tiền mặt', soTienKhachDua: khach }, nv);
    check('UC02: thanh toán tiền mặt, tiền thừa đúng', ok.status === 200 && ok.data.tienThua === khach - tongSauTra && ok.data.hoaDon.trangThai === 'Đã thanh toán',
      `${ok.status} ${ok.data.message ?? ''}`);
    check('UC02: bàn trả về Trống', (await trangThaiBan(maBan)) === 'Trống');
    const gd = ok.data.hoaDon?.giaoDich ?? [];
    check('UC02: lưu cả giao dịch lỗi lẫn thành công', gd.some((g) => g.trangThai === 'Thất bại') && gd.some((g) => g.trangThai === 'Thành công'));
    const in1 = await call('POST', `${BH}/hoa-don/${hd.maHd}/in-bill`, { kieu: 'in' }, nv);
    check('UC02 7a: in bill', in1.status === 200 && in1.data.bill.soLanIn === 1);
    const dt = await call('POST', `${BH}/hoa-don/${hd.maHd}/in-bill`, { kieu: 'dien-tu' }, nv);
    check('UC02 7a: xuất bill điện tử', dt.status === 200 && dt.data.bill.billDienTu === true);
    const huyDaTT = await call('POST', `${BH}/hoa-don/${hd.maHd}/huy`, { lyDo: 'thử' }, nv);
    check('UC01 H2: hóa đơn đã thanh toán không được hủy (409)', huyDaTT.status === 409 && huyDaTT.data.code === 'DA_THANH_TOAN');

    // ---- UC01 H1 / AD01b: hủy hóa đơn hoàn kho
    mons = await layMenu();
    const truoc = kpOf(mons, 'Espresso', 'M').soPhanConLai;
    const tao2 = await call('POST', `${BH}/hoa-don`, { maBan, lines: [{ maKp: cpd.maKp, soLuong: 3 }] }, nv);
    const hd2 = tao2.data.hoaDon;
    if (check('UC01: lập hóa đơn thứ hai', tao2.status === 201, `${tao2.status} ${tao2.data.message ?? ''}`)) {
      mons = await layMenu();
      check('UC01: tồn kho giảm sau khi xác nhận', kpOf(mons, 'Espresso', 'M').soPhanConLai < truoc);
      const khongLyDo = await call('POST', `${BH}/hoa-don/${hd2.maHd}/huy`, { lyDo: '  ' }, nv);
      check('AD01b: hủy phải có lý do (400)', khongLyDo.status === 400);
      const huy = await call('POST', `${BH}/hoa-don/${hd2.maHd}/huy`, { lyDo: 'Smoke test: khách đổi ý' }, nv);
      check('AD01b: hủy hóa đơn', huy.status === 200 && huy.data.hoaDon.trangThai === 'Đã hủy');
      mons = await layMenu();
      check('AD01b: hoàn kho đúng về số phần ban đầu', kpOf(mons, 'Espresso', 'M').soPhanConLai === truoc);
      check('AD01b: bàn trả về Trống', (await trangThaiBan(maBan)) === 'Trống');
      const lai = await call('POST', `${BH}/hoa-don/${hd2.maHd}/huy`, { lyDo: 'x' }, nv);
      check('AD01b: hủy lần hai bị từ chối (409)', lai.status === 409 && lai.data.code === 'DA_HUY');
    }

    // ============================================================ Kho & Định mức (UC09 - UC12)
    const KH = '/kho';
    check('Kho: nhân viên bán hàng bị chặn ở API kho (403)', (await call('GET', `${KH}/ton-kho`, null, nv)).status === 403);

    const tk = await call('GET', `${KH}/ton-kho`, null, kho);
    check('UC12: tra cứu tồn kho có tổng quan và đánh dấu dưới mức tối thiểu', tk.status === 200 && tk.data.nvl.length > 0 && tk.data.tongQuan.duoiMuc >= 1,
      JSON.stringify(tk.data.tongQuan));
    const duoi = await call('GET', `${KH}/ton-kho?canhBao=${encodeURIComponent('Dưới mức tối thiểu')}`, null, kho);
    check('UC12: lọc riêng các mặt hàng dưới mức tối thiểu', duoi.data.nvl.length === tk.data.tongQuan.duoiMuc && duoi.data.nvl.every((n) => n.ton < n.toiThieu));
    const khong = await call('GET', `${KH}/ton-kho?q=${encodeURIComponent('không-có-món-này')}`, null, kho);
    check('UC12 3a: tìm không thấy trả danh sách rỗng', khong.status === 200 && khong.data.nvl.length === 0);

    // UC10: tên nguyên liệu thêm theo từng lần chạy để chạy lại không bị trùng
    const ten = `Smoke test ${Date.now()}`;
    const them10 = await call('POST', `${KH}/nguyen-vat-lieu`, { ten, nhom: 'Khác', donVi: 'kg', toiThieu: 1, toiDa: 10 }, kho);
    const nvlMoi = them10.data.nvl;
    check('UC10: thêm nguyên vật liệu (201, tồn ban đầu 0)', them10.status === 201 && nvlMoi?.ton === 0, `${them10.status} ${them10.data.message ?? ''}`);
    const trungTen = await call('POST', `${KH}/nguyen-vat-lieu`, { ten: ten.toUpperCase(), nhom: 'Khác', donVi: 'kg', toiThieu: 1, toiDa: 10 }, kho);
    check('UC10 4a: trùng tên (409)', trungTen.status === 409 && trungTen.data.code === 'TRUNG_TEN');
    const sai = await call('POST', `${KH}/nguyen-vat-lieu`, { ten: `${ten} b`, nhom: 'Khác', donVi: 'kg', toiThieu: 5, toiDa: 2 }, kho);
    check('UC10: mức tối đa nhỏ hơn tối thiểu bị từ chối (400)', sai.status === 400);

    // UC09: nhập kho
    const ncc = (await call('GET', `${KH}/nha-cung-cap`, null, kho)).data.nhaCungCap;
    check('UC09: có danh sách nhà cung cấp', ncc?.length > 0);
    const rong = await call('POST', `${KH}/phieu-nhap`, { maNcc: ncc[0].maNcc, dong: [] }, kho);
    check('UC09: phiếu trống bị từ chối (400)', rong.status === 400 && rong.data.code === 'PHIEU_TRONG');
    const am = await call('POST', `${KH}/phieu-nhap`, { maNcc: ncc[0].maNcc, dong: [{ maNvl: nvlMoi.maNvl, soLuong: 0, donGia: 1000 }] }, kho);
    check('UC09 3b: số lượng 0 bị từ chối (400)', am.status === 400);
    const nhap = await call('POST', `${KH}/phieu-nhap`, { maNcc: ncc[0].maNcc, ghiChu: 'Smoke test', dong: [{ maNvl: nvlMoi.maNvl, soLuong: 2.5, donGia: 80000 }] }, kho);
    check('UC09: lập phiếu nhập kho (201), tổng giá trị đúng', nhap.status === 201 && nhap.data.phieu.tong === 200000, `${nhap.status} ${nhap.data.message ?? ''}`);
    const sauNhap = (await call('GET', `${KH}/nguyen-vat-lieu?q=${encodeURIComponent(ten)}`, null, kho)).data.nvl[0];
    check('UC09: tồn kho tăng đúng số lượng nhập', sauNhap?.ton === 2.5);
    const bd = await call('GET', `${KH}/nguyen-vat-lieu/${nvlMoi.maNvl}/bien-dong`, null, kho);
    check('UC12: lịch sử biến động ghi dòng nhập kho', bd.status === 200 && bd.data.dong[0]?.loai === 'Nhập kho' && bd.data.dong[0].nguon === `Phiếu nhập #${nhap.data.phieu.maPhieu}`);
    const ctPhieu = await call('GET', `${KH}/phieu-nhap/${nhap.data.phieu.maPhieu}`, null, kho);
    check('UC09: xem lại chi tiết phiếu nhập', ctPhieu.status === 200 && ctPhieu.data.phieu.dong.length === 1);

    // UC10 4b: đã có tồn và lịch sử thì không xóa, phải ngừng sử dụng
    const xoa = await call('DELETE', `${KH}/nguyen-vat-lieu/${nvlMoi.maNvl}`, null, kho);
    check('UC10 4b: không xóa nguyên liệu còn tồn (409, gợi ý ngừng sử dụng)', xoa.status === 409 && xoa.data.code === 'KHONG_XOA_DUOC' && xoa.data.goiY === 'ngung-su-dung');
    const ngung = await call('PUT', `${KH}/nguyen-vat-lieu/${nvlMoi.maNvl}`, { ten, nhom: 'Khác', donVi: 'kg', toiThieu: 1, toiDa: 10, trangThai: 'Ngừng sử dụng' }, kho);
    check('UC10: chuyển sang Ngừng sử dụng', ngung.status === 200 && ngung.data.nvl.trangThai === 'Ngừng sử dụng');
    const nhapNgung = await call('POST', `${KH}/phieu-nhap`, { maNcc: ncc[0].maNcc, dong: [{ maNvl: nvlMoi.maNvl, soLuong: 1, donGia: 1000 }] }, kho);
    check('UC09: không nhập kho nguyên liệu đã ngừng sử dụng (409)', nhapNgung.status === 409 && nhapNgung.data.code === 'NVL_NGUNG');

    // UC11: định mức (ghi lại đúng giá trị cũ để không đổi dữ liệu)
    const dsDm = await call('GET', `${KH}/dinh-muc`, null, kho);
    const kp1 = dsDm.data.nhom?.[0]?.mon?.[0]?.khauPhan?.[0];
    check('UC11: danh sách món / khẩu phần kèm số nguyên liệu', dsDm.status === 200 && kp1?.maKp > 0);
    const dm = (await call('GET', `${KH}/dinh-muc/${kp1.maKp}`, null, kho)).data.dinhMuc;
    const luu = await call('PUT', `${KH}/dinh-muc/${kp1.maKp}`, { dong: dm.dong.map((d) => ({ maNvl: d.maNvl, soLuong: d.soLuong })) }, kho);
    check('UC11: lưu định mức giữ nguyên giá trị cũ', luu.status === 200 && luu.data.dinhMuc.dong.length === dm.dong.length);
    const dmAm = await call('PUT', `${KH}/dinh-muc/${kp1.maKp}`, { dong: [{ maNvl: dm.dong[0].maNvl, soLuong: 0 }] }, kho);
    check('UC11 5a: số lượng định mức 0 bị từ chối (400)', dmAm.status === 400);
    const dm404 = await call('GET', `${KH}/dinh-muc/999999`, null, kho);
    check('UC11 2a: khẩu phần chưa tồn tại (404, nhờ quản lý tạo món ở UC13)', dm404.status === 404 && dm404.data.code === 'MON_CHUA_CO');

    // ============================================================ Đặt bàn & Khách hàng (UC05 - UC08)
    const DAT = '/dat-ban';
    check('Đặt bàn: bộ phận kho bị chặn (403)', (await call('GET', `${DAT}/phieu`, null, kho)).status === 403);

    const timKh = await call('GET', `${DAT}/khach-hang?q=${encodeURIComponent('tran van')}`, null, nv);
    check('UC05/UC08: tìm khách hàng không cần dấu', timKh.status === 200 && timKh.data.khach.some((k) => k.hoTen === 'Trần Văn Khoa'));

    // UC07: số điện thoại sinh theo thời gian để chạy lại không bị trùng
    const sdtMoi = `09${String(Date.now()).slice(-8)}`;
    const khThem = await call('POST', `${DAT}/khach-hang`, { hoTen: 'Khách smoke test', sdt: sdtMoi, email: 'smoke@example.com' }, nv);
    const khMoi = khThem.data.khach;
    check('UC07: thêm khách hàng (201)', khThem.status === 201 && khMoi?.sdt === sdtMoi, `${khThem.status} ${khThem.data.message ?? ''}`);
    const khTrung = await call('POST', `${DAT}/khach-hang`, { hoTen: 'Người khác', sdt: sdtMoi }, nv);
    check('UC07 4a: trùng số điện thoại (409), gợi ý hồ sơ cũ', khTrung.status === 409 && khTrung.data.code === 'TRUNG_SDT' && khTrung.data.khachCu?.maKh === khMoi.maKh);
    const khLoi = await call('POST', `${DAT}/khach-hang`, { hoTen: '', sdt: '123' }, nv);
    check('UC07 4b: dữ liệu sai bị từ chối (400, nêu từng trường)', khLoi.status === 400 && khLoi.data.loi?.length === 2);

    // UC08
    const khSua = await call('PUT', `${DAT}/khach-hang/${khMoi.maKh}`, { hoTen: 'Khách smoke test (đã sửa)', sdt: sdtMoi, email: '' }, nv);
    check('UC08: cập nhật khách hàng', khSua.status === 200 && khSua.data.khach.hoTen === 'Khách smoke test (đã sửa)' && khSua.data.khach.email === null);
    const khSuaTrung = await call('PUT', `${DAT}/khach-hang/${khMoi.maKh}`, { hoTen: 'X', sdt: timKh.data.khach[0].sdt }, nv);
    check('UC08 4a: sửa trùng số của người khác (409)', khSuaTrung.status === 409 && khSuaTrung.data.code === 'TRUNG_SDT');
    check('UC08 1a: khách không tồn tại (404)', (await call('GET', `${DAT}/khach-hang/999999`, null, nv)).status === 404);

    // UC05: bàn trống và lập phiếu (ngày cách hôm nay 10 ngày để không phụ thuộc giờ chạy)
    const sau10 = new Date(Date.now() + 10 * 86400000);
    const ngayDat = `${sau10.getFullYear()}-${String(sau10.getMonth() + 1).padStart(2, '0')}-${String(sau10.getDate()).padStart(2, '0')}`;
    const kq5a = await call('GET', `${DAT}/ban-trong?ngay=${ngayDat}&soNguoi=0`, null, nv);
    check('UC05 5a: thiếu giờ và số người sai bị từ chối (400)', kq5a.status === 400 && kq5a.data.loi?.length >= 3);
    const q = `ngay=${ngayDat}&gioDen=10:00&gioHet=11:30&soNguoi=2`;
    const btr = await call('GET', `${DAT}/ban-trong?${q}`, null, nv);
    check('UC05: tìm được bàn trống, bàn nhỏ nhất lên trước', btr.status === 200 && btr.data.ban.length > 0 && btr.data.ban[0].sucChua <= btr.data.ban.at(-1).sucChua);
    const banChon = btr.data.ban[0];
    const pDat = await call('POST', `${DAT}/phieu`, { maKh: khMoi.maKh, maBan: banChon.maBan, ngay: ngayDat, gioDen: '10:00', gioHet: '11:30', soNguoi: 2, ghiChu: 'Smoke test' }, nv);
    const phieuMoi = pDat.data.phieu;
    check('UC05: lập phiếu đặt bàn (201)', pDat.status === 201 && phieuMoi?.trangThai === 'Đã đặt', `${pDat.status} ${pDat.data.message ?? ''}`);
    check('UC05: phiếu xác nhận có thông tin quán và khách', phieuMoi?.cuaHang?.ten && phieuMoi.khach.maKh === khMoi.maKh);
    const pTrung = await call('POST', `${DAT}/phieu`, { maKh: khMoi.maKh, maBan: banChon.maBan, ngay: ngayDat, gioDen: '11:00', gioHet: '12:00', soNguoi: 2 }, nv);
    check('UC05 4a: trùng lịch cùng bàn (409)', pTrung.status === 409 && pTrung.data.code === 'TRUNG_LICH');
    const btr2 = await call('GET', `${DAT}/ban-trong?${q}`, null, nv);
    const lyDoBan = btr2.data.khongPhuHop.find((b) => b.maBan === banChon.maBan);
    check('UC05: bàn vừa đặt bị loại khỏi danh sách bàn trống, kèm lý do', !btr2.data.ban.some((b) => b.maBan === banChon.maBan) && /phiếu #/.test(lyDoBan?.lyDo ?? ''));

    // UC06
    const pTim = await call('GET', `${DAT}/phieu?q=${phieuMoi.maPhieu}&trangThai=${encodeURIComponent('Đã đặt')}`, null, nv);
    check('UC06: tìm phiếu theo mã', pTim.status === 200 && pTim.data.phieu.some((p) => p.maPhieu === phieuMoi.maPhieu));
    const pTimTen = await call('GET', `${DAT}/phieu?q=${encodeURIComponent('smoke test')}`, null, nv);
    check('UC06: tìm phiếu theo tên khách', pTimTen.data.phieu.some((p) => p.maPhieu === phieuMoi.maPhieu));
    check('UC06 1a: tìm không thấy trả danh sách rỗng', (await call('GET', `${DAT}/phieu?q=${encodeURIComponent('không-có-ai')}`, null, nv)).data.phieu.length === 0);
    const pSua = await call('PUT', `${DAT}/phieu/${phieuMoi.maPhieu}`, { gioHet: '12:00', soNguoi: 2 }, nv);
    check('UC06: sửa giờ kết thúc phiếu', pSua.status === 200 && pSua.data.phieu.thoiGianHet.endsWith('12:00:00'));
    const pNhan = await call('POST', `${DAT}/phieu/${phieuMoi.maPhieu}/nhan-ban`, null, nv);
    check('UC06: khách đến, giữ bàn', pNhan.status === 200 && pNhan.data.maBan === banChon.maBan && (await trangThaiBan(banChon.maBan)) === 'Đã đặt');
    const pHuy = await call('POST', `${DAT}/phieu/${phieuMoi.maPhieu}/huy`, { lyDo: 'Smoke test' }, nv);
    check('UC06: hủy phiếu', pHuy.status === 200 && pHuy.data.phieu.trangThai === 'Đã hủy');
    check('UC06: hủy xong bàn được giải phóng về Trống', (await trangThaiBan(banChon.maBan)) === 'Trống');
    const pHuyLai = await call('POST', `${DAT}/phieu/${phieuMoi.maPhieu}/huy`, {}, nv);
    check('UC06: hủy lần hai bị từ chối (409)', pHuyLai.status === 409 && pHuyLai.data.code === 'DA_HUY');
    const pSuaHuy = await call('PUT', `${DAT}/phieu/${phieuMoi.maPhieu}`, { soNguoi: 3 }, nv);
    check('UC06 4b: phiếu đã hủy không sửa được (409)', pSuaHuy.status === 409);
    const pDaDung = (await call('GET', `${DAT}/phieu?trangThai=${encodeURIComponent('Đã sử dụng')}`, null, nv)).data.phieu[0];
    if (pDaDung) {
      const r = await call('POST', `${DAT}/phieu/${pDaDung.maPhieu}/huy`, {}, nv);
      check('UC06 4b: phiếu đã sử dụng không hủy được (409)', r.status === 409 && r.data.code === 'DA_SU_DUNG');
    }

    // ============================================================ Đăng nhập thật, Thực đơn & Khuyến mãi, Nhân sự & Phân quyền (UC13 - UC20)
    const sai1 = await call('POST', '/auth/login', { tenDangNhap: 'quanly.quan', matKhau: 'sai-mat-khau' });
    check('Đăng nhập: sai mật khẩu bị từ chối (401)', sai1.status === 401 && sai1.data.code === 'SAI_THONG_TIN');
    const dnQl = await call('POST', '/auth/login', { tenDangNhap: 'quanly.quan', matKhau: 'Cafe@123' });
    const ql = dnQl.data.token;
    check('Đăng nhập thật bằng tên đăng nhập và mật khẩu', dnQl.status === 200 && dnQl.data.user?.ucs?.length === 23, `${dnQl.status} ${dnQl.data.message ?? ''}`);
    const me = await call('GET', '/auth/me', null, ql);
    check('Đăng nhập: /auth/me trả về người dùng, không lộ thông tin nội bộ', me.status === 200 && me.data.user.maTk === 1 && !JSON.stringify(me.data).includes('pv'));
    check('Phân quyền: bộ phận kho bị chặn ở Thực đơn (403)', (await call('GET', '/thuc-don/mon', null, kho)).status === 403);
    check('Phân quyền: nhân viên bị chặn ở Nhân sự (403)', (await call('GET', '/nhan-su/tai-khoan', null, nv)).status === 403);

    // ---- UC13 món
    const TD = '/thuc-don';
    const dsMon13 = await call('GET', `${TD}/mon`, null, ql);
    const nhom1 = dsMon13.data.nhom?.[0]?.maNhom;
    check('UC13: danh sách món và nhóm', dsMon13.status === 200 && dsMon13.data.mon.length >= 20 && nhom1 > 0);
    const tenMon = `Món smoke ${Date.now()}`;
    const mon13 = await call('POST', `${TD}/mon`, { tenMon, maNhom: nhom1, moTa: 'Thử', phongCach: 'Ý', trangThai: 'Đang bán' }, ql);
    const monMoi = mon13.data.mon;
    check('UC13: thêm món (201)', mon13.status === 201 && monMoi?.tenMon === tenMon, `${mon13.status} ${mon13.data.message ?? ''}`);
    const trungMon = await call('POST', `${TD}/mon`, { tenMon: tenMon.toUpperCase(), maNhom: nhom1 }, ql);
    check('UC13 4a: trùng tên món (409)', trungMon.status === 409 && trungMon.data.code === 'TRUNG_TEN');
    const monLoi = await call('POST', `${TD}/mon`, { tenMon: '', maNhom: '', hinhAnh: 'ftp://x' }, ql);
    check('UC13: dữ liệu sai báo từng trường (400)', monLoi.status === 400 && monLoi.data.loi?.length === 3);
    const ngungMon = await call('POST', `${TD}/mon/${monMoi.maMon}/trang-thai`, { trangThai: 'Ngừng bán' }, ql);
    check('UC13: ngừng bán', ngungMon.status === 200 && ngungMon.data.mon.trangThai === 'Ngừng bán');
    const xoaDaBan = await call('DELETE', `${TD}/mon/${dsMon13.data.mon.find((m) => m.daPhatSinh).maMon}`, null, ql);
    check('UC13 4b: món đã bán không xóa được (409, gợi ý ngừng bán)', xoaDaBan.status === 409 && xoaDaBan.data.goiY === 'ngung-ban');

    // ---- UC14 khẩu phần và UC15 giá bán
    const kpThem = await call('POST', `${TD}/mon/${monMoi.maMon}/khau-phan`, { tenKp: 'M', quyCach: 'Ly 360ml', gia: 45000 }, ql);
    const kpMoi = kpThem.data.khauPhan;
    check('UC14: thêm khẩu phần kèm giá ban đầu (201)', kpThem.status === 201 && kpMoi?.gia === 45000, `${kpThem.status} ${kpThem.data.message ?? ''}`);
    check('UC14 4a: trùng khẩu phần (409)', (await call('POST', `${TD}/mon/${monMoi.maMon}/khau-phan`, { tenKp: 'm' }, ql)).status === 409);
    const sau20 = new Date(Date.now() + 20 * 86400000);
    const ngayHen = `${sau20.getFullYear()}-${String(sau20.getMonth() + 1).padStart(2, '0')}-${String(sau20.getDate()).padStart(2, '0')}`;
    const giaHen = await call('POST', `${TD}/khau-phan/${kpMoi.maKp}/gia`, { gia: 49000, ngayApDung: ngayHen }, ql);
    check('UC15: hẹn giá mới (giá cũ vẫn áp dụng tới ngày đó)', giaHen.status === 201 && giaHen.data.lichSu[0].trangThai === 'Hẹn áp dụng' && giaHen.data.lichSu.some((l) => l.trangThai === 'Đang áp dụng' && l.gia === 45000));
    const giaSai = await call('POST', `${TD}/khau-phan/${kpMoi.maKp}/gia`, { gia: '49.000' }, ql);
    check('UC15 4a: giá viết kiểu "49.000" bị từ chối (400)', giaSai.status === 400 && giaSai.data.code === 'DU_LIEU_KHONG_HOP_LE');
    const giaQuaKhu = await call('POST', `${TD}/khau-phan/${kpMoi.maKp}/gia`, { gia: 50000, ngayApDung: '2020-01-01' }, ql);
    check('UC15: ngày áp dụng ở quá khứ bị từ chối (400)', giaQuaKhu.status === 400);
    const giaXoa = await call('DELETE', `${TD}/gia/${giaHen.data.lichSu[0].maGia}`, null, ql);
    check('UC15: xóa mức giá hẹn trước', giaXoa.status === 200 && !giaXoa.data.lichSu.some((l) => l.trangThai === 'Hẹn áp dụng'));
    const dsGia = await call('GET', `${TD}/gia-ban`, null, ql);
    check('UC15: bảng giá hiện hành', dsGia.status === 200 && dsGia.data.nhom.length > 0);
    const xoaKp = await call('DELETE', `${TD}/khau-phan/${kpMoi.maKp}`, null, ql);
    check('UC14: xóa khẩu phần chưa bán', xoaKp.status === 200);
    const xoaMon = await call('DELETE', `${TD}/mon/${monMoi.maMon}`, null, ql);
    check('UC13: xóa món chưa bán', xoaMon.status === 200);

    // ---- UC16 khuyến mãi
    const tenKm = `KM smoke ${Date.now()}`;
    const ngayKm = new Date(Date.now() + 40 * 86400000);
    const km1 = `${ngayKm.getFullYear()}-${String(ngayKm.getMonth() + 1).padStart(2, '0')}-${String(ngayKm.getDate()).padStart(2, '0')}`;
    const kmBody = { ten: tenKm, hinhThuc: 'Phần trăm', giaTri: 12, phamVi: 'Toàn hóa đơn', donToiThieu: 100000, giamToiDa: 30000, ngayBatDau: km1, ngayKetThuc: km1 };
    const kmTrung = await call('POST', `${TD}/khuyen-mai`, kmBody, ql);
    const kmTrungThoiGian = kmTrung.status === 409 && kmTrung.data.code === 'TRUNG_KHUYEN_MAI';
    check('UC16 4b: khuyến mãi trùng thời gian báo cảnh báo (409) hoặc lưu được nếu chưa có chương trình trùng', kmTrungThoiGian || kmTrung.status === 201, `${kmTrung.status}`);
    const kmLuu = kmTrungThoiGian ? await call('POST', `${TD}/khuyen-mai`, { ...kmBody, xacNhan: true }, ql) : kmTrung;
    check('UC16: quản lý xác nhận thì vẫn lưu (201)', kmLuu.status === 201 && kmLuu.data.khuyenMai?.ten === tenKm);
    const kmSai = await call('POST', `${TD}/khuyen-mai`, { ...kmBody, ten: `${tenKm} b`, ngayBatDau: km1, ngayKetThuc: '2020-01-01', giaTri: 150 }, ql);
    check('UC16 4a: mức giảm và ngày sai (400)', kmSai.status === 400 && kmSai.data.loi?.some((l) => l.truong === 'giaTri') && kmSai.data.loi?.some((l) => l.truong === 'ngayKetThuc'));
    const kmKet = await call('POST', `${TD}/khuyen-mai/${kmLuu.data.khuyenMai.maKm}/ket-thuc`, null, ql);
    check('UC16: kết thúc khuyến mãi', kmKet.status === 200 && kmKet.data.khuyenMai.hieuLuc === 'Đã kết thúc');
    check('UC16: danh sách khuyến mãi có hiệu lực từng chương trình', (await call('GET', `${TD}/khuyen-mai`, null, ql)).data.khuyenMai.every((k) => k.hieuLuc));

    // ---- UC17 nhân viên
    const NS = '/nhan-su';
    const sdtNv = `09${String(Date.now() + 7).slice(-8)}`;
    const nvThem = await call('POST', `${NS}/nhan-vien`, { hoTen: 'Nhân viên smoke', sdt: sdtNv, chucVu: 'Phục vụ', ngayVaoLam: ngayHen.slice(0, 4) + '-01-01' }, ql);
    const nvMoi = nvThem.data.nhanVien;
    check('UC17: thêm nhân viên (201)', nvThem.status === 201 && nvMoi?.trangThai === 'Đang làm việc', `${nvThem.status} ${nvThem.data.message ?? ''}`);
    check('UC17 4a: trùng số điện thoại (409)', (await call('POST', `${NS}/nhan-vien`, { hoTen: 'Trùng', sdt: sdtNv, chucVu: 'Phục vụ', ngayVaoLam: '2026-01-01' }, ql)).data.code === 'TRUNG_SDT');
    const nvSua = await call('PUT', `${NS}/nhan-vien/${nvMoi.maNv}`, { hoTen: 'Nhân viên smoke (sửa)', sdt: sdtNv, chucVu: 'Pha chế', ngayVaoLam: nvMoi.ngayVaoLam }, ql);
    check('UC17: sửa hồ sơ', nvSua.status === 200 && nvSua.data.nhanVien.chucVu === 'Pha chế');
    check('UC17: tìm nhân viên không dấu', (await call('GET', `${NS}/nhan-vien?q=${encodeURIComponent('nhan vien smoke')}`, null, ql)).data.nhanVien.some((n) => n.maNv === nvMoi.maNv));

    // ---- UC19 tài khoản và đăng nhập bằng tài khoản mới
    const tenTk = `smoke${Date.now()}`;
    check('UC19: nhân viên mới nằm trong danh sách chưa có tài khoản', (await call('GET', `${NS}/tai-khoan/nhan-vien-chua-co`, null, ql)).data.nhanVien.some((n) => n.maNv === nvMoi.maNv));
    const tkYeu = await call('POST', `${NS}/tai-khoan`, { maNv: nvMoi.maNv, tenDangNhap: tenTk, matKhau: '123', vaiTro: 'Nhân viên' }, ql);
    check('UC19 4a: mật khẩu yếu bị từ chối (400)', tkYeu.status === 400 && tkYeu.data.loi?.some((l) => l.truong === 'matKhau'));
    const tkTao = await call('POST', `${NS}/tai-khoan`, { maNv: nvMoi.maNv, tenDangNhap: tenTk, matKhau: 'SmokeTest2026', vaiTro: 'Nhân viên' }, ql);
    const tkMoi = tkTao.data.taiKhoan;
    check('UC19: tạo tài khoản với quyền mặc định của vai trò (201)', tkTao.status === 201 && tkMoi?.soQuyen === 8, `${tkTao.status} ${tkTao.data.message ?? ''}`);
    check('UC19 4a: trùng tên đăng nhập (409)', (await call('POST', `${NS}/tai-khoan`, { maNv: nvMoi.maNv, tenDangNhap: tenTk.toUpperCase(), matKhau: 'SmokeTest2026', vaiTro: 'Nhân viên' }, ql)).status === 409);
    const dnMoi = await call('POST', '/auth/login', { tenDangNhap: tenTk, matKhau: 'SmokeTest2026' });
    check('UC19: đăng nhập được bằng tài khoản vừa tạo', dnMoi.status === 200 && dnMoi.data.user.ucs.length === 8);
    const tokMoi = dnMoi.data.token;

    // ---- UC20 phân quyền: có hiệu lực ngay với phiên đang mở
    check('UC20: tài khoản mới chưa được dùng Kho (403)', (await call('GET', '/kho/ton-kho', null, tokMoi)).status === 403);
    const pq = await call('GET', `${NS}/phan-quyen/${tkMoi.maTk}`, null, ql);
    check('UC20: xem 23 chức năng và quyền hiện có', pq.status === 200 && pq.data.chucNang.length === 23 && pq.data.chucNang.filter((c) => c.coQuyen).length === 8);
    const pqLuu = await call('PUT', `${NS}/phan-quyen/${tkMoi.maTk}`, { quyen: [1, 2, 3, 4, 5, 6, 7, 8, 12], vaiTro: 'Nhân viên' }, ql);
    check('UC20: lưu phân quyền', pqLuu.status === 200 && pqLuu.data.chucNang.filter((c) => c.coQuyen).length === 9);
    check('UC20: quyền mới có hiệu lực ngay (tra cứu tồn kho được)', (await call('GET', '/kho/ton-kho', null, tokMoi)).status === 200);
    const tuGo = await call('PUT', `${NS}/phan-quyen/1`, { quyen: Array.from({ length: 23 }, (_, i) => i + 1).filter((n) => n !== 20) }, ql);
    check('UC20 4a: không tự gỡ quyền quản trị của mình (409)', tuGo.status === 409 && tuGo.data.code === 'TU_GO_QUYEN_QUAN_TRI');
    check('UC20: số chức năng không có thật bị từ chối (400)', (await call('PUT', `${NS}/phan-quyen/${tkMoi.maTk}`, { quyen: [99] }, ql)).status === 400);

    // ---- UC19 đặt lại mật khẩu, khóa
    const datLai = await call('POST', `${NS}/tai-khoan/${tkMoi.maTk}/dat-lai-mat-khau`, { tuDong: true }, ql);
    check('UC19: đặt lại mật khẩu tự sinh', datLai.status === 200 && /^[A-Za-z0-9]{10}$/.test(datLai.data.matKhauTam ?? ''));
    check('UC19: phiên cũ của tài khoản đó hết hiệu lực (401)', (await call('GET', '/auth/me', null, tokMoi)).status === 401);
    const dnLai = await call('POST', '/auth/login', { tenDangNhap: tenTk, matKhau: datLai.data.matKhauTam });
    check('UC19: đăng nhập bằng mật khẩu tạm', dnLai.status === 200);
    const tuKhoa = await call('POST', `${NS}/tai-khoan/1/khoa`, null, ql);
    check('UC19 4b: không tự khóa tài khoản của mình (409)', tuKhoa.status === 409 && tuKhoa.data.code === 'TU_KHOA');
    const khoaMoi = await call('POST', `${NS}/tai-khoan/${tkMoi.maTk}/khoa`, null, ql);
    check('UC19: khóa tài khoản, phiên đang mở hết hiệu lực ngay', khoaMoi.status === 200 && (await call('GET', '/auth/me', null, dnLai.data.token)).status === 401);
    check('UC19: tài khoản bị khóa không đăng nhập được (403)', (await call('POST', '/auth/login', { tenDangNhap: tenTk, matKhau: datLai.data.matKhauTam })).status === 403);
    check('UC19: mở khóa', (await call('POST', `${NS}/tai-khoan/${tkMoi.maTk}/mo-khoa`, null, ql)).data.taiKhoan.trangThai === 'Hoạt động');

    // ---- UC18 phân ca (tuần sau, để không phụ thuộc ngày chạy)
    const hn = new Date();
    const toiThu2 = ((8 - hn.getDay()) % 7) || 7;
    const thu3 = new Date(hn.getFullYear(), hn.getMonth(), hn.getDate() + toiThu2 + 1);
    const ngayCa = `${thu3.getFullYear()}-${String(thu3.getMonth() + 1).padStart(2, '0')}-${String(thu3.getDate()).padStart(2, '0')}`;
    const lich = await call('GET', `${NS}/phan-ca?tuNgay=${ngayCa}`, null, ql);
    check('UC18: lịch tuần có 7 ngày, 3 ca', lich.status === 200 && lich.data.ngay.length === 7 && lich.data.ca.length === 3);
    const caThem = await call('POST', `${NS}/phan-ca`, { maNv: nvMoi.maNv, maCa: lich.data.ca[0].maCa, ngay: ngayCa }, ql);
    check('UC18: phân ca (201), cảnh báo nếu ca chưa đủ người', caThem.status === 201 && caThem.data.maPc > 0);
    const caTrung = await call('POST', `${NS}/phan-ca`, { maNv: nvMoi.maNv, maCa: lich.data.ca[0].maCa, ngay: ngayCa }, ql);
    check('UC18 3a: trùng ca (409)', caTrung.status === 409 && caTrung.data.code === 'TRUNG_CA');
    const caQuaGio = await call('POST', `${NS}/phan-ca`, { maNv: nvMoi.maNv, maCa: lich.data.ca[1].maCa, ngay: ngayCa }, ql);
    check('UC18: vượt giờ làm trong ngày (409)', caQuaGio.status === 409 && caQuaGio.data.code === 'QUA_GIO_NGAY');
    check('UC18: không sửa lịch ngày đã qua (400)', (await call('POST', `${NS}/phan-ca`, { maNv: nvMoi.maNv, maCa: lich.data.ca[0].maCa, ngay: '2020-01-06' }, ql)).status === 400);
    const caGo = await call('DELETE', `${NS}/phan-ca/${caThem.data.maPc}`, null, ql);
    check('UC18: gỡ phân ca', caGo.status === 200);
    check('UC18: mọi người xem được ca của mình', (await call('GET', `${NS}/ca-cua-toi`, null, nv)).status === 200);

    // ---- UC17 cho nghỉ việc: khóa tài khoản đi kèm
    const nghi = await call('POST', `${NS}/nhan-vien/${nvMoi.maNv}/nghi-viec`, null, ql);
    check('UC17: cho nghỉ việc, khóa luôn tài khoản', nghi.status === 200 && nghi.data.daKhoaTaiKhoan === true);
    check('UC17: nhân viên nghỉ việc không đăng nhập được (403)', (await call('POST', '/auth/login', { tenDangNhap: tenTk, matKhau: datLai.data.matKhauTam })).status === 403);
    check('UC17 4b: nhân viên đã có tài khoản không xóa được (409)', (await call('DELETE', `${NS}/nhan-vien/${nvMoi.maNv}`, null, ql)).data.goiY === 'nghi-viec');
    check('UC17: không tự cho mình nghỉ việc (409)', (await call('POST', `${NS}/nhan-vien/1/nghi-viec`, null, ql)).data.code === 'TU_NGHI_VIEC');

    // ---- đổi mật khẩu của chính mình
    const mkSai = await call('POST', '/auth/doi-mat-khau', { matKhauCu: 'sai', matKhauMoi: 'MatKhauMoi99' }, nv);
    check('Đổi mật khẩu: sai mật khẩu hiện tại bị từ chối (400)', mkSai.status === 400 && mkSai.data.code === 'SAI_MAT_KHAU_CU');

    // ---- phân hệ Thống kê báo cáo (UC21 – UC23)
    const TK = '/thong-ke';
    check('UC21: nhân viên bán hàng không có quyền xem doanh thu (403)', (await call('GET', `${TK}/doanh-thu`, null, nv)).status === 403);
    const dt = await call('GET', `${TK}/doanh-thu?tuNgay=2026-11-01&denNgay=2026-11-30&nhomTheo=ngay`, null, ql);
    check('UC21: thống kê doanh thu khớp tổng hóa đơn và món', dt.status === 200 && dt.data.coDuLieu && dt.data.tongQuan.doanhThu > 0 && dt.data.theoMon.length > 0);
    check('UC21: khoảng ngày ngược bị từ chối (400)', (await call('GET', `${TK}/doanh-thu?tuNgay=2026-11-30&denNgay=2026-11-01`, null, ql)).status === 400);
    const bcnk = await call('GET', `${TK}/nhap-kho?tuNgay=2026-11-01&denNgay=2026-11-30`, null, ql);
    check('UC22: báo cáo nhập kho trả đủ phiếu, NCC, NVL', bcnk.status === 200 && bcnk.data.coDuLieu && bcnk.data.phieu.length >= 8);
    const bctk = await call('GET', `${TK}/ton-kho?taiNgay=2026-11-30`, null, ql);
    check('UC23: báo cáo tồn kho tại thời điểm trả đủ danh sách và cảnh báo', bctk.status === 200 && bctk.data.tongQuan.tong > 0);
  } catch (e) {
    check('Smoke test chạy hết không gặp lỗi kết nối', false, `${e.message}. Server đã chạy chưa?`);
  }

  console.log(`\n${failed ? 'CÓ LỖI' : 'TẤT CẢ ĐẠT'}: ${passed} đạt, ${failed} lỗi`);
  return { passed, failed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { failed } = await runSmoke();
  process.exit(failed ? 1 : 0);
}
