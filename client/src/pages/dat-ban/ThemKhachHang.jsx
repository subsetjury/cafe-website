import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { PageHeader } from '../../components/ui.jsx';
import KhachForm from '../../components/dat-ban/KhachForm.jsx';

// UC07 – Thêm khách hàng
export default function ThemKhachHang() {
  const navigate = useNavigate();
  const [moi, setMoi] = useState(null);
  const [lan, setLan] = useState(0);

  return (
    <div className="max-w-xl">
      <PageHeader title="Thêm khách hàng" subtitle="Lưu hồ sơ khách mới để đặt bàn và tra cứu về sau. Số điện thoại không được trùng với khách đã có." />

      {!moi && (
        <div className="card mt-6 p-6">
          <KhachForm
            key={lan}
            onSaved={(k) => setMoi(k)}
            onMoHoSoCu={(k) => navigate(`/dat-ban/cap-nhat-khach-hang?kh=${k.maKh}`)}
          />
        </div>
      )}

      {moi && (
        <div className="card mt-6 p-6">
          <p className="flex items-center gap-2 font-semibold text-emerald-800"><CheckCircle2 size={20} aria-hidden="true" /> Đã lưu hồ sơ khách hàng</p>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
            <dt className="text-mute">Họ tên</dt><dd className="font-semibold">{moi.hoTen}</dd>
            <dt className="text-mute">Số điện thoại</dt><dd>{moi.sdt}</dd>
            {moi.email && (<><dt className="text-mute">Email</dt><dd>{moi.email}</dd></>)}
          </dl>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to={`/dat-ban/phieu-dat?kh=${moi.maKh}`} className="btn btn-primary">Đặt bàn cho khách này</Link>
            <button type="button" className="btn btn-outline" onClick={() => { setMoi(null); setLan((l) => l + 1); }}>Thêm khách khác</button>
          </div>
        </div>
      )}
    </div>
  );
}
