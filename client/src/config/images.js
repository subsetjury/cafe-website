// Ảnh Unsplash dùng cho banner. Ảnh món ăn lấy từ trường `hinhAnh` của API thực đơn (cột Mon.hinh_anh trong database.sql).
const unsplash = (id, w = 1600, h = 700) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&h=${h}&q=80`;

export const BANNER_BISTRO = unsplash('1554118811-1e0d58224f24');   // không gian bistro / café cổ điển
export const BANNER_BARISTA = unsplash('1521017432531-fbd92d768814', 1400, 1200); // quầy pha chế
