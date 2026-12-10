// Nguồn sự thật duy nhất về phân quyền: vai trò -> danh sách UC được dùng.
// Khớp với nhóm chức năng trong "UC Scenario – Nhóm 8" (Initiating Actor của từng UC).
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export const ROLES = {
  nhanvien: {
    label: 'Nhân viên phục vụ / Thu ngân',
    ucs: range(1, 8), // Bán hàng (UC01-04) + Đặt bàn & Khách hàng (UC05-08)
    demoUser: { id: 2, name: 'Trần Thị Thu Hà' },
  },
  kho: {
    label: 'Bộ phận kho',
    ucs: range(9, 12), // Kho & Định mức (UC09-12)
    demoUser: { id: 5, name: 'Võ Thành Đạt' },
  },
  quanly: {
    label: 'Người quản lý',
    ucs: range(13, 23), // Thực đơn & Khuyến mãi, Nhân sự & Phân quyền, Thống kê báo cáo (UC13-23)
    demoUser: { id: 1, name: 'Nguyễn Minh Quân' },
  },
};

export function buildUser(roleKey) {
  const role = ROLES[roleKey];
  return {
    id: role.demoUser.id,
    name: role.demoUser.name,
    role: roleKey,
    roleLabel: role.label,
    ucs: role.ucs,
  };
}
