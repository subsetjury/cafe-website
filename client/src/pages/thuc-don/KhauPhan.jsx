import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { api } from '../../lib/api.js';
import { loiTruong } from '../../lib/loi.js';
import { vnd } from '../../lib/format.js';
import Alert from '../../components/Alert.jsx';
import Badge from '../../components/Badge.jsx';
import Modal from '../../components/Modal.jsx';
import Truong from '../../components/Truong.jsx';
import { PageHeader } from '../../components/ui.jsx';

const TH = 'bg-paper text-left text-xs font-semibold uppercase tracking-wide text-mute';

// UC14 – Quản lý khẩu phần của từng món
export default function KhauPhan() {
  const [params, setParams] = useSearchParams();
  const maMon = params.get('mon');
  const [ds, setDs] = useState(null);           // danh sách món để chọn
  const [q, setQ] = useState('');
  const [ct, setCt] = useState(null);           // { mon, khauPhan } của món đang chọn
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(null);       // { kp } khi mở hộp thoại
  const [xoa, setXoa] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api('/thuc-don/mon').then((d) => setDs(d.mon)).catch((e) => setNotice({ kind: 'error', text: e.message })); }, []);
  const taiCt = useCallback(async () => {
    if (!maMon) { setCt(null); return; }
    try { setCt(await api(`/thuc-don/mon/${maMon}/khau-phan`)); } catch (e) { setCt(null); setNotice({ kind: 'error', text: e.message }); }
  }, [maMon]);
  useEffect(() => { taiCt(); }, [taiCt]);

  const hienThi = (ds ?? []).filter((m) => !q.trim() || m.tenMon.toLowerCase().includes(q.trim().toLowerCase()));

  async function xacNhanXoa() {
    setBusy(true);
    try {
      const r = await api(`/thuc-don/khau-phan/${xoa.kp.maKp}`, { method: 'DELETE' });
      setXoa(null); setNotice({ kind: 'ok', text: r.message }); await taiCt();
    } catch (e) { setXoa((x) => ({ ...x, loi: e.message })); } finally { setBusy(false); }                  // 4b
  }

  return (
    <div className="max-w-6xl">
      <PageHeader title="Khẩu phần" subtitle="Các cỡ phục vụ của mỗi món (S, M, L hoặc một phần). Mỗi khẩu phần có giá và định mức nguyên liệu riêng." />
      <div className="mt-5 lg:grid lg:grid-cols-[19rem_1fr] lg:items-start lg:gap-6">
        <aside className="card p-4" aria-label="Danh sách món">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
            <input type="search" className="input !pl-10" placeholder="Tìm món..." aria-label="Tìm món" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <ul className="mt-3 max-h-[60vh] divide-y divide-line overflow-y-auto text-sm">
            {hienThi.map((m) => (
              <li key={m.maMon}>
                <button type="button" aria-current={String(m.maMon) === maMon} onClick={() => { setNotice(null); setParams({ mon: String(m.maMon) }); }}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-paper ${String(m.maMon) === maMon ? 'bg-brass-soft/50' : ''}`}>
                  <span className={`font-medium ${m.trangThai === 'Ngừng bán' ? 'text-mute' : ''}`}>{m.tenMon}</span>
                  <span className="text-xs text-mute">{m.soKhauPhan}</span>
                </button>
              </li>
            ))}
            {ds && hienThi.length === 0 && <li className="px-3 py-6 text-center text-mute">Không tìm thấy món.</li>}
          </ul>
        </aside>

        <section className="mt-6 lg:mt-0" aria-label="Khẩu phần của món">
          <div className="mb-3"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>
          {!ct && <div className="card px-8 py-14 text-center text-sm text-mute">Chọn một món ở bên trái để quản lý khẩu phần.</div>}
          {ct && (
            <div className="card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-espresso">{ct.mon.tenMon}</h2>
                  <p className="text-sm text-mute">{ct.mon.tenNhom}, <Badge tone={ct.mon.trangThai === 'Đang bán' ? 'ok' : 'mute'}>{ct.mon.trangThai}</Badge></p>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => setForm({ kp: null })}><Plus size={16} aria-hidden="true" /> Thêm khẩu phần</button>
              </div>

              {ct.khauPhan.length === 0 ? (
                <p className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Món này chưa có khẩu phần nào nên chưa bán được. Hãy thêm ít nhất một khẩu phần kèm giá.</p>
              ) : (
                <div className="mt-5 overflow-hidden rounded-xl border border-line"><div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className={TH}>
                      <th className="px-4 py-2.5">Khẩu phần</th><th className="px-3 py-2.5">Quy cách</th><th className="px-3 py-2.5 text-right">Giá bán</th>
                      <th className="px-3 py-2.5">Định mức</th><th className="px-4 py-2.5"><span className="sr-only">Thao tác</span></th>
                    </tr></thead>
                    <tbody className="divide-y divide-line">
                      {ct.khauPhan.map((k) => (
                        <tr key={k.maKp}>
                          <td className="px-4 py-2.5 font-semibold">{k.tenKp}</td>
                          <td className="px-3 py-2.5 text-mute">{k.quyCach ?? '-'}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {k.gia ? vnd(k.gia) : <Link to={`/thuc-don/gia-ban?kp=${k.maKp}`} className="font-semibold text-amber-800 underline underline-offset-4">Chưa có giá</Link>}
                          </td>
                          <td className="px-3 py-2.5">{k.soNguyenLieu > 0 ? <Badge tone="ok">{k.soNguyenLieu} nguyên liệu</Badge> : <Badge tone="warn">Chưa có</Badge>}</td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right">
                            <Link to={`/thuc-don/gia-ban?kp=${k.maKp}`} className="btn btn-outline !px-3 !py-1.5">Đổi giá</Link>
                            <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5" onClick={() => setForm({ kp: k })}>Sửa</button>
                            <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5 !text-red-800" onClick={() => setXoa({ kp: k, loi: null })}>Xóa</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div></div>
              )}
              <p className="mt-3 text-xs text-mute">Định mức nguyên liệu của khẩu phần được thiết lập ở mục Định mức của bộ phận kho.</p>
            </div>
          )}
        </section>
      </div>

      {form && ct && <KpForm maMon={ct.mon.maMon} kp={form.kp} onClose={() => setForm(null)}
        onSaved={async (sua, ten) => { setForm(null); setNotice({ kind: 'ok', text: `${sua ? 'Đã cập nhật' : 'Đã thêm'} khẩu phần "${ten}".` }); await taiCt(); setDs((await api('/thuc-don/mon')).mon); }} />}

      {xoa && (
        <Modal title={`Xóa khẩu phần "${xoa.kp.tenKp}"?`} onClose={() => setXoa(null)}
          footer={(<>
            <button type="button" className="btn btn-outline" onClick={() => setXoa(null)}>Đóng</button>
            {!xoa.loi && <button type="button" className="btn btn-danger" disabled={busy} onClick={xacNhanXoa}>{busy ? 'Đang xóa...' : 'Xóa'}</button>}
          </>)}>
          {!xoa.loi && <p className="text-sm">Giá bán và định mức của khẩu phần này cũng bị xóa. Khẩu phần đã có trong hóa đơn thì không xóa được.</p>}
          <Alert kind="error">{xoa.loi}</Alert>
        </Modal>
      )}
    </div>
  );
}

function KpForm({ maMon, kp, onClose, onSaved }) {
  const sua = !!kp;
  const [f, setF] = useState({ tenKp: kp?.tenKp ?? '', quyCach: kp?.quyCach ?? '', gia: '' });
  const [loi, setLoi] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function luu(e) {
    e.preventDefault();
    setBusy(true); setLoi({}); setError('');
    try {
      if (sua) await api(`/thuc-don/khau-phan/${kp.maKp}`, { method: 'PUT', body: { tenKp: f.tenKp, quyCach: f.quyCach } });
      else await api(`/thuc-don/mon/${maMon}/khau-phan`, { method: 'POST', body: { tenKp: f.tenKp, quyCach: f.quyCach, gia: f.gia === '' ? undefined : f.gia } });
      onSaved(sua, f.tenKp.trim());
    } catch (err) {
      if (err.data?.loi) setLoi(loiTruong(err)); else setError(err.message);                 // 4a: trùng khẩu phần
      setBusy(false);
    }
  }
  return (
    <Modal title={sua ? `Sửa khẩu phần ${kp.tenKp}` : 'Thêm khẩu phần'} onClose={onClose}
      footer={(<>
        <button type="button" className="btn btn-outline" onClick={onClose}>Hủy</button>
        <button type="submit" form="kp-form" className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
      </>)}>
      <form id="kp-form" onSubmit={luu} className="space-y-4" noValidate>
        <Truong nhan="Tên khẩu phần" loi={loi.tenKp}>
          <input autoFocus className="input" list="kp-goi-y" value={f.tenKp} onChange={set('tenKp')} maxLength={20} placeholder="S, M, L hoặc Phần" />
          <datalist id="kp-goi-y"><option value="S" /><option value="M" /><option value="L" /><option value="Phần" /></datalist>
        </Truong>
        <Truong nhan="Quy cách (không bắt buộc)" loi={loi.quyCach}><input className="input" value={f.quyCach} onChange={set('quyCach')} maxLength={50} placeholder="Ví dụ: Ly 360ml" /></Truong>
        {!sua && <Truong nhan="Giá bán ban đầu, đồng (không bắt buộc)" loi={loi.gia} goiY="Áp dụng từ hôm nay. Các lần đổi giá sau dùng mục Cập nhật giá bán."><input className="input" type="number" min="0" step="1000" inputMode="numeric" value={f.gia} onChange={set('gia')} /></Truong>}
        <Alert kind="error">{error}</Alert>
      </form>
    </Modal>
  );
}
