import { useEffect, useState } from 'react';
import { Search, SearchX } from 'lucide-react';
import { api } from '../../lib/api.js';
import Alert from '../Alert.jsx';
import KhachDialog from './KhachDialog.jsx';

// Tìm khách theo tên hoặc số điện thoại; chưa có thì thêm mới ngay tại chỗ (UC07)
export default function ChonKhach({ value, onChange }) {
  const [q, setQ] = useState('');
  const [kq, setKq] = useState(null);
  const [loi, setLoi] = useState('');
  const [them, setThem] = useState(false);

  useEffect(() => {
    if (value) return undefined;
    const t = setTimeout(() => {
      api(`/dat-ban/khach-hang?q=${encodeURIComponent(q)}&gioiHan=6`).then((r) => { setKq(r); setLoi(''); }).catch((e) => setLoi(e.message));
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, value]);

  if (value) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brass/40 bg-brass-soft/40 px-4 py-3">
        <div>
          <p className="font-semibold text-espresso">{value.hoTen}</p>
          <p className="text-sm text-mute">{value.sdt}{value.email ? `, ${value.email}` : ''}</p>
        </div>
        <button type="button" className="btn btn-outline !px-3 !py-1.5" onClick={() => { onChange(null); setQ(''); }}>Đổi khách</button>
      </div>
    );
  }

  const soDt = /^[\d\s.+-]+$/.test(q.trim());
  return (
    <div>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
        <input type="search" className="input !pl-10" placeholder="Nhập số điện thoại hoặc tên khách..." aria-label="Tìm khách hàng" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="mt-2"><Alert kind="error">{loi}</Alert></div>
      {kq && kq.khach.length > 0 && (
        <>
          {!q.trim() && <p className="mt-3 text-xs font-semibold text-mute">Khách mới thêm gần đây</p>}
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-white text-sm">
            {kq.khach.map((k) => (
              <li key={k.maKh}>
                <button type="button" className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-paper" onClick={() => onChange(k)}>
                  <span className="font-medium">{k.hoTen}</span>
                  <span className="text-mute">{k.sdt}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {kq && q.trim() && kq.khach.length === 0 && (
        <div className="mt-3 rounded-xl border border-dashed border-line px-4 py-5 text-center text-sm">
          <SearchX size={26} className="mx-auto text-brass" aria-hidden="true" />
          <p className="mt-2 font-semibold text-espresso">Chưa có khách hàng này trong hệ thống</p>
        </div>
      )}
      <button type="button" className="mt-3 text-sm font-semibold text-brass-dark underline underline-offset-4 hover:text-espresso" onClick={() => setThem(true)}>
        Thêm khách hàng mới
      </button>
      {them && (
        <KhachDialog
          giaTriDau={soDt ? { sdt: q.trim() } : { hoTen: q.trim() }}
          onClose={() => setThem(false)}
          onSaved={(k) => { setThem(false); onChange(k); }}
          onMoHoSoCu={(k) => { setThem(false); onChange(k); }}
        />
      )}
    </div>
  );
}
