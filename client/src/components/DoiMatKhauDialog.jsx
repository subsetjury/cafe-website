import { useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from './Modal.jsx';
import Alert from './Alert.jsx';

// Người dùng tự đổi mật khẩu của mình. Xong thì phiên hiện tại nhận token mới, các phiên khác hết hiệu lực.
export default function DoiMatKhauDialog({ onClose }) {
  const { capNhatToken } = useAuth();
  const [f, setF] = useState({ cu: '', moi: '', lai: '' });
  const [error, setError] = useState('');
  const [xong, setXong] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function luu(e) {
    e.preventDefault();
    setError('');
    if (f.moi !== f.lai) return setError('Hai lần nhập mật khẩu mới chưa khớp.');
    setBusy(true);
    try {
      const r = await api('/auth/doi-mat-khau', { method: 'POST', body: { matKhauCu: f.cu, matKhauMoi: f.moi } });
      capNhatToken(r.token);
      setXong(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Đổi mật khẩu" onClose={onClose}>
      {xong ? (
        <div className="space-y-4 text-sm">
          <Alert kind="ok">Đã đổi mật khẩu. Các thiết bị khác đang đăng nhập bằng tài khoản này sẽ phải đăng nhập lại.</Alert>
          <div className="flex justify-end"><button type="button" className="btn btn-primary" onClick={onClose}>Đóng</button></div>
        </div>
      ) : (
        <form onSubmit={luu} className="space-y-4 text-sm">
          <label className="block"><span className="mb-1 block font-semibold text-espresso">Mật khẩu hiện tại</span>
            <input autoFocus className="input" type="password" autoComplete="current-password" value={f.cu} onChange={set('cu')} required /></label>
          <label className="block"><span className="mb-1 block font-semibold text-espresso">Mật khẩu mới</span>
            <input className="input" type="password" autoComplete="new-password" value={f.moi} onChange={set('moi')} required />
            <span className="mt-1 block text-xs text-mute">Ít nhất 8 ký tự, có cả chữ và số.</span></label>
          <label className="block"><span className="mb-1 block font-semibold text-espresso">Nhập lại mật khẩu mới</span>
            <input className="input" type="password" autoComplete="new-password" value={f.lai} onChange={set('lai')} required /></label>
          <Alert kind="error">{error}</Alert>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-outline" onClick={onClose}>Hủy</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu...' : 'Đổi mật khẩu'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
