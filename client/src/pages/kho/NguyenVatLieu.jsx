import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, SearchX } from 'lucide-react';
import { api } from '../../lib/api.js';
import { soLuong } from '../../lib/format.js';
import Alert from '../../components/Alert.jsx';
import Modal from '../../components/Modal.jsx';
import { PageHeader } from '../../components/ui.jsx';
import { CanhBaoBadge, TABLE_HEAD } from '../../components/kho/CanhBaoBadge.jsx';
import NvlFormDialog from '../../components/kho/NvlFormDialog.jsx';

// UC10 – Quản lý nguyên vật liệu
export default function NguyenVatLieu() {
  const [data, setData] = useState({ nvl: [], nhom: [], donVi: [] });
  const [q, setQ] = useState('');
  const [nhom, setNhom] = useState('');
  const [hienNgung, setHienNgung] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(null);      // { nvl } khi mở hộp thoại thêm (nvl = null) / sửa
  const [xoa, setXoa] = useState(null);        // { nvl, loi } khi đang xác nhận xóa
  const [busy, setBusy] = useState(false);

  const tai = useCallback(async () => {
    const qs = new URLSearchParams({ q, nhom, hienNgung: hienNgung ? '1' : '0' });
    setData(await api(`/kho/nguyen-vat-lieu?${qs}`));
  }, [q, nhom, hienNgung]);

  useEffect(() => {
    const t = setTimeout(() => {
      tai().catch((e) => setNotice({ kind: 'error', text: e.message })).finally(() => setLoading(false));
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [tai, q]);

  async function daLuu(res) {
    const ten = res.nvl?.ten;
    const sua = !!form.nvl;
    setForm(null);
    setNotice({ kind: res.canhBao ? 'info' : 'ok', text: `${sua ? 'Đã cập nhật' : 'Đã thêm'} "${ten}".${res.canhBao ? ` ${res.canhBao}` : ''}` });
    await tai();
  }

  async function xacNhanXoa() {
    setBusy(true);
    try {
      const r = await api(`/kho/nguyen-vat-lieu/${xoa.nvl.maNvl}`, { method: 'DELETE' });
      setXoa(null);
      setNotice({ kind: 'ok', text: r.message });
      await tai();
    } catch (e) {
      setXoa((x) => ({ ...x, loi: { text: e.message, goiYNgung: e.data?.goiY === 'ngung-su-dung' } }));
    } finally {
      setBusy(false);
    }
  }

  // 4b: gợi ý ngừng sử dụng thay vì xóa
  async function ngungSuDung() {
    const n = xoa.nvl;
    setBusy(true);
    try {
      const r = await api(`/kho/nguyen-vat-lieu/${n.maNvl}`, {
        method: 'PUT', body: { ten: n.ten, nhom: n.nhom, donVi: n.donVi, toiThieu: n.toiThieu, toiDa: n.toiDa, trangThai: 'Ngừng sử dụng' },
      });
      setXoa(null);
      setNotice({ kind: r.canhBao ? 'info' : 'ok', text: `Đã chuyển "${n.ten}" sang Ngừng sử dụng.${r.canhBao ? ` ${r.canhBao}` : ''}` });
      await tai();
    } catch (e) {
      setXoa((x) => ({ ...x, loi: { text: e.message } }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Nguyên vật liệu"
        subtitle="Danh mục nguyên vật liệu của quán. Số lượng tồn thay đổi qua phiếu nhập kho và bán hàng, không sửa trực tiếp ở đây."
        actions={<button type="button" className="btn btn-primary" onClick={() => setForm({ nvl: null })}><Plus size={16} aria-hidden="true" /> Thêm nguyên vật liệu</button>}
      />

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
          <input type="search" className="input !pl-10" placeholder="Tìm theo tên..." aria-label="Tìm nguyên vật liệu" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input !w-auto" aria-label="Lọc theo nhóm" value={nhom} onChange={(e) => setNhom(e.target.value)}>
          <option value="">Tất cả nhóm</option>
          {data.nhom.map((n) => <option key={n}>{n}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-mute">
          <input type="checkbox" checked={hienNgung} onChange={(e) => setHienNgung(e.target.checked)} />
          Hiện cả nguyên liệu đã ngừng sử dụng
        </label>
      </div>
      <div className="mt-4"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>

      {loading && <p className="mt-6 text-sm text-mute">Đang tải danh mục...</p>}
      {!loading && data.nvl.length === 0 && (
        <div className="card mt-5 px-8 py-12 text-center">
          <SearchX size={34} className="mx-auto text-brass" aria-hidden="true" />
          <p className="mt-3 font-semibold text-espresso">Không tìm thấy nguyên vật liệu phù hợp</p>
        </div>
      )}
      {data.nvl.length > 0 && (
        <div className="card mt-5 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={TABLE_HEAD}>
                  <th className="px-5 py-3">Tên</th><th className="px-3 py-3">Nhóm</th><th className="px-3 py-3">Đơn vị</th>
                  <th className="px-3 py-3 text-right">Tồn</th><th className="px-3 py-3 text-right">Tối thiểu</th><th className="px-3 py-3 text-right">Tối đa</th>
                  <th className="px-3 py-3 text-right">Trong định mức</th><th className="px-3 py-3">Trạng thái</th><th className="px-5 py-3"><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.nvl.map((n) => (
                  <tr key={n.maNvl} className={n.trangThai === 'Đang sử dụng' ? '' : 'text-mute'}>
                    <td className="px-5 py-3 font-medium">{n.ten}</td>
                    <td className="px-3 py-3">{n.nhom}</td>
                    <td className="px-3 py-3">{n.donVi}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{soLuong(n.ton)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{soLuong(n.toiThieu)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{soLuong(n.toiDa)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{n.soKhauPhan} khẩu phần</td>
                    <td className="px-3 py-3"><CanhBaoBadge canhBao={n.canhBao} /></td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      <button type="button" className="btn btn-outline !px-3 !py-1.5" onClick={() => setForm({ nvl: n })}>Sửa</button>
                      <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5 !text-red-800" onClick={() => setXoa({ nvl: n, loi: null })}>Xóa</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {form && (
        <NvlFormDialog nvl={form.nvl} nhomGoiY={data.nhom} donViGoiY={data.donVi} onClose={() => setForm(null)} onSaved={daLuu} />
      )}

      {xoa && (
        <Modal
          title={`Xóa "${xoa.nvl.ten}"?`}
          onClose={() => setXoa(null)}
          footer={(
            <>
              <button type="button" className="btn btn-outline" onClick={() => setXoa(null)}>Đóng</button>
              {xoa.loi?.goiYNgung
                ? <button type="button" className="btn btn-accent" disabled={busy} onClick={ngungSuDung}>Chuyển sang Ngừng sử dụng</button>
                : !xoa.loi && <button type="button" className="btn btn-danger" disabled={busy} onClick={xacNhanXoa}>{busy ? 'Đang xóa...' : 'Xóa'}</button>}
            </>
          )}
        >
          {!xoa.loi && <p className="text-sm">Nguyên vật liệu sẽ bị xóa khỏi danh mục. Chỉ xóa được khi chưa có trong định mức, không còn tồn và chưa có lịch sử nhập / xuất.</p>}
          <Alert kind="error">{xoa.loi?.text}</Alert>
        </Modal>
      )}
    </div>
  );
}
