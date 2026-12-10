import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRightLeft, CreditCard, Link2, Receipt, Armchair, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { vnd, gio } from '../../lib/format.js';
import TableGrid, { Legend } from '../../components/ban-hang/TableGrid.jsx';
import Modal from '../../components/Modal.jsx';
import Alert from '../../components/Alert.jsx';
import { PageHeader, StatusBadge } from '../../components/ui.jsx';

// Sơ đồ bàn, ghép bàn, chuyển bàn
export default function SoDoBan() {
  const location = useLocation();
  const [bans, setBans] = useState([]);
  const [selected, setSelected] = useState(null);   // maBan đang xem
  const [mode, setMode] = useState(null);           // null | 'ghep' | 'chuyen'
  const [dich, setDich] = useState(null);           // bàn đích chờ xác nhận
  const [notice, setNotice] = useState(location.state?.flash ? { kind: 'ok', text: location.state.flash } : null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api('/ban-hang/ban').then((d) => setBans(d.ban)), []);
  useEffect(() => { load().catch((e) => setNotice({ kind: 'error', text: e.message })); }, [load]);

  const ban = bans.find((b) => b.maBan === selected) ?? null;

  function chonBan(b) {
    if (mode) {
      setDich(b);                                   // đang ở bước chọn bàn đích
    } else {
      setSelected(b.maBan);
      setNotice(null);
    }
  }

  // 4a: chỉ bàn Trống mới chọn được làm bàn đích
  function lyDoKhongChon(b) {
    if (!mode) return false;
    if (b.maBan === ban.maBan) return 'Đây là bàn nguồn';
    if (b.trangThai === 'Đang phục vụ') return 'Bàn đang có khách';
    if (b.trangThai === 'Đã đặt') return 'Bàn đã được đặt trước';
    return false;
  }

  async function xacNhan() {
    setBusy(true);
    try {
      const r = await api(`/ban-hang/ban/${mode}`, { method: 'POST', body: { maBanNguon: ban.maBan, maBanDich: dich.maBan } });
      setNotice({ kind: 'ok', text: r.message });
      setSelected(mode === 'chuyen' ? dich.maBan : ban.maBan);
      setMode(null);
      setDich(null);
      await load();
    } catch (e) {
      setNotice({ kind: 'error', text: e.message });
      setDich(null);
    } finally {
      setBusy(false);
    }
  }

  const dem = (tt) => bans.filter((b) => b.trangThai === tt).length;

  return (
    <div className="xl:grid xl:grid-cols-[1fr_21rem] xl:gap-8">
      <div className="min-w-0">
        <PageHeader
          title="Sơ đồ bàn"
          subtitle={`${dem('Trống')} bàn trống, ${dem('Đang phục vụ')} bàn đang phục vụ, ${dem('Đã đặt')} bàn đã đặt.`}
          actions={<Legend />}
        />

        {mode && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-brass/40 bg-brass-soft px-4 py-3 text-sm font-medium text-espresso">
            <ArrowRightLeft size={18} className="text-brass-dark" aria-hidden="true" />
            <span>{mode === 'ghep' ? 'Ghép' : 'Chuyển'} {ban.tenBan}: chọn một bàn trống làm bàn đích.</span>
            <button type="button" className="btn btn-outline ml-auto !px-3 !py-1.5" onClick={() => setMode(null)}>
              <X size={15} aria-hidden="true" /> Hủy thao tác
            </button>
          </div>
        )}
        <div className="mt-3"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>

        <div className="mt-6">
          <TableGrid bans={bans} selected={selected} onSelect={chonBan} isDisabled={lyDoKhongChon} />
        </div>
      </div>

      <aside className="mt-8 xl:mt-0" aria-label="Chi tiết bàn">
        <div className="card p-5 xl:sticky xl:top-24">
          {!ban && (
            <div className="flex flex-col items-center px-2 py-8 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-paper text-mute"><Armchair size={26} aria-hidden="true" /></span>
              <p className="mt-3 text-sm text-mute">Chọn một bàn trên sơ đồ để xem chi tiết và thao tác.</p>
            </div>
          )}
          {ban && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold text-espresso">{ban.tenBan}</h2>
                  <p className="text-sm text-mute">{ban.khuVuc}, {ban.sucChua} chỗ</p>
                </div>
                <StatusBadge status={ban.trangThai} />
              </div>

              {ban.hoaDon && (
                <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl bg-paper p-3.5 text-sm">
                  <dt className="text-mute">Hóa đơn</dt><dd className="text-right font-semibold">#{ban.hoaDon.maHd}</dd>
                  <dt className="text-mute">Mở lúc</dt><dd className="text-right">{gio(ban.hoaDon.thoiGianLap)}</dd>
                  <dt className="text-mute">Số món</dt><dd className="text-right">{ban.hoaDon.soMon}</dd>
                  <dt className="text-mute">Tạm tính</dt><dd className="text-right font-bold tabular-nums text-espresso">{vnd(ban.hoaDon.tamTinh)}</dd>
                  {ban.hoaDon.cacBan.length > 1 && (
                    <><dt className="text-mute">Các bàn</dt><dd className="text-right">{ban.hoaDon.tenCacBan.join(', ')}</dd></>
                  )}
                </dl>
              )}
              {ban.phieuDat && (
                <p className="mt-4 rounded-xl bg-sky-50 p-3.5 text-sm text-sky-950">
                  Đặt trước bởi <strong>{ban.phieuDat.tenKhach}</strong> ({ban.phieuDat.sdt}), đến lúc {gio(ban.phieuDat.thoiGianDen)}, {ban.phieuDat.soNguoi} người.
                </p>
              )}

              <div className="mt-5 flex flex-col gap-2.5">
                {ban.trangThai === 'Trống' && (
                  <Link to={`/ban-hang/hoa-don/${ban.maBan}`} className="btn btn-primary btn-lg"><Receipt size={19} aria-hidden="true" /> Mở bàn, gọi món</Link>
                )}
                {ban.trangThai === 'Đã đặt' && (
                  <Link to={`/ban-hang/hoa-don/${ban.maBan}`} className="btn btn-primary btn-lg"><Receipt size={19} aria-hidden="true" /> Khách đã đến, gọi món</Link>
                )}
                {ban.hoaDon && (
                  <>
                    <Link to={`/ban-hang/hoa-don/${ban.maBan}`} className="btn btn-primary btn-lg"><Receipt size={19} aria-hidden="true" /> Xem hóa đơn, gọi thêm</Link>
                    <Link to={`/ban-hang/thanh-toan/${ban.maBan}`} className="btn btn-accent btn-lg"><CreditCard size={19} aria-hidden="true" /> Thanh toán</Link>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button type="button" onClick={() => { setMode('ghep'); setNotice(null); }} className="btn btn-outline"><Link2 size={17} aria-hidden="true" /> Ghép bàn</button>
                      <button type="button" onClick={() => { setMode('chuyen'); setNotice(null); }} className="btn btn-outline"><ArrowRightLeft size={17} aria-hidden="true" /> Chuyển bàn</button>
                    </div>
                  </>
                )}
                {ban.trangThai === 'Trống' && (
                  <p className="text-xs text-mute">Ghép hoặc chuyển bàn chỉ dùng được với bàn đã có hóa đơn.</p>
                )}
              </div>
            </>
          )}
        </div>
      </aside>

      {dich && (
        <Modal
          title={mode === 'ghep' ? 'Xác nhận ghép bàn' : 'Xác nhận chuyển bàn'}
          onClose={() => setDich(null)}
          footer={(
            <>
              <button type="button" onClick={() => setDich(null)} className="btn btn-outline">Quay lại</button>
              <button type="button" disabled={busy} onClick={xacNhan} className="btn btn-primary">
                {busy ? 'Đang xử lý...' : 'Xác nhận'}
              </button>
            </>
          )}
        >
          <p className="text-sm leading-relaxed">
            {mode === 'ghep' ? (
              <>Ghép <strong>{dich.tenBan}</strong> vào hóa đơn #{ban.hoaDon.maHd} của <strong>{ban.tenBan}</strong>. Cả hai bàn sẽ cùng thanh toán trên một hóa đơn.</>
            ) : (
              <>Chuyển hóa đơn #{ban.hoaDon.maHd} từ <strong>{ban.tenBan}</strong> sang <strong>{dich.tenBan}</strong>. {ban.tenBan} sẽ trở về Trống.</>
            )}
          </p>
        </Modal>
      )}
    </div>
  );
}
