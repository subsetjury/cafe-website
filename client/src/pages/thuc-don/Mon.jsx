import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, SearchX } from 'lucide-react';
import { api } from '../../lib/api.js';
import { loiTruong } from '../../lib/loi.js';
import Alert from '../../components/Alert.jsx';
import Badge from '../../components/Badge.jsx';
import Modal from '../../components/Modal.jsx';
import Truong from '../../components/Truong.jsx';
import { PageHeader } from '../../components/ui.jsx';

const TH = 'bg-paper text-left text-xs font-semibold uppercase tracking-wide text-mute';

// UC13 – Quản lý món
export default function Mon() {
  const [data, setData] = useState({ mon: [], nhom: [], phongCach: [] });
  const [q, setQ] = useState('');
  const [nhom, setNhom] = useState('');
  const [trangThai, setTrangThai] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(null);       // { mon } khi mở hộp thoại (mon = null là thêm mới)
  const [xoa, setXoa] = useState(null);         // { mon, loi }
  const [busy, setBusy] = useState(false);

  const tai = useCallback(async () => setData(await api(`/thuc-don/mon?${new URLSearchParams({ q, nhom, trangThai })}`)), [q, nhom, trangThai]);
  useEffect(() => {
    const t = setTimeout(() => { tai().catch((e) => setNotice({ kind: 'error', text: e.message })).finally(() => setLoading(false)); }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [tai, q]);

  async function doiTrangThai(m, tt) {
    try {
      await api(`/thuc-don/mon/${m.maMon}/trang-thai`, { method: 'POST', body: { trangThai: tt } });
      setNotice({ kind: 'ok', text: `"${m.tenMon}" ${tt === 'Ngừng bán' ? 'đã ngừng bán, không còn xuất hiện khi gọi món' : 'đã bán trở lại'}.` });
      await tai();
    } catch (e) { setNotice({ kind: 'error', text: e.message }); }
  }

  async function xacNhanXoa() {
    setBusy(true);
    try {
      const r = await api(`/thuc-don/mon/${xoa.mon.maMon}`, { method: 'DELETE' });
      setXoa(null); setNotice({ kind: 'ok', text: r.message }); await tai();
    } catch (e) {
      setXoa((x) => ({ ...x, loi: { text: e.message, ngungBan: e.data?.goiY === 'ngung-ban' } }));   // 4b
    } finally { setBusy(false); }
  }

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Quản lý món"
        subtitle="Thêm, sửa, ngừng bán hoặc xóa món trong thực đơn. Khẩu phần và giá bán được quản lý ở hai mục riêng."
        actions={<button type="button" className="btn btn-primary" onClick={() => setForm({ mon: null })}><Plus size={16} aria-hidden="true" /> Thêm món</button>}
      />

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
          <input type="search" className="input !pl-10" placeholder="Tìm món..." aria-label="Tìm món" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input !w-auto" aria-label="Lọc theo nhóm" value={nhom} onChange={(e) => setNhom(e.target.value)}>
          <option value="">Tất cả nhóm</option>
          {data.nhom.map((n) => <option key={n.maNhom} value={n.maNhom}>{n.tenNhom}</option>)}
        </select>
        <select className="input !w-auto" aria-label="Lọc theo trạng thái" value={trangThai} onChange={(e) => setTrangThai(e.target.value)}>
          <option value="">Mọi trạng thái</option><option>Đang bán</option><option>Ngừng bán</option>
        </select>
      </div>
      <div className="mt-4"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>

      {loading && <p className="mt-6 text-sm text-mute">Đang tải thực đơn...</p>}
      {!loading && data.mon.length === 0 && (
        <div className="card mt-5 px-8 py-12 text-center"><SearchX size={34} className="mx-auto text-brass" aria-hidden="true" /><p className="mt-3 font-semibold text-espresso">Không tìm thấy món phù hợp</p></div>
      )}
      {data.mon.length > 0 && (
        <div className="card mt-5 overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className={TH}>
              <th className="px-5 py-3">Món</th><th className="px-3 py-3">Nhóm</th><th className="px-3 py-3">Phong cách</th>
              <th className="px-3 py-3">Khẩu phần</th><th className="px-3 py-3">Trạng thái</th><th className="px-5 py-3"><span className="sr-only">Thao tác</span></th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {data.mon.map((m) => (
                <tr key={m.maMon} className={m.trangThai === 'Ngừng bán' ? 'text-mute' : ''}>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      {m.hinhAnh
                        ? <img src={m.hinhAnh} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                        : <span className="h-12 w-12 shrink-0 rounded-xl bg-paper" aria-hidden="true" />}
                      <span className="min-w-0"><span className="block font-semibold">{m.tenMon}</span><span className="block max-w-xs truncate text-xs text-mute">{m.moTa}</span></span>
                    </div>
                  </td>
                  <td className="px-3 py-3">{m.tenNhom}</td>
                  <td className="px-3 py-3">{m.phongCach ?? '-'}</td>
                  <td className="px-3 py-3">
                    {m.soKhauPhan === 0
                      ? <Link to={`/thuc-don/khau-phan?mon=${m.maMon}`} className="font-semibold text-amber-800 underline underline-offset-4">Chưa có, thêm ngay</Link>
                      : <Link to={`/thuc-don/khau-phan?mon=${m.maMon}`} className="underline underline-offset-4">{m.soKhauPhan} khẩu phần</Link>}
                  </td>
                  <td className="px-3 py-3"><Badge tone={m.trangThai === 'Đang bán' ? 'ok' : 'mute'}>{m.trangThai}</Badge></td>
                  <td className="whitespace-nowrap px-5 py-3 text-right">
                    <button type="button" className="btn btn-outline !px-3 !py-1.5" onClick={() => doiTrangThai(m, m.trangThai === 'Đang bán' ? 'Ngừng bán' : 'Đang bán')}>{m.trangThai === 'Đang bán' ? 'Ngừng bán' : 'Bán lại'}</button>
                    <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5" onClick={() => setForm({ mon: m })}>Sửa</button>
                    <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5 !text-red-800" onClick={() => setXoa({ mon: m, loi: null })}>Xóa</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></div>
      )}

      {form && <MonForm mon={form.mon} nhom={data.nhom} phongCach={data.phongCach} onClose={() => setForm(null)}
        onSaved={async (m, sua) => { setForm(null); setNotice({ kind: 'ok', text: `${sua ? 'Đã cập nhật' : 'Đã thêm'} món "${m.tenMon}".` }); await tai(); }}
        onNhomMoi={tai} />}

      {xoa && (
        <Modal title={`Xóa món "${xoa.mon.tenMon}"?`} onClose={() => setXoa(null)}
          footer={(<>
            <button type="button" className="btn btn-outline" onClick={() => setXoa(null)}>Đóng</button>
            {xoa.loi?.ngungBan
              ? <button type="button" className="btn btn-accent" onClick={async () => { await doiTrangThai(xoa.mon, 'Ngừng bán'); setXoa(null); }}>Chuyển sang Ngừng bán</button>
              : !xoa.loi && <button type="button" className="btn btn-danger" disabled={busy} onClick={xacNhanXoa}>{busy ? 'Đang xóa...' : 'Xóa'}</button>}
          </>)}>
          {!xoa.loi && <p className="text-sm">Món cùng các khẩu phần, giá bán và định mức của nó sẽ bị xóa. Món đã có trong hóa đơn hoặc đang dùng trong khuyến mãi thì không xóa được.</p>}
          <Alert kind="error">{xoa.loi?.text}</Alert>
        </Modal>
      )}
    </div>
  );
}

function MonForm({ mon, nhom, phongCach, onClose, onSaved, onNhomMoi }) {
  const sua = !!mon;
  const [f, setF] = useState({
    tenMon: mon?.tenMon ?? '', maNhom: mon?.maNhom ? String(mon.maNhom) : '', moTa: mon?.moTa ?? '', phongCach: mon?.phongCach ?? '',
    hinhAnh: mon?.hinhAnh ?? '', trangThai: mon?.trangThai ?? 'Đang bán',
  });
  const [loi, setLoi] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dsNhom, setDsNhom] = useState(nhom);
  const [nhomMoi, setNhomMoi] = useState(null);     // null: không mở; chuỗi: đang nhập tên nhóm mới
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function luu(e) {
    e.preventDefault();
    setBusy(true); setLoi({}); setError('');
    try {
      const body = { ...f, maNhom: f.maNhom };
      const r = sua ? await api(`/thuc-don/mon/${mon.maMon}`, { method: 'PUT', body }) : await api('/thuc-don/mon', { method: 'POST', body });
      onSaved(r.mon, sua);
    } catch (err) {
      if (err.data?.loi) setLoi(loiTruong(err)); else setError(err.message);                 // 4a: trùng tên hoặc dữ liệu sai
      setBusy(false);
    }
  }

  async function themNhom() {
    try {
      const r = await api('/thuc-don/nhom', { method: 'POST', body: { ten: nhomMoi } });
      setDsNhom((d) => [...d, r.nhom]); setF((x) => ({ ...x, maNhom: String(r.nhom.maNhom) })); setNhomMoi(null); onNhomMoi();
    } catch (err) { setError(err.message); }
  }

  return (
    <Modal title={sua ? `Sửa món: ${mon.tenMon}` : 'Thêm món'} wide onClose={onClose}
      footer={(<>
        <button type="button" className="btn btn-outline" onClick={onClose}>Hủy</button>
        <button type="submit" form="mon-form" className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
      </>)}>
      <form id="mon-form" onSubmit={luu} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Truong nhan="Tên món" loi={loi.tenMon} className="sm:col-span-2"><input autoFocus className="input" value={f.tenMon} onChange={set('tenMon')} maxLength={100} /></Truong>
        <Truong nhan="Nhóm món" loi={loi.maNhom}>
          <select className="input" value={f.maNhom} onChange={set('maNhom')}>
            <option value="">Chọn nhóm...</option>
            {dsNhom.map((n) => <option key={n.maNhom} value={n.maNhom}>{n.tenNhom}</option>)}
          </select>
          {nhomMoi === null
            ? <button type="button" className="mt-1.5 text-xs font-semibold text-brass-dark underline underline-offset-4" onClick={() => setNhomMoi('')}>Thêm nhóm mới</button>
            : <span className="mt-1.5 flex gap-2">
                <input className="input !py-1.5 text-sm" placeholder="Tên nhóm mới" value={nhomMoi} onChange={(e) => setNhomMoi(e.target.value)} maxLength={50} />
                <button type="button" className="btn btn-outline !px-3 !py-1.5" onClick={themNhom}>Thêm</button>
              </span>}
        </Truong>
        <Truong nhan="Phong cách" loi={loi.phongCach}>
          <select className="input" value={f.phongCach} onChange={set('phongCach')}><option value="">Không phân loại</option>{phongCach.map((p) => <option key={p}>{p}</option>)}</select>
        </Truong>
        <Truong nhan="Mô tả" loi={loi.moTa} className="sm:col-span-2"><input className="input" value={f.moTa} onChange={set('moTa')} maxLength={255} /></Truong>
        <Truong nhan="Đường dẫn ảnh (không bắt buộc)" loi={loi.hinhAnh} goiY="Bắt đầu bằng http:// hoặc https://" className="sm:col-span-2"><input className="input" value={f.hinhAnh} onChange={set('hinhAnh')} maxLength={500} /></Truong>
        <Truong nhan="Trạng thái" loi={loi.trangThai}><select className="input" value={f.trangThai} onChange={set('trangThai')}><option>Đang bán</option><option>Ngừng bán</option></select></Truong>
        {f.hinhAnh && /^https?:\/\//i.test(f.hinhAnh) && <img src={f.hinhAnh} alt="Ảnh xem trước" className="h-24 w-24 rounded-xl object-cover sm:justify-self-end" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />}
        <div className="sm:col-span-2"><Alert kind="error">{error}</Alert></div>
      </form>
    </Modal>
  );
}
