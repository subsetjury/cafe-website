import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api.js';
import TableGrid, { Legend } from '../../components/ban-hang/TableGrid.jsx';
import Alert from '../../components/Alert.jsx';
import { PageHeader } from '../../components/ui.jsx';

// Màn hình chọn bàn dùng chung cho gọi món / thanh toán / đổi trả. `chiBanCoHoaDon` khóa các bàn chưa có hóa đơn.
export default function ChonBan({ uc, basePath, chiBanCoHoaDon = false, huongDan }) {
  const navigate = useNavigate();
  const [bans, setBans] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/ban-hang/ban').then((d) => setBans(d.ban)).catch((e) => setError(e.message));
  }, []);

  return (
    <div>
      <PageHeader title={uc.title} subtitle={huongDan} actions={<Legend />} />
      <div className="mt-4"><Alert kind="error">{error}</Alert></div>
      <div className="mt-6">
        <TableGrid
          bans={bans}
          onSelect={(b) => navigate(`${basePath}/${b.maBan}`)}
          isDisabled={(b) => (chiBanCoHoaDon && !b.hoaDon ? 'Bàn chưa có hóa đơn' : false)}
        />
      </div>
    </div>
  );
}
