import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Search } from 'lucide-react';
import { api } from '../../lib/api.js';
import { boDau } from '../../lib/format.js';
import { useAuth } from '../../context/AuthContext.jsx';
import Alert from '../../components/Alert.jsx';
import Badge from '../../components/Badge.jsx';
import { PageHeader } from '../../components/ui.jsx';

const chuanHoa = (set, vaiTro) => JSON.stringify([[...set].sort((a, b) => a - b), vaiTro]);

// UC20 – Phân quyền hệ thống theo từng tài khoản
export default function PhanQuyen() {
  const { user, lamMoi } = useAuth();
  const [params, setParams] = useSearchParams();
  const maTk = params.get('tk');
  const [ds, setDs] = useState(null);
  const [vaiTroDs, setVaiTroDs] = useState([]);
  const [q, setQ] = useState('');
  const [pq, setPq] = useState(null);                  // dữ liệu từ server của tài khoản đang chọn
  const [chon, setChon] = useState(new Set());         // các UC đang tích
  const [vaiTro, setVaiTro] = useState('');
  const [goc, setGoc] = useState('');
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const taiDs = useCallback(async () => { const r = await api('/nhan-su/tai-khoan'); setDs(r.taiKhoan); setVaiTroDs(r.vaiTro); }, []);
  useEffect(() => { taiDs().catch((e) => { setDs([]); setNotice({ kind: 'error', text: e.message }); }); }, [taiDs]);

  const nap = (d) => {
    setPq(d);
    const s = new Set(d.chucNang.filter((c) => c.coQuyen).map((c) => c.uc));
    setChon(s); setVaiTro(d.taiKhoan.vaiTro); setGoc(chuanHoa(s, d.taiKhoan.vaiTro));
  };
  const taiPq = useCallback(async () => {
    if (!maTk) { setPq(null); return; }
    try { nap(await api(`/nhan-su/phan-quyen/${maTk}`)); } catch (e) { setPq(null); setNotice({ kind: 'error', text: e.message }); }
  }, [maTk]);
  useEffect(() => { taiPq(); }, [taiPq]);

  const daSua = pq && chuanHoa(chon, vaiTro) !== goc;
  const nhom = useMemo(() => {
    const m = new Map();
    for (const c of pq?.chucNang ?? []) { if (!m.has(c.nhom)) m.set(c.nhom, []); m.get(c.nhom).push(c); }
    return [...m];
  }, [pq]);

  function chonTk(t) {
    if (daSua && !window.confirm('Quyền đang sửa chưa được lưu. Bỏ các thay đổi này?')) return;
    setNotice(null); setParams({ tk: String(t.maTk) });
  }
  const bat = (uc) => setChon((s) => { const n = new Set(s); if (n.has(uc)) n.delete(uc); else n.add(uc); return n; });
  const batNhom = (cn) => setChon((s) => {
    const n = new Set(s);
    const tatCa = cn.every((c) => n.has(c.uc));
    for (const c of cn) { if (tatCa) n.delete(c.uc); else n.add(c.uc); }
    return n;
  });

  async function luu() {
    setBusy(true); setNotice(null);
    try {
      const r = await api(`/nhan-su/phan-quyen/${pq.taiKhoan.maTk}`, { method: 'PUT', body: { quyen: [...chon].sort((a, b) => a - b), vaiTro } });
      nap(r);
      setNotice({ kind: 'ok', text: `Đã lưu phân quyền của ${r.taiKhoan.tenDangNhap}. Quyền mới có hiệu lực ngay ở các thao tác tiếp theo.` });
      await taiDs();
      if (r.taiKhoan.maTk === user.maTk) await lamMoi();                                      // quyền của chính mình: làm mới menu
    } catch (e) { setNotice({ kind: 'error', text: e.message }); } finally { setBusy(false); }  // 4a: tự gỡ quyền quản trị, quản trị cuối
  }

  const key = boDau(q).trim();
  const hien = (ds ?? []).filter((t) => !key || boDau(t.tenDangNhap).includes(key) || boDau(t.hoTen).includes(key));
  const laChinhMinh = pq?.taiKhoan.maTk === user.maTk;
  const quanTri = chon.has(19) && chon.has(20);

  return (
    <div className="max-w-6xl">
      <PageHeader title="Phân quyền" subtitle="Chọn tài khoản rồi tích các chức năng được phép dùng. Menu của người dùng chỉ hiện những nhóm họ có quyền." />
      <div className="mt-5 lg:grid lg:grid-cols-[20rem_1fr] lg:items-start lg:gap-6">
        <aside className="card p-4" aria-label="Danh sách tài khoản">
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
            <input type="search" className="input !pl-10" placeholder="Tên đăng nhập hoặc họ tên..." aria-label="Tìm tài khoản" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <ul className="mt-3 max-h-[62vh] divide-y divide-line overflow-y-auto text-sm">
            {hien.map((t) => (
              <li key={t.maTk}>
                <button type="button" aria-current={String(t.maTk) === maTk} onClick={() => chonTk(t)}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-paper ${String(t.maTk) === maTk ? 'bg-brass-soft/50' : ''}`}>
                  <span className="min-w-0"><span className="block font-semibold">{t.tenDangNhap}</span><span className="block truncate text-xs text-mute">{t.hoTen}, {t.vaiTro}</span></span>
                  <span className="shrink-0 text-right">{t.trangThai === 'Bị khóa' && <Badge tone="bad">Khóa</Badge>}<span className="block text-xs tabular-nums text-mute">{t.soQuyen}/23</span></span>
                </button>
              </li>
            ))}
            {ds && hien.length === 0 && <li className="px-3 py-6 text-center text-mute">Không tìm thấy tài khoản.</li>}
          </ul>
        </aside>

        <section className="mt-6 lg:mt-0" aria-label="Quyền của tài khoản">
          <div className="mb-3"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>
          {!pq && <div className="card px-8 py-14 text-center text-sm text-mute">Chọn một tài khoản ở bên trái để xem và sửa quyền.</div>}
          {pq && (
            <div className="card p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-espresso">{pq.taiKhoan.tenDangNhap}</h2>
                  <p className="text-sm text-mute">{pq.taiKhoan.hoTen}, {pq.taiKhoan.chucVu}{laChinhMinh ? ' (tài khoản của bạn)' : ''}</p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="block text-xs font-semibold text-mute">Vai trò
                    <select className="input mt-1 !w-auto" value={vaiTro} onChange={(e) => setVaiTro(e.target.value)}>{vaiTroDs.map((v) => <option key={v}>{v}</option>)}</select>
                  </label>
                  <button type="button" className="btn btn-outline" onClick={() => setChon(new Set(pq.macDinh[vaiTro]))}>Đặt theo quyền mặc định</button>
                </div>
              </div>

              <div className="mt-5 space-y-5">
                {nhom.map(([ten, cn]) => (
                  <fieldset key={ten}>
                    <legend className="flex w-full items-center justify-between gap-3 text-sm font-bold text-espresso">
                      {ten}
                      <button type="button" className="text-xs font-semibold text-brass-dark underline underline-offset-4" onClick={() => batNhom(cn)}>{cn.every((c) => chon.has(c.uc)) ? 'Bỏ cả nhóm' : 'Chọn cả nhóm'}</button>
                    </legend>
                    <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                      {cn.map((c) => (
                        <li key={c.uc}>
                          <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm ${chon.has(c.uc) ? 'border-brass/50 bg-brass-soft/30' : 'border-line bg-white'}`}>
                            <input type="checkbox" checked={chon.has(c.uc)} onChange={() => bat(c.uc)} />
                            <span><span className="text-xs tabular-nums text-mute">{c.maUc}</span> {c.ten}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </fieldset>
                ))}
              </div>

              {(chon.has(19) || chon.has(20)) && (
                <p className="mt-5 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  Quyền Quản lý tài khoản (UC19) và Phân quyền (UC20) cho phép quản trị toàn bộ hệ thống.{!quanTri ? ' Tài khoản này mới có một trong hai quyền đó.' : ''}
                </p>
              )}

              <div className="mt-6 flex items-center justify-end gap-3 border-t border-line pt-4">
                <span className="mr-auto text-sm text-mute">{chon.size}/23 chức năng{daSua ? <strong className="ml-3 text-amber-800">Có thay đổi chưa lưu</strong> : ''}</span>
                <button type="button" className="btn btn-outline" disabled={!daSua || busy} onClick={() => nap(pq)}>Hoàn tác</button>
                <button type="button" className="btn btn-primary" disabled={!daSua || busy} onClick={luu}>{busy ? 'Đang lưu...' : 'Lưu phân quyền'}</button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
