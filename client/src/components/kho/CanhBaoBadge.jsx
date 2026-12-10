import { AlertTriangle } from 'lucide-react';

const STYLE = {
  'Dưới mức tối thiểu': { cls: 'bg-red-100 text-red-800', bar: 'bg-red-500', icon: true },
  'Tồn quá nhiều': { cls: 'bg-amber-100 text-amber-800', bar: 'bg-amber-500', icon: true },
  'Bình thường': { cls: 'bg-emerald-100 text-emerald-800', bar: 'bg-emerald-500' },
  'Ngừng sử dụng': { cls: 'bg-stone-100 text-stone-600', bar: 'bg-stone-400' },
};

// Trạng thái tồn: màu + chữ (+ biểu tượng cảnh báo) để không chỉ phân biệt bằng màu
export function CanhBaoBadge({ canhBao }) {
  const s = STYLE[canhBao] ?? STYLE['Bình thường'];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${s.cls}`}>
      {s.icon && <AlertTriangle size={12} aria-hidden="true" />}
      {canhBao}
    </span>
  );
}

// Thanh mức tồn so với mức tối đa; vạch đứng là mức tối thiểu
export function MucTon({ ton, toiThieu, toiDa, canhBao }) {
  const max = Math.max(toiDa, ton, 0.0001);
  const pct = Math.min((ton / max) * 100, 100);
  const vach = Math.min((toiThieu / max) * 100, 100);
  return (
    <div className="relative h-2 w-28 rounded-full bg-line" aria-hidden="true">
      <div className={`h-2 rounded-full ${(STYLE[canhBao] ?? STYLE['Bình thường']).bar}`} style={{ width: `${pct}%` }} />
      <span className="absolute -top-0.5 h-3 w-0.5 bg-ink/60" style={{ left: `${vach}%` }} />
    </div>
  );
}

export const TABLE_HEAD = 'bg-paper text-left text-xs font-semibold uppercase tracking-wide text-mute';
