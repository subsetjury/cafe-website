import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { ngayVi, congNgayStr } from '../../lib/format.js';
import Alert from '../../components/Alert.jsx';
import Badge from '../../components/Badge.jsx';
import Modal from '../../components/Modal.jsx';
import { PageHeader } from '../../components/ui.jsx';

// UC18 – Phân ca làm việc theo tuần
export default function PhanCa() {
  const [tuNgay, setTuNgay] = useState('');           // '' = tuần hiện tại
  const [lich, setLich] = useState(null);
  const [notice, setNotice] = useState(null);
  const [them, setThem] = useState(null);             // { ca, ngay } khi mở hộp thoại phân ca
  const [chonSaoChep, setChonSaoChep] = useState(false);
  const [ketQuaSaoChep, setKetQuaSaoChep] = useState(null);
  const [busy, setBusy] = useState(false);

  const tai = useCallback(async () => setLich(await api(`/nhan-su/phan-ca${tuNgay ? `?tuNgay=${tuNgay}` : ''}`)), [tuNgay]);
  useEffect(() => { tai().catch((e) => setNotice({ kind: 'error', text: e.message })); }, [tai]);

  const dichTuan = (n) => lich && setTuNgay(congNgayStr(lich.tuNgay, 7 * n));

  async function go(p) {
    try {
      const r = await api(`/nhan-su/phan-ca/${p.maPc}`, { method: 'DELETE' });
      setNotice({ kind: r.canhBao ? 'info' : 'ok', text: `Đã gỡ ${p.hoTen} khỏi ca.${r.canhBao ? ` ${r.canhBao}.` : ''}` });
      await tai();
    } catch (e) { setNotice({ kind: 'error', text: e.message }); }
  }

  async function saoChep() {
    setBusy(true);
    try {
      const r = await api('/nhan-su/phan-ca/sao-chep', { method: 'POST', body: { tuNgay: lich.tuNgay } });
      setKetQuaSaoChep(r);
      setNotice({ kind: 'ok', text: `Đã thêm ${r.daTao} ca từ tuần trước${r.boQua.length ? `, bỏ qua ${r.boQua.length} ca` : ''}.` });
      await tai();
    } catch (e) { setNotice({ kind: 'error', text: e.message }); } finally { setBusy(false); setChonSaoChep(false); }
  }

  if (!lich) return <div className="max-w-6xl"><PageHeader title="Phân ca làm việc" /><div className="mt-4"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>{!notice && <p className="mt-6 text-sm text-mute">Đang tải lịch...</p>}</div>;

  const tenCa = (maCa) => lich.ca.find((c) => c.maCa === maCa);
  const thuCua = (ngay) => lich.ngay.find((d) => d.ngay === ngay);

  return (
    <div className="max-w-7xl">
      <PageHeader
        title="Phân ca làm việc"
        subtitle={`Tuần ${ngayVi(lich.tuNgay)} đến ${ngayVi(lich.denNgay)}. Mỗi nhân viên làm tối đa ${lich.gioiHan.ngay} giờ một ngày và ${lich.gioiHan.tuan} giờ một tuần.`}
        actions={<button type="button" className="btn btn-outline" onClick={() => setChonSaoChep(true)}>Sao chép từ tuần trước</button>}
      />

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-outline !px-3" aria-label="Tuần trước" onClick={() => dichTuan(-1)}><ChevronLeft size={18} aria-hidden="true" /></button>
        <button type="button" className="btn btn-outline" onClick={() => setTuNgay('')}>Tuần này</button>
        <button type="button" className="btn btn-outline !px-3" aria-label="Tuần sau" onClick={() => dichTuan(1)}><ChevronRight size={18} aria-hidden="true" /></button>
        <label className="ml-2 flex items-center gap-2 text-sm text-mute">Đi tới ngày
          <input type="date" className="input !w-auto" value={lich.tuNgay} onChange={(e) => e.target.value && setTuNgay(e.target.value)} />
        </label>
      </div>

      <div className="mt-4 space-y-2">
        <Alert kind={notice?.kind}>{notice?.text}</Alert>
        {lich.thieu.length > 0 && (
          <p className="flex items-center gap-2 text-sm text-amber-800"><AlertTriangle size={16} aria-hidden="true" /> {lich.thieu.length} ca trong tuần chưa đủ số nhân viên tối thiểu (đánh dấu "Thiếu" bên dưới).</p>
        )}
      </div>

      <div className="card mt-4 overflow-x-auto">
        <table className="w-full min-w-[60rem] table-fixed border-collapse text-sm">
          <thead>
            <tr className="bg-paper text-xs">
              <th scope="col" className="w-28 px-3 py-3 text-left font-semibold uppercase tracking-wide text-mute">Ca</th>
              {lich.ngay.map((d) => (
                <th key={d.ngay} scope="col" className={`px-2 py-3 text-center font-semibold ${d.ngay === lich.homNay ? 'bg-brass-soft/60 text-espresso' : 'text-ink'}`}>
                  {d.thu}<span className="block font-normal text-mute">{ngayVi(d.ngay).slice(0, 5)}{d.ngay === lich.homNay ? ', hôm nay' : ''}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {lich.ca.map((c) => (
              <tr key={c.maCa} className="align-top">
                <th scope="row" className="px-3 py-3 text-left">
                  <span className="block font-bold text-espresso">{c.tenCa}</span>
                  <span className="block text-xs font-normal text-mute">{c.gioBatDau} đến {c.gioKetThuc}</span>
                  <span className="block text-xs font-normal text-mute">Tối thiểu {c.soNvToiThieu}</span>
                </th>
                {lich.ngay.map((d) => {
                  const ds = lich.phanCa.filter((p) => p.ngay === d.ngay && p.maCa === c.maCa);
                  const qua = d.ngay < lich.homNay;
                  const thieu = lich.thieu.find((t) => t.ngay === d.ngay && t.maCa === c.maCa);
                  return (
                    <td key={d.ngay} className={`border-l border-line px-2 py-2 ${qua ? 'bg-stone-50 text-mute' : ''} ${d.ngay === lich.homNay ? 'bg-brass-soft/20' : ''}`}>
                      <ul className="space-y-1">
                        {ds.map((p) => (
                          <li key={p.maPc} className="flex items-center justify-between gap-1 rounded-lg bg-paper px-2 py-1 text-xs">
                            <span className="truncate" title={`${p.hoTen} (${p.chucVu})`}>{p.hoTen}</span>
                            {!qua && <button type="button" aria-label={`Gỡ ${p.hoTen} khỏi ca ${c.tenCa} ${d.thu}`} className="shrink-0 rounded p-0.5 text-mute hover:bg-red-50 hover:text-red-700" onClick={() => go(p)}><X size={14} /></button>}
                          </li>
                        ))}
                      </ul>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {thieu && <Badge tone="warn">Thiếu {thieu.can - thieu.co}</Badge>}
                        {!qua && (
                          <button type="button" aria-label={`Thêm nhân viên vào ca ${c.tenCa} ${d.thu}`} className="rounded-lg border border-dashed border-line p-1 text-mute hover:border-brass hover:text-espresso" onClick={() => setThem({ ca: c, ngay: d.ngay })}>
                            <Plus size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {ketQuaSaoChep && ketQuaSaoChep.boQua.length > 0 && (
        <details className="card mt-4 p-4 text-sm" open>
          <summary className="cursor-pointer font-semibold text-espresso">{ketQuaSaoChep.boQua.length} ca được bỏ qua khi sao chép</summary>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-mute">
            {ketQuaSaoChep.boQua.map((b, i) => <li key={i}>{b.hoTen}, {ngayVi(b.ngay).slice(0, 5)}: {b.lyDo}</li>)}
          </ul>
        </details>
      )}

      <h2 className="mt-8 text-lg font-bold text-espresso">Giờ làm trong tuần</h2>
      <ul className="card mt-3 divide-y divide-line text-sm">
        {[...lich.nhanVien].sort((a, b) => b.gioTuan - a.gioTuan).map((n) => (
          <li key={n.maNv} className="flex items-center gap-4 px-4 py-2.5">
            <span className="w-48 shrink-0"><span className="font-medium">{n.hoTen}</span><span className="block text-xs text-mute">{n.chucVu}</span></span>
            <span className="h-2 flex-1 rounded-full bg-line" aria-hidden="true"><span className={`block h-2 rounded-full ${n.gioTuan >= lich.gioiHan.tuan ? 'bg-red-500' : n.gioTuan >= lich.gioiHan.tuan * 0.8 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min((n.gioTuan / lich.gioiHan.tuan) * 100, 100)}%` }} /></span>
            <span className="w-24 shrink-0 text-right tabular-nums">{n.gioTuan} giờ</span>
          </li>
        ))}
      </ul>

      {them && <ThemCa them={them} lich={lich} thuCua={thuCua} onClose={() => setThem(null)}
        onDone={async (r, hoTen) => { setThem(null); setNotice({ kind: r.canhBao ? 'info' : 'ok', text: `Đã phân ${hoTen} vào ca ${them.ca.tenCa}.${r.canhBao ? ` ${r.canhBao}.` : ''}` }); await tai(); }} />}

      {chonSaoChep && (
        <Modal title="Sao chép lịch từ tuần trước?" onClose={() => setChonSaoChep(false)}
          footer={(<>
            <button type="button" className="btn btn-outline" onClick={() => setChonSaoChep(false)}>Hủy</button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={saoChep}>{busy ? 'Đang sao chép...' : 'Sao chép'}</button>
          </>)}>
          <p className="text-sm">Các ca của tuần {ngayVi(congNgayStr(lich.tuNgay, -7))} sẽ được thêm vào tuần này, chỉ từ hôm nay trở đi. Ca đã có sẵn, nhân viên đã nghỉ việc hoặc ca vượt giới hạn giờ sẽ được bỏ qua và liệt kê lại.</p>
        </Modal>
      )}
    </div>
  );
}

function ThemCa({ them, lich, thuCua, onClose, onDone }) {
  const [maNv, setMaNv] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const daCo = new Set(lich.phanCa.filter((p) => p.ngay === them.ngay && p.maCa === them.ca.maCa).map((p) => p.maNv));
  const ung = lich.nhanVien.filter((n) => !daCo.has(n.maNv));

  async function luu() {
    setBusy(true); setError('');
    try {
      const r = await api('/nhan-su/phan-ca', { method: 'POST', body: { maNv: Number(maNv), maCa: them.ca.maCa, ngay: them.ngay } });
      onDone(r, lich.nhanVien.find((n) => String(n.maNv) === String(maNv)).hoTen);
    } catch (e) { setError(e.message); setBusy(false); }                                      // 3a: trùng ca, vượt giờ
  }
  return (
    <Modal title={`Phân ca ${them.ca.tenCa}, ${thuCua(them.ngay).thu} ${ngayVi(them.ngay).slice(0, 5)}`} onClose={onClose}
      footer={(<>
        <button type="button" className="btn btn-outline" onClick={onClose}>Hủy</button>
        <button type="button" className="btn btn-primary" disabled={busy || !maNv} onClick={luu}>{busy ? 'Đang lưu...' : 'Phân ca'}</button>
      </>)}>
      <div className="space-y-3 text-sm">
        <label className="block"><span className="mb-1 block font-semibold text-espresso">Nhân viên</span>
          <select autoFocus className="input" value={maNv} onChange={(e) => { setMaNv(e.target.value); setError(''); }}>
            <option value="">Chọn nhân viên...</option>
            {ung.map((n) => <option key={n.maNv} value={n.maNv}>{n.hoTen} ({n.chucVu}), {n.gioTuan} giờ tuần này</option>)}
          </select>
        </label>
        <p className="text-xs text-mute">Ca {them.ca.tenCa}: {them.ca.gioBatDau} đến {them.ca.gioKetThuc}. Hiện có {daCo.size} nhân viên, tối thiểu {them.ca.soNvToiThieu}.</p>
        <Alert kind="error">{error}</Alert>
      </div>
    </Modal>
  );
}
