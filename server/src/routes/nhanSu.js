import { Router } from 'express';
import { requireAuth, requireUc, requireAnyUc } from '../middleware/auth.js';
import * as ns from '../services/nhanSu.js';
import * as tk from '../services/taiKhoan.js';

const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

// Phân hệ Nhân sự & Phân quyền (UC17 – UC20)
export default function nhanSuRouter(db) {
  const r = Router();
  r.use(requireAuth);

  // UC17 – hồ sơ nhân viên
  r.get('/nhan-vien', requireAnyUc([17, 18, 19]), h(async (req, res) => res.json(await ns.dsNhanVien(db, req.query ?? {}))));
  r.get('/nhan-vien/:id', requireUc(17), h(async (req, res) => res.json({ nhanVien: await ns.chiTietNhanVien(db, req.params.id) })));
  r.post('/nhan-vien', requireUc(17), h(async (req, res) => res.status(201).json({ nhanVien: await ns.themNhanVien(db, req.body, new Date()) })));
  r.put('/nhan-vien/:id', requireUc(17), h(async (req, res) => res.json({ nhanVien: await ns.suaNhanVien(db, req.params.id, req.body, new Date()) })));
  r.post('/nhan-vien/:id/nghi-viec', requireUc(17), h(async (req, res) => res.json(await ns.choNghiViec(db, req.params.id, req.user, new Date()))));
  r.post('/nhan-vien/:id/lam-lai', requireUc(17), h(async (req, res) => res.json(await ns.choLamLai(db, req.params.id))));
  r.delete('/nhan-vien/:id', requireUc(17), h(async (req, res) => res.json(await ns.xoaNhanVien(db, req.params.id))));

  // UC18 – phân ca (ai đăng nhập cũng xem được ca của chính mình)
  r.get('/ca-cua-toi', h(async (req, res) => res.json({ ca: await ns.caCuaToi(db, req.user.id, new Date()) })));
  r.get('/phan-ca', requireUc(18), h(async (req, res) => res.json(await ns.layLichTuan(db, req.query?.tuNgay, new Date()))));
  r.post('/phan-ca', requireUc(18), h(async (req, res) => res.status(201).json(await ns.themPhanCa(db, req.body, new Date()))));
  r.post('/phan-ca/sao-chep', requireUc(18), h(async (req, res) => res.json(await ns.saoChepTuan(db, req.body?.tuNgay, new Date()))));
  r.delete('/phan-ca/:id', requireUc(18), h(async (req, res) => res.json(await ns.goPhanCa(db, req.params.id, new Date()))));

  // UC19 – tài khoản
  r.get('/tai-khoan', requireAnyUc([19, 20]), h(async (_req, res) => res.json({ taiKhoan: await tk.dsTaiKhoan(db), vaiTro: tk.VAI_TRO })));
  r.get('/tai-khoan/nhan-vien-chua-co', requireUc(19), h(async (_req, res) => res.json({ nhanVien: await tk.nhanVienChuaCoTaiKhoan(db) })));
  r.post('/tai-khoan', requireUc(19), h(async (req, res) => res.status(201).json({ taiKhoan: await tk.taoTaiKhoan(db, req.body) })));
  r.post('/tai-khoan/:id/dat-lai-mat-khau', requireUc(19), h(async (req, res) => res.json(await tk.datLaiMatKhau(db, req.params.id, req.body))));
  r.post('/tai-khoan/:id/khoa', requireUc(19), h(async (req, res) => res.json({ taiKhoan: await tk.khoaTaiKhoan(db, req.params.id, req.user) })));
  r.post('/tai-khoan/:id/mo-khoa', requireUc(19), h(async (req, res) => res.json({ taiKhoan: await tk.moKhoaTaiKhoan(db, req.params.id) })));

  // UC20 – phân quyền
  r.get('/phan-quyen/:maTk', requireUc(20), h(async (req, res) => res.json(await tk.layPhanQuyen(db, req.params.maTk))));
  r.put('/phan-quyen/:maTk', requireUc(20), h(async (req, res) => res.json(await tk.luuPhanQuyen(db, req.params.maTk, req.body, req.user))));

  return r;
}
