import express from 'express';
import cors from 'cors';
import { AppError } from './services/util.js';
import { cauHinhXacThuc } from './middleware/auth.js';
import authRouter from './routes/auth.js';
import ucRouter from './routes/uc.js';
import banHangRouter from './routes/banHang.js';
import khoRouter from './routes/kho.js';
import datBanRouter from './routes/datBan.js';
import thucDonRouter from './routes/thucDon.js';
import nhanSuRouter from './routes/nhanSu.js';
import thongKeRouter from './routes/thongKe.js';

export function createApp(db) {
  const app = express();
  const origins = (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean);
  app.use(cors({ origin: origins }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  cauHinhXacThuc(db);
  app.use('/api/auth', authRouter(db));
  app.use('/api/uc', ucRouter);
  app.use('/api/ban-hang', banHangRouter(db));
  app.use('/api/kho', khoRouter(db));
  app.use('/api/dat-ban', datBanRouter(db));
  app.use('/api/thuc-don', thucDonRouter(db));
  app.use('/api/nhan-su', nhanSuRouter(db));
  app.use('/api/thong-ke', thongKeRouter(db));

  app.use((_req, res) => res.status(404).json({ message: 'Không tìm thấy API' }));

  // Lỗi nghiệp vụ (AppError) trả về đúng mã và nội dung; lỗi khác báo chung và ghi log
  app.use((err, _req, res, _next) => {
    if (err instanceof AppError) return res.status(err.status).json({ message: err.message, ...err.extra });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Dữ liệu gửi lên không hợp lệ' });
    console.error(err);
    res.status(500).json({ message: 'Lỗi hệ thống, vui lòng thử lại' });
  });
  return app;
}
