import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Coffee, KeyRound, LayoutDashboard, LogOut, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { visibleGroups } from '../config/navigation.js';
import DoiMatKhauDialog from './DoiMatKhauDialog.jsx';

const itemClass = ({ isActive }) =>
  `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors motion-reduce:transition-none ${
    isActive
      ? 'bg-brass/15 text-brass-light ring-1 ring-brass/40'
      : 'text-white/70 hover:bg-white/5 hover:text-white'
  }`;

export default function Sidebar({ open, onClose }) {
  const { user, logout } = useAuth();
  const groups = visibleGroups(user.ucs);
  const [doiMk, setDoiMk] = useState(false);

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-espresso-dark/50 backdrop-blur-[2px] lg:hidden" onClick={onClose} aria-hidden="true" />}
      <aside
        aria-label="Menu chức năng"
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-brass/25 bg-espresso text-white transition-transform motion-reduce:transition-none lg:sticky lg:top-0 lg:h-screen lg:w-auto lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center gap-3 px-5 py-5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-brass/60 bg-espresso-dark text-brass-light shadow-lg shadow-black/25">
            <Coffee size={22} />
          </span>
          <div className="min-w-0">
            <p className="font-serif text-lg font-bold leading-tight text-brass-light">Café Nhóm 8</p>
            <p className="truncate text-xs text-white/55">{user.roleLabel}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng menu" className="ml-auto rounded-lg p-1.5 text-white/70 hover:bg-white/10 lg:hidden">
            <X size={20} />
          </button>
        </div>

        <div className="ornament px-5 text-xs" aria-hidden="true">✦</div>

        <nav className="mt-2 flex-1 overflow-y-auto px-3 pb-4 [scrollbar-width:thin]">
          <NavLink to="/" end className={itemClass}>
            <LayoutDashboard size={19} className="shrink-0" aria-hidden="true" />
            Trang chủ
          </NavLink>

          {groups.map((g) => (
            <section key={g.id}>
              <h2 className="px-3 pb-1.5 pt-6 text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-brass/80">{g.label}</h2>
              <ul className="space-y-1">
                {g.items.map((uc) => (
                  <li key={uc.id}>
                    <NavLink to={uc.path} className={itemClass}>
                      <uc.icon size={19} className="shrink-0" aria-hidden="true" />
                      {uc.title}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>

        <div className="border-t border-brass/20 p-3">
          <p className="truncate px-3 pb-1 text-xs text-white/55">{user.name}{user.tenDangNhap ? ` (${user.tenDangNhap})` : ''}</p>
          <button
            type="button"
            onClick={() => setDoiMk(true)}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <KeyRound size={19} aria-hidden="true" />
            Đổi mật khẩu
          </button>
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut size={19} aria-hidden="true" />
            Đăng xuất
          </button>
        </div>
      </aside>
      {doiMk && <DoiMatKhauDialog onClose={() => setDoiMk(false)} />}
    </>
  );
}
