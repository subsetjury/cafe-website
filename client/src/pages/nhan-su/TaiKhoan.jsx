import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api } from '../../lib/api.js';
import { loiTruong } from '../../lib/loi.js';
import { boDau, ngayGio } from '../../lib/format.js';
import Alert from '../../components/Alert.jsx';
import Badge from '../../components/Badge.jsx';
import Modal from '../../components/Modal.jsx';
import Truong from '../../components/Truong.jsx';
import { PageHeader } from '../../components/ui.jsx';

const TH = 'bg-paper text-left text-xs font-semibold uppercase tracking-wide text-mute';

// Sinh mật khẩu ngẫu nhiên ở trình duyệt (không có ký tự dễ nhầm), luôn có cả chữ và số
function sinhMatKhau(doDai = 10) {
  const kyTu = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  for (;;) {
    const s = Array.from(crypto.getRandomValues(new Uint8Array(doDai)), (x) => kyTu[x % kyTu.length]).join('');
    if (/[A-Za-z]/.test(s) && /\d/.test(s)) return s;
  }
}
function goiYTen(hoTen) {
  const w = boDau(hoTen).split(/\s+/).filter(Boolean);
  if (!w.length) return '';
  const dau = w.slice(0, -1).map((x) => x[0]).join('');
  return dau ? `${w.at(-1)}.${dau}` : w[0];
}

function SaoChep({ text }) {
  const [daChep, setDaChep] = useState(false);
  return (
    <button type="button" className="btn btn-outline !px-3 !py-1.5" onClick={async () => { try { await navigator.clipboard.writeText(text); setDaChep(true); } catch { /* trình duyệt chặn thì chép tay */ } }}>
      {daChep ? 'Đã chép' : 'Chép'}
    </button>
  );
}

// UC19 – Quản lý tài khoản
export default function TaiKhoan() {
  const [data, setData] = useState({ taiKhoan: [], vaiTro: [] });
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [tao, setTao] = useState(false);
  const [datLai, setDatLai] = useState(null);
  const [khoa, setKhoa] = useState(null);        // { tk, loi }
  const [busy, setBusy] = useState(false);

  const tai = useCallback(async () => setData(await api('/nhan-su/tai-khoan')), []);
  useEffect(() => { tai().catch((e) => setNotice({ kind: 'error', text: e.message })).finally(() => setLoading(false)); }, [tai]);

  async function xacNhanKhoa() {
    setBusy(true);
    try {
      await api(`/nhan-su/tai-khoan/${khoa.tk.maTk}/khoa`, { method: 'POST' });
      setNotice({ kind: 'ok', text: `Đã khóa tài khoản ${khoa.tk.tenDangNhap}. Phiên đang đăng nhập của tài khoản này hết hiệu lực ngay.` });
      setKhoa(null); await tai();
    } catch (e) { setKhoa((x) => ({ ...x, loi: e.message })); } finally { setBusy(false); }               // 4b: tự khóa, quản trị cuối
  }
  async function moKhoa(tk) {
    try { await api(`/nhan-su/tai-khoan/${tk.maTk}/mo-khoa`, { method: 'POST' }); setNotice({ kind: 'ok', text: `Đã mở khóa ${tk.tenDangNhap}.` }); await tai(); }
    catch (e) { setNotice({ kind: 'error', text: e.message }); }
  }

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Tài khoản"
        subtitle="Tạo tài khoản đăng nhập cho nhân viên, đặt lại mật khẩu, khóa hoặc mở khóa. Quyền dùng chức năng cấp ở mục Phân quyền."
        actions={<button type="button" className="btn btn-primary" onClick={() => setTao(true)}><Plus size={16} aria-hidden="true" /> Tạo tài khoản</button>}
      />
      <div className="mt-4"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>
      {loading && <p className="mt-6 text-sm text-mute">Đang tải...</p>}
      {data.taiKhoan.length > 0 && (
        <div className="card mt-5 overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className={TH}>
              <th className="px-5 py-3">Tài khoản</th><th className="px-3 py-3">Nhân viên</th><th className="px-3 py-3">Vai trò</th>
              <th className="px-3 py-3 text-right">Quyền</th><th className="px-3 py-3">Đăng nhập gần nhất</th><th className="px-3 py-3">Trạng thái</th><th className="px-5 py-3"><span className="sr-only">Thao tác</span></th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {data.taiKhoan.map((t) => (
                <tr key={t.maTk} className={t.trangThai === 'Bị khóa' ? 'text-mute' : ''}>
                  <td className="px-5 py-3 font-semibold">{t.tenDangNhap}</td>
                  <td className="px-3 py-3">{t.hoTen}<span className="block text-xs text-mute">{t.chucVu}{t.nhanVienNghiViec ? ', đã nghỉ việc' : ''}</span></td>
                  <td className="px-3 py-3">{t.vaiTro}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{t.soQuyen}/23</td>
                  <td className="whitespace-nowrap px-3 py-3 text-mute">{t.lanDangNhapCuoi ? ngayGio(t.lanDangNhapCuoi) : 'Chưa đăng nhập'}</td>
                  <td className="px-3 py-3"><Badge tone={t.trangThai === 'Hoạt động' ? 'ok' : 'bad'}>{t.trangThai}</Badge></td>
                  <td className="whitespace-nowrap px-5 py-3 text-right">
                    <Link to={`/nhan-su/phan-quyen?tk=${t.maTk}`} className="btn btn-outline !px-3 !py-1.5">Phân quyền</Link>
                    <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5" onClick={() => setDatLai(t)}>Đặt lại mật khẩu</button>
                    {t.trangThai === 'Hoạt động'
                      ? <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5 !text-red-800" onClick={() => setKhoa({ tk: t, loi: null })}>Khóa</button>
                      : <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5" onClick={() => moKhoa(t)}>Mở khóa</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></div>
      )}

      {tao && <TaoDialog vaiTro={data.vaiTro} onClose={() => setTao(false)} onDone={tai} />}
      {datLai && <DatLaiDialog tk={datLai} onClose={() => setDatLai(null)} onDone={(msg) => { setNotice({ kind: 'ok', text: msg }); }} />}

      {khoa && (
        <Modal title={`Khóa tài khoản ${khoa.tk.tenDangNhap}?`} onClose={() => setKhoa(null)}
          footer={(<>
            <button type="button" className="btn btn-outline" onClick={() => setKhoa(null)}>Đóng</button>
            {!khoa.loi && <button type="button" className="btn btn-danger" disabled={busy} onClick={xacNhanKhoa}>{busy ? 'Đang xử lý...' : 'Khóa'}</button>}
          </>)}>
          {!khoa.loi && <p className="text-sm">{khoa.tk.hoTen} sẽ không đăng nhập được nữa và phiên đang mở bị đăng xuất ngay. Có thể mở khóa lại bất cứ lúc nào.</p>}
          <Alert kind="error">{khoa.loi}</Alert>
        </Modal>
      )}
    </div>
  );
}

function TaoDialog({ vaiTro, onClose, onDone }) {
  const [ds, setDs] = useState(null);
  const [f, setF] = useState({ maNv: '', tenDangNhap: '', vaiTro: 'Nhân viên', matKhau: '' });
  const [loi, setLoi] = useState({});
  const [error, setError] = useState('');
  const [xong, setXong] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  useEffect(() => { api('/nhan-su/tai-khoan/nhan-vien-chua-co').then((r) => setDs(r.nhanVien)).catch((e) => setError(e.message)); }, []);

  function chonNv(e) {
    const nv = ds.find((n) => String(n.maNv) === e.target.value);
    setF((x) => ({ ...x, maNv: e.target.value, tenDangNhap: x.tenDangNhap || (nv ? goiYTen(nv.hoTen) : '') }));
  }

  async function luu(e) {
    e.preventDefault();
    setBusy(true); setLoi({}); setError('');
    try {
      const r = await api('/nhan-su/tai-khoan', { method: 'POST', body: f });
      setXong({ tk: r.taiKhoan, matKhau: f.matKhau });
      onDone();
    } catch (err) {
      if (err.data?.loi) setLoi(loiTruong(err)); else setError(err.message);                 // 4a: trùng tên, mật khẩu yếu
    } finally { setBusy(false); }
  }

  if (xong) {
    return (
      <Modal title="Đã tạo tài khoản" onClose={onClose} footer={<button type="button" className="btn btn-primary" onClick={onClose}>Xong</button>}>
        <div className="space-y-3 text-sm">
          <Alert kind="ok">Tài khoản cho {xong.tk.hoTen} đã sẵn sàng với quyền mặc định của vai trò {xong.tk.vaiTro} ({xong.tk.soQuyen} chức năng).</Alert>
          <dl className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-paper/60 p-4">
            <dt className="text-mute">Tên đăng nhập</dt><dd className="font-mono font-semibold">{xong.tk.tenDangNhap}</dd><dd><SaoChep text={xong.tk.tenDangNhap} /></dd>
            <dt className="text-mute">Mật khẩu</dt><dd className="font-mono font-semibold">{xong.matKhau}</dd><dd><SaoChep text={xong.matKhau} /></dd>
          </dl>
          <p className="text-xs text-mute">Hãy chuyển thông tin này cho nhân viên và nhắc đổi mật khẩu ở lần đăng nhập đầu. Mật khẩu không xem lại được sau khi đóng hộp thoại.</p>
        </div>
      </Modal>
    );
  }
  return (
    <Modal title="Tạo tài khoản" onClose={onClose}
      footer={(<>
        <button type="button" className="btn btn-outline" onClick={onClose}>Hủy</button>
        <button type="submit" form="tk-form" className="btn btn-primary" disabled={busy || (ds && ds.length === 0)}>{busy ? 'Đang tạo...' : 'Tạo tài khoản'}</button>
      </>)}>
      {ds && ds.length === 0 ? (
        <p className="text-sm">Mọi nhân viên đang làm việc đều đã có tài khoản. Hãy thêm hồ sơ nhân viên mới ở mục <Link to="/nhan-su/nhan-vien" className="font-semibold underline underline-offset-4">Hồ sơ nhân viên</Link> trước.</p>
      ) : (
        <form id="tk-form" onSubmit={luu} className="space-y-4" noValidate>
          <Truong nhan="Nhân viên" loi={loi.maNv}>
            <select autoFocus className="input" value={f.maNv} onChange={chonNv}>
              <option value="">{ds ? 'Chọn nhân viên chưa có tài khoản...' : 'Đang tải...'}</option>
              {(ds ?? []).map((n) => <option key={n.maNv} value={n.maNv}>{n.hoTen} ({n.chucVu})</option>)}
            </select>
          </Truong>
          <Truong nhan="Tên đăng nhập" loi={loi.tenDangNhap} goiY="Chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang (3 đến 50 ký tự)"><input className="input" value={f.tenDangNhap} onChange={set('tenDangNhap')} autoCapitalize="none" spellCheck="false" /></Truong>
          <Truong nhan="Vai trò" loi={loi.vaiTro} goiY="Quyền mặc định được cấp theo vai trò, chỉnh lại ở mục Phân quyền."><select className="input" value={f.vaiTro} onChange={set('vaiTro')}>{vaiTro.map((v) => <option key={v}>{v}</option>)}</select></Truong>
          <Truong nhan="Mật khẩu ban đầu" loi={loi.matKhau} goiY="Ít nhất 8 ký tự, có cả chữ và số.">
            <span className="flex gap-2"><input className="input font-mono" value={f.matKhau} onChange={set('matKhau')} autoComplete="off" /><button type="button" className="btn btn-outline shrink-0" onClick={() => setF((x) => ({ ...x, matKhau: sinhMatKhau() }))}>Sinh ngẫu nhiên</button></span>
          </Truong>
          <Alert kind="error">{error}</Alert>
        </form>
      )}
    </Modal>
  );
}

function DatLaiDialog({ tk, onClose, onDone }) {
  const [cach, setCach] = useState('tuSinh');
  const [mk, setMk] = useState('');
  const [error, setError] = useState('');
  const [ketQua, setKetQua] = useState(null);
  const [busy, setBusy] = useState(false);

  async function luu() {
    setBusy(true); setError('');
    try {
      const r = await api(`/nhan-su/tai-khoan/${tk.maTk}/dat-lai-mat-khau`, { method: 'POST', body: cach === 'tuSinh' ? { tuDong: true } : { matKhau: mk } });
      setKetQua(r); onDone(`Đã đặt lại mật khẩu cho ${tk.tenDangNhap}.`);
    } catch (e) { setError(e.message); } finally { setBusy(false); }                         // 4a: mật khẩu yếu
  }

  if (ketQua) {
    return (
      <Modal title="Đã đặt lại mật khẩu" onClose={onClose} footer={<button type="button" className="btn btn-primary" onClick={onClose}>Xong</button>}>
        <div className="space-y-3 text-sm">
          <p>{ketQua.message}</p>
          {ketQua.matKhauTam && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-brass/40 bg-brass-soft/40 p-4">
              <div><span className="text-xs text-mute">Mật khẩu tạm (chỉ hiện một lần)</span><p className="font-mono text-lg font-bold">{ketQua.matKhauTam}</p></div>
              <SaoChep text={ketQua.matKhauTam} />
            </div>
          )}
        </div>
      </Modal>
    );
  }
  return (
    <Modal title={`Đặt lại mật khẩu: ${tk.tenDangNhap}`} onClose={onClose}
      footer={(<>
        <button type="button" className="btn btn-outline" onClick={onClose}>Hủy</button>
        <button type="button" className="btn btn-primary" disabled={busy || (cach === 'thuCong' && !mk)} onClick={luu}>{busy ? 'Đang lưu...' : 'Đặt lại'}</button>
      </>)}>
      <div className="space-y-3 text-sm">
        <label className="flex items-center gap-2"><input type="radio" name="cach" checked={cach === 'tuSinh'} onChange={() => setCach('tuSinh')} /> Hệ thống tự sinh mật khẩu tạm</label>
        <label className="flex items-center gap-2"><input type="radio" name="cach" checked={cach === 'thuCong'} onChange={() => setCach('thuCong')} /> Tự nhập mật khẩu mới</label>
        {cach === 'thuCong' && <input className="input font-mono" value={mk} onChange={(e) => setMk(e.target.value)} placeholder="Ít nhất 8 ký tự, có cả chữ và số" autoComplete="off" />}
        <p className="text-xs text-mute">Các phiên đang đăng nhập của {tk.hoTen} sẽ hết hiệu lực.</p>
        <Alert kind="error">{error}</Alert>
      </div>
    </Modal>
  );
}
