// Lỗi nhập liệu từ server dạng { loi: [{ truong, thongBao }] } -> { truong: thongBao } để tô đúng ô
export const loiTruong = (err) => Object.fromEntries((err?.data?.loi ?? []).map((l) => [l.truong, l.thongBao]));
