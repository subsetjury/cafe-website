import { useCallback, useEffect, useState } from 'react';
import { Download, PackageX, Printer, Search } from 'lucide-react';
import { api } from '../../lib/api.js';
import { homNay, ngayVi, soLuong } from '../../lib/format.js';
import { taiCsv } from '../../lib/csv.js';
import Alert from '../../components/Alert.jsx';
import { PageHeader } from '../../components/ui.jsx';
import { CanhBaoBadge, MucTon, TABLE_HEAD } from '../../components/kho/CanhBaoBadge.jsx';

// UC23 – Báo cáo tồn kho tại một thời điểm
export default function BaoCaoTonKho() {
  const [taiNgay, setTaiNgay] = useState(() => homNay());
  const [q, setQ] = useState('');
  const [nhom, setNhom] = useState('');
  const [canhBao, setCanhBao] = useState('');
  const [hienNgung, setHienNgung] = useState(false);
  const [data, setData] = useState({ nvl: [], nhom: [], tongQuan: { tong: 0, duoiMuc: 0, quaNhieu: 0, binhThuong: 0 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const tai = useCallback(async () => {
    const qs = new URLSearchParams({ taiNgay, q, nhom, canhBao, hienNgung: hienNgung ? '1' : '0' });
    setData(await api(`/thong-ke/ton-kho?${qs}`));
  }, [taiNgay, q, nhom, canhBao, hienNgung]);

  useEffect(() => {
    const t = setTimeout(() => {
      tai().then(() => setError('')).catch((e) => setError(e.message)).finally(() => setLoading(false));
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [tai, q]);

  function xuatCsv() {
    if (!data.nvl.length) return;
    taiCsv(
      `bao-cao-ton-kho_${taiNgay}`,
      ['Nguyên vật liệu', 'Nhóm', 'Đơn vị', `Tồn ngày ${ngayVi(taiNgay)}`, 'Mức tối thiểu', 'Mức tối đa', 'Tổng nhập lũy kế', 'Tổng xuất lũy kế', 'Cảnh báo'],
      data.nvl.map((n) => [n.ten, n.nhom, n.donVi, n.ton, n.toiThieu, n.toiDa, n.tongNhap, n.tongXuat, n.canhBao]),
    );
  }

  const { tong, duoiMuc, quaNhieu, binhThuong } = data.tongQuan;
  const loc = [
    { key: '', label: 'Tất cả', so: tong },
    { key: 'Dưới mức tối thiểu', label: 'Sắp hết (dưới tối thiểu)', so: duoiMuc },
    { key: 'Tồn quá nhiều', label: 'Tồn quá nhiều', so: quaNhieu },
    { key: 'Bình thường', label: 'Bình thường', so: binhThuong },
  ];

  return (
    <div className="print-report max-w-6xl space-y-5">
      <PageHeader
        title="Báo cáo tồn kho"
        subtitle={`Tình hình tồn kho nguyên vật liệu tại cuối ngày ${ngayVi(taiNgay)}, cảnh báo mặt hàng sắp hết hoặc tồn vượt mức tối đa.`}
        actions={(
          <div className="no-print flex flex-wrap gap-2">
            <button type="button" className="btn btn-outline" disabled={!data.nvl.length} onClick={xuatCsv}>
              <Download size={16} aria-hidden="true" /> Xuất Excel (CSV)
            </button>
            <button type="button" className="btn btn-primary" disabled={!data.nvl.length} onClick={() => window.print()}>
              <Printer size={16} aria-hidden="true" /> In báo cáo
            </button>
          </div>
        )}
      />

      <div className="no-print flex flex-wrap items-center gap-2">
        {loc.map((l) => (
          <button
            key={l.key} type="button" aria-pressed={canhBao === l.key} onClick={() => setCanhBao(l.key)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${canhBao === l.key ? 'border-espresso bg-espresso text-white' : 'border-line bg-white text-ink hover:border-brass/60'}`}
          >
            {l.label} <span className="tabular-nums opacity-80">({l.so})</span>
          </button>
        ))}
      </div>

      <section className="no-print card flex flex-wrap items-end gap-4 p-4">
        <div>
          <label className="mb-1 block text-xs font-semibold text-mute" htmlFor="tk-ngay">Tính tồn tại ngày</label>
          <input id="tk-ngay" type="date" className="input !w-auto" value={taiNgay} onChange={(e) => setTaiNgay(e.target.value)} />
        </div>
        <div className="relative min-w-[200px] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
          <input type="search" className="input !pl-10" placeholder="Tìm theo tên nguyên vật liệu..." aria-label="Tìm nguyên vật liệu" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input !w-auto" aria-label="Lọc theo nhóm" value={nhom} onChange={(e) => setNhom(e.target.value)}>
          <option value="">Tất cả nhóm</option>
          {data.nhom.map((n) => <option key={n}>{n}</option>)}
        </select>
        <label className="inline-flex cursor-pointer items-center gap-2 py-2 text-sm text-ink">
          <input type="checkbox" checked={hienNgung} onChange={(e) => setHienNgung(e.target.checked)} />
          Gồm NVL ngừng sử dụng
        </label>
      </section>

      <Alert kind="error">{error}</Alert>
      {loading && <p className="text-sm text-mute">Đang tổng hợp tồn kho...</p>}

      {!loading && !error && data.nvl.length === 0 && (
        <div className="card px-8 py-12 text-center">
          <PackageX size={34} className="mx-auto text-brass" aria-hidden="true" />
          <p className="mt-3 font-semibold text-espresso">Không có nguyên vật liệu nào khớp điều kiện lọc</p>
        </div>
      )}

      {data.nvl.length > 0 && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={TABLE_HEAD}>
                  <th className="px-5 py-3">Nguyên vật liệu</th>
                  <th className="px-3 py-3 text-right">Tồn tại ngày</th>
                  <th className="px-3 py-3 text-right">Định mức (Min – Max)</th>
                  <th className="px-3 py-3 text-right">Nhập / Xuất lũy kế</th>
                  <th className="px-3 py-3">Mức tồn</th>
                  <th className="px-5 py-3">Cảnh báo & Đề xuất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.nvl.map((n) => (
                  <tr key={n.maNvl}>
                    <td className="px-5 py-3">
                      <span className="font-medium">{n.ten}</span>
                      <span className="block text-xs text-mute">{n.nhom}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-bold tabular-nums text-espresso">
                      {soLuong(n.ton)} {n.donVi}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-mute">
                      {soLuong(n.toiThieu)} – {soLuong(n.toiDa)} {n.donVi}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-xs tabular-nums">
                      <span className="text-emerald-700">+{soLuong(n.tongNhap)}</span>
                      {' / '}
                      <span className="text-red-700">-{soLuong(n.tongXuat)}</span>
                    </td>
                    <td className="px-3 py-3">
                      <MucTon ton={n.ton} toiThieu={n.toiThieu} toiDa={n.toiDa} canhBao={n.canhBao} />
                    </td>
                    <td className="px-5 py-3">
                      <CanhBaoBadge canhBao={n.canhBao} />
                      {n.canNhapThem > 0 && (
                        <span className="mt-1 block text-xs font-medium text-red-700">
                          Thiếu tối thiểu {soLuong(n.canNhapThem)} {n.donVi}
                        </span>
                      )}
                      {n.tonDuThua > 0 && (
                        <span className="mt-1 block text-xs font-medium text-amber-800">
                          Vượt mức tối đa {soLuong(n.tonDuThua)} {n.donVi}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
