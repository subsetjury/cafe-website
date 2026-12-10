import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';

// Tiêu đề trang: có thể kèm liên kết quay lại, mô tả ngắn và vùng nút thao tác bên phải
export function PageHeader({ title, subtitle, back, actions }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {back && (
          <Link to={back.to} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-brass-dark hover:text-espresso">
            <ChevronLeft size={16} aria-hidden="true" />
            {back.label}
          </Link>
        )}
        <h1 className="text-2xl font-extrabold tracking-tight text-espresso lg:text-[1.7rem]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-mute">{subtitle}</p>}
      </div>
      {actions}
    </header>
  );
}

// Trạng thái bàn: màu + chữ + chấm để không chỉ phân biệt bằng màu
export const TABLE_STATUS = {
  'Trống': { badge: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-500', strip: 'bg-emerald-500', tile: 'bg-emerald-50 text-emerald-700' },
  'Đang phục vụ': { badge: 'bg-amber-100 text-amber-800', dot: 'bg-amber-500', strip: 'bg-amber-500', tile: 'bg-amber-50 text-amber-700' },
  'Đã đặt': { badge: 'bg-sky-100 text-sky-800', dot: 'bg-sky-500', strip: 'bg-sky-500', tile: 'bg-sky-50 text-sky-700' },
};

export function StatusBadge({ status }) {
  const s = TABLE_STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${s?.badge ?? 'bg-stone-100 text-stone-700'}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s?.dot ?? 'bg-stone-400'}`} aria-hidden="true" />
      {status}
    </span>
  );
}
