// Tiện ích ngày giờ theo giờ địa phương của server
export function parseNgay(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s ?? ''));
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? dt : null;
}
export const congNgay = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const dauNgay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const dauTuan = (d) => congNgay(d, -((d.getDay() + 6) % 7));            // thứ Hai của tuần chứa d
export const gioSoPhut = (hms) => { const [h, m] = String(hms).split(':').map(Number); return h * 60 + m; };
