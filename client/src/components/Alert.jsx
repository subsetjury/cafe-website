import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

const STYLE = {
  error: { box: 'border-red-200 bg-red-50 text-red-900', Icon: AlertCircle, icon: 'text-red-600' },
  ok: { box: 'border-emerald-200 bg-emerald-50 text-emerald-900', Icon: CheckCircle2, icon: 'text-emerald-600' },
  info: { box: 'border-sky-200 bg-sky-50 text-sky-900', Icon: Info, icon: 'text-sky-600' },
};

export default function Alert({ kind = 'info', children }) {
  if (!children) return null;
  const { box, Icon, icon } = STYLE[kind];
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${box}`}>
      <Icon size={18} className={`mt-0.5 shrink-0 ${icon}`} aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}
