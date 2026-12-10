import { ngayVi, gio, ngayGio } from '../../lib/format.js';

// Phiếu xác nhận đặt bàn: xem và in cho khách (chỉ vùng .print-area được in)
export default function PhieuXacNhan({ phieu }) {
  return (
    <article className="print-area mx-auto w-full max-w-sm rounded-xl border border-line bg-white px-6 py-6 text-sm shadow-sm">
      <header className="text-center">
        <h2 className="text-base font-bold text-espresso">{phieu.cuaHang.ten}</h2>
        <p className="text-xs text-mute">{phieu.cuaHang.diaChi}</p>
        <p className="text-xs text-mute">ĐT {phieu.cuaHang.dienThoai}</p>
        <p className="mt-3 font-bold">Phiếu xác nhận đặt bàn</p>
        <p className="text-xs text-mute">Mã phiếu #{phieu.maPhieu}{phieu.trangThai === 'Đã hủy' ? ', đã hủy' : ''}</p>
      </header>

      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t border-dashed border-stone-400 pt-3">
        <dt className="text-mute">Khách hàng</dt><dd className="text-right font-semibold">{phieu.khach.hoTen}</dd>
        <dt className="text-mute">Điện thoại</dt><dd className="text-right">{phieu.khach.sdt}</dd>
        <dt className="text-mute">Bàn</dt><dd className="text-right font-semibold">{phieu.ban.tenBan}, {phieu.ban.khuVuc}</dd>
        <dt className="text-mute">Ngày</dt><dd className="text-right font-semibold">{ngayVi(phieu.thoiGianDen)}</dd>
        <dt className="text-mute">Giờ</dt><dd className="text-right font-semibold">{gio(phieu.thoiGianDen)} đến {gio(phieu.thoiGianHet)}</dd>
        <dt className="text-mute">Số người</dt><dd className="text-right">{phieu.soNguoi}</dd>
        {phieu.ghiChu && (<><dt className="text-mute">Ghi chú</dt><dd className="text-right">{phieu.ghiChu}</dd></>)}
        <dt className="text-mute">Lập bởi</dt><dd className="text-right">{phieu.nguoiLap}, {ngayGio(phieu.ngayTao)}</dd>
      </dl>
      <p className="mt-5 border-t border-dashed border-stone-400 pt-3 text-center text-xs text-mute">
        Cảm ơn quý khách. Vui lòng đến đúng giờ đã đặt; cần đổi hoặc hủy xin báo trước cho quán.
      </p>
    </article>
  );
}
