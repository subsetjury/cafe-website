import { useMemo, useState } from 'react';
import { api } from '../../lib/api.js';
import { vnd, moTaChenhLech } from '../../lib/format.js';
import Modal from '../Modal.jsx';
import Alert from '../Alert.jsx';

// Đổi / trả một dòng món trong hóa đơn chưa thanh toán
export default function DoiTraDialog({ hoaDon, line, nhom, onClose, onDone }) {
  const [loai, setLoai] = useState('Trả');
  const [soLuong, setSoLuong] = useState(line.soLuong);
  const [lyDo, setLyDo] = useState('');
  const [maKpMoi, setMaKpMoi] = useState('');
  const [canDuyet, setCanDuyet] = useState(false);
  const [qlUser, setQlUser] = useState('');
  const [qlPass, setQlPass] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const options = useMemo(() => nhom.flatMap((g) => g.mon.filter((m) => m.dangBan).flatMap((m) =>
    m.khauPhan.filter((k) => k.maKp !== line.maKp).map((k) => ({
      maKp: k.maKp, gia: k.gia, het: k.hetNguyenLieu, label: `${m.tenMon} (${k.tenKp}), ${vnd(k.gia)}`,
    })))), [nhom, line.maKp]);
  const moi = options.find((o) => String(o.maKp) === String(maKpMoi));
  const chenhLech = loai === 'Trả' ? -soLuong * line.donGia : moi ? soLuong * (moi.gia - line.donGia) : null;

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const res = await api(`/ban-hang/hoa-don/${hoaDon.maHd}/doi-tra`, {
        method: 'POST',
        body: { maCt: line.maCt, loai, soLuong: Number(soLuong), lyDo, maKpMoi: loai === 'Đổi' ? Number(maKpMoi) : undefined, quanLyDuyet: canDuyet ? { tenDangNhap: qlUser, matKhau: qlPass } : undefined },
      });
      onDone(res, loai);
    } catch (e) {
      if (e.code === 'CAN_QL_DUYET') setCanDuyet(true); // 4a: cho phép xin quản lý duyệt
      setError(e.message);
      setBusy(false);
    }
  }

  const sanSang = lyDo.trim() && Number(soLuong) >= 1 && (loai === 'Trả' || maKpMoi) && (!canDuyet || (qlUser.trim() && qlPass));

  return (
    <Modal
      title={`Đổi / trả: ${line.tenMon} (${line.tenKp})`}
      onClose={onClose}
      footer={(
        <>
          <button type="button" onClick={onClose} className="btn btn-outline">Đóng</button>
          <button type="button" disabled={busy || !sanSang} onClick={submit} className="btn btn-primary">
            {busy ? 'Đang xử lý...' : canDuyet ? `Xin quản lý duyệt và ${loai.toLowerCase()} món` : `${loai} món`}
          </button>
        </>
      )}
    >
      <div className="space-y-5 text-sm">
        <fieldset>
          <legend className="mb-2 font-semibold text-espresso">Thao tác</legend>
          <div className="grid grid-cols-2 gap-2">
            {['Trả', 'Đổi'].map((l) => (
              <label key={l} className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 py-2.5 font-semibold transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brass ${loai === l ? 'border-espresso bg-espresso text-white' : 'border-line bg-white hover:bg-paper'}`}>
                <input type="radio" name="loai" className="sr-only" checked={loai === l} onChange={() => { setLoai(l); setError(''); }} />
                {l} món
              </label>
            ))}
          </div>
        </fieldset>

        <label className="block">
          <span className="mb-1.5 block font-semibold text-espresso">Số lượng (tối đa {line.soLuong})</span>
          <input type="number" min="1" max={line.soLuong} value={soLuong} onChange={(e) => setSoLuong(e.target.value)} className="input w-28" />
        </label>

        {loai === 'Đổi' && (
          <label className="block">
            <span className="mb-1.5 block font-semibold text-espresso">Món thay thế</span>
            <select value={maKpMoi} onChange={(e) => setMaKpMoi(e.target.value)} className="input">
              <option value="">Chọn món...</option>
              {options.map((o) => (
                <option key={o.maKp} value={o.maKp} disabled={o.het}>{o.label}{o.het ? ' (hết nguyên liệu)' : ''}</option>
              ))}
            </select>
          </label>
        )}

        <label className="block">
          <span className="mb-1.5 block font-semibold text-espresso">Lý do</span>
          <input type="text" value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="Ví dụ: khách gọi nhầm" className="input" />
        </label>

        {canDuyet && (
          <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/70 p-3.5">
            <p className="font-semibold text-amber-900">Xác nhận của Quản lý</p>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-espresso">Tên đăng nhập Quản lý</span>
              <input type="text" value={qlUser} onChange={(e) => setQlUser(e.target.value)} placeholder="quanly.quan" className="input" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-espresso">Mật khẩu Quản lý</span>
              <input type="password" value={qlPass} onChange={(e) => setQlPass(e.target.value)} className="input" />
            </label>
          </div>
        )}

        {chenhLech != null && (
          <p className="rounded-xl bg-brass-soft/60 px-3.5 py-2.5 font-medium text-espresso">Chênh lệch dự kiến: {moTaChenhLech(chenhLech)}</p>
        )}
        <Alert kind="error">{error}</Alert>
      </div>
    </Modal>
  );
}
