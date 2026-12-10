import { useState } from 'react';
import { Plus } from 'lucide-react';
import { vnd } from '../../lib/format.js';
import { FoodImage } from '../FoodImage.jsx';

// Badge phân loại: Ý / Anh / Pháp / Âu (món trong nhóm bánh hiện là "Bánh Âu")
const BADGE = {
  'Ý': 'bg-emerald-800/90',
  'Anh': 'bg-sky-900/90',
  'Pháp': 'bg-indigo-900/90',
  'Âu': 'bg-amber-900/90',
};

function nhanPhanLoai(m) {
  if (m.tenNhom === 'Bánh Âu' && m.phongCach !== 'Ý' && m.phongCach !== 'Anh') return 'Bánh Âu';
  return m.phongCach;
}

const khongBanDuoc = (m, k) => !m.dangBan || k.hetNguyenLieu || k.gia == null;

// Thẻ món sang trọng: ảnh 4:3, badge phân loại, giá nổi bật, chọn khẩu phần và nút + Thêm
export default function MonCard({ mon: m, busy, onAdd }) {
  const dau = m.khauPhan.find((k) => !khongBanDuoc(m, k)) ?? m.khauPhan[0];
  const [maKp, setMaKp] = useState(dau?.maKp);
  const k = m.khauPhan.find((x) => x.maKp === maKp) ?? dau;
  const tat = !k || khongBanDuoc(m, k);
  const nhan = nhanPhanLoai(m);
  const ghiChu = !m.dangBan ? 'Ngừng bán' : k?.hetNguyenLieu ? 'Hết nguyên liệu' : k?.soPhanConLai != null && k.soPhanConLai <= 10 ? `Chỉ còn ${k.soPhanConLai}` : '';

  return (
    <li className="group card flex flex-col overflow-hidden transition hover:shadow-pop motion-reduce:transition-none">
      <div className="relative aspect-[4/3] overflow-hidden rounded-t-2xl bg-line">
        <FoodImage
          src={m.hinhAnh}
          alt={m.tenMon}
          className={`h-full w-full transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${!m.dangBan ? 'grayscale' : ''}`}
        />
        {nhan && (
          <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-semibold tracking-wide text-white shadow-sm backdrop-blur-sm ${BADGE[m.phongCach] ?? 'bg-espresso/90'}`}>
            {nhan}
          </span>
        )}
        {!m.dangBan && (
          <span className="absolute inset-x-0 bottom-0 bg-espresso-dark/80 py-1.5 text-center text-xs font-semibold uppercase tracking-widest text-white">Ngừng bán</span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-serif text-lg font-bold leading-snug text-espresso">{m.tenMon}</h3>
        {m.moTa && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-mute">{m.moTa}</p>}

        {m.khauPhan.length > 1 && (
          <div role="radiogroup" aria-label={`Khẩu phần ${m.tenMon}`} className="mt-3 flex flex-wrap gap-1.5">
            {m.khauPhan.map((x) => (
              <button
                key={x.maKp}
                type="button"
                role="radio"
                aria-checked={x.maKp === k?.maKp}
                onClick={() => setMaKp(x.maKp)}
                className={`min-w-9 rounded-lg border px-2.5 py-1 text-xs font-bold transition motion-reduce:transition-none ${
                  x.maKp === k?.maKp ? 'border-espresso bg-espresso text-white' : 'border-line bg-paper text-espresso-soft hover:border-brass'
                } ${khongBanDuoc(m, x) ? 'opacity-45' : ''}`}
              >
                {x.tenKp}
              </button>
            ))}
          </div>
        )}

        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div>
            <p className="text-xl font-extrabold tabular-nums leading-none text-brass-dark">{k?.gia != null ? vnd(k.gia) : '—'}</p>
            <p className={`mt-1 min-h-4 text-xs ${k?.hetNguyenLieu ? 'font-semibold text-red-700' : 'text-mute'}`}>{ghiChu || k?.quyCach}</p>
          </div>
          <button
            type="button"
            disabled={tat || busy}
            onClick={() => onAdd(k.maKp)}
            className="inline-flex items-center gap-1 rounded-full border border-brass bg-brass-soft px-4 py-2 text-sm font-bold text-espresso transition hover:bg-brass hover:text-espresso-dark active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-brass-soft motion-reduce:transition-none"
          >
            <Plus size={16} aria-hidden="true" /> Thêm
          </button>
        </div>
      </div>
    </li>
  );
}
