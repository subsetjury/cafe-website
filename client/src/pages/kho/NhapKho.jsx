import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileText, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { vnd, ngayGio, soLuong } from '../../lib/format.js';
import Alert from '../../components/Alert.jsx';
import Modal from '../../components/Modal.jsx';
import { PageHeader } from '../../components/ui.jsx';
import { TABLE_HEAD } from '../../components/kho/CanhBaoBadge.jsx';
import NvlFormDialog from '../../components/kho/NvlFormDialog.jsx';

const homNay = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const RONG = { maNvl: '', soLuong: '', donGia: '' };

// UC09 – FrmNhapKho: lập phiếu nhập kho
export default function NhapKho() {
  const [params] = useSearchParams();
  const [nvlData, setNvlData] = useState({ nvl: [], nhom: [], donVi: [] });
  const [nccs, setNccs] = useState([]);
  const [ganDay, setGanDay] = useState([]);
  const [maNcc, setMaNcc] = useState('');
  const [ngay, setNgay] = useState(homNay());
  const [ghiChu, setGhiChu] = useState('');
  const [dong, setDong] = useState([]);                 // các dòng đã thêm vào phiếu
  const [them, setThem] = useState(RONG);               // dòng đang nhập
  const [loiDong, setLoiDong] = useState('');
  const [notice, setNotice] = useState(null);
  const [canhBao, setCanhBao] = useState([]);
  const [xacNhan, setXacNhan] = useState(false);
  const [moNvl, setMoNvl] = useState(false);
  const [moNcc, setMoNcc] = useState(false);
  const [chiTiet, setChiTiet] = useState(null);
  const [busy, setBusy] = useState(false);

  const taiNvl = useCallback(async () => setNvlData(await api('/kho/nguyen-vat-lieu')), []);
  const taiNcc = useCallback(async () => setNccs((await api('/kho/nha-cung-cap')).nhaCungCap), []);
  const taiGanDay = useCallback(async () => setGanDay((await api('/kho/phieu-nhap')).phieu), []);

  useEffect(() => {
    Promise.all([taiNvl(), taiNcc(), taiGanDay()]).catch((e) => setNotice({ kind: 'error', text: e.message }));
  }, [taiNvl, taiNcc, taiGanDay]);

  // Liên kết từ trang Tồn kho: /kho/nhap-kho?nvl=ID chọn sẵn nguyên liệu cần nhập thêm
  useEffect(() => {
    const id = params.get('nvl');
    if (id && nvlData.nvl.some((n) => String(n.maNvl) === id)) setThem((t) => (t.maNvl ? t : { ...t, maNvl: id }));
  }, [params, nvlData.nvl]);

  const nvlChon = nvlData.nvl.find((n) => String(n.maNvl) === String(them.maNvl));
  const tong = useMemo(() => dong.reduce((s, d) => s + Math.round(d.soLuong * d.donGia), 0), [dong]);

  function themDong() {
    setLoiDong('');
    if (!nvlChon) return setLoiDong('Hãy chọn nguyên vật liệu.');
    const sl = Number(them.soLuong);
    const gia = Number(them.donGia);
    if (!(sl > 0)) return setLoiDong('Số lượng phải lớn hơn 0.');                      // 3b
    if (!Number.isInteger(gia) || gia <= 0) return setLoiDong('Đơn giá phải là số nguyên (đồng) lớn hơn 0.'); // 3b
    if (dong.some((d) => d.maNvl === nvlChon.maNvl)) return setLoiDong(`"${nvlChon.ten}" đã có trong phiếu. Hãy xóa dòng cũ nếu muốn nhập lại.`);
    setDong((d) => [...d, { maNvl: nvlChon.maNvl, ten: nvlChon.ten, donVi: nvlChon.donVi, soLuong: sl, donGia: gia }]);
    setThem(RONG);
  }

  function luu() {
    setNotice(null); setCanhBao([]);
    if (!maNcc) return setNotice({ kind: 'error', text: 'Vui lòng chọn nhà cung cấp.' });
    if (!dong.length) return setNotice({ kind: 'error', text: 'Phiếu nhập chưa có nguyên vật liệu nào. Hãy thêm ít nhất một dòng trước khi lưu.' });
    setXacNhan(true);
  }

  async function guiPhieu() {
    setBusy(true);
    try {
      const r = await api('/kho/phieu-nhap', {
        method: 'POST',
        body: { maNcc: Number(maNcc), ngayNhap: ngay, ghiChu, dong: dong.map((d) => ({ maNvl: d.maNvl, soLuong: d.soLuong, donGia: d.donGia })) },
      });
      setNotice({ kind: 'ok', text: `Nhập kho thành công: phiếu #${r.phieu.maPhieu}, tổng giá trị ${vnd(r.phieu.tong)}. Tồn kho đã được cập nhật.` });
      setCanhBao(r.canhBao);
      setDong([]); setGhiChu(''); setThem(RONG);
      await Promise.all([taiNvl(), taiGanDay()]);
    } catch (e) {
      setNotice({ kind: 'error', text: e.message });
    } finally {
      setXacNhan(false);
      setBusy(false);
    }
  }

  async function xemPhieu(id) {
    try { setChiTiet((await api(`/kho/phieu-nhap/${id}`)).phieu); } catch (e) { setNotice({ kind: 'error', text: e.message }); }
  }

  return (
    <div className="max-w-6xl">
      <PageHeader title="Nhập kho" subtitle="Lập phiếu nhập nguyên vật liệu từ nhà cung cấp. Lưu phiếu xong, tồn kho tăng tương ứng." />
      <div className="mt-4 space-y-2">
        <Alert kind={notice?.kind}>{notice?.text}</Alert>
        {canhBao.map((c) => <Alert key={c} kind="info">{c}</Alert>)}
      </div>

      <div className="mt-5 xl:grid xl:grid-cols-[1fr_21rem] xl:items-start xl:gap-8">
        <section className="card p-6" aria-label="Phiếu nhập mới">
          <h2 className="text-lg font-bold text-espresso">Phiếu nhập mới</h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ncc" className="mb-1 block text-sm font-semibold text-espresso">Nhà cung cấp</label>
              <div className="flex gap-2">
                <select id="ncc" className="input" value={maNcc} onChange={(e) => setMaNcc(e.target.value)}>
                  <option value="">Chọn nhà cung cấp...</option>
                  {nccs.map((n) => <option key={n.maNcc} value={n.maNcc}>{n.ten}</option>)}
                </select>
                <button type="button" className="btn btn-outline shrink-0 !px-3" onClick={() => setMoNcc(true)} aria-label="Thêm nhà cung cấp"><Plus size={16} aria-hidden="true" /></button>
              </div>
            </div>
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-espresso">Ngày nhập</span>
              <input type="date" className="input" value={ngay} max={homNay()} onChange={(e) => setNgay(e.target.value)} />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-semibold text-espresso">Ghi chú (không bắt buộc)</span>
              <input className="input" value={ghiChu} maxLength={200} onChange={(e) => setGhiChu(e.target.value)} />
            </label>
          </div>

          <div className="mt-6 rounded-xl border border-line bg-paper/60 p-4">
            <h3 className="text-sm font-bold text-espresso">Thêm nguyên vật liệu vào phiếu</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_8rem_9rem_auto] sm:items-end">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-mute">Nguyên vật liệu</span>
                <select className="input" value={them.maNvl} onChange={(e) => setThem({ ...them, maNvl: e.target.value })}>
                  <option value="">Chọn...</option>
                  {nvlData.nvl.map((n) => <option key={n.maNvl} value={n.maNvl}>{n.ten} ({n.donVi})</option>)}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-mute">Số lượng{nvlChon ? ` (${nvlChon.donVi})` : ''}</span>
                <input type="number" min="0" step="any" inputMode="decimal" className="input" value={them.soLuong} onChange={(e) => setThem({ ...them, soLuong: e.target.value })} />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-mute">Đơn giá{nvlChon ? ` (đ/${nvlChon.donVi})` : ''}</span>
                <input type="number" min="0" step="1" inputMode="numeric" className="input" value={them.donGia} onChange={(e) => setThem({ ...them, donGia: e.target.value })} />
              </label>
              <button type="button" className="btn btn-primary" onClick={themDong}><Plus size={16} aria-hidden="true" /> Thêm</button>
            </div>
            {nvlChon && (
              <p className="mt-2 text-xs text-mute">
                Tồn hiện tại {soLuong(nvlChon.ton)} {nvlChon.donVi}, mức tối đa {soLuong(nvlChon.toiDa)} {nvlChon.donVi}.
              </p>
            )}
            <div className="mt-2"><Alert kind="error">{loiDong}</Alert></div>
            <button type="button" className="mt-2 text-sm font-semibold text-brass-dark underline underline-offset-4 hover:text-espresso" onClick={() => setMoNvl(true)}>
              Không thấy nguyên vật liệu? Thêm mới vào danh mục
            </button>
          </div>

          <div className="mt-6 overflow-hidden rounded-xl border border-line">
            <table className="w-full text-sm">
              <thead>
                <tr className={TABLE_HEAD}>
                  <th className="px-4 py-2.5">Nguyên vật liệu</th><th className="px-3 py-2.5 text-right">Số lượng</th>
                  <th className="px-3 py-2.5 text-right">Đơn giá</th><th className="px-3 py-2.5 text-right">Thành tiền</th><th className="px-3 py-2.5"><span className="sr-only">Xóa</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {dong.map((d) => (
                  <tr key={d.maNvl}>
                    <td className="px-4 py-2.5 font-medium">{d.ten}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{soLuong(d.soLuong)} {d.donVi}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{vnd(d.donGia)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{vnd(Math.round(d.soLuong * d.donGia))}</td>
                    <td className="px-3 py-2.5 text-right">
                      <button type="button" aria-label={`Xóa ${d.ten} khỏi phiếu`} className="rounded-lg p-1.5 text-mute hover:bg-red-50 hover:text-red-700" onClick={() => setDong((x) => x.filter((r) => r.maNvl !== d.maNvl))}>
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
                {!dong.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-mute">Chưa có dòng nào. Chọn nguyên vật liệu ở trên rồi bấm Thêm.</td></tr>}
              </tbody>
            </table>
            <p className="flex items-center justify-between border-t border-line bg-paper/60 px-4 py-3 text-sm">
              <span className="text-mute">{dong.length} mặt hàng</span>
              <span>Tổng giá trị <strong className="ml-2 text-lg text-espresso">{vnd(tong)}</strong></span>
            </p>
          </div>

          <div className="mt-6 flex justify-end">
            <button type="button" className="btn btn-primary btn-lg" onClick={luu}>Lưu phiếu nhập</button>
          </div>
        </section>

        <aside className="mt-8 xl:mt-0" aria-label="Phiếu nhập gần đây">
          <h2 className="text-lg font-bold text-espresso">Phiếu nhập gần đây</h2>
          <ul className="card mt-3 divide-y divide-line text-sm">
            {ganDay.map((p) => (
              <li key={p.maPhieu}>
                <button type="button" className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-paper" onClick={() => xemPhieu(p.maPhieu)}>
                  <FileText size={18} className="mt-0.5 shrink-0 text-brass-dark" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">Phiếu #{p.maPhieu}, {vnd(p.tong)}</span>
                    <span className="block truncate text-xs text-mute">{p.nhaCungCap}</span>
                    <span className="block text-xs text-mute">{ngayGio(p.ngayNhap)}, {p.soDong} mặt hàng</span>
                  </span>
                </button>
              </li>
            ))}
            {!ganDay.length && <li className="px-4 py-6 text-center text-mute">Chưa có phiếu nhập nào.</li>}
          </ul>
        </aside>
      </div>

      {xacNhan && (
        <Modal
          title="Lưu phiếu nhập kho?" onClose={() => setXacNhan(false)}
          footer={(
            <>
              <button type="button" className="btn btn-outline" onClick={() => setXacNhan(false)}>Xem lại</button>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={guiPhieu}>{busy ? 'Đang lưu...' : 'Xác nhận lưu'}</button>
            </>
          )}
        >
          <p className="text-sm">
            Phiếu gồm <strong>{dong.length}</strong> mặt hàng, tổng giá trị <strong>{vnd(tong)}</strong>, nhập ngày {ngay.split('-').reverse().join('/')}.
            Sau khi lưu, tồn kho của các nguyên vật liệu này sẽ tăng tương ứng.
          </p>
        </Modal>
      )}

      {moNvl && (
        <NvlFormDialog
          nhomGoiY={nvlData.nhom} donViGoiY={nvlData.donVi} onClose={() => setMoNvl(false)}
          onSaved={async (res) => {
            setMoNvl(false);
            await taiNvl();
            setThem((t) => ({ ...t, maNvl: String(res.nvl.maNvl) }));
            setNotice({ kind: 'info', text: `Đã thêm "${res.nvl.ten}" vào danh mục. Nhập số lượng và đơn giá để thêm vào phiếu.` });
          }}
        />
      )}

      {moNcc && (
        <NccDialog onClose={() => setMoNcc(false)} onSaved={async (n) => { setMoNcc(false); await taiNcc(); setMaNcc(String(n.maNcc)); }} />
      )}

      {chiTiet && (
        <Modal title={`Phiếu nhập #${chiTiet.maPhieu}`} wide onClose={() => setChiTiet(null)}
          footer={<button type="button" className="btn btn-outline" onClick={() => setChiTiet(null)}>Đóng</button>}>
          <p className="text-sm text-mute">{chiTiet.nhaCungCap}, lập bởi {chiTiet.nguoiLap}, {ngayGio(chiTiet.ngayNhap)}{chiTiet.ghiChu ? `. Ghi chú: ${chiTiet.ghiChu}` : ''}</p>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className={TABLE_HEAD}>
                <th className="px-3 py-2">Nguyên vật liệu</th><th className="px-3 py-2 text-right">Số lượng</th><th className="px-3 py-2 text-right">Đơn giá</th><th className="px-3 py-2 text-right">Thành tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {chiTiet.dong.map((d) => (
                <tr key={d.maNvl}>
                  <td className="px-3 py-2 font-medium">{d.ten}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{soLuong(d.soLuong)} {d.donVi}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{vnd(d.donGia)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{vnd(d.thanhTien)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-right text-sm">Tổng giá trị <strong className="ml-2 text-lg text-espresso">{vnd(chiTiet.tong)}</strong></p>
        </Modal>
      )}
    </div>
  );
}

// Thêm nhanh nhà cung cấp ngay trong phiếu nhập
function NccDialog({ onClose, onSaved }) {
  const [f, setF] = useState({ ten: '', sdt: '', diaChi: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function luu(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { onSaved((await api('/kho/nha-cung-cap', { method: 'POST', body: f })).nhaCungCap); } catch (err) { setError(err.message); setBusy(false); }
  }
  return (
    <Modal title="Thêm nhà cung cấp" onClose={onClose}
      footer={(
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>Hủy</button>
          <button type="submit" form="ncc-form" disabled={busy} className="btn btn-primary">{busy ? 'Đang lưu...' : 'Lưu'}</button>
        </>
      )}>
      <form id="ncc-form" onSubmit={luu} className="space-y-4 text-sm">
        <label className="block"><span className="mb-1 block font-semibold text-espresso">Tên nhà cung cấp</span>
          <input autoFocus className="input" value={f.ten} onChange={set('ten')} maxLength={120} required /></label>
        <label className="block"><span className="mb-1 block font-semibold text-espresso">Số điện thoại</span>
          <input className="input" value={f.sdt} onChange={set('sdt')} inputMode="tel" /></label>
        <label className="block"><span className="mb-1 block font-semibold text-espresso">Địa chỉ</span>
          <input className="input" value={f.diaChi} onChange={set('diaChi')} maxLength={200} /></label>
        <Alert kind="error">{error}</Alert>
      </form>
    </Modal>
  );
}
