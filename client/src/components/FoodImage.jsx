import { useEffect, useState } from 'react';
import { Coffee } from 'lucide-react';

// Ảnh món: nếu link lỗi hoặc không có thì hiện khung màu kem kèm biểu tượng, giao diện không bị vỡ.
export function FoodImage({ src, alt, className = '', iconSize = 30 }) {
  const [bad, setBad] = useState(false);
  useEffect(() => { setBad(false); }, [src]);

  if (!src || bad) {
    return (
      <div role="img" aria-label={alt} className={`flex items-center justify-center bg-gradient-to-br from-brass-soft to-line text-brass-dark ${className}`}>
        <Coffee size={iconSize} aria-hidden="true" />
      </div>
    );
  }
  return <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setBad(true)} className={`object-cover ${className}`} />;
}

// Ảnh nền cho banner: lỗi thì tự ẩn, để lại màu xanh rêu phía sau
export function PhotoBackdrop({ src }) {
  const [bad, setBad] = useState(false);
  if (bad) return null;
  return <img src={src} alt="" aria-hidden="true" onError={() => setBad(true)} className="absolute inset-0 h-full w-full object-cover" />;
}
