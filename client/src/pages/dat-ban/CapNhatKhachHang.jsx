import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SearchX } from 'lucide-react';
import { api } from '../../lib/api.js';
import { vnd, gio, ngayVi } from '../../lib/format.js';
import Alert from '../../components/Alert.jsx';
import { PageHeader } from '../../components/ui.jsx';
import KhachForm from '../../components/dat-ban/KhachForm.jsx';

// UC08 – Cập nhật thông tin khách hàng
export default function CapNhatKhachHang() {
  const [params, setParams] = useSearchParams();
  const maKh = params.get('kh');
  const [q, setQ] = useState('');
  const [ds, setDs] = useState(null);
  const [ct, setCt] = useState(null);
  const [notice, setNotice] = useState(null);

  const taiDs = useCallback(
    () => api(`/dat-ban/khach-hang?q=${encodeURIComponent(q)}&gioiHan=20`).then(setDs).catch((e) => setNotice({ kind: 'error', text: e.message })),
    [q],
  );
  useEffect(() => {
    const t = setTimeout(taiDs, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [taiDs, q]);

  const taiCt = useCallback(async () => {
    if (!maKh) { setCt(null); return; }
    try { setCt(await api(`/dat-ban/khach-hang/${maKh}`)); } catch (e) { setCt(null); setNotice({ kind: 'error', text: e.message }); }
  }, [maKh]);
  useEffect(() => { taiCt(); }, [taiCt]);

  const chon = (k) => { setNotice(null); setParams({ kh: String(k.maKh) }); };

  return (
    <div className="max-w-6xl">
      <PageHeader title="Thông tin khách hàng" subtitle="Tìm khách theo tên hoặc số điện thoại rồi chỉnh sửa hồ sơ." />
      <div className="mt-5 lg:grid lg:grid-cols-[20rem_1fr] lg:items-start lg:gap-6">
        <aside className="card p-4" aria-label="Danh sách khách hàng">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
            <input type="search" className="input !pl-10" placeholder="Tên hoặc số điện thoại..." aria-label="Tìm khách hàng" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {ds && ds.khach.length > 0 && (
            <>
              {!q.trim() && <p className="mt-3 text-xs font-semibold text-mute">Khách mới thêm gần đây</p>}
              <ul className="mt-2 max-h-[55vh] divide-y divide-line overflow-y-auto text-sm">
                {ds.khach.map((k) => (
                  <li key={k.maKh}>
                    <button type="button" aria-current={String(k.maKh) === maKh} onClick={() => chon(k)}
                      className={`flex w-full flex-col px-3 py-2.5 text-left hover:bg-paper ${String(k.maKh) === maKh ? 'bg-brass-soft/50' : ''}`}>
                      <span className="font-semibold">{k.hoTen}</span>
                      <span className="text-xs text-mute">{k.sdt}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {ds && ds.khach.length === 0 && (
            <div className="mt-4 text-center text-sm">
              <SearchX size={28} className="mx-auto text-brass" aria-hidden="true" />
              <p className="mt-2 font-semibold text-espresso">Không tìm thấy khách hàng</p>
              <Link to="/dat-ban/them-khach-hang" className="mt-1 inline-block font-semibold text-brass-dark underline underline-offset-4">Thêm khách hàng mới</Link>
            </div>
          )}
        </aside>

        <section className="mt-6 lg:mt-0" aria-label="Hồ sơ khách hàng">
          <div className="mb-3"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>
          {!ct && <div className="card px-8 py-14 text-center text-sm text-mute">Chọn một khách hàng ở bên trái để xem và sửa hồ sơ.</div>}
          {ct && (
            <div className="card p-6">
              <h2 className="text-xl font-bold text-espresso">{ct.khach.hoTen}</h2>
              <dl className="mt-3 grid grid-cols-3 gap-4 text-sm">
                <div><dt className="text-mute">Phiếu đặt bàn</dt><dd className="text-lg font-bold tabular-nums">{ct.soPhieuDat}</dd></div>
                <div><dt className="text-mute">Hóa đơn đã thanh toán</dt><dd className="text-lg font-bold tabular-nums">{ct.soHoaDon}</dd></div>
                <div><dt className="text-mute">Tổng chi tiêu</dt><dd className="text-lg font-bold tabular-nums">{vnd(ct.tongChiTieu)}</dd></div>
              </dl>

              <div className="mt-6 border-t border-line pt-5">
                <KhachForm
                  key={ct.khach.maKh}
                  khach={ct.khach}
                  onSaved={(_k, res) => { setCt(res); setNotice({ kind: 'ok', text: `Đã cập nhật hồ sơ của ${res.khach.hoTen}.` }); taiDs(); }}
                  onMoHoSoCu={(k) => chon(k)}
                />
              </div>

              <div className="mt-6 border-t border-line pt-5">
                <h3 className="text-sm font-bold text-espresso">Phiếu đặt sắp tới</h3>
                {ct.phieuSapToi.length === 0 && <p className="mt-1 text-sm text-mute">Khách chưa có phiếu đặt bàn sắp tới.</p>}
                <ul className="mt-2 space-y-1 text-sm">
                  {ct.phieuSapToi.map((p) => (
                    <li key={p.maPhieu}>#{p.maPhieu}, {p.tenBan}, {ngayVi(p.thoiGianDen)} {gio(p.thoiGianDen)} đến {gio(p.thoiGianHet)}, {p.soNguoi} người</li>
                  ))}
                </ul>
                <Link to={`/dat-ban/phieu-dat?kh=${ct.khach.maKh}`} className="btn btn-outline mt-4">Đặt bàn cho khách này</Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
