import { useEffect, useState } from 'react';

// Trả về thời điểm hiện tại, cập nhật định kỳ để thời gian khách ngồi tự nhảy
export function useNow(ms = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
