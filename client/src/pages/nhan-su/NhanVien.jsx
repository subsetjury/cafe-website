import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, SearchX } from 'lucide-react';
import { api } from '../../lib/api.js';
import { loiTruong } from '../../lib/loi.js';
import { ngayVi, ngayInput } from '../../lib/format.js';
import Alert from '../../components/Alert.jsx';
import Badge from '../../components/Badge.jsx';
import Modal from '../../components/Modal.jsx';
import Truong from '../../components/Truong.jsx';
import { PageHeader } from '../../components/ui.jsx';

const TH = 'bg-paper text-left text-xs font-semibold uppercase tracking-wide text-mute';
const LOC = [{ key: 'Đang làm việc', label: 'Đang làm việc' }, { key: 'Đã nghỉ việc', label: 'Đã nghỉ việc' }, { key: '', label: 'Tất cả' }];

// UC17 – Quản lý hồ sơ nhân viên
export default function NhanVien() {
  const [data, setData] = useState({ nhanVien: [], chucVu: [] });
  const [q, setQ] = useState('');
  const [trangThai, setTrangThai] = useState('Đang làm việc');
  const [chucVu, setChucVu] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(null);
  const [nghi, setNghi] = useState(null);       // { nv, loi }
  const [xoa, setXoa] = useState(null);         // { nv, loi }
  const [busy, setBusy] = useState(false);

  const tai = useCallback(async () => setData(await api(`/nhan-su/nhan-vien?${new URLSearchParams({ q, trangThai, chucVu })}`)), [q, trangThai, chucVu]);
  useEffect(() => {
    const t = setTimeout(() => { tai().catch((e) => setNotice({ kind: 'error', text: e.message })).finally(() => setLoading(false)); }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [tai, q]);

  async function choNghi() {
    setBusy(true);
    try {
      const r = await api(`/nhan-su/nhan-vien/${nghi.nv.maNv}/nghi-viec`, { method: 'POST' });
      setNghi(null);
      setNotice({ kind: 'ok', text: `${r.nhanVien.hoTen} đã nghỉ việc.${r.daKhoaTaiKhoan ? ' Tài khoản đã bị khóa.' : ''}${r.soCaDaGo ? ` Đã gỡ ${r.soCaDaGo} ca làm từ ngày mai.` : ''}` });
      await tai();
    } catch (e) { setNghi((x) => ({ ...x, loi: e.message })); } finally { setBusy(false); }                // 4b: tự nghỉ, quản trị cuối
  }

  async function lamLai(nv) {
    try {
      const r = await api(`/nhan-su/nhan-vien/${nv.maNv}/lam-lai`, { method: 'POST' });
      setNotice({ kind: 'ok', text: `${nv.hoTen} đã làm việc trở lại.${r.taiKhoanConKhoa ? ' Tài khoản vẫn đang khóa, hãy mở khóa ở mục Tài khoản nếu cần.' : ''}` });
      await tai();
    } catch (e) { setNotice({ kind: 'error', text: e.message }); }
  }

  async function xacNhanXoa() {
    setBusy(true);
    try {
      const r = await api(`/nhan-su/nhan-vien/${xoa.nv.maNv}`, { method: 'DELETE' });
      setXoa(null); setNotice({ kind: 'ok', text: r.message }); await tai();
    } catch (e) { setXoa((x) => ({ ...x, loi: { text: e.message, nghiViec: e.data?.goiY === 'nghi-viec' } })); } finally { setBusy(false); }
  }

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Hồ sơ nhân viên"
        subtitle="Quản lý thông tin nhân viên. Nhân viên nghỉ việc được giữ lại hồ sơ để không mất lịch sử ca làm và giao dịch."
        actions={<button type="button" className="btn btn-primary" onClick={() => setForm({ nv: null })}><Plus size={16} aria-hidden="true" /> Thêm nhân viên</button>}
      />
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {LOC.map((l) => (
          <button key={l.key} type="button" aria-pressed={trangThai === l.key} onClick={() => setTrangThai(l.key)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition motion-reduce:transition-none ${trangThai === l.key ? 'border-espresso bg-espresso text-white' : 'border-line bg-white hover:border-brass/60'}`}>{l.label}</button>
        ))}
        <div className="relative ml-auto w-full max-w-xs sm:ml-4">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
          <input type="search" className="input !pl-10" placeholder="Tên hoặc số điện thoại..." aria-label="Tìm nhân viên" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input !w-auto" aria-label="Lọc theo chức vụ" value={chucVu} onChange={(e) => setChucVu(e.target.value)}>
          <option value="">Mọi chức vụ</option>{data.chucVu.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div className="mt-4"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>

      {loading && <p className="mt-6 text-sm text-mute">Đang tải...</p>}
      {!loading && data.nhanVien.length === 0 && (
        <div className="card mt-5 px-8 py-12 text-center"><SearchX size={34} className="mx-auto text-brass" aria-hidden="true" /><p className="mt-3 font-semibold text-espresso">Không tìm thấy nhân viên phù hợp</p></div>
      )}
      {data.nhanVien.length > 0 && (
        <div className="card mt-5 overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className={TH}>
              <th className="px-5 py-3">Nhân viên</th><th className="px-3 py-3">Chức vụ</th><th className="px-3 py-3">Vào làm</th>
              <th className="px-3 py-3">Tài khoản</th><th className="px-3 py-3">Trạng thái</th><th className="px-5 py-3"><span className="sr-only">Thao tác</span></th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {data.nhanVien.map((n) => (
                <tr key={n.maNv} className={n.trangThai === 'Đã nghỉ việc' ? 'text-mute' : ''}>
                  <td className="px-5 py-3"><span className="font-semibold">{n.hoTen}</span><span className="block text-xs text-mute">{n.sdt}</span></td>
                  <td className="px-3 py-3">{n.chucVu}</td>
                  <td className="whitespace-nowrap px-3 py-3">{ngayVi(n.ngayVaoLam)}</td>
                  <td className="px-3 py-3">
                    {n.taiKhoan
                      ? <span><span className="font-medium">{n.taiKhoan.tenDangNhap}</span> <Badge tone={n.taiKhoan.trangThai === 'Hoạt động' ? 'ok' : 'bad'}>{n.taiKhoan.trangThai}</Badge></span>
                      : <Link to="/nhan-su/tai-khoan" className="text-xs underline underline-offset-4">Chưa có, tạo ở mục Tài khoản</Link>}
                  </td>
                  <td className="px-3 py-3"><Badge tone={n.trangThai === 'Đang làm việc' ? 'ok' : 'mute'}>{n.trangThai}</Badge></td>
                  <td className="whitespace-nowrap px-5 py-3 text-right">
                    <button type="button" className="btn btn-outline !px-3 !py-1.5" onClick={() => setForm({ nv: n })}>Sửa</button>
                    {n.trangThai === 'Đang làm việc'
                      ? <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5" onClick={() => setNghi({ nv: n, loi: null })}>Cho nghỉ việc</button>
                      : <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5" onClick={() => lamLai(n)}>Cho làm lại</button>}
                    <button type="button" className="btn btn-outline ml-2 !px-3 !py-1.5 !text-red-800" onClick={() => setXoa({ nv: n, loi: null })}>Xóa</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div></div>
      )}

      {form && <NvForm nv={form.nv} chucVu={data.chucVu} onClose={() => setForm(null)}
        onSaved={async (n, sua) => { setForm(null); setNotice({ kind: 'ok', text: `${sua ? 'Đã cập nhật hồ sơ' : 'Đã thêm nhân viên'} ${n.hoTen}.` }); await tai(); }} />}

      {nghi && (
        <Modal title={`Cho ${nghi.nv.hoTen} nghỉ việc?`} onClose={() => setNghi(null)}
          footer={(<>
            <button type="button" className="btn btn-outline" onClick={() => setNghi(null)}>Đóng</button>
            {!nghi.loi && <button type="button" className="btn btn-danger" disabled={busy} onClick={choNghi}>{busy ? 'Đang xử lý...' : 'Xác nhận nghỉ việc'}</button>}
          </>)}>
          {!nghi.loi && (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>Hồ sơ được giữ lại với trạng thái "Đã nghỉ việc".</li>
              {nghi.nv.taiKhoan && <li>Tài khoản <strong>{nghi.nv.taiKhoan.tenDangNhap}</strong> bị khóa ngay, phiên đang đăng nhập hết hiệu lực.</li>}
              <li>Các ca làm từ ngày mai trở đi sẽ được gỡ khỏi lịch.</li>
            </ul>
          )}
          <Alert kind="error">{nghi.loi}</Alert>
        </Modal>
      )}

      {xoa && (
        <Modal title={`Xóa hồ sơ ${xoa.nv.hoTen}?`} onClose={() => setXoa(null)}
          footer={(<>
            <button type="button" className="btn btn-outline" onClick={() => setXoa(null)}>Đóng</button>
            {xoa.loi?.nghiViec
              ? <button type="button" className="btn btn-accent" onClick={() => { const n = xoa.nv; setXoa(null); setNghi({ nv: n, loi: null }); }}>Chuyển sang Cho nghỉ việc</button>
              : !xoa.loi && <button type="button" className="btn btn-danger" disabled={busy} onClick={xacNhanXoa}>{busy ? 'Đang xóa...' : 'Xóa'}</button>}
          </>)}>
          {!xoa.loi && <p className="text-sm">Chỉ xóa được hồ sơ chưa có ca làm, tài khoản hay giao dịch nào. Nhân viên đã làm việc thì nên chuyển sang "Đã nghỉ việc".</p>}
          <Alert kind="error">{xoa.loi?.text}</Alert>
        </Modal>
      )}
    </div>
  );
}

function NvForm({ nv, chucVu, onClose, onSaved }) {
  const sua = !!nv;
  const [f, setF] = useState({
    hoTen: nv?.hoTen ?? '', ngaySinh: nv?.ngaySinh ?? '', sdt: nv?.sdt ?? '', diaChi: nv?.diaChi ?? '', chucVu: nv?.chucVu ?? '', ngayVaoLam: nv?.ngayVaoLam ?? ngayInput(new Date()),
  });
  const [loi, setLoi] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function luu(e) {
    e.preventDefault();
    setBusy(true); setLoi({}); setError('');
    try {
      const r = sua ? await api(`/nhan-su/nhan-vien/${nv.maNv}`, { method: 'PUT', body: f }) : await api('/nhan-su/nhan-vien', { method: 'POST', body: f });
      onSaved(r.nhanVien, sua);
    } catch (err) {
      if (err.data?.loi) setLoi(loiTruong(err)); else setError(err.message);                 // 4a: trùng số điện thoại
      setBusy(false);
    }
  }
  const tre = new Date(); tre.setFullYear(tre.getFullYear() - 16);
  return (
    <Modal title={sua ? `Sửa hồ sơ: ${nv.hoTen}` : 'Thêm nhân viên'} wide onClose={onClose}
      footer={(<>
        <button type="button" className="btn btn-outline" onClick={onClose}>Hủy</button>
        <button type="submit" form="nv-form" className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu'}</button>
      </>)}>
      <form id="nv-form" onSubmit={luu} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Truong nhan="Họ tên" loi={loi.hoTen} className="sm:col-span-2"><input autoFocus className="input" value={f.hoTen} onChange={set('hoTen')} maxLength={100} /></Truong>
        <Truong nhan="Số điện thoại" loi={loi.sdt}><input className="input" type="tel" inputMode="tel" value={f.sdt} onChange={set('sdt')} maxLength={16} placeholder="10 số, bắt đầu bằng 0" /></Truong>
        <Truong nhan="Ngày sinh (không bắt buộc)" loi={loi.ngaySinh}><input className="input" type="date" max={ngayInput(tre)} value={f.ngaySinh} onChange={set('ngaySinh')} /></Truong>
        <Truong nhan="Chức vụ" loi={loi.chucVu}><select className="input" value={f.chucVu} onChange={set('chucVu')}><option value="">Chọn chức vụ...</option>{chucVu.map((c) => <option key={c}>{c}</option>)}</select></Truong>
        <Truong nhan="Ngày vào làm" loi={loi.ngayVaoLam}><input className="input" type="date" value={f.ngayVaoLam} onChange={set('ngayVaoLam')} /></Truong>
        <Truong nhan="Địa chỉ (không bắt buộc)" loi={loi.diaChi} className="sm:col-span-2"><input className="input" value={f.diaChi} onChange={set('diaChi')} maxLength={200} /></Truong>
        <p className="text-xs text-mute sm:col-span-2">Chức vụ chỉ để phân loại. Quyền dùng hệ thống được cấp ở mục Tài khoản và Phân quyền.</p>
        <div className="sm:col-span-2"><Alert kind="error">{error}</Alert></div>
      </form>
    </Modal>
  );
}
