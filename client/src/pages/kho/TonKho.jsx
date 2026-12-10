import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, PackagePlus, Search, SearchX } from 'lucide-react';
import { api } from '../../lib/api.js';
import { ngayGio, soLuong } from '../../lib/format.js';
import Alert from '../../components/Alert.jsx';
import Modal from '../../components/Modal.jsx';
import { PageHeader } from '../../components/ui.jsx';
import { CanhBaoBadge, MucTon, TABLE_HEAD } from '../../components/kho/CanhBaoBadge.jsx';

// UC12 – Tra cứu tồn kho
export default function TonKho() {
  const [data, setData] = useState({ nvl: [], nhom: [], tongQuan: { tong: 0, duoiMuc: 0, quaNhieu: 0 } });
  const [q, setQ] = useState('');
  const [nhom, setNhom] = useState('');
  const [canhBao, setCanhBao] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lichSu, setLichSu] = useState(null);

  const tai = useCallback(async () => {
    const qs = new URLSearchParams({ q, nhom, canhBao });
    setData(await api(`/kho/ton-kho?${qs}`));
  }, [q, nhom, canhBao]);

  useEffect(() => {
    const t = setTimeout(() => {
      tai().then(() => setError('')).catch((e) => setError(e.message)).finally(() => setLoading(false));
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [tai, q]);

  async function xemLichSu(n) {
    try {
      setLichSu({ nvl: n, ...(await api(`/kho/nguyen-vat-lieu/${n.maNvl}/bien-dong`)) });
    } catch (e) { setError(e.message); }
  }

  const { tong, duoiMuc, quaNhieu } = data.tongQuan;
  const loc = [
    { key: '', label: 'Tất cả', so: tong },
    { key: 'Dưới mức tối thiểu', label: 'Dưới mức tối thiểu', so: duoiMuc },
    { key: 'Tồn quá nhiều', label: 'Tồn quá nhiều', so: quaNhieu },
  ];

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Tồn kho"
        subtitle="Số lượng nguyên vật liệu tồn thực tế. Các mặt hàng dưới mức tối thiểu được đánh dấu để kịp nhập thêm."
      />

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {loc.map((l) => (
          <button
            key={l.key} type="button" aria-pressed={canhBao === l.key} onClick={() => setCanhBao(l.key)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition motion-reduce:transition-none ${canhBao === l.key ? 'border-espresso bg-espresso text-white' : 'border-line bg-white text-ink hover:border-brass/60'}`}
          >
            {l.label} <span className="tabular-nums opacity-80">({l.so})</span>
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
          <input type="search" className="input !pl-10" placeholder="Tìm theo tên..." aria-label="Tìm nguyên vật liệu" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input !w-auto" aria-label="Lọc theo nhóm" value={nhom} onChange={(e) => setNhom(e.target.value)}>
          <option value="">Tất cả nhóm</option>
          {data.nhom.map((n) => <option key={n}>{n}</option>)}
        </select>
      </div>
      <div className="mt-4"><Alert kind="error">{error}</Alert></div>

      {loading && <p className="mt-6 text-sm text-mute">Đang tải tồn kho...</p>}
      {!loading && !error && data.nvl.length === 0 && (
        <div className="card mt-5 px-8 py-12 text-center">
          <SearchX size={34} className="mx-auto text-brass" aria-hidden="true" />
          <p className="mt-3 font-semibold text-espresso">Không tìm thấy nguyên vật liệu phù hợp</p>
        </div>
      )}
      {data.nvl.length > 0 && (
        <div className="card mt-5 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={TABLE_HEAD}>
                  <th className="px-5 py-3">Nguyên vật liệu</th><th className="px-3 py-3 text-right">Tồn</th>
                  <th className="px-3 py-3 text-right">Tối thiểu</th><th className="px-3 py-3">Mức tồn</th>
                  <th className="px-3 py-3">Cảnh báo</th><th className="px-5 py-3"><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.nvl.map((n) => (
                  <tr key={n.maNvl}>
                    <td className="px-5 py-3">
                      <span className="font-medium">{n.ten}</span>
                      <span className="block text-xs text-mute">{n.nhom}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">{soLuong(n.ton)} {n.donVi}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-mute">{soLuong(n.toiThieu)} {n.donVi}</td>
                    <td className="px-3 py-3"><MucTon ton={n.ton} toiThieu={n.toiThieu} toiDa={n.toiDa} canhBao={n.canhBao} /></td>
                    <td className="px-3 py-3"><CanhBaoBadge canhBao={n.canhBao} /></td>
                    <td className="whitespace-nowrap px-5 py-3 text-right">
                      {n.canhBao === 'Dưới mức tối thiểu' && (
                        <Link to={`/kho/nhap-kho?nvl=${n.maNvl}`} className="btn btn-accent mr-2 !px-3 !py-1.5"><PackagePlus size={15} aria-hidden="true" /> Nhập kho</Link>
                      )}
                      <button type="button" className="btn btn-outline !px-3 !py-1.5" onClick={() => xemLichSu(n)}><Clock size={15} aria-hidden="true" /> Lịch sử</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {lichSu && (
        <Modal title={`Lịch sử biến động: ${lichSu.nvl.ten}`} wide onClose={() => setLichSu(null)}
          footer={<button type="button" className="btn btn-outline" onClick={() => setLichSu(null)}>Đóng</button>}>
          <p className="mb-3 text-xs text-mute">30 lần biến động gần nhất. Số dương là nhập hoặc hoàn kho, số âm là trừ kho khi bán.</p>
          <table className="w-full text-sm">
            <thead>
              <tr className={TABLE_HEAD}>
                <th className="px-3 py-2">Thời gian</th><th className="px-3 py-2">Loại</th><th className="px-3 py-2 text-right">Số lượng</th><th className="px-3 py-2">Nguồn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {lichSu.dong.map((d) => (
                <tr key={d.maBd}>
                  <td className="whitespace-nowrap px-3 py-2 text-mute">{ngayGio(d.thoiGian)}</td>
                  <td className="px-3 py-2">{d.loai}</td>
                  <td className={`whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums ${d.soLuong < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                    {d.soLuong > 0 ? '+' : ''}{soLuong(d.soLuong)} {lichSu.nvl.donVi}
                  </td>
                  <td className="px-3 py-2">{d.nguon}</td>
                </tr>
              ))}
              {!lichSu.dong.length && <tr><td colSpan={4} className="px-3 py-6 text-center text-mute">Chưa có biến động nào.</td></tr>}
            </tbody>
          </table>
        </Modal>
      )}
    </div>
  );
}
