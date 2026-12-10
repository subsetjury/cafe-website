import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { loiTruong } from '../../lib/loi.js';
import { vnd, ngayVi, homNay, congNgay } from '../../lib/format.js';
import Alert from '../../components/Alert.jsx';
import Badge from '../../components/Badge.jsx';
import Modal from '../../components/Modal.jsx';
import Truong from '../../components/Truong.jsx';
import { PageHeader } from '../../components/ui.jsx';

const TH = 'bg-paper text-left text-xs font-semibold uppercase tracking-wide text-mute';
const TONE = { 'Đang áp dụng': 'ok', 'Hẹn áp dụng': 'info', 'Đã thay thế': 'mute' };

// UC15 – Cập nhật giá bán của khẩu phần, có ngày hiệu lực và lịch sử
export default function GiaBan() {
  const [params, setParams] = useSearchParams();
  const maKp = params.get('kp');
  const [nhom, setNhom] = useState(null);
  const [q, setQ] = useState('');
  const [ls, setLs] = useState(null);                    // lịch sử giá của khẩu phần đang chọn
  const [f, setF] = useState({ gia: '', ngay: homNay() });
  const [loi, setLoi] = useState({});
  const [notice, setNotice] = useState(null);
  const [xacNhan, setXacNhan] = useState(false);
  const [busy, setBusy] = useState(false);

  const taiDs = useCallback(async () => setNhom((await api('/thuc-don/gia-ban')).nhom), []);
  useEffect(() => { taiDs().catch((e) => { setNhom([]); setNotice({ kind: 'error', text: e.message }); }); }, [taiDs]);
  const taiLs = useCallback(async () => {
    if (!maKp) { setLs(null); return; }
    try { setLs(await api(`/thuc-don/khau-phan/${maKp}/gia`)); } catch (e) { setLs(null); setNotice({ kind: 'error', text: e.message }); }   // 2a: khẩu phần chưa tồn tại
  }, [maKp]);
  useEffect(() => { taiLs(); setF({ gia: '', ngay: homNay() }); setLoi({}); }, [taiLs]);

  const hienHanh = ls?.lichSu.find((l) => l.trangThai === 'Đang áp dụng');
  const giaMoi = Number(f.gia);
  const key = q.trim().toLowerCase();
  const loc = useMemo(() => (nhom ?? []).map((g) => ({ ...g, mon: g.mon.filter((m) => !key || m.tenMon.toLowerCase().includes(key)) })).filter((g) => g.mon.length), [nhom, key]);

  function kiemTra() {
    setNotice(null); setLoi({});
    if (!Number.isInteger(giaMoi) || giaMoi <= 0) return setLoi({ gia: 'Giá bán phải là số nguyên (đồng) lớn hơn 0' });   // 4a
    setXacNhan(true);
  }

  async function luu() {
    setBusy(true);
    try {
      setLs(await api(`/thuc-don/khau-phan/${maKp}/gia`, { method: 'POST', body: { gia: giaMoi, ngayApDung: f.ngay } }));
      setNotice({ kind: 'ok', text: `Đã cập nhật giá ${ls.tenMon} (${ls.tenKp}). Hóa đơn đã lập giữ nguyên giá cũ.` });
      setF({ gia: '', ngay: homNay() });
      await taiDs();
    } catch (e) { setNotice({ kind: 'error', text: e.message }); setLoi(loiTruong(e)); } finally { setBusy(false); setXacNhan(false); }
  }

  async function xoaHen(l) {
    try { setLs(await api(`/thuc-don/gia/${l.maGia}`, { method: 'DELETE' })); setNotice({ kind: 'ok', text: 'Đã bỏ mức giá hẹn trước.' }); await taiDs(); }
    catch (e) { setNotice({ kind: 'error', text: e.message }); }
  }

  return (
    <div className="max-w-6xl">
      <PageHeader title="Cập nhật giá bán" subtitle="Đặt giá mới cho từng khẩu phần, áp dụng ngay hoặc hẹn từ một ngày sau. Hóa đơn đã lập không bị đổi giá." />
      <div className="mt-5 lg:grid lg:grid-cols-[21rem_1fr] lg:items-start lg:gap-6">
        <aside className="card p-4" aria-label="Danh sách khẩu phần">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
            <input type="search" className="input !pl-10" placeholder="Tìm món..." aria-label="Tìm món" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="mt-3 max-h-[62vh] space-y-4 overflow-y-auto pr-1">
            {nhom === null && <p className="text-sm text-mute">Đang tải...</p>}
            {loc.map((g) => (
              <section key={g.maNhom}>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-mute">{g.tenNhom}</h2>
                <ul className="mt-1 space-y-2">
                  {g.mon.map((m) => (
                    <li key={m.maMon}>
                      <p className={`text-sm font-semibold ${m.dangBan ? 'text-espresso' : 'text-mute'}`}>{m.tenMon}{m.dangBan ? '' : ' (ngừng bán)'}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {m.khauPhan.map((k) => (
                          <button key={k.maKp} type="button" aria-pressed={String(k.maKp) === maKp} onClick={() => { setNotice(null); setParams({ kp: String(k.maKp) }); }}
                            className={`rounded-lg border px-2.5 py-1 text-left text-xs transition motion-reduce:transition-none ${String(k.maKp) === maKp ? 'border-espresso bg-espresso text-white' : 'border-line bg-white hover:border-brass/60'}`}>
                            <span className="font-semibold">{k.tenKp}</span> <span className="tabular-nums">{k.gia ? vnd(k.gia) : 'chưa có giá'}</span>
                            {k.giaSapToi && <span className="block opacity-80">Hẹn {vnd(k.giaSapToi.gia)} từ {ngayVi(k.giaSapToi.ngayApDung)}</span>}
                          </button>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </aside>

        <section className="mt-6 lg:mt-0" aria-label="Giá của khẩu phần">
          <div className="mb-3"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>
          {!ls && <div className="card px-8 py-14 text-center text-sm text-mute">Chọn một khẩu phần ở bên trái để xem lịch sử giá và đặt giá mới.</div>}
          {ls && (
            <div className="card p-6">
              <h2 className="text-xl font-bold text-espresso">{ls.tenMon} <span className="text-mute">({ls.tenKp})</span></h2>
              <p className="mt-1 text-sm text-mute">Giá đang áp dụng: <strong className="text-lg text-espresso tabular-nums">{hienHanh ? vnd(hienHanh.gia) : 'chưa có'}</strong></p>

              <div className="mt-5 grid gap-4 rounded-xl border border-line bg-paper/60 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <Truong nhan="Giá mới (đồng)" loi={loi.gia}><input className="input" type="number" min="0" step="1000" inputMode="numeric" value={f.gia} onChange={(e) => setF({ ...f, gia: e.target.value })} /></Truong>
                <Truong nhan="Áp dụng từ ngày" loi={loi.ngayApDung}><input className="input" type="date" min={homNay()} max={congNgay(365)} value={f.ngay} onChange={(e) => setF({ ...f, ngay: e.target.value })} /></Truong>
                <button type="button" className="btn btn-primary" onClick={kiemTra}>Cập nhật giá</button>
              </div>

              <h3 className="mt-6 text-sm font-bold text-espresso">Lịch sử giá</h3>
              <div className="mt-2 overflow-hidden rounded-xl border border-line"><table className="w-full text-sm">
                <thead><tr className={TH}><th className="px-4 py-2.5">Áp dụng từ</th><th className="px-3 py-2.5 text-right">Giá</th><th className="px-3 py-2.5">Trạng thái</th><th className="px-3 py-2.5">Người cập nhật</th><th className="px-3 py-2.5"><span className="sr-only">Bỏ</span></th></tr></thead>
                <tbody className="divide-y divide-line">
                  {ls.lichSu.map((l) => (
                    <tr key={l.maGia}>
                      <td className="px-4 py-2.5">{ngayVi(l.ngayApDung)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{vnd(l.gia)}</td>
                      <td className="px-3 py-2.5"><Badge tone={TONE[l.trangThai]}>{l.trangThai}</Badge></td>
                      <td className="px-3 py-2.5 text-mute">{l.nguoiCapNhat}</td>
                      <td className="px-3 py-2.5 text-right">
                        {l.trangThai === 'Hẹn áp dụng' && <button type="button" aria-label={`Bỏ mức giá hẹn từ ${ngayVi(l.ngayApDung)}`} className="rounded-lg p-1.5 text-mute hover:bg-red-50 hover:text-red-700" onClick={() => xoaHen(l)}><Trash2 size={16} /></button>}
                      </td>
                    </tr>
                  ))}
                  {!ls.lichSu.length && <tr><td colSpan={5} className="px-4 py-6 text-center text-mute">Chưa có mức giá nào.</td></tr>}
                </tbody>
              </table></div>
            </div>
          )}
        </section>
      </div>

      {xacNhan && ls && (
        <Modal title="Xác nhận đổi giá?" onClose={() => setXacNhan(false)}
          footer={(<>
            <button type="button" className="btn btn-outline" onClick={() => setXacNhan(false)}>Xem lại</button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={luu}>{busy ? 'Đang lưu...' : 'Xác nhận'}</button>
          </>)}>
          <p className="text-sm">
            {ls.tenMon} ({ls.tenKp}): {hienHanh ? <>từ <strong>{vnd(hienHanh.gia)}</strong> </> : null}đổi thành <strong>{vnd(giaMoi)}</strong>, áp dụng từ <strong>{ngayVi(f.ngay)}</strong>.
            Hóa đơn đã lập giữ nguyên giá cũ.
          </p>
        </Modal>
      )}
    </div>
  );
}
