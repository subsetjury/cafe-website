import { useEffect, useState } from 'react';
import { Hammer } from 'lucide-react';
import { api } from '../lib/api.js';
import { GROUPS } from '../config/navigation.js';
import { PageHeader } from '../components/ui.jsx';

// Trang giữ chỗ cho mỗi chức năng. Thay bằng giao diện thật khi cài đặt từng chức năng.
export default function UcPage({ uc }) {
  const [state, setState] = useState({ status: 'loading', message: '' });
  const group = GROUPS.find((g) => g.id === uc.group);

  useEffect(() => {
    setState({ status: 'loading', message: '' });
    api(`/uc/${uc.id}`)
      .then((d) => setState({ status: 'ok', message: d.message }))
      .catch((e) => setState({ status: 'error', message: e.message }));
  }, [uc.id]);

  return (
    <div className="max-w-3xl">
      <PageHeader title={uc.title} subtitle={`${group?.label}. ${uc.desc}`} />

      <div className="card mt-8 flex flex-col items-center px-6 py-14 text-center">
        <span className={`flex h-16 w-16 items-center justify-center rounded-3xl ${group?.tile}`}>
          <uc.icon size={30} aria-hidden="true" />
        </span>
        <h2 className="mt-5 flex items-center gap-2 text-lg font-bold text-espresso"><Hammer size={18} aria-hidden="true" /> Đang được xây dựng</h2>
        <p className="mt-1 max-w-sm text-sm text-mute">Giao diện của chức năng này sẽ được cài đặt tại đây.</p>
      </div>

      <p
        className={`mt-4 text-sm ${state.status === 'error' ? 'text-red-800' : 'text-mute'}`}
        role={state.status === 'error' ? 'alert' : undefined}
      >
        {state.status === 'loading' ? 'Đang kiểm tra kết nối API...' : state.message}
      </p>
    </div>
  );
}
