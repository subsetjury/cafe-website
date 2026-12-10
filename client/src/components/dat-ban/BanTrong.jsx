import { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
import Alert from '../Alert.jsx';

// Danh sách bàn còn trống theo khung giờ và số người (timBanTrong). value = mã bàn đang chọn.
export default function BanTrong({ ngay, gioDen, gioHet, soNguoi, boQua, value, onChange }) {
  const [kq, setKq] = useState(null);
  const [loi, setLoi] = useState([]);
  const [dangTim, setDangTim] = useState(false);
  const du = !!(ngay && gioDen && gioHet && Number(soNguoi) > 0);

  useEffect(() => {
    if (!du) { setKq(null); setLoi([]); return undefined; }
    let huy = false;
    setDangTim(true);
    const t = setTimeout(async () => {
      const qs = new URLSearchParams({ ngay, gioDen, gioHet, soNguoi, ...(boQua ? { boQua } : {}) });
      try {
        const r = await api(`/dat-ban/ban-trong?${qs}`);
        if (huy) return;
        setKq(r); setLoi([]);
        if (value && !r.ban.some((b) => String(b.maBan) === String(value))) onChange('');   // bàn đã chọn không còn phù hợp
      } catch (e) {
        if (huy) return;
        setKq(null);
        setLoi(e.data?.loi?.map((l) => l.thongBao) ?? [e.message]);
        if (value) onChange('');
      } finally {
        if (!huy) setDangTim(false);
      }
    }, 300);
    return () => { huy = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ngay, gioDen, gioHet, soNguoi, boQua, du]);

  if (!du) return <p className="text-sm text-mute">Nhập ngày, giờ đến, giờ kết thúc và số người để xem các bàn còn trống.</p>;
  if (loi.length) return <Alert kind="error">{loi.join('. ')}</Alert>;
  if (!kq) return <p className="text-sm text-mute">Đang tìm bàn trống...</p>;

  return (
    <div className={dangTim ? 'opacity-60 transition-opacity motion-reduce:transition-none' : ''}>
      {kq.hetBan ? (
        <Alert kind="error">
          Không còn bàn trống phù hợp trong khung giờ này. Hãy đề nghị khách đổi sang giờ khác, hoặc chia thành nhiều bàn nhỏ hơn.
        </Alert>
      ) : (
        <>
          <p className="mb-2 text-sm text-mute">{kq.ban.length} bàn phù hợp, bàn vừa vặn nhất xếp trước.</p>
          <div role="radiogroup" aria-label="Chọn bàn" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {kq.ban.map((b) => {
              const chon = String(value) === String(b.maBan);
              return (
                <button
                  key={b.maBan} type="button" role="radio" aria-checked={chon} onClick={() => onChange(String(b.maBan))}
                  className={`rounded-xl border-2 p-3 text-left transition motion-reduce:transition-none ${chon ? 'border-espresso bg-brass-soft/50 ring-2 ring-espresso ring-offset-2' : 'border-emerald-600/30 bg-emerald-50 hover:border-emerald-600/60'}`}
                >
                  <span className="block font-bold text-espresso">{b.tenBan}</span>
                  <span className="block text-xs text-mute">{b.khuVuc}, {b.sucChua} chỗ</span>
                  <span className="mt-1 block text-xs font-semibold text-emerald-800">{b.duCho === 0 ? 'Vừa vặn' : `Dư ${b.duCho} chỗ`}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
      {kq.khongPhuHop.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold text-brass-dark">Các bàn không phù hợp ({kq.khongPhuHop.length})</summary>
          <ul className="mt-2 space-y-1 text-mute">
            {kq.khongPhuHop.map((b) => <li key={b.maBan}><strong className="font-semibold text-ink">{b.tenBan}</strong>: {b.lyDo}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
