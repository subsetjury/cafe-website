// Một ô nhập: nhãn, gợi ý (tùy chọn) và thông báo lỗi ngay bên dưới
export default function Truong({ nhan, loi, goiY, className = '', children }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-semibold text-espresso">{nhan}</span>
      {children}
      {goiY && !loi && <span className="mt-1 block text-xs text-mute">{goiY}</span>}
      {loi && <span role="alert" className="mt-1 block text-xs font-medium text-red-700">{loi}</span>}
    </label>
  );
}
