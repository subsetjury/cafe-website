import { Armchair, Clock, Link2, Users } from 'lucide-react';
import { vnd, gio, thoiGianNgoi } from '../../lib/format.js';
import { useNow } from '../../lib/useNow.js';
import { TABLE_STATUS, StatusBadge } from '../ui.jsx';

export function Legend() {
  return (
    <ul className="flex flex-wrap gap-2">
      {Object.keys(TABLE_STATUS).map((tt) => (
        <li key={tt}><StatusBadge status={tt} /></li>
      ))}
    </ul>
  );
}

// Hàng ghế: mỗi ô nhỏ là một chỗ ngồi (tối đa 8 ô)
function Seats({ n }) {
  return (
    <span className="flex items-center gap-2 text-xs text-mute">
      <span className="flex gap-0.5" aria-hidden="true">
        {Array.from({ length: Math.min(n, 8) }, (_, i) => <span key={i} className="h-2.5 w-2.5 rounded-[3px] bg-brass/70" />)}
      </span>
      <span className="flex items-center gap-1"><Users size={13} aria-hidden="true" />{n} ghế</span>
    </span>
  );
}

// isDisabled(ban) trả về lý do (chuỗi) nếu bàn không chọn được, ngược lại trả về falsy
export default function TableGrid({ bans, selected, onSelect, isDisabled = () => false }) {
  const now = useNow();
  const khuVuc = [...new Set(bans.map((b) => b.khuVuc))];
  return (
    <div className="space-y-9">
      {khuVuc.map((kv) => (
        <section key={kv}>
          <div className="mb-4 flex items-center gap-3">
            <h2 className="font-serif text-xl font-bold text-espresso">{kv}</h2>
            <span className="rounded-full bg-brass-soft px-2.5 py-0.5 text-xs font-semibold text-brass-dark">{bans.filter((b) => b.khuVuc === kv).length} bàn</span>
            <span className="h-px flex-1 bg-line" aria-hidden="true" />
          </div>
          <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {bans.filter((b) => b.khuVuc === kv).map((b) => {
              const lyDo = isDisabled(b);
              const s = TABLE_STATUS[b.trangThai];
              return (
                <button
                  key={b.maBan}
                  type="button"
                  disabled={!!lyDo}
                  title={lyDo || undefined}
                  aria-pressed={selected === b.maBan}
                  onClick={() => onSelect(b)}
                  className={`card relative flex min-h-44 flex-col overflow-hidden p-4 pt-5 text-left transition motion-reduce:transition-none ${
                    selected === b.maBan ? 'border-brass ring-2 ring-brass/40' : ''
                  } ${lyDo ? 'cursor-not-allowed opacity-45' : 'hover:-translate-y-0.5 hover:shadow-pop motion-reduce:hover:translate-y-0'}`}
                >
                  <span className={`absolute inset-x-0 top-0 h-1.5 ${s?.strip}`} aria-hidden="true" />
                  <span className="flex items-start justify-between gap-2">
                    <span className="flex items-center gap-3">
                      <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${s?.tile}`}>
                        <Armchair size={22} aria-hidden="true" />
                      </span>
                      <span>
                        <span className="block font-serif text-xl font-bold leading-tight text-espresso">{b.tenBan}</span>
                        <Seats n={b.sucChua} />
                      </span>
                    </span>
                    <StatusBadge status={b.trangThai} />
                  </span>

                  {b.hoaDon && (
                    <span className="mt-auto pt-4">
                      <span className="flex items-end justify-between gap-2">
                        <span className="text-xl font-extrabold tabular-nums text-espresso">{vnd(b.hoaDon.tamTinh)}</span>
                        <span className="text-xs text-mute">{b.hoaDon.soMon} món</span>
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-dashed border-line pt-2 text-xs text-espresso-soft">
                        <span className="flex items-center gap-1 font-medium"><Clock size={13} aria-hidden="true" />{thoiGianNgoi(b.hoaDon.thoiGianLap, now)}</span>
                        {b.hoaDon.cacBan.length > 1 && (
                          <span className="flex items-center gap-1 rounded-md bg-paper px-1.5 py-0.5 font-medium">
                            <Link2 size={12} aria-hidden="true" />
                            {b.hoaDon.vaiTro === 'chinh' ? 'Ghép thêm bàn' : `Ghép ${b.hoaDon.tenCacBan[0]}`}
                          </span>
                        )}
                      </span>
                    </span>
                  )}
                  {b.phieuDat && (
                    <span className="mt-auto pt-4 text-sm">
                      <span className="block font-semibold text-espresso">{b.phieuDat.tenKhach}</span>
                      <span className="mt-1 flex items-center gap-1 border-t border-dashed border-line pt-2 text-xs text-espresso-soft">
                        <Clock size={13} aria-hidden="true" />Đến lúc {gio(b.phieuDat.thoiGianDen)}, {b.phieuDat.soNguoi} người
                      </span>
                    </span>
                  )}
                  {!b.hoaDon && !b.phieuDat && (
                    <span className="mt-auto pt-4 text-xs italic text-mute">Sẵn sàng đón khách</span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
