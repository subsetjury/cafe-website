import { useCallback, useEffect, useState } from 'react';
import { Plus, SearchX } from 'lucide-react';
import { api } from '../../lib/api.js';
import { loiTruong } from '../../lib/loi.js';
import { vnd, ngayVi, homNay, congNgay } from '../../lib/format.js';
import Alert from '../../components/Alert.jsx';
import Badge from '../../components/Badge.jsx';
import Modal from '../../components/Modal.jsx';
import Truong from '../../components/Truong.jsx';
import { PageHeader } from '../../components/ui.jsx';

const TH = 'bg-paper text-left text-xs font-semibold uppercase tracking-wide text-mute';
const TONE = { 'Đang hiệu lực': 'ok', 'Sắp diễn ra': 'info', 'Hết hạn': 'mute', 'Đã kết thúc': 'mute' };
const LOC = [
  { key: '', label: 'Tất cả' }, { key: 'hieu-luc', label: 'Đang hiệu lực' }, { key: 'sap', label: 'Sắp diễn ra' }, { key: 'het', label: 'Đã hết' },
];
const khop = (k, loc) => !loc || (loc === 'hieu-luc' && k.hieuLuc === 'Đang hiệu lực') || (loc === 'sap' && k.hieuLuc === 'Sắp diễn ra') || (loc === 'het' && ['Hết hạn', 'Đã kết thúc'].includes(k.hieuLuc));
const mucGiam = (k) => (k.hinhThuc === 'Phần trăm' ? `${k.giaTri}%${k.giamToiDa ? `, tối đa ${vnd(k.giamToiDa)}` : ''}` : vnd(k.giaTri));

// UC16 – Quản lý khuyến mãi
export default function KhuyenMai() {
  const [ds, setDs] = useState(null);
  const [mon, setMon] = useState([]);
  const [loc, setLoc] = useState('');
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(null);       // { km }
  const [ket, setKet] = useState(null);
  const [busy, setBusy] = useState(false);

  const tai = useCallback(async () => setDs((await api('/thuc-don/khuyen-mai')).khuyenMai), []);
  useEffect(() => {
    tai().catch((e) => { setDs([]); setNotice({ kind: 'error', text: e.message }); });
    api('/thuc-don/mon').then((d) => setMon(d.mon)).catch(() => {});
  }, [tai]);

  async function ketThuc() {
    setBusy(true);
    try {
      const r = await api(`/thuc-don/khuyen-mai/${ket.maKm}/ket-thuc`, { method: 'POST' });
      setKet(null); setNotice({ kind: 'ok', text: `Đã kết thúc "${r.khuyenMai.ten}". Hóa đơn đã lập giữ nguyên số tiền giảm.` }); await tai();
    } catch (e) { setNotice({ kind: 'error', text: e.message }); setKet(null); } finally { setBusy(false); }
  }

  const hien = (ds ?? []).filter((k) => khop(k, loc));
  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Khuyến mãi"
        subtitle="Mỗi hóa đơn chỉ áp dụng một chương trình: chương trình giảm nhiều nhất trong những chương trình đang hiệu lực."
        actions={<button type="button" className="btn btn-primary" onClick={() => setForm({ km: null })}><Plus size={16} aria-hidden="true" /> Tạo khuyến mãi</button>}
      />
      <div className="mt-5 flex flex-wrap gap-2">
        {LOC.map((l) => (
          <button key={l.key} type="button" aria-pressed={loc === l.key} onClick={() => setLoc(l.key)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition motion-reduce:transition-none ${loc === l.key ? 'border-espresso bg-espresso text-white' : 'border-line bg-white hover:border-brass/60'}`}>
            {l.label} <span className="tabular-nums opacity-80">({(ds ?? []).filter((k) => khop(k, l.key)).length})</span>
          </button>
        ))}
      </div>
      <div className="mt-4"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>

      {ds && hien.length === 0 && (
        <div className="card mt-5 px-8 py-12 text-center"><SearchX size={34} className="mx-auto text-brass" aria-hidden="true" /><p className="mt-3 font-semibold text-espresso">Không có chương trình nào</p></div>
      )}
      {hien.length > 0 && (
        <div className="card mt-5 overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className={TH}>
              <th className="px-5 py-3">Chương trình</th><th className="px-3 py-3">Mức giảm</th><th className="px-3 py-3">Áp dụng cho</th>
              <th className="px-3 py-3">Thời gian</th><th className="px-3 py-3">Trạng thái</th><th className="px-5 py-3"><span className="sr-only">Thao tác</span></th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {hien.map((k) => (
                <tr key={k.maKm}>
                  <td className="px-5 py-3"><span className="font-semibold">{k.ten}</span>{k.soHoaDon > 0 && <span className="block text-xs text-mute">Đã dùng cho {k.soHoaDon} hóa đơn</span>}</td>
                  <td className="px-3 py-3 font-semibold tabular-nums">{mucGiam(k)}</td>
                  <td className="px-3 py-3">{k.phamVi === 'Theo món' ? `Món ${k.tenMon}` : 'Toàn hóa đơn'}{k.donToiThieu > 0 && <span className="block text-xs text-mute">Từ {vnd(k.donToiThieu)}</span>}</td>
                  <td className="whitespace-nowrap px-3 py-3">{ngayVi(k.ngayBatDau)}<span className="text-mute"> đến </span>{ngayVi(k.ngayKetThuc)}</td>
                  <td className="px-3 py-3"><Badge tone={TONE[k.hieuLuc]}>{k.hieuLuc}</Badge></td>
                  <td className="whitespace-nowrap px-5 py-3 text-right">
                    <button type="button" className="btn btn-outline !px-3 !py-1.5" onClick={() => setForm({ km: k })}>Sửa</button>
                    {k.trangThai === 'Đang áp dụng' && <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5 !text-red-800" onClick={() => setKet(k)}>Kết thúc</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></div>
      )}

      {form && <KmForm km={form.km} mon={mon} onClose={() => setForm(null)}
        onSaved={async (k, sua) => { setForm(null); setNotice({ kind: 'ok', text: `${sua ? 'Đã cập nhật' : 'Đã tạo'} "${k.ten}".` }); await tai(); }} />}

      {ket && (
        <Modal title={`Kết thúc "${ket.ten}"?`} onClose={() => setKet(null)}
          footer={(<>
            <button type="button" className="btn btn-outline" onClick={() => setKet(null)}>Giữ lại</button>
            <button type="button" className="btn btn-danger" disabled={busy} onClick={ketThuc}>{busy ? 'Đang xử lý...' : 'Kết thúc'}</button>
          </>)}>
          <p className="text-sm">Chương trình sẽ thôi được áp dụng cho hóa đơn mới ngay bây giờ. Hóa đơn đã lập giữ nguyên số tiền giảm. Có thể bật lại bằng cách sửa chương trình.</p>
        </Modal>
      )}
    </div>
  );
}

function KmForm({ km, mon, onClose, onSaved }) {
  const sua = !!km;
  const [f, setF] = useState({
    ten: km?.ten ?? '', hinhThuc: km?.hinhThuc ?? 'Phần trăm', giaTri: km?.giaTri ?? '', phamVi: km?.phamVi ?? 'Toàn hóa đơn', maMon: km?.maMon ? String(km.maMon) : '',
    donToiThieu: km?.donToiThieu ?? 0, giamToiDa: km?.giamToiDa ?? '', ngayBatDau: km?.ngayBatDau ?? homNay(), ngayKetThuc: km?.ngayKetThuc ?? congNgay(6),
    trangThai: km?.trangThai ?? 'Đang áp dụng',
  });
  const [loi, setLoi] = useState({});
  const [error, setError] = useState('');
  const [trung, setTrung] = useState(null);       // 4b: các chương trình trùng thời gian cùng đối tượng
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function luu(xacNhan = false) {
    setBusy(true); setLoi({}); setError(''); setTrung(null);
    try {
      const body = { ...f, maMon: f.phamVi === 'Theo món' ? f.maMon : null, xacNhan };
      const r = sua ? await api(`/thuc-don/khuyen-mai/${km.maKm}`, { method: 'PUT', body }) : await api('/thuc-don/khuyen-mai', { method: 'POST', body });
      onSaved(r.khuyenMai, sua);
    } catch (err) {
      if (err.code === 'TRUNG_KHUYEN_MAI') setTrung(err.data.trung);
      else if (err.data?.loi) setLoi(loiTruong(err));
      else setError(err.message);
      setBusy(false);
    }
  }

  const phanTram = f.hinhThuc === 'Phần trăm';
  return (
    <Modal title={sua ? `Sửa: ${km.ten}` : 'Tạo khuyến mãi'} wide onClose={onClose}
      footer={!trung && (<>
        <button type="button" className="btn btn-outline" onClick={onClose}>Hủy</button>
        <button type="submit" form="km-form" className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
      </>)}>
      <form id="km-form" onSubmit={(e) => { e.preventDefault(); luu(false); }} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Truong nhan="Tên chương trình" loi={loi.ten} className="sm:col-span-2"><input autoFocus className="input" value={f.ten} onChange={set('ten')} maxLength={120} /></Truong>
        <Truong nhan="Hình thức giảm" loi={loi.hinhThuc}><select className="input" value={f.hinhThuc} onChange={set('hinhThuc')}><option>Phần trăm</option><option>Số tiền</option></select></Truong>
        <Truong nhan={phanTram ? 'Mức giảm (%)' : 'Mức giảm (đồng)'} loi={loi.giaTri}><input className="input" type="number" min="0" step={phanTram ? '0.5' : '1000'} inputMode="decimal" value={f.giaTri} onChange={set('giaTri')} /></Truong>
        <Truong nhan="Áp dụng cho" loi={loi.phamVi}><select className="input" value={f.phamVi} onChange={set('phamVi')}><option>Toàn hóa đơn</option><option>Theo món</option></select></Truong>
        {f.phamVi === 'Theo món'
          ? <Truong nhan="Món được giảm" loi={loi.maMon}><select className="input" value={f.maMon} onChange={set('maMon')}><option value="">Chọn món...</option>{mon.map((m) => <option key={m.maMon} value={m.maMon}>{m.tenMon}</option>)}</select></Truong>
          : <span className="hidden sm:block" />}
        <Truong nhan="Đơn tối thiểu (đồng)" loi={loi.donToiThieu} goiY="0 nếu không yêu cầu"><input className="input" type="number" min="0" step="1000" inputMode="numeric" value={f.donToiThieu} onChange={set('donToiThieu')} /></Truong>
        {phanTram
          ? <Truong nhan="Giảm tối đa, đồng (không bắt buộc)" loi={loi.giamToiDa}><input className="input" type="number" min="0" step="1000" inputMode="numeric" value={f.giamToiDa} onChange={set('giamToiDa')} /></Truong>
          : <span className="hidden sm:block" />}
        <Truong nhan="Từ ngày" loi={loi.ngayBatDau}><input className="input" type="date" value={f.ngayBatDau} onChange={set('ngayBatDau')} /></Truong>
        <Truong nhan="Đến ngày" loi={loi.ngayKetThuc}><input className="input" type="date" value={f.ngayKetThuc} onChange={set('ngayKetThuc')} /></Truong>
        {sua && <Truong nhan="Trạng thái" loi={loi.trangThai}><select className="input" value={f.trangThai} onChange={set('trangThai')}><option>Đang áp dụng</option><option>Đã kết thúc</option></select></Truong>}
        <div className="sm:col-span-2"><Alert kind="error">{error}</Alert></div>

        {trung && (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:col-span-2">
            <p className="font-semibold">Trùng thời gian với chương trình đang áp dụng cho cùng đối tượng:</p>
            <ul className="mt-1 list-disc pl-5">{trung.map((t) => <li key={t.maKm}>{t.ten} ({ngayVi(t.ngayBatDau)} đến {ngayVi(t.ngayKetThuc)})</li>)}</ul>
            <p className="mt-2">Nếu vẫn lưu, mỗi hóa đơn chỉ áp dụng chương trình giảm nhiều nhất.</p>
            <div className="mt-3 flex gap-2">
              <button type="button" className="btn btn-outline" onClick={() => setTrung(null)}>Quay lại chỉnh</button>
              <button type="button" className="btn btn-accent" disabled={busy} onClick={() => luu(true)}>Vẫn lưu</button>
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}
