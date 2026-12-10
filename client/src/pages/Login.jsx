import { useEffect, useState } from 'react';
import { BadgeCheck, ChevronRight, Coffee, ConciergeBell, KeyRound, Loader2, Warehouse } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { visibleGroups } from '../config/navigation.js';
import { PhotoBackdrop } from '../components/FoodImage.jsx';
import { BANNER_BARISTA } from '../config/images.js';

const ROLE_ICON = { nhanvien: ConciergeBell, kho: Warehouse, quanly: BadgeCheck };

export default function Login() {
  const { login, loginRole, phienHet } = useAuth();
  const [ten, setTen] = useState('');
  const [mk, setMk] = useState('');
  const [demo, setDemo] = useState({ demo: false, roles: [] });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/auth/roles').then(setDemo).catch(() => {});       // lỗi mạng sẽ hiện khi bấm đăng nhập
  }, []);

  const thuLai = async (fn) => {
    setSubmitting(true);
    setError('');
    try {
      await fn();                                             // đăng nhập xong, App tự chuyển về trang chủ
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    if (ten.trim() && mk) thuLai(() => login(ten.trim(), mk));
  };

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[2fr_3fr]">
      <div className="relative isolate overflow-hidden bg-espresso px-8 py-10 text-white lg:flex lg:min-h-screen lg:flex-col lg:justify-between lg:px-14 lg:py-14">
        <PhotoBackdrop src={BANNER_BARISTA} />
        <div className="absolute inset-0 bg-gradient-to-t from-espresso-dark via-espresso/75 to-espresso/45" aria-hidden="true" />
        <div className="relative flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-brass/60 bg-espresso-dark/80 text-brass-light"><Coffee size={24} /></span>
          <span className="font-serif text-2xl font-bold text-brass-light">Café Nhóm 8</span>
        </div>
        <div className="relative mt-16 lg:mt-0">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brass-light">Café &amp; Bistro</p>
          <h1 className="mt-3 font-serif text-3xl font-bold leading-tight lg:text-5xl">Một tách espresso,<br />một câu chuyện châu Âu.</h1>
          <div className="ornament mt-5 max-w-[14rem] text-sm" aria-hidden="true">✦</div>
          <p className="mt-5 max-w-sm leading-relaxed text-white/75">
            Bán hàng, đặt bàn, kho, thực đơn, nhân sự và báo cáo trong một hệ thống.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center px-6 py-10 lg:px-16">
        <div className="w-full max-w-lg">
          <h2 className="text-2xl font-extrabold text-espresso">Đăng nhập</h2>
          <p className="mt-1 text-sm text-mute">Dùng tài khoản do quản lý cấp.</p>

          {phienHet && <p role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">{phienHet}</p>}

          <form onSubmit={submit} className="mt-5 space-y-4">
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-espresso">Tên đăng nhập</span>
              <input className="input" value={ten} onChange={(e) => setTen(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck="false" autoFocus />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-espresso">Mật khẩu</span>
              <input className="input" type="password" value={mk} onChange={(e) => setMk(e.target.value)} autoComplete="current-password" />
            </label>
            {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">{error}</p>}
            <button type="submit" disabled={!ten.trim() || !mk || submitting} className="btn btn-primary btn-lg w-full sm:w-auto">
              {submitting ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <KeyRound size={18} aria-hidden="true" />}
              {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </button>
          </form>

          {demo.demo && demo.roles.length > 0 && (
            <section className="mt-9" aria-label="Đăng nhập nhanh">
              <div className="ornament text-xs" aria-hidden="true">✦</div>
              <h3 className="mt-3 text-sm font-bold text-espresso">Xem thử nhanh theo vai trò</h3>
              <p className="mt-0.5 text-xs text-mute">Chỉ có ở bản chạy thử. Khi triển khai thật, đặt DEMO_LOGIN=0 để tắt.</p>
              <ul className="mt-3 space-y-2.5">
                {demo.roles.map((r) => {
                  const Icon = ROLE_ICON[r.key] ?? BadgeCheck;
                  return (
                    <li key={r.key}>
                      <button type="button" disabled={submitting} onClick={() => thuLai(() => loginRole(r.key))}
                        className="card flex w-full items-center gap-4 p-3.5 text-left transition hover:border-brass/50 disabled:opacity-60">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-paper text-espresso"><Icon size={22} aria-hidden="true" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold text-espresso">{r.label}</span>
                          <span className="mt-0.5 block text-xs text-mute">{visibleGroups(r.ucs).map((g) => g.label).join(', ')}</span>
                        </span>
                        <ChevronRight size={18} className="shrink-0 text-mute" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
