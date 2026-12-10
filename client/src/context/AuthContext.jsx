import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, loadSession, saveSession, clearSession } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => loadSession());
  const [phienHet, setPhienHet] = useState('');   // lý do bị đăng xuất (hết hạn, bị khóa, đổi mật khẩu...)

  const dat = (data) => { saveSession(data); setSession(data); setPhienHet(''); };

  // Đăng nhập bằng tên đăng nhập và mật khẩu
  const login = async (tenDangNhap, matKhau) => dat(await api('/auth/login', { method: 'POST', body: { tenDangNhap, matKhau } }));
  // Đăng nhập nhanh theo vai trò (chỉ có khi server bật DEMO_LOGIN)
  const loginRole = async (role) => dat(await api('/auth/login', { method: 'POST', body: { role } }));

  const logout = useCallback(() => { clearSession(); setSession(null); }, []);

  // Sau khi đổi mật khẩu, server cấp token mới cho phiên hiện tại
  const capNhatToken = (token) => {
    const next = { ...(loadSession() ?? {}), token };
    saveSession(next);
    setSession(next);
  };

  // Tải lại thông tin và quyền (dùng sau khi quản lý đổi quyền của chính mình)
  const lamMoi = useCallback(async () => {
    const { user: moi } = await api('/auth/me');
    const next = { ...(loadSession() ?? {}), user: moi };
    saveSession(next);
    setSession(next);
  }, []);

  // Server báo 401 (hết hạn, tài khoản bị khóa, mật khẩu đã đổi): đăng xuất và nói rõ lý do
  useEffect(() => {
    const onHetPhien = (e) => { clearSession(); setSession(null); setPhienHet(e.detail || 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.'); };
    window.addEventListener('cafe:het-phien', onHetPhien);
    return () => window.removeEventListener('cafe:het-phien', onHetPhien);
  }, []);

  // Làm mới thông tin và quyền khi mở lại trang
  useEffect(() => {
    if (!session?.token) return;
    let huy = false;
    api('/auth/me')
      .then(({ user }) => {
        if (huy) return;
        const cur = loadSession();
        if (!cur?.token) return;
        const next = { ...cur, user };
        saveSession(next);
        setSession(next);
      })
      .catch(() => {});
    return () => { huy = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const user = session?.user ?? null;
  const can = (ucId) => !!user && user.ucs.includes(ucId);

  return (
    <AuthContext.Provider value={{ user, login, loginRole, logout, can, capNhatToken, lamMoi, phienHet }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
