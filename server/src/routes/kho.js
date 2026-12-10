import { Router } from 'express';
import { requireAuth, requireUc, requireAnyUc } from '../middleware/auth.js';
import * as kho from '../services/kho.js';

const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

// Phân hệ Kho & Định mức (UC09 – UC12)
export default function khoRouter(db) {
  const r = Router();
  r.use(requireAuth);
  const anyKho = requireAnyUc([9, 10, 11, 12]);

  // UC10 – danh mục nguyên vật liệu (UC09, UC11, UC12 cũng đọc danh mục này)
  r.get('/nguyen-vat-lieu', anyKho, h(async (req, res) =>
    res.json(await kho.dsNguyenVatLieu(db, { q: req.query?.q, nhom: req.query?.nhom, hienNgung: req.query?.hienNgung === '1' }))));
  r.post('/nguyen-vat-lieu', requireAnyUc([9, 10]), h(async (req, res) => res.status(201).json({ nvl: await kho.themNguyenVatLieu(db, req.body) })));
  r.put('/nguyen-vat-lieu/:id', requireUc(10), h(async (req, res) => res.json(await kho.suaNguyenVatLieu(db, req.params.id, req.body))));
  r.delete('/nguyen-vat-lieu/:id', requireUc(10), h(async (req, res) => res.json(await kho.xoaNguyenVatLieu(db, req.params.id))));

  // UC12 – tồn kho
  r.get('/ton-kho', requireUc(12), h(async (req, res) =>
    res.json(await kho.tonKho(db, { q: req.query?.q, nhom: req.query?.nhom, canhBao: req.query?.canhBao }))));
  r.get('/nguyen-vat-lieu/:id/bien-dong', requireUc(12), h(async (req, res) => res.json(await kho.bienDongNvl(db, req.params.id))));

  // UC09 – phiếu nhập kho
  r.get('/nha-cung-cap', requireUc(9), h(async (_req, res) => res.json({ nhaCungCap: await kho.dsNhaCungCap(db) })));
  r.post('/nha-cung-cap', requireUc(9), h(async (req, res) => res.status(201).json({ nhaCungCap: await kho.themNhaCungCap(db, req.body) })));
  r.get('/phieu-nhap', requireUc(9), h(async (_req, res) => res.json({ phieu: await kho.dsPhieuNhap(db) })));
  r.get('/phieu-nhap/:id', requireUc(9), h(async (req, res) => res.json({ phieu: await kho.chiTietPhieuNhap(db, req.params.id) })));
  r.post('/phieu-nhap', requireUc(9), h(async (req, res) => res.status(201).json(await kho.luuPhieuNhap(db, req.body, req.user, new Date()))));

  // UC11 – định mức
  r.get('/dinh-muc', requireUc(11), h(async (_req, res) => res.json({ nhom: await kho.dsDinhMuc(db) })));
  r.get('/dinh-muc/:maKp', requireUc(11), h(async (req, res) => res.json({ dinhMuc: await kho.layDinhMuc(db, req.params.maKp) })));
  r.put('/dinh-muc/:maKp', requireUc(11), h(async (req, res) => res.json({ dinhMuc: await kho.luuDinhMuc(db, req.params.maKp, req.body) })));

  return r;
}
