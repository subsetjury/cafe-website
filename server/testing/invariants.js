import assert from 'node:assert/strict';

// Bất biến dữ liệu: tồn kho = tổng sổ biến động; tạm tính / tổng tiền khớp chi tiết; tổng phiếu nhập khớp chi tiết
export async function invariants(db) {
  const lechKho = await db.query(
    `SELECT n.ma_nvl FROM NguyenVatLieu n WHERE ABS(n.so_luong_ton - COALESCE((SELECT SUM(b.so_luong) FROM BienDongKho b WHERE b.ma_nvl = n.ma_nvl), 0)) > 0.00005`);
  assert.deepEqual(lechKho, [], 'tồn kho lệch sổ biến động');
  const lechHd = await db.query(
    `SELECT h.ma_hd FROM HoaDon h WHERE h.trang_thai <> 'Đã hủy' AND (h.tam_tinh <>
       (SELECT COALESCE(SUM(c.thanh_tien), 0) FROM ChiTietHoaDon c WHERE c.ma_hd = h.ma_hd AND c.trang_thai IN ('Chờ chế biến','Đã chế biến'))
       OR h.tong_tien <> h.tam_tinh - h.tien_giam)`);
  assert.deepEqual(lechHd, [], 'tạm tính / tổng tiền hóa đơn lệch');
  const lechPn = await db.query(
    `SELECT p.ma_phieu_nhap FROM PhieuNhap p WHERE p.tong_gia_tri <> (SELECT COALESCE(SUM(c.thanh_tien), 0) FROM ChiTietPhieuNhap c WHERE c.ma_phieu_nhap = p.ma_phieu_nhap)`);
  assert.deepEqual(lechPn, [], 'tổng giá trị phiếu nhập lệch chi tiết');
}
