import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const UC_COUNT = 23;

// Khung chung cho 23 UC: kiểm tra quyền theo vai trò rồi trả về trạng thái "chưa cài đặt".
// Khi cài đặt từng UC, tách ra route riêng (vd. routes/hoaDon.js) và gắn requireUc(<số UC>).
router.get('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > UC_COUNT) {
    return res.status(404).json({ message: 'Không có use case này' });
  }
  if (!req.user.ucs.includes(id)) {
    return res.status(403).json({ message: 'Vai trò của bạn không có quyền dùng chức năng này' });
  }
  res.json({ id, status: 'chua-cai-dat', message: 'API đã sẵn sàng, chức năng chưa được cài đặt' });
});

export default router;
