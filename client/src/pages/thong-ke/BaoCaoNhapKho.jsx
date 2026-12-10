import { useCallback, useEffect, useState } from 'react';
import { BookOpenText, Building2, Download, Eye, PackageCheck, Printer, Wallet } from 'lucide-react';
import { api } from '../../lib/api.js';
import { congNgay, homNay, ngayGio, soLuong, vnd } from '../../lib/format.js';
import { taiCsv } from '../../lib/csv.js';
import Alert from '../../components/Alert.jsx';
import Modal from '../../components/Modal.jsx';
import { PageHeader } from '../../components/ui.jsx';
import { TABLE_HEAD } from '../../components/kho/CanhBaoBadge.jsx';

// UC22 – Báo cáo nhập kho
export default function BaoCaoNhapKho() {
  const [tuNgay, setTuNgay] = useState(() => congNgay(-30));
  const [denNgay, setDenNgay] = useState(() => homNay());
  const [maNcc, setMaNcc] = useState('');
  const [maNvl, setMaNvl] = useState('');
  const [tab, setTab] = useState('phieu'); // phieu | nvl | ncc
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [xemPhieu, setXemPhieu] = useState(null);

  const tai = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ tuNgay, denNgay, maNcc, maNvl });
      setData(await api(`/thong-ke/nhap-kho?${qs}`));
      setError('');
    } catch (e) {
      setError(e.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [tuNgay, denNgay, maNcc, maNvl]);

  useEffect(() => { tai(); }, [tai]);

  function xuatCsv() {
    if (!data?.coDuLieu) return;
    if (tab === 'nvl') {
      taiCsv(
        `bao-cao-nhap-kho-theo-nvl_${tuNgay}_${denNgay}`,
        ['Nguyên vật liệu', 'Nhóm', 'Số lần nhập', 'Tổng số lượng', 'Đơn vị', 'Đơn giá bình quân (đ)', 'Tổng chi phí (đ)'],
        data.theoNguyenVatLieu.map((v) => [v.tenNvl, v.nhom, v.soLanNhap, v.tongSoLuong, v.donVi, v.donGiaBinhQuan, v.tongGiaTri]),
      );
      return;
    }
    if (tab === 'ncc') {
      taiCsv(
        `bao-cao-nhap-kho-theo-ncc_${tuNgay}_${denNgay}`,
        ['Nhà cung cấp', 'Số phiếu nhập', 'Tổng giá trị nhập (đ)'],
        data.theoNhaCungCap.map((n) => [n.tenNcc, n.soPhieu, n.tongGiaTri]),
      );
      return;
    }
    taiCsv(
      `bao-cao-phieu-nhap_${tuNgay}_${denNgay}`,
      ['Mã phiếu', 'Ngày nhập', 'Nhà cung cấp', 'Người lập', 'Số mặt hàng', 'Tổng giá trị (đ)', 'Ghi chú'],
      data.phieu.map((p) => [`PN#${p.maPhieuNhap}`, ngayGio(p.ngayNhap), p.tenNcc, p.nguoiLap, p.soMatHang, p.tongGiaTri, p.ghiChu ?? '']),
    );
  }

  return (
    <div className="print-report max-w-6xl space-y-6">
      <PageHeader
        title="Báo cáo nhập kho"
        subtitle="Theo dõi chi phí và lịch sử phiếu nhập kho theo khoảng thời gian, nhà cung cấp và từng nguyên vật liệu."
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

      <section className="no-print card flex flex-wrap items-end gap-4 p-5">
        <div>
          <label className="mb-1 block text-xs font-semibold text-mute" htmlFor="nk-tu">Từ ngày</label>
          <input id="nk-tu" type="date" className="input !w-auto" value={tuNgay} onChange={(e) => setTuNgay(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-mute" htmlFor="nk-den">Đến ngày</label>
          <input id="nk-den" type="date" className="input !w-auto" value={denNgay} onChange={(e) => setDenNgay(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-mute" htmlFor="nk-ncc">Nhà cung cấp</label>
          <select id="nk-ncc" className="input !w-auto" value={maNcc} onChange={(e) => setMaNcc(e.target.value)}>
            <option value="">Tất cả nhà cung cấp</option>
            {data?.danhMuc?.nhaCungCap?.map((n) => <option key={n.maNcc} value={n.maNcc}>{n.tenNcc}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-mute" htmlFor="nk-nvl">Nguyên vật liệu</label>
          <select id="nk-nvl" className="input !w-auto" value={maNvl} onChange={(e) => setMaNvl(e.target.value)}>
            <option value="">Tất cả nguyên vật liệu</option>
            {data?.danhMuc?.nguyenVatLieu?.map((v) => <option key={v.maNvl} value={v.maNvl}>{v.tenNvl}</option>)}
          </select>
        </div>
      </section>

      <Alert kind="error">{error}</Alert>
      {loading && <p className="text-sm text-mute">Đang tải báo cáo nhập kho...</p>}

      {!loading && data && !data.coDuLieu && (
        <div className="card px-8 py-14 text-center">
          <BookOpenText size={36} className="mx-auto text-brass" aria-hidden="true" />
          <p className="mt-3 font-semibold text-espresso">Không có phiếu nhập kho nào trong điều kiện lọc</p>
        </div>
      )}

      {!loading && data?.coDuLieu && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat icon={Wallet} tone="bg-[#DCE8E1] text-[#1E352F]" label="Tổng giá trị nhập" value={vnd(data.tongQuan.tongGiaTri)} />
            <Stat icon={PackageCheck} tone="bg-[#F4ECD6] text-[#8A6A12]" label="Số phiếu nhập" value={`${data.tongQuan.soPhieu} phiếu (${data.tongQuan.soDongNhap} dòng)`} />
            <Stat icon={Building2} tone="bg-[#DFE5EE] text-[#2F4468]" label="Nhà cung cấp phát sinh" value={`${data.tongQuan.soNhaCungCap} đơn vị`} />
          </div>

          <div className="no-print flex flex-wrap gap-2">
            {[
              ['phieu', `Danh sách phiếu nhập (${data.phieu.length})`],
              ['nvl', `Tổng hợp theo NVL (${data.theoNguyenVatLieu.length})`],
              ['ncc', `Tổng hợp theo NCC (${data.theoNhaCungCap.length})`],
            ].map(([k, lbl]) => (
              <button
                key={k} type="button" onClick={() => setTab(k)}
                className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${tab === k ? 'border-espresso bg-espresso text-white' : 'border-line bg-white text-ink hover:border-brass/60'}`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {tab === 'phieu' && (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className={TABLE_HEAD}>
                      <th className="px-5 py-3">Mã phiếu</th>
                      <th className="px-3 py-3">Ngày nhập</th>
                      <th className="px-3 py-3">Nhà cung cấp</th>
                      <th className="px-3 py-3">Người lập</th>
                      <th className="px-3 py-3 text-right">Tổng tiền</th>
                      <th className="no-print px-5 py-3"><span className="sr-only">Chi tiết</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.phieu.map((p) => (
                      <tr key={p.maPhieuNhap}>
                        <td className="px-5 py-3 font-semibold text-espresso">PN#{p.maPhieuNhap}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-mute">{ngayGio(p.ngayNhap)}</td>
                        <td className="px-3 py-3 font-medium">{p.tenNcc}</td>
                        <td className="px-3 py-3 text-mute">{p.nguoiLap}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-espresso">{vnd(p.tongGiaTri)}</td>
                        <td className="no-print px-5 py-3 text-right">
                          <button type="button" className="btn btn-outline !px-3 !py-1.5" onClick={() => setXemPhieu(p)}>
                            <Eye size={15} aria-hidden="true" /> Xem ({p.soMatHang})
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'nvl' && (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className={TABLE_HEAD}>
                      <th className="px-5 py-3">Nguyên vật liệu</th>
                      <th className="px-3 py-3 text-right">Số lần nhập</th>
                      <th className="px-3 py-3 text-right">Tổng số lượng</th>
                      <th className="px-3 py-3 text-right">Đơn giá BQ</th>
                      <th className="px-5 py-3 text-right">Tổng chi phí</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.theoNguyenVatLieu.map((v) => (
                      <tr key={v.maNvl}>
                        <td className="px-5 py-3">
                          <span className="font-medium">{v.tenNvl}</span>
                          <span className="block text-xs text-mute">{v.nhom}</span>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-mute">{v.soLanNhap}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">{soLuong(v.tongSoLuong)} {v.donVi}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-mute">{vnd(v.donGiaBinhQuan)}</td>
                        <td className="whitespace-nowrap px-5 py-3 text-right font-semibold tabular-nums text-espresso">{vnd(v.tongGiaTri)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'ncc' && (
            <div className="card overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className={TABLE_HEAD}>
                    <th className="px-5 py-3">Nhà cung cấp</th>
                    <th className="px-3 py-3 text-right">Số phiếu</th>
                    <th className="px-5 py-3 text-right">Tổng giá trị nhập</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.theoNhaCungCap.map((n) => (
                    <tr key={n.maNcc}>
                      <td className="px-5 py-3 font-medium">{n.tenNcc}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-mute">{n.soPhieu}</td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums text-espresso">{vnd(n.tongGiaTri)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {xemPhieu && (
        <Modal
          title={`Chi tiết phiếu nhập PN#${xemPhieu.maPhieuNhap}`} wide
          onClose={() => setXemPhieu(null)}
          footer={<button type="button" className="btn btn-outline" onClick={() => setXemPhieu(null)}>Đóng</button>}
        >
          <div className="mb-4 grid gap-2 rounded-xl bg-paper p-3.5 text-sm sm:grid-cols-2">
            <p><span className="text-mute">Nhà cung cấp:</span> <strong>{xemPhieu.tenNcc}</strong></p>
            <p><span className="text-mute">Thời gian:</span> <strong>{ngayGio(xemPhieu.ngayNhap)}</strong></p>
            <p><span className="text-mute">Người lập:</span> <strong>{xemPhieu.nguoiLap}</strong></p>
            {xemPhieu.ghiChu && <p><span className="text-mute">Ghi chú:</span> {xemPhieu.ghiChu}</p>}
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className={TABLE_HEAD}>
                <th className="px-3 py-2">Nguyên vật liệu</th>
                <th className="px-3 py-2 text-right">Số lượng</th>
                <th className="px-3 py-2 text-right">Đơn giá</th>
                <th className="px-3 py-2 text-right">Thành tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {xemPhieu.dong.map((d) => (
                <tr key={d.maNvl}>
                  <td className="px-3 py-2 font-medium">{d.tenNvl}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{soLuong(d.soLuong)} {d.donVi}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-mute">{vnd(d.donGia)}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums text-espresso">{vnd(d.thanhTien)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-4 text-right text-base font-bold text-espresso">Tổng cộng: {vnd(xemPhieu.tongGiaTri)}</p>
        </Modal>
      )}
    </div>
  );
}

function Stat({ icon: Icon, tone, label, value }) {
  return (
    <div className="card flex items-center gap-3.5 p-4">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${tone}`}>
        <Icon size={20} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-mute">{label}</p>
        <p className="mt-0.5 truncate text-lg font-extrabold tabular-nums text-espresso">{value}</p>
      </div>
    </div>
  );
}
