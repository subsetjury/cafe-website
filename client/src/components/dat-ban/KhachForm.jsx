import { useState } from 'react';
import { api } from '../../lib/api.js';
import Alert from '../Alert.jsx';

// Form khách hàng dùng chung: UC07 (thêm), UC08 (sửa) và hộp thoại thêm nhanh trong UC05.
// khach: hồ sơ đang sửa (UC08). giaTriDau: giá trị điền sẵn khi thêm mới.
export default function KhachForm({ khach = null, giaTriDau = {}, onSaved, onCancel, onMoHoSoCu, nhanLuu }) {
  const sua = !!khach;
  const goc = khach ?? giaTriDau;
  const [f, setF] = useState({ hoTen: goc.hoTen ?? '', sdt: goc.sdt ?? '', email: goc.email ?? '' });
  const [loiTruong, setLoiTruong] = useState({});
  const [error, setError] = useState('');
  const [trung, setTrung] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function luu(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setLoiTruong({}); setTrung(null);
    try {
      const res = sua
        ? await api(`/dat-ban/khach-hang/${khach.maKh}`, { method: 'PUT', body: f })
        : await api('/dat-ban/khach-hang', { method: 'POST', body: f });
      onSaved(res.khach, res);
    } catch (err) {
      if (err.data?.loi) setLoiTruong(Object.fromEntries(err.data.loi.map((l) => [l.truong, l.thongBao])));  // 4b
      else if (err.code === 'TRUNG_SDT') setTrung(err.data.khachCu);                                        // 4a
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const Loi = ({ truong }) => (loiTruong[truong] ? <span id={`loi-${truong}`} className="mt-1 block text-xs font-medium text-red-700">{loiTruong[truong]}</span> : null);
  const ariaLoi = (truong) => (loiTruong[truong] ? { 'aria-invalid': true, 'aria-describedby': `loi-${truong}` } : {});

  return (
    <form onSubmit={luu} className="space-y-4 text-sm" noValidate>
      <label className="block">
        <span className="mb-1 block font-semibold text-espresso">Họ tên</span>
        <input autoFocus className="input" value={f.hoTen} onChange={set('hoTen')} maxLength={100} autoComplete="off" {...ariaLoi('hoTen')} />
        <Loi truong="hoTen" />
      </label>
      <label className="block">
        <span className="mb-1 block font-semibold text-espresso">Số điện thoại</span>
        <input className="input" type="tel" inputMode="tel" value={f.sdt} onChange={set('sdt')} maxLength={16} placeholder="10 số, bắt đầu bằng 0" autoComplete="off" {...ariaLoi('sdt')} />
        <Loi truong="sdt" />
      </label>
      <label className="block">
        <span className="mb-1 block font-semibold text-espresso">Email (không bắt buộc)</span>
        <input className="input" type="email" value={f.email} onChange={set('email')} maxLength={100} autoComplete="off" {...ariaLoi('email')} />
        <Loi truong="email" />
      </label>

      {trung && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-amber-900">
          Số điện thoại này đã thuộc về <strong>{trung.hoTen}</strong>.
          {onMoHoSoCu && (
            <button type="button" className="ml-2 font-semibold underline underline-offset-4" onClick={() => onMoHoSoCu(trung)}>Mở hồ sơ cũ</button>
          )}
        </div>
      )}
      <Alert kind="error">{error}</Alert>

      <div className="flex justify-end gap-2 pt-1">
        {onCancel && <button type="button" className="btn btn-outline" onClick={onCancel}>Hủy</button>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu...' : nhanLuu ?? (sua ? 'Lưu thay đổi' : 'Lưu khách hàng')}</button>
      </div>
    </form>
  );
}
