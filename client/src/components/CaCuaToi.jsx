import { useEffect, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { api } from '../lib/api.js';
import { ngayVi } from '../lib/format.js';

// Ca làm của chính người đăng nhập trong 14 ngày tới (UC18: nhân viên xem được ca của mình)
export default function CaCuaToi() {
  const [ca, setCa] = useState(null);
  useEffect(() => {
    api('/nhan-su/ca-cua-toi').then((r) => setCa(r.ca)).catch(() => setCa([]));
  }, []);

  return (
    <section aria-label="Ca làm của bạn" className="card p-5">
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100 text-sky-700"><CalendarClock size={17} aria-hidden="true" /></span>
        <h2 className="text-lg font-bold text-espresso">Ca làm của bạn</h2>
        <span className="text-xs text-mute">14 ngày tới</span>
      </div>
      {ca === null && <p className="mt-3 text-sm text-mute">Đang tải...</p>}
      {ca && ca.length === 0 && <p className="mt-3 text-sm text-mute">Chưa có ca nào được phân cho bạn trong 14 ngày tới.</p>}
      {ca && ca.length > 0 && (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {ca.slice(0, 8).map((c, i) => (
            <li key={`${c.ngay}-${c.tenCa}-${i}`} className="rounded-xl border border-line bg-paper/60 px-3 py-2.5 text-sm">
              <span className="font-semibold">{c.thu}, {ngayVi(c.ngay).slice(0, 5)}</span>
              <span className="block text-mute">Ca {c.tenCa}, {c.gioBatDau} đến {c.gioKetThuc}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
