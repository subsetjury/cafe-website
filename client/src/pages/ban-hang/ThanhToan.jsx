import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Banknote, CheckCircle2, CreditCard, FileText, Loader2, Printer, QrCode } from 'lucide-react';
import { api } from '../../lib/api.js';
import { vnd } from '../../lib/format.js';
import Alert from '../../components/Alert.jsx';
import Bill from '../../components/ban-hang/Bill.jsx';
import { PageHeader } from '../../components/ui.jsx';

const HINH_THUC = ['Tiền mặt', 'Chuyển khoản', 'Thẻ'];
const HINH_ICON = { 'Tiền mặt': Banknote, 'Chuyển khoản': QrCode, 'Thẻ': CreditCard };
const lamTron = (n, buoc) => Math.ceil(n / buoc) * buoc;

// Thanh toán: chọn hình thức, nhập tiền khách đưa, tính tiền thừa, xem trước và in bill
export default function ThanhToan() {
  const { maBan } = useParams();
  const [bill, setBill] = useState(undefined);      // undefined: đang tải, null: bàn không có hóa đơn mở
  const [hinh, setHinh] = useState('Tiền mặt');
  const [khachDua, setKhachDua] = useState('');
  const [giaLapLoi, setGiaLapLoi] = useState(false);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [xong, setXong] = useState(null);           // { bill, tienThua, hinhThuc, khachDua }

  const load = useCallback(async () => {
    const h = await api(`/ban-hang/hoa-don/ban/${maBan}`);
    setBill(h.hoaDon ? (await api(`/ban-hang/hoa-don/${h.hoaDon.maHd}/bill`)).bill : null);
  }, [maBan]);
  useEffect(() => {
    setBill(undefined); setXong(null); setKhachDua(''); setHinh('Tiền mặt'); setGiaLapLoi(false); setNotice(null);
    load().catch((e) => { setBill(null); setNotice({ kind: 'error', text: e.message }); });
  }, [load]);

  if (bill === undefined) return <p className="flex items-center gap-2 text-mute"><Loader2 size={18} className="animate-spin" /> Đang tải hóa đơn...</p>;
  if (bill === null && !xong) {
    return (
      <div className="card mx-auto mt-10 max-w-lg px-8 py-12 text-center">
        <h1 className="text-xl font-extrabold text-espresso">Bàn này chưa có hóa đơn cần thanh toán</h1>
        <div className="mt-3"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>
        <Link to="/ban-hang/thanh-toan" className="btn btn-primary mt-6">Chọn bàn khác</Link>
      </div>
    );
  }

  const hoaDon = xong ? xong.bill : bill;
  const tong = hoaDon.tongTien;
  const dienTu = hinh !== 'Tiền mặt';
  const khach = dienTu ? tong : Number(khachDua || 0);
  const chenh = khach - tong;
  const goiY = [...new Set([tong, lamTron(tong, 50000), lamTron(tong, 100000), lamTron(tong, 200000), lamTron(tong, 500000)])].slice(0, 4);

  async function thanhToan() {
    setBusy(true); setNotice(null);
    try {
      const r = await api(`/ban-hang/hoa-don/${bill.maHd}/thanh-toan`, {
        method: 'POST', body: { hinhThuc: hinh, soTienKhachDua: khach, giaLapLoi: dienTu && giaLapLoi },
      });
      setXong({ bill: r.hoaDon, tienThua: r.tienThua, hinhThuc: hinh, khachDua: khach });
    } catch (e) {
      // 4a thiếu tiền / 5a giao dịch điện tử lỗi: giữ nguyên màn hình để nhân viên chọn lại
      setNotice({ kind: 'error', text: e.message });
      setGiaLapLoi(false);
    } finally {
      setBusy(false);
    }
  }

  async function inBill(kieu) {
    try {
      const r = await api(`/ban-hang/hoa-don/${xong.bill.maHd}/in-bill`, { method: 'POST', body: { kieu } });
      setXong((x) => ({ ...x, bill: r.bill }));
      if (kieu === 'in') setTimeout(() => window.print(), 50);
      else setNotice({ kind: 'ok', text: 'Đã xuất bill điện tử để gửi cho khách.' });
    } catch (e) {
      setNotice({ kind: 'error', text: e.message });
    }
  }

  return (
    <div className="lg:grid lg:grid-cols-[24rem_1fr] lg:gap-10">
      <section aria-label="Xem trước bill" className="lg:sticky lg:top-24 lg:self-start">
        <Bill
          bill={hoaDon}
          hinhThuc={xong?.hinhThuc}
          khachDua={xong ? xong.khachDua : (khach > 0 ? khach : undefined)}
          tienThua={xong ? xong.tienThua : (khach > 0 && chenh >= 0 ? chenh : undefined)}
        />
      </section>

      <section className="mt-8 max-w-xl lg:mt-0">
        <PageHeader
          back={{ to: '/ban-hang/ban', label: 'Sơ đồ bàn' }}
          title={xong ? `Đã thanh toán hóa đơn #${hoaDon.maHd}` : `Thanh toán hóa đơn #${hoaDon.maHd}`}
          subtitle={hoaDon.tenBan}
        />
        <div className="mt-4"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>

        {!xong && (
          <div className="card mt-5 p-5 sm:p-6">
            <fieldset>
              <legend className="mb-2.5 text-sm font-bold text-espresso">Hình thức thanh toán</legend>
              <div className="grid grid-cols-3 gap-2.5">
                {HINH_THUC.map((h) => {
                  const Icon = HINH_ICON[h];
                  return (
                    <label key={h} className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border-2 px-3 py-3.5 text-sm font-semibold transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brass motion-reduce:transition-none ${hinh === h ? 'border-brass bg-brass-soft/60 text-espresso' : 'border-line bg-white text-espresso-soft hover:border-brass/40'}`}>
                      <input type="radio" name="hinh" className="sr-only" checked={hinh === h} onChange={() => { setHinh(h); setNotice(null); }} />
                      <Icon size={24} aria-hidden="true" />
                      {h}
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <dl className="mt-6 grid grid-cols-[1fr_auto] items-center gap-y-4 text-sm">
              <dt className="font-medium text-mute">Tổng phải thu</dt>
              <dd className="text-right text-3xl font-extrabold tabular-nums text-espresso">{vnd(tong)}</dd>

              <dt className="font-medium text-mute"><label htmlFor="khachDua">Khách đưa</label></dt>
              <dd className="text-right">
                {dienTu ? (
                  <span className="font-semibold tabular-nums">{vnd(tong)} <span className="font-normal text-mute">(đúng số tiền)</span></span>
                ) : (
                  <input id="khachDua" type="number" min="0" step="1000" inputMode="numeric" value={khachDua}
                    onChange={(e) => { setKhachDua(e.target.value); setNotice(null); }}
                    className="input !w-48 !py-3 text-right text-lg font-bold tabular-nums" />
                )}
              </dd>

              {!dienTu && (
                <dd className="col-span-2 flex flex-wrap justify-end gap-2">
                  {goiY.map((g) => (
                    <button key={g} type="button" onClick={() => setKhachDua(String(g))} className="rounded-full border border-line bg-paper px-3.5 py-1.5 text-xs font-semibold text-espresso-soft hover:border-brass hover:bg-brass-soft/60">
                      {g === tong ? 'Đúng số tiền' : vnd(g)}
                    </button>
                  ))}
                </dd>
              )}

              <dt className="border-t border-dashed border-line pt-4 font-medium text-mute">{chenh < 0 ? 'Còn thiếu' : 'Tiền thừa'}</dt>
              <dd className={`border-t border-dashed border-line pt-4 text-right text-xl font-extrabold tabular-nums ${chenh < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                {vnd(Math.abs(chenh))}
              </dd>
            </dl>

            {dienTu && import.meta.env.DEV && (
              <label className="mt-4 flex items-center gap-2 text-sm text-mute">
                <input type="checkbox" checked={giaLapLoi} onChange={(e) => setGiaLapLoi(e.target.checked)} className="accent-brass" />
                Giả lập giao dịch điện tử bị lỗi (dùng để thử)
              </label>
            )}

            <button type="button" disabled={busy || (!dienTu && chenh < 0)} onClick={thanhToan} className="btn btn-accent btn-lg mt-6 w-full">
              {busy ? 'Đang xử lý...' : 'Xác nhận thanh toán'}
            </button>
            <p className="mt-3 text-center text-sm">
              <Link to={`/ban-hang/hoa-don/${maBan}`} className="font-medium text-brass-dark hover:text-espresso">Quay lại gọi món</Link>
            </p>
          </div>
        )}

        {xong && (
          <div className="card mt-5 p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700"><CheckCircle2 size={26} aria-hidden="true" /></span>
              <div>
                <p className="text-sm text-mute">Tiền thừa trả khách</p>
                <p className="text-2xl font-extrabold tabular-nums text-espresso">{vnd(xong.tienThua)}</p>
              </div>
            </div>
            <p className="mt-4 text-sm text-mute">
              {xong.bill.soLanIn > 0 ? `Đã in ${xong.bill.soLanIn} lần. ` : 'Chưa in bill. '}
              {xong.bill.billDienTu ? 'Đã xuất bill điện tử. ' : ''}
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <button type="button" onClick={() => inBill('in')} className="btn btn-primary btn-lg">
                <Printer size={19} aria-hidden="true" /> {xong.bill.soLanIn > 0 ? 'In lại bill' : 'In bill'}
              </button>
              <button type="button" onClick={() => inBill('dien-tu')} className="btn btn-outline btn-lg"><FileText size={19} aria-hidden="true" /> Xuất bill điện tử</button>
              <Link to="/ban-hang/ban" className="btn btn-outline btn-lg">Về sơ đồ bàn</Link>
            </div>
            <p className="mt-4 text-xs text-mute">Máy in lỗi hoặc khách không cần giấy: dùng "In lại bill" hoặc "Xuất bill điện tử".</p>
          </div>
        )}
      </section>
    </div>
  );
}
