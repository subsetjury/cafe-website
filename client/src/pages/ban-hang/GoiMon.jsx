import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CreditCard, Loader2, Minus, Plus, Receipt, Search, ShoppingBag, Trash2, Undo2, CheckCheck } from 'lucide-react';
import { api } from '../../lib/api.js';
import { vnd, moTaChenhLech } from '../../lib/format.js';
import Modal from '../../components/Modal.jsx';
import Alert from '../../components/Alert.jsx';
import DoiTraDialog from '../../components/ban-hang/DoiTraDialog.jsx';
import { PageHeader, StatusBadge } from '../../components/ui.jsx';
import MonCard from '../../components/ban-hang/MonCard.jsx';
import { FoodImage } from '../../components/FoodImage.jsx';

const CHIP = {
  'Chờ chế biến': 'bg-amber-100 text-amber-800',
  'Đã chế biến': 'bg-emerald-100 text-emerald-800',
  'Đã trả': 'bg-red-50 text-red-700',
  'Đã đổi': 'bg-sky-50 text-sky-700',
};

// Gọi món, kiểm tra định mức nguyên liệu, xác nhận / hủy hóa đơn
export default function GoiMon() {
  const { maBan } = useParams();
  const navigate = useNavigate();
  const [nhom, setNhom] = useState([]);
  const [ban, setBan] = useState(null);
  const [hoaDon, setHoaDon] = useState(null);       // hóa đơn chưa thanh toán của bàn (nếu có)
  const [cart, setCart] = useState([]);             // món đang chọn, chưa lưu: [{ maKp, soLuong }]
  const [preview, setPreview] = useState(null);     // kết quả xem trước từ server (tạm tính, khuyến mãi)
  const [tab, setTab] = useState(null);
  const [q, setQ] = useState('');
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [huyMo, setHuyMo] = useState(false);
  const [lyDoHuy, setLyDoHuy] = useState('');
  const [doiTraDong, setDoiTraDong] = useState(null);

  const load = useCallback(async () => {
    const [m, b, h] = await Promise.all([
      api('/ban-hang/thuc-don'), api('/ban-hang/ban'), api(`/ban-hang/hoa-don/ban/${maBan}`),
    ]);
    setNhom(m.nhom);
    setBan(b.ban.find((x) => String(x.maBan) === String(maBan)) ?? null);
    setHoaDon(h.hoaDon);
    setTab((t) => t ?? m.nhom[0]?.maNhom ?? null);
  }, [maBan]);

  useEffect(() => {
    setLoading(true); setCart([]); setPreview(null); setNotice(null);
    load().catch((e) => setNotice({ kind: 'error', text: e.message })).finally(() => setLoading(false));
  }, [load]);

  const thongTin = useMemo(() => {
    const map = new Map();
    for (const g of nhom) for (const m of g.mon) for (const k of m.khauPhan) map.set(k.maKp, { ...k, tenMon: m.tenMon, dangBan: m.dangBan, hinhAnh: m.hinhAnh });
    return map;
  }, [nhom]);

  const xemTruoc = (lines, them) =>
    api('/ban-hang/hoa-don/xem-truoc', { method: 'POST', body: { maHd: hoaDon?.maHd, lines, them } });

  // chonMon -> kiemTraNguyenLieu: chỉ thêm vào giỏ khi server xác nhận còn đủ nguyên liệu (4a)
  async function themMonVaoGio(maKp) {
    const k = thongTin.get(maKp);
    setNotice(null); setBusy(true);
    try {
      const r = await xemTruoc(cart, { maKp, soLuong: 1 });
      if (!r.ok) {
        const chiTiet = r.thieu.map((t) => `${t.ten} chỉ còn ${t.ton} ${t.donVi}`).join(', ');
        setNotice({ kind: 'error', text: `Hết nguyên liệu cho ${k.tenMon} (${k.tenKp}): ${chiTiet}. Hãy đề nghị khách chọn món khác.` });
        return;
      }
      setCart((prev) => (prev.some((c) => c.maKp === maKp)
        ? prev.map((c) => (c.maKp === maKp ? { ...c, soLuong: c.soLuong + 1 } : c))
        : [...prev, { maKp, soLuong: 1 }]));
      setPreview(r);
    } catch (e) {
      setNotice({ kind: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function giamHoacXoa(maKp, xoaHet = false) {
    const moi = cart
      .map((c) => (c.maKp === maKp ? { ...c, soLuong: xoaHet ? 0 : c.soLuong - 1 } : c))
      .filter((c) => c.soLuong > 0);
    setBusy(true); setNotice(null);
    try {
      setPreview(moi.length || hoaDon ? await xemTruoc(moi) : null);
      setCart(moi);
    } catch (e) {
      setNotice({ kind: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  }

  // xacNhanHoaDon: lưu hóa đơn "Chưa thanh toán", trừ kho, bàn sang "Đang phục vụ"
  async function xacNhan() {
    setBusy(true); setNotice(null);
    try {
      const res = hoaDon
        ? await api(`/ban-hang/hoa-don/${hoaDon.maHd}/mon`, { method: 'POST', body: { lines: cart } })
        : await api('/ban-hang/hoa-don', { method: 'POST', body: { maBan: Number(maBan), lines: cart } });
      setNotice({ kind: 'ok', text: hoaDon ? `Đã thêm món vào hóa đơn #${res.hoaDon.maHd}.` : `Đã lưu hóa đơn #${res.hoaDon.maHd} (chưa thanh toán).` });
      setCart([]); setPreview(null);
      await load();
    } catch (e) {
      setNotice({ kind: 'error', text: e.message });
      await load().catch(() => {}); // tồn kho có thể đã đổi, tải lại số phần còn lại
    } finally {
      setBusy(false);
    }
  }

  async function lamXong(maCt) {
    try {
      const r = await api(`/ban-hang/hoa-don/${hoaDon.maHd}/mon/${maCt}/che-bien`, { method: 'POST' });
      setHoaDon(r.hoaDon);
    } catch (e) { setNotice({ kind: 'error', text: e.message }); }
  }

  // AD01b: hủy hóa đơn, hoàn kho, trả bàn về Trống
  async function huyHoaDon() {
    setBusy(true);
    try {
      await api(`/ban-hang/hoa-don/${hoaDon.maHd}/huy`, { method: 'POST', body: { lyDo: lyDoHuy } });
      navigate('/ban-hang/ban', { state: { flash: `Đã hủy hóa đơn #${hoaDon.maHd}. Nguyên liệu đã hoàn kho và ${ban?.tenBan ?? 'bàn'} trở về Trống.` } });
    } catch (e) {
      setNotice({ kind: 'error', text: e.message });
      setHuyMo(false);
      setBusy(false);
    }
  }

  async function doiTraXong(res, loai) {
    setDoiTraDong(null);
    setNotice({ kind: 'ok', text: `Đã ${loai.toLowerCase()} món. ${moTaChenhLech(res.chenhLech)}.` });
    await load();
  }

  const tong = cart.length && preview ? preview : hoaDon;
  const boDau = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  const monHienThi = useMemo(() => {
    const key = boDau(q).trim();
    const kemNhom = (g) => g.mon.map((m) => ({ ...m, tenNhom: g.tenNhom }));
    if (key) return nhom.flatMap(kemNhom).filter((m) => boDau(m.tenMon).includes(key));
    const g = nhom.find((x) => x.maNhom === tab);
    return g ? kemNhom(g) : [];
  }, [nhom, tab, q]);

  if (loading) return <p className="flex items-center gap-2 text-mute"><Loader2 size={18} className="animate-spin" /> Đang tải thực đơn...</p>;
  if (!ban) return <Alert kind="error">{notice?.text || 'Không tìm thấy bàn'}</Alert>;

  const soLuongTrongGio = cart.reduce((s, c) => s + c.soLuong, 0);

  return (
    <div className="xl:grid xl:grid-cols-[1fr_26rem] xl:gap-8">
      {/* ---------- Thực đơn ---------- */}
      <section aria-label="Thực đơn" className="min-w-0">
        <PageHeader
          back={{ to: '/ban-hang/ban', label: 'Sơ đồ bàn' }}
          title={`Gọi món cho ${ban.tenBan}`}
          subtitle={ban.trangThai === 'Đã đặt' && ban.phieuDat ? `Bàn đã được ${ban.phieuDat.tenKhach} đặt trước. Xác nhận hóa đơn sẽ nhận bàn cho khách này.` : `${ban.khuVuc}, ${ban.sucChua} chỗ`}
          actions={<StatusBadge status={ban.trangThai} />}
        />

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            {nhom.map((g) => (
              <button key={g.maNhom} type="button" aria-pressed={!q && tab === g.maNhom} onClick={() => { setTab(g.maNhom); setQ(''); }}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition motion-reduce:transition-none ${!q && tab === g.maNhom ? 'bg-espresso text-white shadow-sm' : 'border border-line bg-white text-espresso-soft hover:border-brass/50'}`}>
                {g.tenNhom}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-56">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm món..." aria-label="Tìm món" className="input !pl-9" />
          </div>
        </div>

        <ul className="mt-5 grid gap-5 sm:grid-cols-2 2xl:grid-cols-3">
          {monHienThi.map((m) => (
            <MonCard key={m.maMon} mon={m} busy={busy} onAdd={themMonVaoGio} />
          ))}
          {!monHienThi.length && <li className="card col-span-full py-10 text-center text-sm text-mute">Không có món nào.</li>}
        </ul>
      </section>

      {/* ---------- Hóa đơn ---------- */}
      <aside className="mt-8 xl:mt-0" aria-label="Hóa đơn">
        <div className="card p-5 xl:sticky xl:top-24 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-espresso text-white"><Receipt size={21} aria-hidden="true" /></span>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold leading-tight text-espresso">{hoaDon ? `Hóa đơn #${hoaDon.maHd}` : 'Hóa đơn mới'}</h2>
              <p className="truncate text-xs text-mute">
                {ban.tenBan}{hoaDon?.banGhep.length ? `, ghép ${hoaDon.banGhep.map((b) => b.tenBan).join(', ')}` : ''}
                {hoaDon ? ', chưa thanh toán' : ''}
              </p>
            </div>
          </div>

          <div className="mt-3"><Alert kind={notice?.kind}>{notice?.text}</Alert></div>

          {hoaDon && hoaDon.dong.length > 0 && (
            <div className="mt-5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-mute">Đã gọi</h3>
              <ul className="mt-2 divide-y divide-line text-sm">
                {hoaDon.dong.map((d) => {
                  const hoat = d.trangThai === 'Chờ chế biến' || d.trangThai === 'Đã chế biến';
                  return (
                    <li key={d.maCt} className="py-2.5">
                      <div className={`flex justify-between gap-3 ${hoat ? 'font-medium' : 'text-mute line-through'}`}>
                        <span>{d.tenMon} ({d.tenKp}) x{d.soLuong}</span>
                        <span className="tabular-nums">{vnd(d.thanhTien)}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                        <span className={`rounded-full px-2 py-0.5 font-semibold ${CHIP[d.trangThai]}`}>{d.trangThai}</span>
                        {d.trangThai === 'Chờ chế biến' && (
                          <button type="button" onClick={() => lamXong(d.maCt)} className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 font-medium text-espresso-soft hover:border-emerald-500 hover:text-emerald-700">
                            <CheckCheck size={13} aria-hidden="true" /> Đã làm xong
                          </button>
                        )}
                        {hoat && (
                          <button type="button" onClick={() => setDoiTraDong(d)} className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 font-medium text-espresso-soft hover:border-brass hover:text-brass-dark">
                            <Undo2 size={13} aria-hidden="true" /> Đổi / trả
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="mt-5">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-mute">
              {hoaDon ? 'Gọi thêm' : 'Món đang chọn'}
              {soLuongTrongGio > 0 && <span className="rounded-full bg-brass px-2 py-0.5 text-[0.7rem] font-bold text-espresso-dark">{soLuongTrongGio}</span>}
            </h3>
            {!cart.length && (
              <div className="mt-2 flex flex-col items-center rounded-xl border border-dashed border-line py-6 text-center">
                <ShoppingBag size={22} className="text-mute" aria-hidden="true" />
                <p className="mt-1.5 text-sm text-mute">Chọn món ở bên trái để thêm vào hóa đơn.</p>
              </div>
            )}
            <ul className="mt-1 divide-y divide-line text-sm">
              {cart.map((c) => {
                const k = thongTin.get(c.maKp);
                return (
                  <li key={c.maKp} className="flex items-center justify-between gap-2 py-2.5">
                    <FoodImage src={k.hinhAnh} alt="" iconSize={16} className="h-11 w-11 shrink-0 rounded-xl" />
                    <span className="min-w-0 flex-1 font-medium">{k.tenMon} ({k.tenKp})
                      <span className="block text-xs font-normal text-mute">{vnd(k.gia)}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      <button type="button" aria-label={`Giảm ${k.tenMon}`} disabled={busy} onClick={() => giamHoacXoa(c.maKp)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-line hover:bg-paper disabled:opacity-40"><Minus size={15} /></button>
                      <span className="w-7 text-center font-bold tabular-nums">{c.soLuong}</span>
                      <button type="button" aria-label={`Tăng ${k.tenMon}`} disabled={busy} onClick={() => themMonVaoGio(c.maKp)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-line hover:bg-paper disabled:opacity-40"><Plus size={15} /></button>
                      <button type="button" aria-label={`Bỏ ${k.tenMon}`} disabled={busy} onClick={() => giamHoacXoa(c.maKp, true)} className="ml-0.5 flex h-8 w-8 items-center justify-center rounded-lg text-red-700 hover:bg-red-50 disabled:opacity-40"><Trash2 size={16} /></button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {tong && (
            <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1.5 border-t border-dashed border-line pt-4 text-sm">
              <dt className="text-mute">Tạm tính</dt><dd className="text-right tabular-nums">{vnd(tong.tamTinh)}</dd>
              {tong.tienGiam > 0 && (
                <><dt className="text-emerald-700">Khuyến mãi{tong.khuyenMai ? `: ${tong.khuyenMai.ten}` : ''}</dt><dd className="text-right tabular-nums text-emerald-700">-{vnd(tong.tienGiam)}</dd></>
              )}
              <dt className="pt-1 text-base font-extrabold text-espresso">Tổng tiền</dt>
              <dd className="pt-1 text-right text-xl font-extrabold tabular-nums text-espresso">{vnd(tong.tongTien)}</dd>
            </dl>
          )}

          <div className="mt-5 flex flex-col gap-2.5">
            <button type="button" disabled={!cart.length || busy} onClick={xacNhan} className="btn btn-primary btn-lg">
              {busy ? 'Đang xử lý...' : hoaDon ? 'Xác nhận gọi thêm' : 'Xác nhận hóa đơn'}
            </button>
            {hoaDon && (
              <>
                <Link to={`/ban-hang/thanh-toan/${maBan}`} className="btn btn-accent btn-lg"><CreditCard size={19} aria-hidden="true" /> Thanh toán</Link>
                <button type="button" onClick={() => { setLyDoHuy(''); setHuyMo(true); }} className="btn !py-2 text-red-700 hover:bg-red-50">Hủy hóa đơn</button>
              </>
            )}
          </div>
        </div>
      </aside>

      {huyMo && (
        <Modal
          title={`Hủy hóa đơn #${hoaDon.maHd}?`}
          onClose={() => setHuyMo(false)}
          footer={(
            <>
              <button type="button" onClick={() => setHuyMo(false)} className="btn btn-outline">Giữ hóa đơn</button>
              <button type="button" disabled={!lyDoHuy.trim() || busy} onClick={huyHoaDon} className="btn btn-danger">
                {busy ? 'Đang hủy...' : 'Xác nhận hủy'}
              </button>
            </>
          )}
        >
          <p className="text-sm leading-relaxed">Nguyên vật liệu của các món trong hóa đơn sẽ được hoàn lại kho và {ban.tenBan} trở về Trống. Thao tác này không hoàn tác được.</p>
          <label className="mt-4 block text-sm">
            <span className="mb-1.5 block font-semibold text-espresso">Lý do hủy</span>
            <input autoFocus type="text" value={lyDoHuy} onChange={(e) => setLyDoHuy(e.target.value)} className="input" />
          </label>
        </Modal>
      )}

      {doiTraDong && (
        <DoiTraDialog hoaDon={hoaDon} line={doiTraDong} nhom={nhom} onClose={() => setDoiTraDong(null)} onDone={doiTraXong} />
      )}
    </div>
  );
}
