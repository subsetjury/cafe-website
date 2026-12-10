import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Printer } from 'lucide-react';
import { api } from '../../lib/api.js';
import { homNay, congNgay, congPhut } from '../../lib/format.js';
import Alert from '../../components/Alert.jsx';
import { PageHeader } from '../../components/ui.jsx';
import ChonKhach from '../../components/dat-ban/ChonKhach.jsx';
import BanTrong from '../../components/dat-ban/BanTrong.jsx';
import PhieuXacNhan from '../../components/dat-ban/PhieuXacNhan.jsx';

const MAC_DINH = () => ({ khach: null, ngay: homNay(), gioDen: '', gioHet: '', soNguoi: '2', ghiChu: '', maBan: '' });
const THOI_LUONG = [[90, '1,5 giờ'], [120, '2 giờ'], [180, '3 giờ']];

// UC05 – FrmDatBan: giữ bàn trước cho khách và in phiếu xác nhận
export default function DatBan() {
  const [params] = useSearchParams();
  const [f, setF] = useState(MAC_DINH);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [xong, setXong] = useState(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  // /dat-ban/phieu-dat?kh=ID: chuyển từ màn hình Thêm khách hàng sang, chọn sẵn khách
  useEffect(() => {
    const id = params.get('kh');
    if (!id) return;
    api(`/dat-ban/khach-hang/${id}`).then((r) => set('khach', r.khach)).catch(() => {});
  }, [params]);

  async function xacNhan() {
    setNotice(null);
    const thieu = [];                                                   // 5a: thiếu thông tin bắt buộc
    if (!f.khach) thieu.push('khách hàng');
    if (!f.ngay) thieu.push('ngày');
    if (!f.gioDen) thieu.push('giờ đến');
    if (!f.gioHet) thieu.push('giờ kết thúc');
    if (!(Number(f.soNguoi) > 0)) thieu.push('số người');
    if (!f.maBan) thieu.push('bàn');
    if (thieu.length) return setNotice({ kind: 'error', text: `Vui lòng nhập đủ thông tin bắt buộc: ${thieu.join(', ')}.` });
    setBusy(true);
    try {
      const r = await api('/dat-ban/phieu', {
        method: 'POST',
        body: { maKh: f.khach.maKh, maBan: Number(f.maBan), ngay: f.ngay, gioDen: f.gioDen, gioHet: f.gioHet, soNguoi: Number(f.soNguoi), ghiChu: f.ghiChu },
      });
      setXong(r.phieu);
    } catch (e) {
      setNotice({ kind: 'error', text: e.message });                    // 4a: trùng lịch, không đủ chỗ...
      if (e.code === 'TRUNG_LICH' || e.code === 'BAN_DANG_CO_KHACH' || e.code === 'KHONG_DU_CHO') set('maBan', '');
    } finally {
      setBusy(false);
    }
  }

  if (xong) {
    return (
      <div className="max-w-5xl">
        <PageHeader title="Đã đặt bàn thành công" subtitle="Giữ phiếu xác nhận cho khách. Có thể in ngay hoặc đọc lại thông tin cho khách." />
        <p className="mt-4 flex items-center gap-2 font-semibold text-emerald-800"><CheckCircle2 size={20} aria-hidden="true" /> Phiếu #{xong.maPhieu} đã được lưu, {xong.ban.tenBan} được giữ cho khách.</p>
        <div className="mt-6 lg:grid lg:grid-cols-[24rem_1fr] lg:items-start lg:gap-10">
          <PhieuXacNhan phieu={xong} />
          <div className="mt-6 flex flex-col items-start gap-3 lg:mt-0">
            <button type="button" className="btn btn-primary" onClick={() => window.print()}><Printer size={16} aria-hidden="true" /> In phiếu xác nhận</button>
            <button type="button" className="btn btn-outline" onClick={() => { setXong(null); setF(MAC_DINH()); setNotice(null); }}>Đặt bàn khác</button>
            <Link to="/dat-ban/sua-huy-phieu" className="text-sm font-semibold text-brass-dark underline underline-offset-4">Xem danh sách phiếu đặt</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl">
      <PageHeader title="Đặt bàn trước" subtitle="Ghi nhận yêu cầu đặt bàn của khách, chọn bàn còn trống rồi in phiếu xác nhận." />
      <div className="mt-4"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>

      <div className="mt-5 space-y-5">
        <section className="card p-6" aria-label="Khách hàng">
          <h2 className="mb-3 text-lg font-bold text-espresso">1. Khách hàng</h2>
          <ChonKhach value={f.khach} onChange={(k) => set('khach', k)} />
        </section>

        <section className="card p-6" aria-label="Thời gian và số người">
          <h2 className="mb-3 text-lg font-bold text-espresso">2. Thời gian và số người</h2>
          <div className="grid gap-4 sm:grid-cols-4">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-sm font-semibold text-espresso">Ngày</span>
              <input type="date" className="input" value={f.ngay} min={homNay()} max={congNgay(60)} onChange={(e) => set('ngay', e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-espresso">Giờ đến</span>
              <input type="time" className="input" value={f.gioDen} onChange={(e) => set('gioDen', e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-espresso">Giờ kết thúc</span>
              <input type="time" className="input" value={f.gioHet} onChange={(e) => set('gioHet', e.target.value)} />
            </label>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-mute">Thời lượng nhanh:</span>
            {THOI_LUONG.map(([phut, nhan]) => (
              <button key={phut} type="button" disabled={!f.gioDen} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold hover:border-brass/60 disabled:opacity-40" onClick={() => set('gioHet', congPhut(f.gioDen, phut))}>
                {nhan}
              </button>
            ))}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-[8rem_1fr]">
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-espresso">Số người</span>
              <input type="number" min="1" max="50" className="input" value={f.soNguoi} onChange={(e) => set('soNguoi', e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-semibold text-espresso">Ghi chú (không bắt buộc)</span>
              <input className="input" value={f.ghiChu} maxLength={200} placeholder="Ví dụ: sinh nhật, cần ghế trẻ em" onChange={(e) => set('ghiChu', e.target.value)} />
            </label>
          </div>
        </section>

        <section className="card p-6" aria-label="Chọn bàn">
          <h2 className="mb-3 text-lg font-bold text-espresso">3. Chọn bàn</h2>
          <BanTrong ngay={f.ngay} gioDen={f.gioDen} gioHet={f.gioHet} soNguoi={f.soNguoi} value={f.maBan} onChange={(v) => set('maBan', v)} />
        </section>

        <div className="flex justify-end">
          <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={xacNhan}>{busy ? 'Đang lưu...' : 'Xác nhận đặt bàn'}</button>
        </div>
      </div>
    </div>
  );
}
