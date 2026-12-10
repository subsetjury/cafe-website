import { Router } from 'express';
import { requireAuth, requireUc, requireAnyUc } from '../middleware/auth.js';
import * as td from '../services/thucDon.js';
import * as km from '../services/khuyenMai.js';

const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

// Phân hệ Thực đơn & Khuyến mãi (UC13 – UC16)
export default function thucDonRouter(db) {
  const r = Router();
  r.use(requireAuth);

  // UC13 – món và nhóm món
  r.get('/mon', requireAnyUc([13, 14, 15, 16]), h(async (req, res) => res.json(await td.dsMon(db, req.query ?? {}))));
  r.post('/mon', requireUc(13), h(async (req, res) => res.status(201).json({ mon: await td.themMon(db, req.body) })));
  r.put('/mon/:id', requireUc(13), h(async (req, res) => res.json({ mon: await td.suaMon(db, req.params.id, req.body) })));
  r.post('/mon/:id/trang-thai', requireUc(13), h(async (req, res) => res.json({ mon: await td.doiTrangThaiMon(db, req.params.id, req.body?.trangThai) })));
  r.delete('/mon/:id', requireUc(13), h(async (req, res) => res.json(await td.xoaMon(db, req.params.id))));
  r.post('/nhom', requireUc(13), h(async (req, res) => res.status(201).json({ nhom: await td.themNhom(db, req.body) })));

  // UC14 – khẩu phần
  r.get('/mon/:id/khau-phan', requireAnyUc([14, 15]), h(async (req, res) => res.json(await td.dsKhauPhan(db, req.params.id, new Date()))));
  r.post('/mon/:id/khau-phan', requireUc(14), h(async (req, res) => res.status(201).json({ khauPhan: await td.themKhauPhan(db, req.params.id, req.body, req.user, new Date()) })));
  r.put('/khau-phan/:maKp', requireUc(14), h(async (req, res) => res.json({ khauPhan: await td.suaKhauPhan(db, req.params.maKp, req.body, new Date()) })));
  r.delete('/khau-phan/:maKp', requireUc(14), h(async (req, res) => res.json(await td.xoaKhauPhan(db, req.params.maKp, new Date()))));

  // UC15 – giá bán
  r.get('/gia-ban', requireUc(15), h(async (_req, res) => res.json({ nhom: await td.dsGiaBan(db, new Date()) })));
  r.get('/khau-phan/:maKp/gia', requireUc(15), h(async (req, res) => res.json(await td.lichSuGia(db, req.params.maKp, new Date()))));
  r.post('/khau-phan/:maKp/gia', requireUc(15), h(async (req, res) => res.status(201).json(await td.datGia(db, req.params.maKp, req.body, req.user, new Date()))));
  r.delete('/gia/:maGia', requireUc(15), h(async (req, res) => res.json(await td.xoaGiaHenTruoc(db, req.params.maGia, new Date()))));

  // UC16 – khuyến mãi
  r.get('/khuyen-mai', requireUc(16), h(async (_req, res) => res.json({ khuyenMai: await km.dsKhuyenMai(db, new Date()) })));
  r.post('/khuyen-mai', requireUc(16), h(async (req, res) => res.status(201).json({ khuyenMai: await km.taoKhuyenMai(db, req.body, new Date()) })));
  r.put('/khuyen-mai/:id', requireUc(16), h(async (req, res) => res.json({ khuyenMai: await km.suaKhuyenMai(db, req.params.id, req.body, new Date()) })));
  r.post('/khuyen-mai/:id/ket-thuc', requireUc(16), h(async (req, res) => res.json({ khuyenMai: await km.ketThucKhuyenMai(db, req.params.id, new Date()) })));

  return r;
}
