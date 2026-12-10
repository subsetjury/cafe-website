import { vnd, ngayGio } from '../../lib/format.js';

// Bill xem trước / in. `khachDua` và `tienThua` chỉ truyền vào khi đã biết.
export default function Bill({ bill, khachDua, tienThua, hinhThuc }) {
  const daThanhToan = bill.trangThai === 'Đã thanh toán';
  const cacBan = [bill.tenBan, ...bill.banGhep.map((b) => b.tenBan)].join(', ');

  return (
    <article className="print-area mx-auto w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-white text-sm shadow-card">
      <div className="h-1.5 bg-brass print:hidden" aria-hidden="true" />
      <div className="px-6 py-6">
        <header className="text-center">
          <h2 className="font-serif text-xl font-bold text-espresso">{bill.cuaHang.ten}</h2>
          <p className="text-xs text-mute">{bill.cuaHang.diaChi}</p>
          <p className="text-xs text-mute">ĐT {bill.cuaHang.dienThoai}</p>
          <p className="mt-4 text-sm font-bold uppercase tracking-wide text-espresso">Hóa đơn thanh toán</p>
          {!daThanhToan && (
            <p className="mx-auto mt-1 w-fit rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 print:hidden">Bản xem trước, chưa thanh toán</p>
          )}
        </header>

        <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          <dt className="text-mute">Số HĐ</dt><dd className="text-right font-medium">#{bill.maHd}</dd>
          <dt className="text-mute">Bàn</dt><dd className="text-right font-medium">{cacBan}</dd>
          <dt className="text-mute">Nhân viên</dt><dd className="text-right">{bill.nhanVien}</dd>
          <dt className="text-mute">Giờ vào</dt><dd className="text-right">{ngayGio(bill.thoiGianLap)}</dd>
          {bill.thoiGianThanhToan && (<><dt className="text-mute">Thanh toán</dt><dd className="text-right">{ngayGio(bill.thoiGianThanhToan)}</dd></>)}
          {bill.khachHang && (<><dt className="text-mute">Khách hàng</dt><dd className="text-right">{bill.khachHang}</dd></>)}
        </dl>

        <table className="mt-5 w-full border-t border-dashed border-stone-300 text-xs">
          <thead>
            <tr className="text-left text-mute">
              <th className="py-2 font-medium">Món</th>
              <th className="py-2 text-right font-medium">SL</th>
              <th className="py-2 text-right font-medium">Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            {bill.dong.map((d) => (
              <tr key={d.maCt} className="align-top">
                <td className="py-1 pr-2 font-medium">
                  {d.tenMon} ({d.tenKp})
                  <span className="block font-normal text-mute">{vnd(d.donGia)}</span>
                </td>
                <td className="py-1 text-right tabular-nums">{d.soLuong}</td>
                <td className="py-1 text-right tabular-nums">{vnd(d.thanhTien)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="mt-2 grid grid-cols-[1fr_auto] gap-y-1 border-t border-dashed border-stone-300 pt-3 text-xs">
          <dt>Tạm tính</dt><dd className="text-right tabular-nums">{vnd(bill.tamTinh)}</dd>
          {bill.tienGiam > 0 && (
            <>
              <dt>Khuyến mãi{bill.khuyenMai ? ` (${bill.khuyenMai.ten})` : ''}</dt>
              <dd className="text-right tabular-nums">-{vnd(bill.tienGiam)}</dd>
            </>
          )}
          <dt className="pt-1.5 text-base font-extrabold text-espresso">Tổng cộng</dt>
          <dd className="pt-1.5 text-right text-base font-extrabold tabular-nums text-espresso">{vnd(bill.tongTien)}</dd>
          {hinhThuc && (<><dt>Hình thức</dt><dd className="text-right">{hinhThuc}</dd></>)}
          {khachDua != null && (<><dt>Khách đưa</dt><dd className="text-right tabular-nums">{vnd(khachDua)}</dd></>)}
          {tienThua != null && (<><dt>Tiền thừa</dt><dd className="text-right tabular-nums">{vnd(tienThua)}</dd></>)}
        </dl>

        <p className="mt-6 text-center text-xs text-mute">Cảm ơn quý khách, hẹn gặp lại</p>
      </div>
    </article>
  );
}
