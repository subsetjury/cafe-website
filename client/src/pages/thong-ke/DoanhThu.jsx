import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, Printer, ReceiptText, TrendingUp, Users, Wallet, XCircle } from 'lucide-react';
import { api } from '../../lib/api.js';
import { congNgay, homNay, ngayInput, ngayVi, vnd } from '../../lib/format.js';
import { taiCsv } from '../../lib/csv.js';
import Alert from '../../components/Alert.jsx';
import { PageHeader } from '../../components/ui.jsx';
import { TABLE_HEAD } from '../../components/kho/CanhBaoBadge.jsx';

function formatMoc(moc, nhomTheo) {
  if (nhomTheo === 'ngay') return ngayVi(moc);
  if (nhomTheo === 'thang') return `Tháng ${moc.slice(5, 7)}/${moc.slice(0, 4)}`;
  return `Năm ${moc}`;
}

function presets() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const dauThang = ngayInput(new Date(y, m, 1));
  const dauThangTruoc = ngayInput(new Date(y, m - 1, 1));
  const cuoiThangTruoc = ngayInput(new Date(y, m, 0));
  const hn = homNay();
  return [
    { label: 'Hôm nay', tu: hn, den: hn },
    { label: '7 ngày', tu: congNgay(-6), den: hn },
    { label: '30 ngày', tu: congNgay(-30), den: hn },
    { label: 'Tháng này', tu: dauThang, den: hn },
    { label: 'Tháng trước', tu: dauThangTruoc, den: cuoiThangTruoc },
    { label: 'Năm nay', tu: `${y}-01-01`, den: hn },
  ];
}

// UC21 – Thống kê doanh thu
export default function DoanhThu() {
  const [tuNgay, setTuNgay] = useState(() => congNgay(-30));
  const [denNgay, setDenNgay] = useState(() => homNay());
  const [nhomTheo, setNhomTheo] = useState('ngay');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const tai = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ tuNgay, denNgay, nhomTheo });
      const res = await api(`/thong-ke/doanh-thu?${qs}`);
      setData(res);
      setError('');
    } catch (e) {
      setError(e.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [tuNgay, denNgay, nhomTheo]);

  useEffect(() => { tai(); }, [tai]);

  function xuatCsv() {
    if (!data?.coDuLieu) return;
    taiCsv(
      `bao-cao-doanh-thu_${tuNgay}_${denNgay}`,
      ['Mốc thời gian', 'Số hóa đơn', 'Tạm tính (đ)', 'Giảm giá (đ)', 'Doanh thu thực thu (đ)'],
      data.theoThoiGian.map((r) => [formatMoc(r.moc, nhomTheo), r.soHoaDon, r.tamTinh, r.tienGiam, r.doanhThu]),
    );
  }

  const maxCot = Math.max(...(data?.theoThoiGian?.map((x) => x.doanhThu) ?? [0]), 1);
  const maxMon = Math.max(...(data?.theoMon?.map((x) => x.doanhThu) ?? [0]), 1);

  return (
    <div className="print-report max-w-6xl space-y-6">
      <PageHeader
        title="Thống kê doanh thu"
        subtitle="Tổng hợp doanh thu thực thu theo ngày, tháng, năm, theo món bán chạy và theo nhân viên phục vụ."
        actions={(
          <div className="no-print flex flex-wrap gap-2">
            <button type="button" className="btn btn-outline" disabled={!data?.coDuLieu} onClick={xuatCsv}>
              <Download size={16} aria-hidden="true" /> Xuất Excel (CSV)
            </button>
            <button type="button" className="btn btn-primary" disabled={!data?.coDuLieu} onClick={() => window.print()}>
              <Printer size={16} aria-hidden="true" /> In báo cáo
            </button>
          </div>
        )}
      />

      {/* Bộ lọc thời gian */}
      <section className="no-print card space-y-4 p-5">
        <div className="flex flex-wrap gap-2">
          {presets().map((p) => {
            const active = tuNgay === p.tu && denNgay === p.den;
            return (
              <button
                key={p.label} type="button"
                onClick={() => { setTuNgay(p.tu); setDenNgay(p.den); }}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${active ? 'border-espresso bg-espresso text-white' : 'border-line bg-white text-ink hover:border-brass/60'}`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-mute" htmlFor="dt-tu">Từ ngày</label>
            <input id="dt-tu" type="date" className="input !w-auto" value={tuNgay} onChange={(e) => setTuNgay(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-mute" htmlFor="dt-den">Đến ngày</label>
            <input id="dt-den" type="date" className="input !w-auto" value={denNgay} onChange={(e) => setDenNgay(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-mute" htmlFor="dt-nhom">Gom nhóm theo</label>
            <select id="dt-nhom" className="input !w-auto" value={nhomTheo} onChange={(e) => setNhomTheo(e.target.value)}>
              <option value="ngay">Theo ngày</option>
              <option value="thang">Theo tháng</option>
              <option value="nam">Theo năm</option>
            </select>
          </div>
        </div>
      </section>

      <Alert kind="error">{error}</Alert>
      {loading && <p className="text-sm text-mute">Đang tổng hợp doanh thu...</p>}

      {!loading && data && !data.coDuLieu && (
        <div className="card px-8 py-14 text-center">
          <BarChart3 size={36} className="mx-auto text-brass" aria-hidden="true" />
          <p className="mt-3 font-semibold text-espresso">Không tìm thấy dữ liệu doanh thu phát sinh trong khoảng thời gian này</p>
          <p className="mt-1 text-sm text-mute">Hãy thử mở rộng khoảng ngày hoặc chọn nhanh một mốc thời gian khác phía trên.</p>
        </div>
      )}

      {!loading && data?.coDuLieu && (
        <>
          {/* 4 thẻ KPI */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi icon={Wallet} tone="bg-[#DCE8E1] text-[#1E352F]" label="Doanh thu thực thu" value={vnd(data.tongQuan.doanhThu)} hint={`Tạm tính ${vnd(data.tongQuan.tamTinh)}`} />
            <Kpi icon={ReceiptText} tone="bg-[#F4ECD6] text-[#8A6A12]" label="Hóa đơn đã thanh toán" value={data.tongQuan.soHoaDon} hint={`Bình quân ${vnd(data.tongQuan.trungBinhDon)} / đơn`} />
            <Kpi icon={TrendingUp} tone="bg-[#DFE5EE] text-[#2F4468]" label="Tổng giảm giá / KM" value={vnd(data.tongQuan.tienGiam)} hint="Khuyến mãi áp dụng trong kỳ" />
            <Kpi icon={XCircle} tone="bg-[#F1DEDD] text-[#7A2E35]" label="Hóa đơn đã hủy" value={data.tongQuan.soHoaDonHuy} hint="Không tính vào doanh thu" />
          </div>

          {/* Biểu đồ cột theo thời gian */}
          <section className="card p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-espresso">Biểu đồ doanh thu ({ngayVi(data.boLoc.tuNgay)} – {ngayVi(data.boLoc.denNgay)})</h2>
              <span className="text-xs text-mute">{data.theoThoiGian.length} mốc thời gian</span>
            </div>
            <div className="overflow-x-auto pb-2">
              <div className="flex min-w-[520px] items-end gap-3 pt-6" style={{ height: 220 }}>
                {data.theoThoiGian.map((r) => {
                  const pct = Math.max(4, Math.round((r.doanhThu / maxCot) * 100));
                  return (
                    <div key={r.moc} className="group flex flex-1 flex-col items-center gap-1.5">
                      <span className="text-[11px] font-semibold tabular-nums text-espresso">
                        {r.doanhThu >= 1000000 ? `${(r.doanhThu / 1000000).toFixed(1)}tr` : `${Math.round(r.doanhThu / 1000)}k`}
                      </span>
                      <div className="flex h-36 w-full max-w-[44px] items-end rounded-t-lg bg-paper">
                        <div
                          className="w-full rounded-t-lg bg-espresso transition-all group-hover:bg-brass"
                          style={{ height: `${pct}%` }}
                          title={`${formatMoc(r.moc, nhomTheo)}: ${vnd(r.doanhThu)} (${r.soHoaDon} đơn)`}
                        />
                      </div>
                      <span className="whitespace-nowrap text-[11px] text-mute">
                        {nhomTheo === 'ngay' ? `${r.moc.slice(8, 10)}/${r.moc.slice(5, 7)}` : formatMoc(r.moc, nhomTheo)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Cơ cấu thanh toán + Doanh thu theo nhân viên */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card overflow-hidden">
              <div className="border-b border-line px-5 py-3.5">
                <h2 className="text-base font-bold text-espresso">Cơ cấu hình thức thanh toán</h2>
              </div>
              <div className="space-y-4 p-5">
                {data.theoHinhThuc.map((g) => {
                  const tyLe = data.tongQuan.doanhThu ? Math.round((g.tongTien / data.tongQuan.doanhThu) * 100) : 0;
                  return (
                    <div key={g.hinhThuc}>
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-ink">{g.hinhThuc} <span className="font-normal text-mute">({g.soGiaoDich} giao dịch)</span></span>
                        <span className="font-bold tabular-nums text-espresso">{vnd(g.tongTien)} <span className="text-xs font-normal text-mute">({tyLe}%)</span></span>
                      </div>
                      <div className="mt-1.5 h-2 rounded-full bg-line">
                        <div className="h-2 rounded-full bg-brass" style={{ width: `${tyLe}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
                <Users size={18} className="text-espresso" aria-hidden="true" />
                <h2 className="text-base font-bold text-espresso">Doanh thu theo nhân viên</h2>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className={TABLE_HEAD}>
                    <th className="px-5 py-2.5">Nhân viên</th>
                    <th className="px-3 py-2.5 text-right">Số đơn</th>
                    <th className="px-5 py-2.5 text-right">Doanh thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.theoNhanVien.map((nv) => (
                    <tr key={nv.maNv}>
                      <td className="px-5 py-2.5 font-medium">{nv.hoTen}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-mute">{nv.soHoaDon}</td>
                      <td className="px-5 py-2.5 text-right font-semibold tabular-nums text-espresso">{vnd(nv.doanhThu)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>

          {/* Doanh thu theo món */}
          <section className="card overflow-hidden">
            <div className="border-b border-line px-5 py-3.5">
              <h2 className="text-base font-bold text-espresso">Top món bán chạy trong kỳ</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className={TABLE_HEAD}>
                    <th className="px-5 py-3">Món</th>
                    <th className="px-3 py-3">Nhóm</th>
                    <th className="px-3 py-3 text-right">Số lượng bán</th>
                    <th className="px-3 py-3">Tỷ trọng</th>
                    <th className="px-5 py-3 text-right">Doanh thu (trước KM)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.theoMon.map((m) => (
                    <tr key={m.maMon}>
                      <td className="px-5 py-3 font-medium">{m.tenMon}</td>
                      <td className="px-3 py-3 text-mute">{m.tenNhom}</td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums">{m.soLuong}</td>
                      <td className="px-3 py-3">
                        <div className="h-2 w-28 rounded-full bg-line">
                          <div className="h-2 rounded-full bg-espresso" style={{ width: `${Math.round((m.doanhThu / maxMon) * 100)}%` }} />
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums text-espresso">{vnd(m.doanhThu)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bảng chi tiết theo mốc thời gian */}
          <section className="card overflow-hidden">
            <div className="border-b border-line px-5 py-3.5">
              <h2 className="text-base font-bold text-espresso">Bảng kê chi tiết theo thời gian</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className={TABLE_HEAD}>
                    <th className="px-5 py-3">Thời gian</th>
                    <th className="px-3 py-3 text-right">Số hóa đơn</th>
                    <th className="px-3 py-3 text-right">Tạm tính</th>
                    <th className="px-3 py-3 text-right">Giảm giá</th>
                    <th className="px-5 py-3 text-right">Thực thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.theoThoiGian.map((r) => (
                    <tr key={r.moc}>
                      <td className="px-5 py-2.5 font-medium">{formatMoc(r.moc, nhomTheo)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{r.soHoaDon}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-mute">{vnd(r.tamTinh)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-amber-800">{r.tienGiam ? `-${vnd(r.tienGiam)}` : '—'}</td>
                      <td className="px-5 py-2.5 text-right font-semibold tabular-nums text-espresso">{vnd(r.doanhThu)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Kpi({ icon: Icon, tone, label, value, hint }) {
  return (
    <div className="card flex items-start gap-3.5 p-4">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${tone}`}>
        <Icon size={20} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-mute">{label}</p>
        <p className="mt-0.5 truncate text-xl font-extrabold tabular-nums text-espresso">{value}</p>
        <p className="mt-0.5 text-xs text-mute">{hint}</p>
      </div>
    </div>
  );
}
