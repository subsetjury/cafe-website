import { Menu, Coffee } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

// Thanh trên cùng: nút mở menu (điện thoại) và thông tin người dùng
export default function Topbar({ onMenu }) {
  const { user } = useAuth();
  const initial = user.name.trim().split(/\s+/).pop()?.[0] ?? '?';

  return (
    <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-paper/90 px-4 py-3 backdrop-blur lg:px-10">
      <button type="button" onClick={onMenu} aria-label="Mở menu" className="rounded-xl p-2 text-espresso hover:bg-paper lg:hidden">
        <Menu size={22} />
      </button>
      <div className="flex items-center gap-2 lg:hidden">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-espresso text-brass-light"><Coffee size={17} /></span>
        <span className="font-serif text-lg font-bold text-espresso">Café Nhóm 8</span>
      </div>

      <div className="ml-auto flex items-center gap-3">
        <div className="hidden text-right sm:block">
          <p className="text-sm font-semibold leading-tight text-ink">{user.name}</p>
          <p className="text-xs text-mute">{user.roleLabel}</p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brass-soft text-sm font-bold text-brass-dark" aria-hidden="true">
          {initial}
        </span>
      </div>
    </header>
  );
}
