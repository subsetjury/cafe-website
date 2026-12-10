import { Router } from 'express';
import { requireAuth, requireUc, requireAnyUc } from '../middleware/auth.js';
import { layThucDon } from '../services/menu.js';
import { danhSachBan, ghepBan, chuyenBan, timHoaDonMo } from '../services/ban.js';
import { xemTruoc, taoHoaDon, themMon, danhDauCheBien, huyHoaDon, doiTra, layHoaDon } from '../services/hoaDon.js';
import { thanhToan, inBill, layBill } from '../services/thanhToan.js';

// Bắt lỗi async chuyển cho error handler ở index.js
const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

// Phân hệ Quản lý bán hàng (UC01 – UC04)
export default function banHangRouter(db) {
  const r = Router();
  r.use(requireAuth);
  const any = requireAnyUc([1, 2, 3, 4]);

  // Dữ liệu dùng chung
  r.get('/thuc-don', any, h(async (_req, res) => res.json({ nhom: await layThucDon(db, new Date()) })));
  r.get('/ban', any, h(async (_req, res) => res.json({ ban: await danhSachBan(db) })));

  // UC03 – ghép / chuyển bàn
  r.post('/ban/ghep', requireUc(3), h(async (req, res) => res.json(await ghepBan(db, req.body, new Date()))));
  r.post('/ban/chuyen', requireUc(3), h(async (req, res) => res.json(await chuyenBan(db, req.body))));

  // Tra cứu hóa đơn
  r.get('/hoa-don/ban/:maBan', any, h(async (req, res) => {
    const maHd = await timHoaDonMo(db, Number(req.params.maBan));
    res.json({ hoaDon: maHd ? await layHoaDon(db, maHd) : null });
  }));
  r.get('/hoa-don/:id', any, h(async (req, res) => res.json({ hoaDon: await layHoaDon(db, Number(req.params.id)) })));
  r.get('/hoa-don/:id/bill', any, h(async (req, res) => res.json({ bill: await layBill(db, req.params.id) })));

  // UC01 – FrmGoiMon
  r.post('/hoa-don/xem-truoc', requireUc(1), h(async (req, res) => res.json(await xemTruoc(db, req.body, new Date()))));
  r.post('/hoa-don', requireUc(1), h(async (req, res) => res.status(201).json({ hoaDon: await taoHoaDon(db, req.body, req.user, new Date()) })));
  r.post('/hoa-don/:id/mon', requireUc(1), h(async (req, res) => res.json({ hoaDon: await themMon(db, req.params.id, req.body.lines, new Date()) })));
  r.post('/hoa-don/:id/mon/:maCt/che-bien', requireUc(1), h(async (req, res) => res.json({ hoaDon: await danhDauCheBien(db, req.params.id, req.params.maCt) })));
  r.post('/hoa-don/:id/huy', requireUc(1), h(async (req, res) => res.json({ hoaDon: await huyHoaDon(db, req.params.id, req.body, req.user, new Date()) })));

  // UC04 – đổi / trả món
  r.post('/hoa-don/:id/doi-tra', requireUc(4), h(async (req, res) => res.json(await doiTra(db, req.params.id, req.body, req.user, new Date()))));

  // UC02 – thanh toán & in bill
  r.post('/hoa-don/:id/thanh-toan', requireUc(2), h(async (req, res) => res.json(await thanhToan(db, req.params.id, req.body, req.user, new Date()))));
  r.post('/hoa-don/:id/in-bill', requireUc(2), h(async (req, res) => res.json({ bill: await inBill(db, req.params.id, req.body.kieu) })));

  return r;
}
