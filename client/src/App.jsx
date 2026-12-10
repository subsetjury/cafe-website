import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import UcPage from './pages/UcPage.jsx';
import Forbidden from './pages/Forbidden.jsx';
import NotFound from './pages/NotFound.jsx';
import ChonBan from './pages/ban-hang/ChonBan.jsx';
import SoDoBan from './pages/ban-hang/SoDoBan.jsx';
import GoiMon from './pages/ban-hang/GoiMon.jsx';
import ThanhToan from './pages/ban-hang/ThanhToan.jsx';
import DoiTra from './pages/ban-hang/DoiTra.jsx';
import Mon from './pages/thuc-don/Mon.jsx';
import KhauPhan from './pages/thuc-don/KhauPhan.jsx';
import GiaBan from './pages/thuc-don/GiaBan.jsx';
import KhuyenMai from './pages/thuc-don/KhuyenMai.jsx';
import NhanVien from './pages/nhan-su/NhanVien.jsx';
import PhanCa from './pages/nhan-su/PhanCa.jsx';
import TaiKhoan from './pages/nhan-su/TaiKhoan.jsx';
import PhanQuyen from './pages/nhan-su/PhanQuyen.jsx';
import DatBan from './pages/dat-ban/DatBan.jsx';
import PhieuDat from './pages/dat-ban/PhieuDat.jsx';
import ThemKhachHang from './pages/dat-ban/ThemKhachHang.jsx';
import CapNhatKhachHang from './pages/dat-ban/CapNhatKhachHang.jsx';
import NhapKho from './pages/kho/NhapKho.jsx';
import NguyenVatLieu from './pages/kho/NguyenVatLieu.jsx';
import DinhMuc from './pages/kho/DinhMuc.jsx';
import TonKho from './pages/kho/TonKho.jsx';
import DoanhThu from './pages/thong-ke/DoanhThu.jsx';
import BaoCaoNhapKho from './pages/thong-ke/BaoCaoNhapKho.jsx';
import BaoCaoTonKho from './pages/thong-ke/BaoCaoTonKho.jsx';
import { UC_LIST } from './config/navigation.js';

// Các UC đã cài đặt: id -> [[đường dẫn con, component]]. UC chưa có ở đây dùng trang giữ chỗ UcPage.
const IMPL = {
  1: [['', (uc) => <ChonBan uc={uc} basePath={uc.path} huongDan="Chọn bàn để gọi món. Bàn đang phục vụ sẽ mở hóa đơn hiện có để gọi thêm." />], [':maBan', () => <GoiMon />]],
  2: [['', (uc) => <ChonBan uc={uc} basePath={uc.path} chiBanCoHoaDon huongDan="Chọn bàn có hóa đơn cần thanh toán." />], [':maBan', () => <ThanhToan />]],
  3: [['', () => <SoDoBan />]],
  4: [['', (uc) => <ChonBan uc={uc} basePath={uc.path} chiBanCoHoaDon huongDan="Chọn bàn có món cần đổi hoặc trả." />], [':maBan', () => <DoiTra />]],
  5: [['', () => <DatBan />]],
  6: [['', () => <PhieuDat />]],
  7: [['', () => <ThemKhachHang />]],
  8: [['', () => <CapNhatKhachHang />]],
  9: [['', () => <NhapKho />]],
  10: [['', () => <NguyenVatLieu />]],
  11: [['', () => <DinhMuc />]],
  12: [['', () => <TonKho />]],
  13: [['', () => <Mon />]],
  14: [['', () => <KhauPhan />]],
  15: [['', () => <GiaBan />]],
  16: [['', () => <KhuyenMai />]],
  17: [['', () => <NhanVien />]],
  18: [['', () => <PhanCa />]],
  19: [['', () => <TaiKhoan />]],
  20: [['', () => <PhanQuyen />]],
  21: [['', () => <DoanhThu />]],
  22: [['', () => <BaoCaoNhapKho />]],
  23: [['', () => <BaoCaoTonKho />]],
};

function RequireAuth({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

// Gõ thẳng đường dẫn của vai trò khác sẽ thấy trang "không có quyền"
function RequireUc({ uc, children }) {
  const { can } = useAuth();
  return can(uc.id) ? children : <Forbidden uc={uc} />;
}

export default function App() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<Dashboard />} />
        {UC_LIST.flatMap((uc) =>
          (IMPL[uc.id] ?? [['', null]]).map(([suffix, render]) => (
            <Route
              key={`${uc.id}${suffix}`}
              path={uc.path.slice(1) + (suffix ? `/${suffix}` : '')}
              element={<RequireUc uc={uc}>{render ? render(uc) : <UcPage uc={uc} />}</RequireUc>}
            />
          )))}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
