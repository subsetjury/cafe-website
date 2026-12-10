import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { soLuong } from '../../lib/format.js';
import Alert from '../../components/Alert.jsx';
import { PageHeader } from '../../components/ui.jsx';

const chuanHoa = (rows) => JSON.stringify(rows.map((r) => [Number(r.maNvl) || null, Number(r.soLuong) || null]));

// UC11 – Thiết lập định mức nguyên vật liệu cho từng khẩu phần
export default function DinhMuc() {
  const [nhom, setNhom] = useState(null);           // null: đang tải
  const [nvl, setNvl] = useState([]);               // nguyên vật liệu đang sử dụng
  const [q, setQ] = useState('');
  const [dm, setDm] = useState(null);               // khẩu phần đang sửa (từ server)
  const [rows, setRows] = useState([]);             // các dòng đang sửa: { maNvl, soLuong }
  const [goc, setGoc] = useState('[]');
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const taiDs = useCallback(async () => setNhom((await api('/kho/dinh-muc')).nhom), []);
  useEffect(() => {
    Promise.all([taiDs(), api('/kho/nguyen-vat-lieu').then((d) => setNvl(d.nvl))]).catch((e) => { setNhom([]); setNotice({ kind: 'error', text: e.message }); });
  }, [taiDs]);

  const daSua = dm && chuanHoa(rows) !== goc;

  function nap(d) {
    setDm(d);
    const r = d.dong.map((x) => ({ maNvl: String(x.maNvl), soLuong: String(x.soLuong) }));
    setRows(r);
    setGoc(chuanHoa(r));
  }

  async function chon(maKp) {
    if (daSua && !window.confirm('Định mức đang sửa chưa được lưu. Bỏ các thay đổi này?')) return;
    setNotice(null);
    try { nap((await api(`/kho/dinh-muc/${maKp}`)).dinhMuc); } catch (e) { setNotice({ kind: 'error', text: e.message }); }
  }

  // Thông tin nguyên liệu: lấy từ danh mục đang dùng, hoặc từ chính dòng định mức (nguyên liệu đã ngừng)
  const thongTin = useMemo(() => {
    const m = new Map(nvl.map((n) => [String(n.maNvl), { ten: n.ten, donVi: n.donVi, ton: n.ton, ngung: false }]));
    for (const d of dm?.dong ?? []) if (!m.has(String(d.maNvl))) m.set(String(d.maNvl), { ten: d.ten, donVi: d.donVi, ton: d.ton, ngung: d.ngung });
    return m;
  }, [nvl, dm]);

  const setRow = (i, patch) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function luu() {
    setNotice(null);
    for (const r of rows) {
      if (!r.maNvl) return setNotice({ kind: 'error', text: 'Có dòng chưa chọn nguyên vật liệu.' });
      if (!(Number(r.soLuong) > 0)) return setNotice({ kind: 'error', text: 'Số lượng định mức phải lớn hơn 0.' }); // 5a
    }
    setBusy(true);
    try {
      const r = await api(`/kho/dinh-muc/${dm.maKp}`, { method: 'PUT', body: { dong: rows.map((x) => ({ maNvl: Number(x.maNvl), soLuong: Number(x.soLuong) })) } });
      nap(r.dinhMuc);
      setNotice({ kind: 'ok', text: `Đã lưu định mức của ${r.dinhMuc.tenMon} (${r.dinhMuc.tenKp}). Áp dụng cho các lần bán sau.` });
      await taiDs();
    } catch (e) {
      setNotice({ kind: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  }

  const key = q.trim().toLowerCase();
  const hienThi = (nhom ?? []).map((g) => ({ ...g, mon: g.mon.filter((m) => !key || m.tenMon.toLowerCase().includes(key)) })).filter((g) => g.mon.length);
  const chuaCo = (nhom ?? []).flatMap((g) => g.mon.flatMap((m) => m.khauPhan)).filter((k) => k.soNvl === 0).length;

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Định mức"
        subtitle="Lượng nguyên vật liệu cần cho một khẩu phần. Hệ thống dựa vào đây để kiểm tra tồn kho khi gọi món và tự trừ kho khi xác nhận hóa đơn."
      />
      {chuaCo > 0 && (
        <p className="mt-3 flex items-center gap-2 text-sm text-amber-800">
          <AlertTriangle size={16} aria-hidden="true" /> {chuaCo} khẩu phần chưa có định mức: khi bán sẽ không kiểm tra và không trừ nguyên liệu.
        </p>
      )}

      <div className="mt-5 lg:grid lg:grid-cols-[19rem_1fr] lg:items-start lg:gap-6">
        <aside className="card p-4" aria-label="Danh sách món">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
            <input type="search" className="input !pl-10" placeholder="Tìm món..." aria-label="Tìm món" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {nhom === null && <p className="mt-4 text-sm text-mute">Đang tải...</p>}
          {nhom?.length === 0 && !notice && (
            <p className="mt-4 text-sm text-mute">Chưa có món nào. Hãy nhờ quản lý tạo món ở mục Quản lý món (UC13) trước.</p>
          )}
          <div className="mt-4 max-h-[60vh] space-y-4 overflow-y-auto pr-1">
            {hienThi.map((g) => (
              <section key={g.maNhom}>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-mute">{g.tenNhom}</h2>
                <ul className="mt-1.5 space-y-2">
                  {g.mon.map((m) => (
                    <li key={m.maMon}>
                      <p className={`text-sm font-semibold ${m.dangBan ? 'text-espresso' : 'text-mute'}`}>{m.tenMon}{m.dangBan ? '' : ' (ngừng bán)'}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {m.khauPhan.map((k) => (
                          <button
                            key={k.maKp} type="button" onClick={() => chon(k.maKp)} aria-pressed={dm?.maKp === k.maKp}
                            title={k.soNvl ? `${k.soNvl} nguyên vật liệu` : 'Chưa có định mức'}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition motion-reduce:transition-none ${dm?.maKp === k.maKp ? 'border-espresso bg-espresso text-white' : 'border-line bg-white hover:border-brass/60'}`}
                          >
                            {k.tenKp}
                            <span className={`h-1.5 w-1.5 rounded-full ${k.soNvl ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden="true" />
                            <span className="sr-only">{k.soNvl ? `${k.soNvl} nguyên liệu` : 'chưa có định mức'}</span>
                          </button>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {nhom && nhom.length > 0 && hienThi.length === 0 && <p className="text-sm text-mute">Không tìm thấy món.</p>}
          </div>
          <p className="mt-4 flex items-center gap-3 border-t border-line pt-3 text-xs text-mute">
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />Đã có định mức</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />Chưa có</span>
          </p>
        </aside>

        <section className="mt-6 lg:mt-0" aria-label="Chỉnh sửa định mức">
          <div className="mb-3"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>
          {!dm && (
            <div className="card px-8 py-14 text-center text-sm text-mute">Chọn một khẩu phần ở bên trái để xem và sửa định mức.</div>
          )}
          {dm && (
            <div className="card p-6">
              <h2 className="text-xl font-bold text-espresso">{dm.tenMon} <span className="text-mute">({dm.tenKp})</span></h2>
              <p className="mt-1 text-xs text-mute">Số lượng tính cho 1 khẩu phần, theo đơn vị của nguyên vật liệu (ví dụ 0,018 kg cà phê).</p>

              <ul className="mt-5 space-y-3">
                {rows.map((r, i) => {
                  const tt = thongTin.get(r.maNvl);
                  const daDung = new Set(rows.filter((_, j) => j !== i).map((x) => x.maNvl));
                  return (
                    <li key={i} className="grid grid-cols-[1fr_8rem_auto] items-end gap-3 sm:grid-cols-[1fr_9rem_3.5rem_auto]">
                      <label className="block">
                        <span className="mb-1 block text-xs font-semibold text-mute">Nguyên vật liệu</span>
                        <select className="input" value={r.maNvl} onChange={(e) => setRow(i, { maNvl: e.target.value })}>
                          <option value="">Chọn...</option>
                          {[...thongTin].filter(([id, t]) => !daDung.has(id) && (!t.ngung || id === r.maNvl)).map(([id, t]) => (
                            <option key={id} value={id}>{t.ten}{t.ngung ? ' (ngừng sử dụng)' : ''}</option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-xs font-semibold text-mute">Số lượng</span>
                        <input type="number" min="0" step="any" inputMode="decimal" className="input" value={r.soLuong} onChange={(e) => setRow(i, { soLuong: e.target.value })} />
                      </label>
                      <span className="hidden pb-2.5 text-sm text-mute sm:block">{tt?.donVi ?? ''}</span>
                      <button type="button" aria-label="Bỏ nguyên vật liệu này" className="mb-1 rounded-lg p-2 text-mute hover:bg-red-50 hover:text-red-700" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}>
                        <Trash2 size={17} />
                      </button>
                      {tt && <p className="col-span-full -mt-1 text-xs text-mute">Tồn hiện tại: {soLuong(tt.ton)} {tt.donVi}{tt.ton > 0 && Number(r.soLuong) > 0 ? `, đủ cho khoảng ${Math.floor(tt.ton / Number(r.soLuong))} khẩu phần` : ''}</p>}
                    </li>
                  );
                })}
              </ul>

              {rows.length === 0 && (
                <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  Khẩu phần chưa có nguyên vật liệu nào: khi bán, hệ thống sẽ không kiểm tra và không trừ kho.
                </p>
              )}

              <button type="button" className="btn btn-outline mt-4" onClick={() => setRows((x) => [...x, { maNvl: '', soLuong: '' }])}>
                <Plus size={16} aria-hidden="true" /> Thêm nguyên vật liệu
              </button>

              <div className="mt-6 flex items-center justify-end gap-3 border-t border-line pt-4">
                {daSua && <span className="mr-auto text-xs font-semibold text-amber-800">Có thay đổi chưa lưu</span>}
                <button type="button" className="btn btn-outline" disabled={!daSua || busy} onClick={() => { nap(dm); setNotice(null); }}>Hoàn tác</button>
                <button type="button" className="btn btn-primary" disabled={!daSua || busy} onClick={luu}>{busy ? 'Đang lưu...' : 'Lưu định mức'}</button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
