import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../lib/api.js';
import { vnd, ngayGio, moTaChenhLech } from '../../lib/format.js';
import { Undo2 } from 'lucide-react';
import Alert from '../../components/Alert.jsx';
import { PageHeader } from '../../components/ui.jsx';
import DoiTraDialog from '../../components/ban-hang/DoiTraDialog.jsx';

// Đổi / trả món của hóa đơn đang mở tại một bàn
export default function DoiTra() {
  const { maBan } = useParams();
  const [hoaDon, setHoaDon] = useState(undefined); // undefined: đang tải, null: bàn không có hóa đơn
  const [nhom, setNhom] = useState([]);
  const [dong, setDong] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(async () => {
    const [m, h] = await Promise.all([api('/ban-hang/thuc-don'), api(`/ban-hang/hoa-don/ban/${maBan}`)]);
    setNhom(m.nhom);
    setHoaDon(h.hoaDon);
  }, [maBan]);
  useEffect(() => { load().catch((e) => setNotice({ kind: 'error', text: e.message })); }, [load]);

  if (hoaDon === undefined) return <div><Alert kind={notice?.kind}>{notice?.text}</Alert>{!notice && <p className="text-mute">Đang tải hóa đơn...</p>}</div>;
  if (hoaDon === null) {
    return (
      <div className="card mx-auto mt-10 max-w-lg px-8 py-12 text-center">
        <h1 className="text-xl font-extrabold text-espresso">Bàn này chưa có hóa đơn</h1>
        <p className="mt-2 text-sm text-mute">Chỉ đổi / trả được món của hóa đơn đang mở.</p>
        <Link to="/ban-hang/doi-tra" className="btn btn-primary mt-6">Chọn bàn khác</Link>
      </div>
    );
  }

  const TT = {
    'Chờ chế biến': 'bg-stone-100 text-stone-700',
    'Đã chế biến': 'bg-emerald-100 text-emerald-800',
    'Đã trả': 'bg-red-50 text-red-700',
    'Đã đổi': 'bg-sky-50 text-sky-700',
  };

  return (
    <div className="max-w-4xl">
      <PageHeader
        back={{ to: '/ban-hang/doi-tra', label: 'Chọn bàn' }}
        title={`Đổi / trả món, hóa đơn #${hoaDon.maHd}`}
        subtitle={`${hoaDon.tenBan}. Món chưa chế biến được đổi / trả ngay. Món đã chế biến cần quản lý duyệt.`}
      />
      <div className="mt-4"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>

      <div className="card mt-5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-paper text-left text-xs font-semibold uppercase tracking-wide text-mute">
                <th className="px-5 py-3">Món</th><th className="px-3 py-3 text-right">SL</th>
                <th className="px-3 py-3 text-right">Thành tiền</th><th className="px-3 py-3">Trạng thái</th><th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {hoaDon.dong.map((d) => {
                const hoat = d.trangThai === 'Chờ chế biến' || d.trangThai === 'Đã chế biến';
                return (
                  <tr key={d.maCt} className={hoat ? '' : 'text-mute'}>
                    <td className="px-5 py-3 font-medium">{d.tenMon} ({d.tenKp})</td>
                    <td className="px-3 py-3 text-right tabular-nums">{d.soLuong}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{vnd(d.thanhTien)}</td>
                    <td className="px-3 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${TT[d.trangThai] ?? ''}`}>{d.trangThai}</span></td>
                    <td className="px-5 py-3 text-right">
                      {hoat && <button type="button" onClick={() => setDong(d)} className="btn btn-outline !px-3 !py-1.5"><Undo2 size={15} aria-hidden="true" /> Đổi / trả</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line bg-paper/60 px-5 py-3 text-right text-sm">
          Tạm tính {vnd(hoaDon.tamTinh)}{hoaDon.tienGiam > 0 ? `, khuyến mãi -${vnd(hoaDon.tienGiam)}` : ''}.
          {' '}<strong className="text-base text-espresso">Tổng {vnd(hoaDon.tongTien)}</strong>
        </p>
      </div>

      <h2 className="mt-9 text-lg font-bold text-espresso">Lịch sử đổi / trả</h2>
      {!hoaDon.lichSuDoiTra.length && <p className="mt-2 text-sm text-mute">Chưa có lần đổi / trả nào.</p>}
      {hoaDon.lichSuDoiTra.length > 0 && (
        <ul className="card mt-3 divide-y divide-line text-sm">
          {hoaDon.lichSuDoiTra.map((l) => (
            <li key={l.maLs} className="px-5 py-3">
              <strong className="text-espresso">{l.loai}</strong> {l.tenMon} ({l.tenKp}) x{l.soLuong}, lý do: {l.lyDo}
              <span className="mt-0.5 block text-xs text-mute">
                {ngayGio(l.thoiGian)}, {moTaChenhLech(l.chenhLech)}{l.coQuanLyDuyet ? ', có quản lý duyệt' : ''}
              </span>
            </li>
          ))}
        </ul>
      )}

      {dong && (
        <DoiTraDialog
          hoaDon={hoaDon} line={dong} nhom={nhom} onClose={() => setDong(null)}
          onDone={async (res, loai) => { setDong(null); setNotice({ kind: 'ok', text: `Đã ${loai.toLowerCase()} món. ${moTaChenhLech(res.chenhLech)}.` }); await load(); }}
        />
      )}
    </div>
  );
}
