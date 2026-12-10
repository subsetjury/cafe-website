import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Printer, Search, SearchX } from 'lucide-react';
import { api } from '../../lib/api.js';
import { gio, ngayVi, homNay, congNgay } from '../../lib/format.js';
import Alert from '../../components/Alert.jsx';
import Modal from '../../components/Modal.jsx';
import { PageHeader } from '../../components/ui.jsx';
import BanTrong from '../../components/dat-ban/BanTrong.jsx';
import PhieuXacNhan from '../../components/dat-ban/PhieuXacNhan.jsx';

const LOC = [{ key: 'Đã đặt', label: 'Sắp tới' }, { key: 'Đã sử dụng', label: 'Đã sử dụng' }, { key: 'Đã hủy', label: 'Đã hủy' }, { key: '', label: 'Tất cả' }];
const BADGE = { 'Đã đặt': 'bg-sky-100 text-sky-800', 'Đã sử dụng': 'bg-emerald-100 text-emerald-800', 'Đã hủy': 'bg-stone-100 text-stone-600' };
const TH = 'bg-paper text-left text-xs font-semibold uppercase tracking-wide text-mute';

// UC06 – Sửa / hủy phiếu đặt
export default function PhieuDat() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [trangThai, setTrangThai] = useState('Đã đặt');
  const [ngay, setNgay] = useState('');
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState(null);
  const [sua, setSua] = useState(null);
  const [huy, setHuy] = useState(null);
  const [xem, setXem] = useState(null);

  const tai = useCallback(async () => {
    setData(await api(`/dat-ban/phieu?${new URLSearchParams({ q, trangThai, ngay })}`));
  }, [q, trangThai, ngay]);

  useEffect(() => {
    const t = setTimeout(() => { tai().catch((e) => setNotice({ kind: 'error', text: e.message })); }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [tai, q]);

  async function khachDen(p) {
    try {
      const r = await api(`/dat-ban/phieu/${p.maPhieu}/nhan-ban`, { method: 'POST' });
      navigate(`/ban-hang/hoa-don/${r.maBan}`);
    } catch (e) { setNotice({ kind: 'error', text: e.message }); }
  }

  async function moXem(p) {
    try { setXem((await api(`/dat-ban/phieu/${p.maPhieu}`)).phieu); } catch (e) { setNotice({ kind: 'error', text: e.message }); }
  }

  const xong = async (text) => { setSua(null); setHuy(null); setNotice({ kind: 'ok', text }); await tai(); };

  return (
    <div className="max-w-6xl">
      <PageHeader title="Sửa / hủy phiếu đặt" subtitle="Tìm phiếu theo mã, tên hoặc số điện thoại của khách. Phiếu đã sử dụng hoặc đã hủy thì không sửa được nữa." />

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {LOC.map((l) => (
          <button key={l.key} type="button" aria-pressed={trangThai === l.key} onClick={() => setTrangThai(l.key)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition motion-reduce:transition-none ${trangThai === l.key ? 'border-espresso bg-espresso text-white' : 'border-line bg-white hover:border-brass/60'}`}>
            {l.label}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
          <input type="search" className="input !pl-10" placeholder="Mã phiếu, tên hoặc số điện thoại..." aria-label="Tìm phiếu đặt" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm text-mute">Ngày
          <input type="date" className="input !w-auto" value={ngay} onChange={(e) => setNgay(e.target.value)} />
        </label>
        {ngay && <button type="button" className="text-sm font-semibold text-brass-dark underline underline-offset-4" onClick={() => setNgay('')}>Bỏ lọc ngày</button>}
      </div>
      <div className="mt-4"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>

      {data && data.phieu.length === 0 && (
        <div className="card mt-5 px-8 py-12 text-center">
          <SearchX size={34} className="mx-auto text-brass" aria-hidden="true" />
          <p className="mt-3 font-semibold text-espresso">Không tìm thấy phiếu đặt phù hợp</p>
          <p className="mt-1 text-sm text-mute">Kiểm tra lại mã phiếu, tên hoặc số điện thoại của khách.</p>
        </div>
      )}
      {data && data.phieu.length > 0 && (
        <div className="card mt-5 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={TH}>
                  <th className="px-5 py-3">Phiếu</th><th className="px-3 py-3">Khách hàng</th><th className="px-3 py-3">Bàn</th>
                  <th className="px-3 py-3">Thời gian</th><th className="px-3 py-3 text-right">Số người</th><th className="px-3 py-3">Trạng thái</th>
                  <th className="px-5 py-3"><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.phieu.map((p) => (
                  <tr key={p.maPhieu} className={p.trangThai === 'Đã hủy' ? 'text-mute' : ''}>
                    <td className="px-5 py-3 font-semibold tabular-nums">#{p.maPhieu}</td>
                    <td className="px-3 py-3"><span className="font-medium">{p.khach.hoTen}</span><span className="block text-xs text-mute">{p.khach.sdt}</span></td>
                    <td className="px-3 py-3">{p.ban.tenBan}</td>
                    <td className="whitespace-nowrap px-3 py-3">{ngayVi(p.thoiGianDen)}<span className="block text-xs text-mute">{gio(p.thoiGianDen)} đến {gio(p.thoiGianHet)}</span></td>
                    <td className="px-3 py-3 text-right tabular-nums">{p.soNguoi}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${BADGE[p.trangThai]}`}>{p.trangThai}</span>
                      {p.quaGio && <span className="mt-1 block text-xs font-semibold text-amber-800">Đã qua giờ, khách chưa đến</span>}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      {p.trangThai === 'Đã đặt' && (
                        <>
                          <button type="button" className="btn btn-accent !px-3 !py-1.5" onClick={() => khachDen(p)}>Khách đến</button>
                          <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5" onClick={() => setSua(p)}>Sửa</button>
                          <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5 !text-red-800" onClick={() => setHuy(p)}>Hủy</button>
                        </>
                      )}
                      <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5" onClick={() => moXem(p)}>Xem phiếu</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.tong > data.phieu.length && <p className="border-t border-line px-5 py-3 text-xs text-mute">Hiển thị {data.phieu.length} trên {data.tong} phiếu. Hãy thu hẹp bằng ô tìm kiếm hoặc ngày.</p>}
        </div>
      )}

      {sua && <SuaPhieuDialog phieu={sua} onClose={() => setSua(null)} onDone={(p) => xong(`Đã cập nhật phiếu #${p.maPhieu}.`)} />}
      {huy && <HuyPhieuDialog phieu={huy} onClose={() => setHuy(null)} onDone={(p) => xong(`Đã hủy phiếu #${p.maPhieu}.`)} />}
      {xem && (
        <Modal title={`Phiếu đặt #${xem.maPhieu}`} onClose={() => setXem(null)}
          footer={(
            <>
              <button type="button" className="btn btn-outline" onClick={() => setXem(null)}>Đóng</button>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}><Printer size={16} aria-hidden="true" /> In phiếu</button>
            </>
          )}>
          <PhieuXacNhan phieu={xem} />
        </Modal>
      )}
    </div>
  );
}

function SuaPhieuDialog({ phieu, onClose, onDone }) {
  const [f, setF] = useState({
    ngay: phieu.thoiGianDen.slice(0, 10), gioDen: gio(phieu.thoiGianDen), gioHet: gio(phieu.thoiGianHet),
    soNguoi: String(phieu.soNguoi), ghiChu: phieu.ghiChu ?? '', maBan: String(phieu.ban.maBan),
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  async function luu() {
    setBusy(true); setError('');
    try {
      const r = await api(`/dat-ban/phieu/${phieu.maPhieu}`, {
        method: 'PUT',
        body: { ngay: f.ngay, gioDen: f.gioDen, gioHet: f.gioHet, soNguoi: Number(f.soNguoi), maBan: Number(f.maBan), ghiChu: f.ghiChu },
      });
      onDone(r.phieu);
    } catch (e) {
      setError(e.message);                                              // 4a: bàn / giờ mới không còn trống
      setBusy(false);
    }
  }

  return (
    <Modal title={`Sửa phiếu #${phieu.maPhieu} (${phieu.khach.hoTen})`} wide onClose={onClose}
      footer={(
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>Đóng</button>
          <button type="button" className="btn btn-primary" disabled={busy || !f.maBan} onClick={luu}>{busy ? 'Đang lưu...' : 'Lưu thay đổi'}</button>
        </>
      )}>
      <div className="space-y-4 text-sm">
        <div className="grid gap-4 sm:grid-cols-4">
          <label className="block sm:col-span-2"><span className="mb-1 block font-semibold text-espresso">Ngày</span>
            <input type="date" className="input" value={f.ngay} min={homNay()} max={congNgay(60)} onChange={(e) => set('ngay', e.target.value)} /></label>
          <label className="block"><span className="mb-1 block font-semibold text-espresso">Giờ đến</span>
            <input type="time" className="input" value={f.gioDen} onChange={(e) => set('gioDen', e.target.value)} /></label>
          <label className="block"><span className="mb-1 block font-semibold text-espresso">Giờ kết thúc</span>
            <input type="time" className="input" value={f.gioHet} onChange={(e) => set('gioHet', e.target.value)} /></label>
        </div>
        <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
          <label className="block"><span className="mb-1 block font-semibold text-espresso">Số người</span>
            <input type="number" min="1" max="50" className="input" value={f.soNguoi} onChange={(e) => set('soNguoi', e.target.value)} /></label>
          <label className="block"><span className="mb-1 block font-semibold text-espresso">Ghi chú</span>
            <input className="input" value={f.ghiChu} maxLength={200} onChange={(e) => set('ghiChu', e.target.value)} /></label>
        </div>
        <div>
          <p className="mb-2 font-semibold text-espresso">Bàn</p>
          <BanTrong ngay={f.ngay} gioDen={f.gioDen} gioHet={f.gioHet} soNguoi={f.soNguoi} boQua={phieu.maPhieu} value={f.maBan} onChange={(v) => set('maBan', v)} />
        </div>
        <Alert kind="error">{error}</Alert>
      </div>
    </Modal>
  );
}

function HuyPhieuDialog({ phieu, onClose, onDone }) {
  const [lyDo, setLyDo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function huy() {
    setBusy(true); setError('');
    try { onDone((await api(`/dat-ban/phieu/${phieu.maPhieu}/huy`, { method: 'POST', body: { lyDo } })).phieu); } catch (e) { setError(e.message); setBusy(false); }
  }
  return (
    <Modal title={`Hủy phiếu #${phieu.maPhieu}?`} onClose={onClose}
      footer={(
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>Giữ phiếu</button>
          <button type="button" className="btn btn-danger" disabled={busy} onClick={huy}>{busy ? 'Đang hủy...' : 'Xác nhận hủy'}</button>
        </>
      )}>
      <p className="text-sm">
        Hủy phiếu của <strong>{phieu.khach.hoTen}</strong> ({phieu.ban.tenBan}, {gio(phieu.thoiGianDen)} ngày {ngayVi(phieu.thoiGianDen)}).
        Bàn sẽ được giải phóng nếu không còn phiếu nào khác giữ bàn hôm nay.
      </p>
      <label className="mt-4 block text-sm"><span className="mb-1 block font-semibold text-espresso">Lý do (không bắt buộc)</span>
        <input autoFocus className="input" value={lyDo} maxLength={150} onChange={(e) => setLyDo(e.target.value)} /></label>
      <div className="mt-3"><Alert kind="error">{error}</Alert></div>
    </Modal>
  );
}
