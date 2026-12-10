import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../services/util.js';
import { dangNhap, dangNhapDemo, dsDemo, choPhepDemo, doiMatKhau } from '../services/xacThuc.js';

const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

export default function authRouter(db) {
  const r = Router();

  // Các vai trò demo cho nút "Đăng nhập nhanh" (rỗng khi DEMO_LOGIN=0)
  r.get('/roles', h(async (_req, res) => res.json({ demo: choPhepDemo(), roles: choPhepDemo() ? await dsDemo(db) : [] })));

  // { tenDangNhap, matKhau } đăng nhập thật; { role } đăng nhập nhanh để demo
  r.post('/login', h(async (req, res) => {
    const b = req.body || {};
    if (b.tenDangNhap === undefined && b.role !== undefined) return res.json(await dangNhapDemo(db, b.role, new Date()));
    if (b.tenDangNhap === undefined && b.role === undefined) throw new AppError(400, 'Vui lòng nhập tên đăng nhập và mật khẩu');
    res.json(await dangNhap(db, b, new Date()));
  }));

  r.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));
  r.post('/doi-mat-khau', requireAuth, h(async (req, res) => res.json(await doiMatKhau(db, req.user, req.body))));
  return r;
}
