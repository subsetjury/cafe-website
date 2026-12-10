import { Router } from 'express';
import { requireAuth, requireUc } from '../middleware/auth.js';
import * as tk from '../services/thongKe.js';

const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

// Phân hệ Thống kê báo cáo (UC21 – UC23)
export default function thongKeRouter(db) {
  const r = Router();
  r.use(requireAuth);

  // UC21 – Thống kê doanh thu
  r.get('/doanh-thu', requireUc(21), h(async (req, res) =>
    res.json(await tk.thongKeDoanhThu(db, {
      tuNgay: req.query?.tuNgay,
      denNgay: req.query?.denNgay,
      nhomTheo: req.query?.nhomTheo,
    }, new Date()))));

  // UC22 – Báo cáo nhập kho
  r.get('/nhap-kho', requireUc(22), h(async (req, res) =>
    res.json(await tk.baoCaoNhapKho(db, {
      tuNgay: req.query?.tuNgay,
      denNgay: req.query?.denNgay,
      maNcc: req.query?.maNcc,
      maNvl: req.query?.maNvl,
    }, new Date()))));

  // UC23 – Báo cáo tồn kho tại thời điểm
  r.get('/ton-kho', requireUc(23), h(async (req, res) =>
    res.json(await tk.baoCaoTonKho(db, {
      taiNgay: req.query?.taiNgay,
      q: req.query?.q,
      nhom: req.query?.nhom,
      canhBao: req.query?.canhBao,
      hienNgung: req.query?.hienNgung === '1',
    }, new Date()))));

  return r;
}
