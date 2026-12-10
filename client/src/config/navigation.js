// Danh mục 23 chức năng, gom theo nhóm của "UC Scenario – Nhóm 8".
// Quyền xem nhóm nào do server quyết định (server/src/config/roles.js); file này chỉ lo nhãn, biểu tượng và đường dẫn.
import {
  BadgeDollarSign, Boxes, CalendarClock, CalendarCog, CalendarPlus, ClipboardList, Coffee,
  CreditCard, CupSoda, KeyRound, LayoutGrid, PackagePlus, PackageX, ReceiptText, Scale, ShieldCheck,
  TicketPercent, TrendingUp, Undo2, UserCog, UserPlus, Users, Warehouse,
  BookOpenText, CalendarHeart, ChefHat, BarChart3, UsersRound, Store,
} from 'lucide-react';

// `tile` = màu ô biểu tượng trên thẻ chức năng ở trang chủ
export const GROUPS = [
  { id: 'ban-hang', label: 'Bán hàng', icon: Store, tile: 'bg-[#F4ECD6] text-[#8A6A12]' },
  { id: 'dat-ban', label: 'Đặt bàn & Khách hàng', icon: CalendarHeart, tile: 'bg-[#DFE5EE] text-[#2F4468]' },
  { id: 'kho', label: 'Kho & Định mức', icon: Warehouse, tile: 'bg-[#DCE8E1] text-[#1E352F]' },
  { id: 'thuc-don', label: 'Thực đơn & Khuyến mãi', icon: ChefHat, tile: 'bg-[#F5E2D6] text-[#9A4F2B]' },
  { id: 'nhan-su', label: 'Nhân sự & Phân quyền', icon: UsersRound, tile: 'bg-[#E9E0EA] text-[#5A3A66]' },
  { id: 'thong-ke', label: 'Thống kê báo cáo', icon: BarChart3, tile: 'bg-[#F1DEDD] text-[#7A2E35]' },
];

export const UC_LIST = [
  { id: 1, group: 'ban-hang', icon: ReceiptText, path: '/ban-hang/hoa-don', title: 'Gọi món & hóa đơn', desc: 'Ghi món khách gọi vào hóa đơn của bàn, hoặc hủy hóa đơn chưa thanh toán.' },
  { id: 2, group: 'ban-hang', icon: CreditCard, path: '/ban-hang/thanh-toan', title: 'Thanh toán & in bill', desc: 'Thu tiền, hoàn tất hóa đơn và in bill.' },
  { id: 3, group: 'ban-hang', icon: LayoutGrid, path: '/ban-hang/ban', title: 'Sơ đồ bàn', desc: 'Xem sơ đồ bàn, ghép hoặc chuyển bàn cho khách đang phục vụ.' },
  { id: 4, group: 'ban-hang', icon: Undo2, path: '/ban-hang/doi-tra', title: 'Đổi / trả món', desc: 'Đổi hoặc trả món đã gọi theo yêu cầu của khách.' },
  { id: 5, group: 'dat-ban', icon: CalendarPlus, path: '/dat-ban/phieu-dat', title: 'Đặt bàn trước', desc: 'Giữ bàn trước cho khách và in phiếu xác nhận.' },
  { id: 6, group: 'dat-ban', icon: CalendarCog, path: '/dat-ban/sua-huy-phieu', title: 'Sửa / hủy phiếu đặt', desc: 'Đổi giờ, bàn, số người hoặc hủy phiếu đặt bàn.' },
  { id: 7, group: 'dat-ban', icon: UserPlus, path: '/dat-ban/them-khach-hang', title: 'Thêm khách hàng', desc: 'Thêm hồ sơ khách hàng mới.' },
  { id: 8, group: 'dat-ban', icon: UserCog, path: '/dat-ban/cap-nhat-khach-hang', title: 'Thông tin khách hàng', desc: 'Chỉnh sửa thông tin khách hàng đã có.' },
  { id: 9, group: 'kho', icon: PackagePlus, path: '/kho/nhap-kho', title: 'Nhập kho', desc: 'Ghi nhận nguyên vật liệu nhập vào và cập nhật tồn kho.' },
  { id: 10, group: 'kho', icon: Boxes, path: '/kho/nguyen-vat-lieu', title: 'Nguyên vật liệu', desc: 'Thêm, sửa, xóa và xem danh mục nguyên vật liệu.' },
  { id: 11, group: 'kho', icon: Scale, path: '/kho/dinh-muc', title: 'Định mức', desc: 'Khai báo lượng nguyên vật liệu cho từng món và khẩu phần.' },
  { id: 12, group: 'kho', icon: ClipboardList, path: '/kho/ton-kho', title: 'Tồn kho', desc: 'Xem tồn thực tế và các mặt hàng dưới mức tối thiểu.' },
  { id: 13, group: 'thuc-don', icon: Coffee, path: '/thuc-don/mon', title: 'Món trong thực đơn', desc: 'Thêm, sửa, xóa, ngừng bán món trong thực đơn.' },
  { id: 14, group: 'thuc-don', icon: CupSoda, path: '/thuc-don/khau-phan', title: 'Khẩu phần', desc: 'Quản lý các khẩu phần S / M / L của từng món.' },
  { id: 15, group: 'thuc-don', icon: BadgeDollarSign, path: '/thuc-don/gia-ban', title: 'Giá bán', desc: 'Đổi giá bán của món hoặc khẩu phần theo ngày hiệu lực.' },
  { id: 16, group: 'thuc-don', icon: TicketPercent, path: '/thuc-don/khuyen-mai', title: 'Khuyến mãi', desc: 'Tạo, sửa, kết thúc chương trình khuyến mãi.' },
  { id: 17, group: 'nhan-su', icon: Users, path: '/nhan-su/nhan-vien', title: 'Hồ sơ nhân viên', desc: 'Thêm, sửa, cho nghỉ việc và tra cứu nhân viên.' },
  { id: 18, group: 'nhan-su', icon: CalendarClock, path: '/nhan-su/phan-ca', title: 'Phân ca làm việc', desc: 'Xếp nhân viên vào ca sáng, chiều, tối theo ngày.' },
  { id: 19, group: 'nhan-su', icon: KeyRound, path: '/nhan-su/tai-khoan', title: 'Tài khoản', desc: 'Tạo tài khoản, đặt lại mật khẩu, khóa hoặc mở khóa.' },
  { id: 20, group: 'nhan-su', icon: ShieldCheck, path: '/nhan-su/phan-quyen', title: 'Phân quyền', desc: 'Gán quyền dùng chức năng cho từng tài khoản.' },
  { id: 21, group: 'thong-ke', icon: TrendingUp, path: '/thong-ke/doanh-thu', title: 'Doanh thu', desc: 'Doanh thu theo ngày, tháng, năm, theo món và theo nhân viên.' },
  { id: 22, group: 'thong-ke', icon: BookOpenText, path: '/thong-ke/nhap-kho', title: 'Báo cáo nhập kho', desc: 'Phiếu nhập theo thời gian, nhà cung cấp, nguyên vật liệu.' },
  { id: 23, group: 'thong-ke', icon: PackageX, path: '/thong-ke/ton-kho', title: 'Báo cáo tồn kho', desc: 'Nguyên vật liệu sắp hết hoặc tồn quá nhiều tại một thời điểm.' },
];

// Các nhóm (kèm danh sách chức năng) mà một danh sách quyền được phép nhìn thấy
export function visibleGroups(allowedUcs) {
  return GROUPS
    .map((g) => ({ ...g, items: UC_LIST.filter((uc) => uc.group === g.id && allowedUcs.includes(uc.id)) }))
    .filter((g) => g.items.length > 0);
}
