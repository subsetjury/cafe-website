export const vnd = (n) => `${Number(n ?? 0).toLocaleString('vi-VN')} đ`;

// Chuỗi 'YYYY-MM-DD HH:MM:SS' từ server
export const gio = (s) => (s ? s.slice(11, 16) : '');
export const ngayGio = (s) => (s ? `${s.slice(11, 16)} ${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '');

export function moTaChenhLech(n) {
  if (n > 0) return `Khách trả thêm ${vnd(n)}`;
  if (n < 0) return `Hóa đơn giảm ${vnd(-n)}`;
  return 'Không chênh lệch';
}

// Thời gian khách đã ngồi, tính từ lúc mở hóa đơn ('YYYY-MM-DD HH:MM:SS').
// Quá 12 giờ (ví dụ dữ liệu mẫu của hôm qua) thì hiện giờ mở bàn thay vì số giờ ngồi.
export function thoiGianNgoi(s, now = new Date()) {
  if (!s) return '';
  const batDau = new Date(s.replace(' ', 'T'));
  const phut = Math.floor((now - batDau) / 60000);
  if (Number.isNaN(phut)) return '';
  if (phut < 1) return 'Vừa mở bàn';
  if (phut >= 12 * 60) return `Từ ${s.slice(11, 16)} ngày ${s.slice(8, 10)}/${s.slice(5, 7)}`;
  const h = Math.floor(phut / 60);
  return h ? `Ngồi ${h}g${String(phut % 60).padStart(2, '0')}p` : `Ngồi ${phut} phút`;
}

// Số lượng nguyên vật liệu: tối đa 4 chữ số thập phân, bỏ số 0 thừa (0,0135 / 4,83 / 120)
export const soLuong = (n) => Number(n ?? 0).toLocaleString('vi-VN', { maximumFractionDigits: 4 });

// ---- ngày giờ cho đặt bàn (ngày dạng 'YYYY-MM-DD', giờ 'HH:MM')
export const ngayVi = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '');
export const ngayInput = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const homNay = () => ngayInput(new Date());
export const congNgay = (n) => ngayInput(new Date(Date.now() + n * 86400000));
export function congPhut(hhmm, phut) {
  const [h, m] = hhmm.split(':').map(Number);
  const t = Math.min(h * 60 + m + phut, 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

// Cộng / trừ ngày cho chuỗi 'YYYY-MM-DD'
export function congNgayStr(s, n) {
  const [y, m, d] = s.split('-').map(Number);
  return ngayInput(new Date(y, m - 1, d + n));
}

// Bỏ dấu tiếng Việt, hạ chữ thường (dùng để gợi ý tên đăng nhập)
export const boDau = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
