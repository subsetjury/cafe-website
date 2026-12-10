import { Link } from 'react-router-dom';
import { LockKeyhole } from 'lucide-react';

export default function Forbidden({ uc }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg px-8 py-12 text-center">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-red-50 text-red-600"><LockKeyhole size={30} /></span>
      <h1 className="mt-5 text-xl font-extrabold text-espresso">Bạn không có quyền dùng chức năng này</h1>
      <p className="mt-2 text-sm text-mute">
        {uc ? `"${uc.title}" thuộc vai trò khác.` : 'Chức năng này thuộc vai trò khác.'} Chọn "Đổi vai trò" ở cuối menu nếu bạn cần dùng.
      </p>
      <Link to="/" className="btn btn-primary mt-6">Về trang chủ</Link>
    </div>
  );
}
