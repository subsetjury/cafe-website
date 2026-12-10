import { Router } from 'express';
import { requireAuth, requireUc, requireAnyUc } from '../middleware/auth.js';
import * as d from '../services/datBan.js';

const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

// Phân hệ Đặt bàn & Khách hàng (UC05 – UC08)
export default function datBanRouter(db) {
  const r = Router();
  r.use(requireAuth);

  // Khách hàng: UC05 tìm / thêm khi đặt bàn (UC07 extend), UC06 tìm phiếu theo khách, UC07 thêm, UC08 sửa
  r.get('/khach-hang', requireAnyUc([5, 6, 7, 8]), h(async (req, res) => res.json(await d.timKhachHang(db, req.query?.q, req.query?.gioiHan))));
  r.get('/khach-hang/:id', requireAnyUc([5, 6, 7, 8]), h(async (req, res) => res.json(await d.chiTietKhachHang(db, req.params.id, new Date()))));
  r.post('/khach-hang', requireAnyUc([5, 7]), h(async (req, res) => res.status(201).json({ khach: await d.themKhachHang(db, req.body, new Date()) })));
  r.put('/khach-hang/:id', requireUc(8), h(async (req, res) => res.json(await d.suaKhachHang(db, req.params.id, req.body, new Date()))));

  // Bàn trống theo khung giờ + số người
  r.get('/ban-trong', requireAnyUc([5, 6]), h(async (req, res) => res.json(await d.timBanTrong(db, req.query ?? {}, new Date()))));

  // Phiếu đặt bàn
  r.get('/phieu', requireAnyUc([5, 6]), h(async (req, res) => res.json(await d.dsPhieuDat(db, req.query ?? {}, new Date()))));
  r.get('/phieu/:id', requireAnyUc([5, 6]), h(async (req, res) => res.json({ phieu: await d.chiTietPhieu(db, req.params.id, new Date()) })));
  r.post('/phieu', requireUc(5), h(async (req, res) => res.status(201).json({ phieu: await d.taoPhieuDat(db, req.body, req.user, new Date()) })));
  r.put('/phieu/:id', requireUc(6), h(async (req, res) => res.json({ phieu: await d.suaPhieuDat(db, req.params.id, req.body, new Date()) })));
  r.post('/phieu/:id/huy', requireUc(6), h(async (req, res) => res.json({ phieu: await d.huyPhieuDat(db, req.params.id, req.body, new Date()) })));
  r.post('/phieu/:id/nhan-ban', requireAnyUc([5, 6]), h(async (req, res) => res.json(await d.nhanBan(db, req.params.id, new Date()))));

  return r;
}
