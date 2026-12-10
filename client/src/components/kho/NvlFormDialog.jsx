import { useState } from 'react';
import { api } from '../../lib/api.js';
import Modal from '../Modal.jsx';
import Alert from '../Alert.jsx';

// UC10 – thêm / sửa nguyên vật liệu. Dùng lại trong UC09 khi nguyên liệu chưa có trong danh mục (3a).
export default function NvlFormDialog({ nvl = null, nhomGoiY = [], donViGoiY = [], onClose, onSaved }) {
  const sua = !!nvl;
  const [f, setF] = useState({
    ten: nvl?.ten ?? '', nhom: nvl?.nhom ?? '', donVi: nvl?.donVi ?? '',
    toiThieu: nvl?.toiThieu ?? 0, toiDa: nvl?.toiDa ?? '', trangThai: nvl?.trangThai ?? 'Đang sử dụng',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function luu(e) {
    e.preventDefault();
    if (Number(f.toiDa) < Number(f.toiThieu)) { setError('Mức tồn tối đa không được nhỏ hơn mức tối thiểu.'); return; }
    setBusy(true); setError('');
    try {
      const body = { ...f, toiThieu: f.toiThieu === '' ? 0 : Number(f.toiThieu), toiDa: f.toiDa === '' ? '' : Number(f.toiDa) };
      const res = sua
        ? await api(`/kho/nguyen-vat-lieu/${nvl.maNvl}`, { method: 'PUT', body })
        : await api('/kho/nguyen-vat-lieu', { method: 'POST', body });
      onSaved(res);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal
      title={sua ? `Sửa nguyên vật liệu: ${nvl.ten}` : 'Thêm nguyên vật liệu'}
      onClose={onClose}
      footer={(
        <>
          <button type="button" onClick={onClose} className="btn btn-outline">Hủy</button>
          <button type="submit" form="nvl-form" disabled={busy} className="btn btn-primary">{busy ? 'Đang lưu...' : 'Lưu'}</button>
        </>
      )}
    >
      <form id="nvl-form" onSubmit={luu} className="grid grid-cols-2 gap-4 text-sm">
        <label className="col-span-2 block">
          <span className="mb-1 block font-semibold text-espresso">Tên nguyên vật liệu</span>
          <input autoFocus className="input" value={f.ten} onChange={set('ten')} maxLength={100} required />
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold text-espresso">Nhóm</span>
          <input className="input" list="nvl-nhom" value={f.nhom} onChange={set('nhom')} maxLength={40} required />
          <datalist id="nvl-nhom">{nhomGoiY.map((n) => <option key={n} value={n} />)}</datalist>
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold text-espresso">Đơn vị tính</span>
          <input className="input" list="nvl-donvi" value={f.donVi} onChange={set('donVi')} maxLength={15} required placeholder="kg, lít, cái..." />
          <datalist id="nvl-donvi">{donViGoiY.map((n) => <option key={n} value={n} />)}</datalist>
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold text-espresso">Mức tồn tối thiểu</span>
          <input className="input" type="number" min="0" step="any" inputMode="decimal" value={f.toiThieu} onChange={set('toiThieu')} required />
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold text-espresso">Mức tồn tối đa</span>
          <input className="input" type="number" min="0" step="any" inputMode="decimal" value={f.toiDa} onChange={set('toiDa')} required />
        </label>
        {sua && (
          <label className="col-span-2 block">
            <span className="mb-1 block font-semibold text-espresso">Trạng thái</span>
            <select className="input" value={f.trangThai} onChange={set('trangThai')}>
              <option>Đang sử dụng</option>
              <option>Ngừng sử dụng</option>
            </select>
          </label>
        )}
        <p className="col-span-2 text-xs text-mute">
          {sua
            ? 'Số lượng tồn không sửa tại đây: tồn tăng khi lập phiếu nhập kho và giảm khi bán hàng.'
            : 'Nguyên vật liệu mới có tồn ban đầu bằng 0; hãy lập phiếu nhập kho để ghi nhận số lượng.'}
        </p>
        <div className="col-span-2"><Alert kind="error">{error}</Alert></div>
      </form>
    </Modal>
  );
}
