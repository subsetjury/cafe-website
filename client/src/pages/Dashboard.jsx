import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, Armchair, CupSoda, Wallet } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { visibleGroups } from '../config/navigation.js';
import { api } from '../lib/api.js';
import { PhotoBackdrop } from '../components/FoodImage.jsx';
import { BANNER_BISTRO } from '../config/images.js';
import { vnd } from '../lib/format.js';
import CaCuaToi from '../components/CaCuaToi.jsx';

const SAP_HET = 10; // khẩu phần còn ít hơn số này thì cảnh báo

function loiChao() {
  const h = new Date().getHours();
  return h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
}

function KpiCard({ icon: Icon, tone, label, value, hint, loading }) {
  return (
    <div className="card flex items-start gap-4 p-5">
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${tone}`}>
        <Icon size={24} aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-mute">{label}</p>
        {loading
          ? <div className="mt-2 h-7 w-24 animate-pulse rounded-md bg-line" />
          : <p className="mt-0.5 truncate text-2xl font-extrabold tabular-nums text-espresso">{value}</p>}
        <p className="mt-0.5 text-xs text-mute">{hint}</p>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user, can } = useAuth();
  const groups = visibleGroups(user.ucs);
  const coQuyenBanHang = [1, 2, 3, 4].some(can);

  // Số liệu nhanh lấy từ API bán hàng có sẵn; vai trò không có quyền này thì không hiện số
  const [kpi, setKpi] = useState(null);
  const [loading, setLoading] = useState(coQuyenBanHang);

  useEffect(() => {
    if (!coQuyenBanHang) return undefined;
    let huy = false;
    Promise.all([api('/ban-hang/ban'), api('/ban-hang/thuc-don')])
      .then(([b, m]) => {
        if (huy) return;
        const ban = b.ban;
        const phucVu = ban.filter((x) => x.trangThai === 'Đang phục vụ');
        const khauPhan = m.nhom.flatMap((g) => g.mon.filter((x) => x.dangBan).flatMap((x) => x.khauPhan));
        setKpi({
          tongBan: ban.length,
          phucVu: phucVu.length,
          trong: ban.filter((x) => x.trangThai === 'Trống').length,
          daDat: ban.filter((x) => x.trangThai === 'Đã đặt').length,
          tamTinh: phucVu.reduce((s, x) => s + (x.hoaDon?.tamTinh ?? 0), 0),
          soMon: m.nhom.flatMap((g) => g.mon).filter((x) => x.dangBan).length,
          soNhom: m.nhom.length,
          sapHet: khauPhan.filter((k) => k.hetNguyenLieu || (k.soPhanConLai != null && k.soPhanConLai <= SAP_HET)).length,
        });
      })
      .catch(() => {})
      .finally(() => { if (!huy) setLoading(false); });
    return () => { huy = true; };
  }, [coQuyenBanHang]);

  const ngay = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const trong = (v) => (kpi ? v : '—');

  return (
    <div className="space-y-8">
      <header className="relative isolate overflow-hidden rounded-3xl bg-espresso shadow-pop">
        <PhotoBackdrop src={BANNER_BISTRO} />
        <div className="absolute inset-0 bg-gradient-to-r from-espresso-dark via-espresso/85 to-espresso/25" aria-hidden="true" />
        <div className="relative px-6 py-9 sm:px-10 sm:py-12 lg:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-brass-light">Café &amp; Bistro</p>
          <h1 className="mt-3 max-w-xl font-serif text-3xl font-bold leading-tight text-white lg:text-4xl">
            {loiChao()}, {user.name}
          </h1>
          <div className="ornament mt-4 max-w-xs text-sm" aria-hidden="true">✦</div>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-white/75">
            <span className="capitalize">{ngay}</span>. Bạn đang dùng hệ thống với vai trò {user.roleLabel}. Chúc một ca làm việc ấm áp.
          </p>
        </div>
      </header>

      <section aria-label="Số liệu nhanh" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          icon={Armchair} tone="bg-amber-100 text-amber-700" label="Bàn đang phục vụ" loading={loading}
          value={kpi ? `${kpi.phucVu}/${kpi.tongBan}` : '—'}
          hint={kpi ? `${kpi.trong} bàn trống, ${kpi.daDat} bàn đã đặt` : 'Cần quyền Bán hàng'}
        />
        <KpiCard
          icon={Wallet} tone="bg-emerald-100 text-emerald-700" label="Doanh thu tạm tính" loading={loading}
          value={kpi ? vnd(kpi.tamTinh) : '—'}
          hint={kpi ? 'Các hóa đơn đang mở, chưa thanh toán' : 'Cần quyền Bán hàng'}
        />
        <KpiCard
          icon={CupSoda} tone="bg-orange-100 text-orange-700" label="Món đang bán" loading={loading}
          value={trong(kpi?.soMon)}
          hint={kpi ? `Thuộc ${kpi.soNhom} nhóm thực đơn` : 'Cần quyền Bán hàng'}
        />
        <KpiCard
          icon={AlertTriangle} tone={kpi?.sapHet ? 'bg-red-100 text-red-700' : 'bg-stone-100 text-stone-600'}
          label="Nguyên liệu sắp hết" loading={loading}
          value={kpi ? `${kpi.sapHet} món` : '—'}
          hint={kpi ? (kpi.sapHet ? `Khẩu phần còn dưới ${SAP_HET} phần` : 'Tồn kho đang ổn') : 'Cần quyền Bán hàng'}
        />
      </section>

      <CaCuaToi />

      {groups.map((g) => (
        <section key={g.id} aria-label={g.label}>
          <div className="mb-3 flex items-center gap-2.5">
            <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${g.tile}`}>
              <g.icon size={17} aria-hidden="true" />
            </span>
            <h2 className="text-lg font-bold text-espresso">{g.label}</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {g.items.map((uc) => (
              <Link
                key={uc.id}
                to={uc.path}
                className="card group relative flex flex-col gap-3 p-5 transition hover:-translate-y-0.5 hover:border-brass/40 hover:shadow-pop motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              >
                <div className="flex items-start justify-between">
                  <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${g.tile}`}>
                    <uc.icon size={24} aria-hidden="true" />
                  </span>
                  <ArrowUpRight size={18} className="text-line transition group-hover:text-brass" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-bold text-espresso">{uc.title}</h3>
                  <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-mute">{uc.desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
