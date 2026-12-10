const KEY = 'cafe_session';

export function loadSession() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
export function saveSession(session) { localStorage.setItem(KEY, JSON.stringify(session)); }
export function clearSession() { localStorage.removeItem(KEY); }

export async function api(path, { method = 'GET', body } = {}) {
  const session = loadSession();
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Không kết nối được máy chủ. Hãy chạy server bằng "npm run dev" trong thư mục server.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/auth/login') {
    window.dispatchEvent(new CustomEvent('cafe:het-phien', { detail: data.message }));   // AuthContext sẽ đăng xuất
  }
  if (!res.ok) {
    throw Object.assign(new Error(data.message || 'Có lỗi xảy ra'), { status: res.status, code: data.code, data });
  }
  return data;
}
