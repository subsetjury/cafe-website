import { Link } from 'react-router-dom';
import { SearchX } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="card mx-auto mt-10 max-w-lg px-8 py-12 text-center">
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-brass-soft text-brass-dark"><SearchX size={30} /></span>
      <h1 className="mt-5 text-xl font-extrabold text-espresso">Không tìm thấy trang</h1>
      <p className="mt-2 text-sm text-mute">Đường dẫn này không tồn tại trong hệ thống.</p>
      <Link to="/" className="btn btn-primary mt-6">Về trang chủ</Link>
    </div>
  );
}
