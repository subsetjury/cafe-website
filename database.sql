-- =====================================================================
--  database.sql  –  HỆ THỐNG QUẢN LÝ QUÁN CAFÉ  (Nhóm 8)
--  Nguồn thiết kế : 23 Use Case (UC01–UC23), Sequence Diagram, Activity Diagram
--  CSDL mục tiêu  : MySQL 8.0.16+ (cũng chạy được trên MariaDB 10.5+)
--                   (CHECK chỉ được thực thi từ MySQL 8.0.16 trở lên)
--  Quy ước        : tên bảng PascalCase theo entity trong Sequence Diagram,
--                   tên cột snake_case không dấu, nội dung trạng thái giữ tiếng Việt.
--
--  CÁC TRẠNG THÁI ĐƯỢC RÀNG BUỘC BẰNG CHECK
--    Ban.trang_thai          : Trống | Đang phục vụ | Đã đặt
--    HoaDon.trang_thai       : Chưa thanh toán | Đã thanh toán | Đã hủy
--    PhieuDatBan.trang_thai  : Đã đặt | Đã sử dụng | Đã hủy
--    Mon.trang_thai          : Đang bán | Ngừng bán
--    ChiTietHoaDon.trang_thai: Chờ chế biến | Đã chế biến | Đã trả | Đã đổi
--    GiaoDich.hinh_thuc      : Tiền mặt | Chuyển khoản | Thẻ
--    GiaoDich.trang_thai     : Thành công | Thất bại
--    NhanVien.trang_thai     : Đang làm việc | Đã nghỉ việc
--    TaiKhoan.trang_thai     : Hoạt động | Bị khóa      (vai_tro: Quản lý | Nhân viên | Kho)
--    KhuyenMai.trang_thai    : Đang áp dụng | Đã kết thúc
--    NguyenVatLieu.trang_thai: Đang sử dụng | Ngừng sử dụng
--
--  LƯU Ý NGHIỆP VỤ
--    * Trừ kho theo định mức được thực hiện khi XÁC NHẬN hóa đơn và hoàn kho khi HỦY
--      (theo Sequence/Activity Diagram UC01). Mỗi lần biến động ghi vào BienDongKho.
--    * Dữ liệu mẫu giả định "hiện tại" là 28/11/2026 17:30.
--    * mat_khau_ma_hoa trong dữ liệu mẫu là SHA-256 của 'Cafe@123' chỉ để DEMO;
--      ứng dụng thật phải băm bằng bcrypt/argon2 ở tầng backend.
-- =====================================================================

SET NAMES utf8mb4;
CREATE DATABASE IF NOT EXISTS quan_cafe CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE quan_cafe;

-- Xóa theo thứ tự phụ thuộc để script chạy lại được nhiều lần
SET FOREIGN_KEY_CHECKS = 0;
DROP VIEW  IF EXISTS v_DoanhThuNhanVien, v_DoanhThuTheoMon, v_DoanhThuNgay, v_TonKho, v_ThucDon, v_GiaBanHienHanh;
DROP TABLE IF EXISTS BienDongKho, GiaoDich, LichSuDoiTra, ChiTietHoaDon, HoaDonBan, HoaDon, KhuyenMai,
                     ChiTietPhieuNhap, PhieuNhap, NhaCungCap, DinhMuc, NguyenVatLieu, GiaBan, KhauPhan, Mon, NhomMon,
                     PhieuDatBan, Ban, KhachHang, PhanCa, CaLam, PhanQuyen, ChucNang, TaiKhoan, NhanVien;
SET FOREIGN_KEY_CHECKS = 1;


-- =====================================================================
--  1. NHÂN SỰ & PHÂN QUYỀN  (UC17, UC18, UC19, UC20)
-- =====================================================================

CREATE TABLE NhanVien (
  ma_nv          INT           NOT NULL AUTO_INCREMENT,
  ho_ten         VARCHAR(100)  NOT NULL,
  ngay_sinh      DATE          NULL,
  so_dien_thoai  VARCHAR(15)   NOT NULL,
  dia_chi        VARCHAR(200)  NULL,
  chuc_vu        VARCHAR(30)   NOT NULL,
  ngay_vao_lam   DATE          NOT NULL,
  trang_thai     VARCHAR(20)   NOT NULL DEFAULT 'Đang làm việc',
  PRIMARY KEY (ma_nv),
  CONSTRAINT uq_NhanVien_sdt       UNIQUE (so_dien_thoai),
  CONSTRAINT ck_NhanVien_sdt       CHECK (so_dien_thoai REGEXP '^0[0-9]{9}$'),
  CONSTRAINT ck_NhanVien_chucvu    CHECK (chuc_vu IN ('Quản lý','Thu ngân','Phục vụ','Pha chế','Thủ kho')),
  CONSTRAINT ck_NhanVien_trangthai CHECK (trang_thai IN ('Đang làm việc','Đã nghỉ việc'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE TaiKhoan (
  ma_tk               INT          NOT NULL AUTO_INCREMENT,
  ma_nv               INT          NOT NULL,
  ten_dang_nhap       VARCHAR(50)  NOT NULL,
  mat_khau_ma_hoa     VARCHAR(255) NOT NULL,
  vai_tro             VARCHAR(20)  NOT NULL,
  trang_thai          VARCHAR(20)  NOT NULL DEFAULT 'Hoạt động',
  ngay_tao            DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  lan_dang_nhap_cuoi  DATETIME     NULL,
  PRIMARY KEY (ma_tk),
  CONSTRAINT uq_TaiKhoan_nv        UNIQUE (ma_nv),
  CONSTRAINT uq_TaiKhoan_tendn     UNIQUE (ten_dang_nhap),
  CONSTRAINT fk_TaiKhoan_NhanVien  FOREIGN KEY (ma_nv) REFERENCES NhanVien (ma_nv),
  CONSTRAINT ck_TaiKhoan_vaitro    CHECK (vai_tro IN ('Quản lý','Nhân viên','Kho')),
  CONSTRAINT ck_TaiKhoan_trangthai CHECK (trang_thai IN ('Hoạt động','Bị khóa'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Danh mục chức năng = 23 use case (dùng cho phân quyền UC20)
CREATE TABLE ChucNang (
  ma_cn           INT           NOT NULL AUTO_INCREMENT,
  ma_uc           VARCHAR(5)    NOT NULL,
  ten_chuc_nang   VARCHAR(100)  NOT NULL,
  nhom_chuc_nang  VARCHAR(40)   NOT NULL,
  PRIMARY KEY (ma_cn),
  CONSTRAINT uq_ChucNang_uc  UNIQUE (ma_uc),
  CONSTRAINT uq_ChucNang_ten UNIQUE (ten_chuc_nang)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE PhanQuyen (
  ma_tk  INT NOT NULL,
  ma_cn  INT NOT NULL,
  PRIMARY KEY (ma_tk, ma_cn),
  CONSTRAINT fk_PhanQuyen_TaiKhoan FOREIGN KEY (ma_tk) REFERENCES TaiKhoan (ma_tk) ON DELETE CASCADE,
  CONSTRAINT fk_PhanQuyen_ChucNang FOREIGN KEY (ma_cn) REFERENCES ChucNang (ma_cn)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE CaLam (
  ma_ca           INT          NOT NULL AUTO_INCREMENT,
  ten_ca          VARCHAR(20)  NOT NULL,
  gio_bat_dau     TIME         NOT NULL,
  gio_ket_thuc    TIME         NOT NULL,
  so_nv_toi_thieu INT          NOT NULL DEFAULT 1,
  PRIMARY KEY (ma_ca),
  CONSTRAINT uq_CaLam_ten    UNIQUE (ten_ca),
  CONSTRAINT ck_CaLam_ten    CHECK (ten_ca IN ('Sáng','Chiều','Tối')),
  CONSTRAINT ck_CaLam_gio    CHECK (gio_ket_thuc > gio_bat_dau),
  CONSTRAINT ck_CaLam_toithieu CHECK (so_nv_toi_thieu > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE PhanCa (
  ma_pc     INT   NOT NULL AUTO_INCREMENT,
  ma_nv     INT   NOT NULL,
  ma_ca     INT   NOT NULL,
  ngay_lam  DATE  NOT NULL,
  PRIMARY KEY (ma_pc),
  CONSTRAINT uq_PhanCa_khongtrungca UNIQUE (ma_nv, ma_ca, ngay_lam),   -- UC18 3a: không trùng ca
  CONSTRAINT fk_PhanCa_NhanVien FOREIGN KEY (ma_nv) REFERENCES NhanVien (ma_nv),
  CONSTRAINT fk_PhanCa_CaLam    FOREIGN KEY (ma_ca) REFERENCES CaLam (ma_ca)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =====================================================================
--  2. KHÁCH HÀNG, BÀN & ĐẶT BÀN  (UC03, UC05, UC06, UC07, UC08)
-- =====================================================================

CREATE TABLE KhachHang (
  ma_kh          INT           NOT NULL AUTO_INCREMENT,
  ho_ten         VARCHAR(100)  NOT NULL,
  so_dien_thoai  VARCHAR(15)   NOT NULL,
  email          VARCHAR(100)  NULL,
  ngay_tao       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (ma_kh),
  CONSTRAINT uq_KhachHang_sdt UNIQUE (so_dien_thoai),                  -- UC07 4a: không trùng SĐT
  CONSTRAINT ck_KhachHang_sdt CHECK (so_dien_thoai REGEXP '^0[0-9]{9}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE Ban (
  ma_ban      INT          NOT NULL AUTO_INCREMENT,
  ten_ban     VARCHAR(30)  NOT NULL,
  khu_vuc     VARCHAR(30)  NOT NULL,
  suc_chua    INT          NOT NULL,
  trang_thai  VARCHAR(20)  NOT NULL DEFAULT 'Trống',
  PRIMARY KEY (ma_ban),
  CONSTRAINT uq_Ban_ten        UNIQUE (ten_ban),
  CONSTRAINT ck_Ban_succhua    CHECK (suc_chua > 0),
  CONSTRAINT ck_Ban_trangthai  CHECK (trang_thai IN ('Trống','Đang phục vụ','Đã đặt'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE PhieuDatBan (
  ma_phieu       INT           NOT NULL AUTO_INCREMENT,
  ma_kh          INT           NOT NULL,
  ma_ban         INT           NOT NULL,
  ma_nv          INT           NOT NULL,            -- nhân viên lập phiếu
  thoi_gian_den  DATETIME      NOT NULL,
  thoi_gian_het  DATETIME      NOT NULL,
  so_nguoi       INT           NOT NULL,
  ghi_chu        VARCHAR(200)  NULL,
  trang_thai     VARCHAR(20)   NOT NULL DEFAULT 'Đã đặt',
  ngay_tao       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (ma_phieu),
  CONSTRAINT fk_PhieuDatBan_KhachHang FOREIGN KEY (ma_kh)  REFERENCES KhachHang (ma_kh),
  CONSTRAINT fk_PhieuDatBan_Ban       FOREIGN KEY (ma_ban) REFERENCES Ban (ma_ban),
  CONSTRAINT fk_PhieuDatBan_NhanVien  FOREIGN KEY (ma_nv)  REFERENCES NhanVien (ma_nv),
  CONSTRAINT ck_PhieuDatBan_gio       CHECK (thoi_gian_het > thoi_gian_den),
  CONSTRAINT ck_PhieuDatBan_songuoi   CHECK (so_nguoi > 0),
  CONSTRAINT ck_PhieuDatBan_trangthai CHECK (trang_thai IN ('Đã đặt','Đã sử dụng','Đã hủy'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =====================================================================
--  3. THỰC ĐƠN, KHẨU PHẦN, GIÁ BÁN  (UC13, UC14, UC15)
-- =====================================================================

CREATE TABLE NhomMon (
  ma_nhom   INT          NOT NULL AUTO_INCREMENT,
  ten_nhom  VARCHAR(50)  NOT NULL,
  PRIMARY KEY (ma_nhom),
  CONSTRAINT uq_NhomMon_ten UNIQUE (ten_nhom)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE Mon (
  ma_mon      INT           NOT NULL AUTO_INCREMENT,
  ten_mon     VARCHAR(100)  NOT NULL,
  ma_nhom     INT           NOT NULL,
  mo_ta       VARCHAR(255)  NULL,
  phong_cach  VARCHAR(10)   NULL,                                      -- Ý | Anh | Pháp | Âu (badge phân loại trên màn hình gọi món)
  hinh_anh    VARCHAR(500)  NULL,                                      -- URL ảnh món (Unsplash)
  trang_thai  VARCHAR(20)   NOT NULL DEFAULT 'Đang bán',
  PRIMARY KEY (ma_mon),
  CONSTRAINT uq_Mon_ten        UNIQUE (ten_mon),                       -- UC13 4a: không trùng tên món
  CONSTRAINT fk_Mon_NhomMon    FOREIGN KEY (ma_nhom) REFERENCES NhomMon (ma_nhom),
  CONSTRAINT ck_Mon_phongcach  CHECK (phong_cach IS NULL OR phong_cach IN ('Ý','Anh','Pháp','Âu')),
  CONSTRAINT ck_Mon_trangthai  CHECK (trang_thai IN ('Đang bán','Ngừng bán'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE KhauPhan (
  ma_kp     INT          NOT NULL AUTO_INCREMENT,
  ma_mon    INT          NOT NULL,
  ten_kp    VARCHAR(20)  NOT NULL,                                     -- S / M / L / Phần
  quy_cach  VARCHAR(50)  NULL,
  PRIMARY KEY (ma_kp),
  CONSTRAINT uq_KhauPhan_mon_ten UNIQUE (ma_mon, ten_kp),              -- UC14 4a: không trùng khẩu phần
  CONSTRAINT fk_KhauPhan_Mon     FOREIGN KEY (ma_mon) REFERENCES Mon (ma_mon)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Mỗi dòng = một mức giá + ngày hiệu lực => đồng thời là lịch sử giá.
-- Giá hiện hành = dòng có ngay_ap_dung lớn nhất mà <= ngày hiện tại (xem view v_GiaBanHienHanh).
CREATE TABLE GiaBan (
  ma_gia        INT           NOT NULL AUTO_INCREMENT,
  ma_kp         INT           NOT NULL,
  gia           DECIMAL(12,0) NOT NULL,
  ngay_ap_dung  DATE          NOT NULL,
  ngay_tao      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ma_nv         INT           NOT NULL,                                -- người quản lý cập nhật giá
  PRIMARY KEY (ma_gia),
  CONSTRAINT uq_GiaBan_kp_ngay UNIQUE (ma_kp, ngay_ap_dung),
  CONSTRAINT fk_GiaBan_KhauPhan FOREIGN KEY (ma_kp) REFERENCES KhauPhan (ma_kp),
  CONSTRAINT fk_GiaBan_NhanVien FOREIGN KEY (ma_nv) REFERENCES NhanVien (ma_nv),
  CONSTRAINT ck_GiaBan_gia      CHECK (gia > 0),                                  -- UC15 4a
  CONSTRAINT ck_GiaBan_ngay     CHECK (ngay_ap_dung >= DATE(ngay_tao))            -- ngày áp dụng không ở quá khứ
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =====================================================================
--  4. KHO: NGUYÊN VẬT LIỆU, ĐỊNH MỨC, NHẬP KHO  (UC09 – UC12, UC22, UC23)
-- =====================================================================

CREATE TABLE NguyenVatLieu (
  ma_nvl             INT            NOT NULL AUTO_INCREMENT,
  ten_nvl            VARCHAR(100)   NOT NULL,
  nhom_nvl           VARCHAR(40)    NOT NULL,
  don_vi_tinh        VARCHAR(15)    NOT NULL,
  so_luong_ton       DECIMAL(14,4)  NOT NULL DEFAULT 0,
  muc_ton_toi_thieu  DECIMAL(14,4)  NOT NULL DEFAULT 0,
  muc_ton_toi_da     DECIMAL(14,4)  NOT NULL,
  trang_thai         VARCHAR(20)    NOT NULL DEFAULT 'Đang sử dụng',
  PRIMARY KEY (ma_nvl),
  CONSTRAINT uq_NVL_ten        UNIQUE (ten_nvl),                       -- UC10 4a
  CONSTRAINT ck_NVL_ton        CHECK (so_luong_ton >= 0),              -- tồn kho không âm
  CONSTRAINT ck_NVL_toithieu   CHECK (muc_ton_toi_thieu >= 0),
  CONSTRAINT ck_NVL_toida      CHECK (muc_ton_toi_da >= muc_ton_toi_thieu),
  CONSTRAINT ck_NVL_trangthai  CHECK (trang_thai IN ('Đang sử dụng','Ngừng sử dụng'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Định mức: lượng NVL cần cho 1 khẩu phần của món (UC11)
CREATE TABLE DinhMuc (
  ma_kp    INT            NOT NULL,
  ma_nvl   INT            NOT NULL,
  so_luong DECIMAL(12,4)  NOT NULL,
  PRIMARY KEY (ma_kp, ma_nvl),
  CONSTRAINT fk_DinhMuc_KhauPhan FOREIGN KEY (ma_kp)  REFERENCES KhauPhan (ma_kp) ON DELETE CASCADE,
  CONSTRAINT fk_DinhMuc_NVL      FOREIGN KEY (ma_nvl) REFERENCES NguyenVatLieu (ma_nvl),
  CONSTRAINT ck_DinhMuc_sl       CHECK (so_luong > 0)                  -- UC11 5a
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE NhaCungCap (
  ma_ncc         INT           NOT NULL AUTO_INCREMENT,
  ten_ncc        VARCHAR(120)  NOT NULL,
  so_dien_thoai  VARCHAR(15)   NULL,
  dia_chi        VARCHAR(200)  NULL,
  PRIMARY KEY (ma_ncc),
  CONSTRAINT uq_NCC_ten UNIQUE (ten_ncc)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE PhieuNhap (
  ma_phieu_nhap  INT            NOT NULL AUTO_INCREMENT,
  ma_ncc         INT            NOT NULL,
  ma_nv          INT            NOT NULL,                              -- nhân viên kho lập phiếu
  ngay_nhap      DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  tong_gia_tri   DECIMAL(16,0)  NOT NULL DEFAULT 0,
  ghi_chu        VARCHAR(200)   NULL,
  PRIMARY KEY (ma_phieu_nhap),
  CONSTRAINT fk_PhieuNhap_NCC      FOREIGN KEY (ma_ncc) REFERENCES NhaCungCap (ma_ncc),
  CONSTRAINT fk_PhieuNhap_NhanVien FOREIGN KEY (ma_nv)  REFERENCES NhanVien (ma_nv),
  CONSTRAINT ck_PhieuNhap_tong     CHECK (tong_gia_tri >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ChiTietPhieuNhap (
  ma_phieu_nhap  INT            NOT NULL,
  ma_nvl         INT            NOT NULL,
  so_luong       DECIMAL(14,4)  NOT NULL,
  don_gia        DECIMAL(14,0)  NOT NULL,
  thanh_tien     DECIMAL(16,0)  GENERATED ALWAYS AS (ROUND(so_luong * don_gia, 0)) STORED,
  PRIMARY KEY (ma_phieu_nhap, ma_nvl),
  CONSTRAINT fk_CTPN_PhieuNhap FOREIGN KEY (ma_phieu_nhap) REFERENCES PhieuNhap (ma_phieu_nhap) ON DELETE CASCADE,
  CONSTRAINT fk_CTPN_NVL       FOREIGN KEY (ma_nvl)         REFERENCES NguyenVatLieu (ma_nvl),
  CONSTRAINT ck_CTPN_sl        CHECK (so_luong > 0),                   -- UC09 3b
  CONSTRAINT ck_CTPN_dongia    CHECK (don_gia > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =====================================================================
--  5. KHUYẾN MÃI  (UC16)
-- =====================================================================

CREATE TABLE KhuyenMai (
  ma_km                 INT            NOT NULL AUTO_INCREMENT,
  ten_km                VARCHAR(120)   NOT NULL,
  hinh_thuc_giam        VARCHAR(20)    NOT NULL,                       -- Phần trăm | Số tiền
  gia_tri_giam          DECIMAL(12,2)  NOT NULL,
  pham_vi_ap_dung       VARCHAR(20)    NOT NULL,                       -- Toàn hóa đơn | Theo món
  ma_mon                INT            NULL,                           -- bắt buộc khi 'Theo món'
  gia_tri_don_toi_thieu DECIMAL(12,0)  NOT NULL DEFAULT 0,
  giam_toi_da           DECIMAL(12,0)  NULL,
  ngay_bat_dau          DATE           NOT NULL,
  ngay_ket_thuc         DATE           NOT NULL,
  trang_thai            VARCHAR(20)    NOT NULL DEFAULT 'Đang áp dụng',
  PRIMARY KEY (ma_km),
  CONSTRAINT uq_KhuyenMai_ten   UNIQUE (ten_km),
  CONSTRAINT fk_KhuyenMai_Mon   FOREIGN KEY (ma_mon) REFERENCES Mon (ma_mon),
  CONSTRAINT ck_KM_hinhthuc     CHECK (hinh_thuc_giam IN ('Phần trăm','Số tiền')),
  CONSTRAINT ck_KM_giatri       CHECK (gia_tri_giam > 0 AND (hinh_thuc_giam = 'Số tiền' OR gia_tri_giam <= 100)),
  CONSTRAINT ck_KM_phamvi       CHECK ((pham_vi_ap_dung = 'Theo món'      AND ma_mon IS NOT NULL)
                                    OR (pham_vi_ap_dung = 'Toàn hóa đơn'  AND ma_mon IS NULL)),
  CONSTRAINT ck_KM_thoigian     CHECK (ngay_ket_thuc >= ngay_bat_dau), -- UC16 4a
  CONSTRAINT ck_KM_toithieu     CHECK (gia_tri_don_toi_thieu >= 0),
  CONSTRAINT ck_KM_toida        CHECK (giam_toi_da IS NULL OR giam_toi_da > 0),
  CONSTRAINT ck_KM_trangthai    CHECK (trang_thai IN ('Đang áp dụng','Đã kết thúc'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =====================================================================
--  6. BÁN HÀNG: HÓA ĐƠN, CHI TIẾT, ĐỔI/TRẢ, THANH TOÁN  (UC01 – UC04)
-- =====================================================================

CREATE TABLE HoaDon (
  ma_hd                 INT            NOT NULL AUTO_INCREMENT,
  ma_ban                INT            NOT NULL,                       -- bàn chính của hóa đơn
  ma_nv                 INT            NOT NULL,                       -- nhân viên lập hóa đơn
  ma_kh                 INT            NULL,                           -- khách quen (không bắt buộc)
  ma_km                 INT            NULL,                           -- khuyến mãi được áp dụng
  ma_phieu_dat          INT            NULL,                           -- nếu khách đã đặt bàn trước
  thoi_gian_lap         DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  tam_tinh              DECIMAL(14,0)  NOT NULL DEFAULT 0,
  tien_giam             DECIMAL(14,0)  NOT NULL DEFAULT 0,
  tong_tien             DECIMAL(14,0)  NOT NULL DEFAULT 0,
  trang_thai            VARCHAR(20)    NOT NULL DEFAULT 'Chưa thanh toán',
  ly_do_huy             VARCHAR(200)   NULL,
  thoi_gian_huy         DATETIME       NULL,
  ma_nv_huy             INT            NULL,
  thoi_gian_thanh_toan  DATETIME       NULL,
  so_lan_in             INT            NOT NULL DEFAULT 0,
  bill_dien_tu          TINYINT        NOT NULL DEFAULT 0,             -- 1 = xuất bill điện tử (UC02 7a)
  PRIMARY KEY (ma_hd),
  CONSTRAINT fk_HoaDon_Ban        FOREIGN KEY (ma_ban)       REFERENCES Ban (ma_ban),
  CONSTRAINT fk_HoaDon_NhanVien   FOREIGN KEY (ma_nv)        REFERENCES NhanVien (ma_nv),
  CONSTRAINT fk_HoaDon_KhachHang  FOREIGN KEY (ma_kh)        REFERENCES KhachHang (ma_kh),
  CONSTRAINT fk_HoaDon_KhuyenMai  FOREIGN KEY (ma_km)        REFERENCES KhuyenMai (ma_km),
  CONSTRAINT fk_HoaDon_PhieuDat   FOREIGN KEY (ma_phieu_dat) REFERENCES PhieuDatBan (ma_phieu),
  CONSTRAINT fk_HoaDon_NVHuy      FOREIGN KEY (ma_nv_huy)    REFERENCES NhanVien (ma_nv),
  CONSTRAINT ck_HoaDon_trangthai  CHECK (trang_thai IN ('Chưa thanh toán','Đã thanh toán','Đã hủy')),
  CONSTRAINT ck_HoaDon_tien       CHECK (tam_tinh >= 0 AND tien_giam >= 0 AND tien_giam <= tam_tinh
                                         AND tong_tien = tam_tinh - tien_giam),
  CONSTRAINT ck_HoaDon_huy        CHECK ((trang_thai = 'Đã hủy'
                                          AND ly_do_huy IS NOT NULL AND thoi_gian_huy IS NOT NULL AND ma_nv_huy IS NOT NULL)
                                      OR (trang_thai <> 'Đã hủy'
                                          AND ly_do_huy IS NULL AND thoi_gian_huy IS NULL AND ma_nv_huy IS NULL)),
  CONSTRAINT ck_HoaDon_thanhtoan  CHECK ((trang_thai = 'Đã thanh toán' AND thoi_gian_thanh_toan IS NOT NULL)
                                      OR (trang_thai <> 'Đã thanh toán' AND thoi_gian_thanh_toan IS NULL)),
  CONSTRAINT ck_HoaDon_bill       CHECK (so_lan_in >= 0 AND bill_dien_tu IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Các bàn được GHÉP thêm vào hóa đơn (UC03). Bàn chính nằm ở HoaDon.ma_ban.
CREATE TABLE HoaDonBan (
  ma_hd          INT       NOT NULL,
  ma_ban         INT       NOT NULL,
  thoi_gian_ghep DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (ma_hd, ma_ban),
  CONSTRAINT fk_HoaDonBan_HoaDon FOREIGN KEY (ma_hd)  REFERENCES HoaDon (ma_hd),
  CONSTRAINT fk_HoaDonBan_Ban    FOREIGN KEY (ma_ban) REFERENCES Ban (ma_ban)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE ChiTietHoaDon (
  ma_cthd     INT            NOT NULL AUTO_INCREMENT,
  ma_hd       INT            NOT NULL,
  ma_kp       INT            NOT NULL,
  so_luong    INT            NOT NULL,
  don_gia     DECIMAL(12,0)  NOT NULL,                                 -- chụp giá tại thời điểm gọi (UC15: HĐ cũ không đổi giá)
  thanh_tien  DECIMAL(14,0)  GENERATED ALWAYS AS (so_luong * don_gia) STORED,
  trang_thai  VARCHAR(20)    NOT NULL DEFAULT 'Chờ chế biến',
  ghi_chu     VARCHAR(200)   NULL,
  PRIMARY KEY (ma_cthd),
  CONSTRAINT fk_CTHD_HoaDon  FOREIGN KEY (ma_hd) REFERENCES HoaDon (ma_hd),
  CONSTRAINT fk_CTHD_KhauPhan FOREIGN KEY (ma_kp) REFERENCES KhauPhan (ma_kp),
  CONSTRAINT ck_CTHD_sl      CHECK (so_luong > 0),
  CONSTRAINT ck_CTHD_dongia  CHECK (don_gia > 0),
  CONSTRAINT ck_CTHD_trangthai CHECK (trang_thai IN ('Chờ chế biến','Đã chế biến','Đã trả','Đã đổi'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE LichSuDoiTra (
  ma_ls         INT            NOT NULL AUTO_INCREMENT,
  ma_hd         INT            NOT NULL,
  ma_cthd       INT            NOT NULL,                               -- dòng bị đổi / trả
  loai          VARCHAR(10)    NOT NULL,
  ma_cthd_moi   INT            NULL,                                   -- dòng thay thế (khi đổi)
  so_luong      INT            NOT NULL,
  ly_do         VARCHAR(200)   NOT NULL,
  chenh_lech    DECIMAL(14,0)  NOT NULL DEFAULT 0,                     -- > 0: thu thêm, < 0: hoàn lại
  ma_nv         INT            NOT NULL,
  ma_nv_duyet   INT            NULL,                                   -- quản lý duyệt (UC04 4a)
  thoi_gian     DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (ma_ls),
  CONSTRAINT fk_LSDT_HoaDon  FOREIGN KEY (ma_hd)       REFERENCES HoaDon (ma_hd),
  CONSTRAINT fk_LSDT_CTHD    FOREIGN KEY (ma_cthd)     REFERENCES ChiTietHoaDon (ma_cthd),
  CONSTRAINT fk_LSDT_CTHDMoi FOREIGN KEY (ma_cthd_moi) REFERENCES ChiTietHoaDon (ma_cthd),
  CONSTRAINT fk_LSDT_NV      FOREIGN KEY (ma_nv)       REFERENCES NhanVien (ma_nv),
  CONSTRAINT fk_LSDT_NVDuyet FOREIGN KEY (ma_nv_duyet) REFERENCES NhanVien (ma_nv),
  CONSTRAINT ck_LSDT_loai    CHECK (loai IN ('Đổi','Trả')),
  CONSTRAINT ck_LSDT_moi     CHECK ((loai = 'Đổi' AND ma_cthd_moi IS NOT NULL)
                                 OR (loai = 'Trả' AND ma_cthd_moi IS NULL)),
  CONSTRAINT ck_LSDT_sl      CHECK (so_luong > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE GiaoDich (
  ma_gd               INT            NOT NULL AUTO_INCREMENT,
  ma_hd               INT            NOT NULL,
  ma_nv               INT            NOT NULL,                         -- thu ngân
  hinh_thuc           VARCHAR(20)    NOT NULL,
  so_tien_thanh_toan  DECIMAL(14,0)  NOT NULL,
  so_tien_khach_dua   DECIMAL(14,0)  NOT NULL DEFAULT 0,
  tien_thua           DECIMAL(14,0)  NOT NULL DEFAULT 0,
  trang_thai          VARCHAR(20)    NOT NULL,
  ma_tham_chieu       VARCHAR(50)    NULL,                             -- mã giao dịch ngân hàng / POS
  ghi_chu             VARCHAR(200)   NULL,
  thoi_gian           DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (ma_gd),
  CONSTRAINT fk_GiaoDich_HoaDon  FOREIGN KEY (ma_hd) REFERENCES HoaDon (ma_hd),
  CONSTRAINT fk_GiaoDich_NhanVien FOREIGN KEY (ma_nv) REFERENCES NhanVien (ma_nv),
  CONSTRAINT ck_GiaoDich_hinhthuc CHECK (hinh_thuc IN ('Tiền mặt','Chuyển khoản','Thẻ')),
  CONSTRAINT ck_GiaoDich_trangthai CHECK (trang_thai IN ('Thành công','Thất bại')),
  CONSTRAINT ck_GiaoDich_sotien   CHECK (so_tien_thanh_toan > 0 AND so_tien_khach_dua >= 0 AND tien_thua >= 0),
  CONSTRAINT ck_GiaoDich_du       CHECK (trang_thai = 'Thất bại'
                                      OR (so_tien_khach_dua >= so_tien_thanh_toan
                                          AND tien_thua = so_tien_khach_dua - so_tien_thanh_toan))   -- UC02 4a
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sổ biến động kho: mọi lần nhập / trừ / hoàn kho đều có 1 dòng (phục vụ UC12, UC22, UC23)
CREATE TABLE BienDongKho (
  ma_bd          INT            NOT NULL AUTO_INCREMENT,
  ma_nvl         INT            NOT NULL,
  loai           VARCHAR(20)    NOT NULL,
  so_luong       DECIMAL(14,4)  NOT NULL,                              -- (+) tăng tồn, (-) giảm tồn
  thoi_gian      DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ma_phieu_nhap  INT            NULL,
  ma_hd          INT            NULL,
  ghi_chu        VARCHAR(200)   NULL,
  PRIMARY KEY (ma_bd),
  CONSTRAINT fk_BDK_NVL       FOREIGN KEY (ma_nvl)        REFERENCES NguyenVatLieu (ma_nvl),
  CONSTRAINT fk_BDK_PhieuNhap FOREIGN KEY (ma_phieu_nhap) REFERENCES PhieuNhap (ma_phieu_nhap),
  CONSTRAINT fk_BDK_HoaDon    FOREIGN KEY (ma_hd)         REFERENCES HoaDon (ma_hd),
  CONSTRAINT ck_BDK_loai      CHECK (loai IN ('Nhập kho','Xuất bán','Hoàn kho','Điều chỉnh')),
  CONSTRAINT ck_BDK_dau       CHECK ((loai IN ('Nhập kho','Hoàn kho') AND so_luong > 0)
                                  OR (loai = 'Xuất bán'  AND so_luong < 0)
                                  OR (loai = 'Điều chỉnh' AND so_luong <> 0)),
  CONSTRAINT ck_BDK_nguon     CHECK ((loai = 'Nhập kho' AND ma_phieu_nhap IS NOT NULL AND ma_hd IS NULL)
                                  OR (loai IN ('Xuất bán','Hoàn kho') AND ma_hd IS NOT NULL AND ma_phieu_nhap IS NULL)
                                  OR (loai = 'Điều chỉnh' AND ma_phieu_nhap IS NULL AND ma_hd IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- =====================================================================
--  7. INDEX HỖ TRỢ TRUY VẤN / THỐNG KÊ
-- =====================================================================
CREATE INDEX idx_HoaDon_trangthai_tg ON HoaDon (trang_thai, thoi_gian_lap);
CREATE INDEX idx_HoaDon_ban_trangthai ON HoaDon (ma_ban, trang_thai);
CREATE INDEX idx_HoaDon_thanhtoan ON HoaDon (thoi_gian_thanh_toan);
CREATE INDEX idx_CTHD_hd ON ChiTietHoaDon (ma_hd);
CREATE INDEX idx_PhieuDatBan_ban_gio ON PhieuDatBan (ma_ban, thoi_gian_den);
CREATE INDEX idx_PhieuDatBan_kh ON PhieuDatBan (ma_kh);
CREATE INDEX idx_BienDongKho_nvl_tg ON BienDongKho (ma_nvl, thoi_gian);
CREATE INDEX idx_PhieuNhap_ngay ON PhieuNhap (ngay_nhap);
CREATE INDEX idx_PhanCa_ngay ON PhanCa (ngay_lam);


-- =====================================================================
--  8. VIEW TIỆN DỤNG
-- =====================================================================

-- Giá bán hiện hành của từng khẩu phần (UC15)
CREATE VIEW v_GiaBanHienHanh AS
SELECT g.ma_kp, g.gia, g.ngay_ap_dung
FROM GiaBan g
WHERE g.ngay_ap_dung = (SELECT MAX(g2.ngay_ap_dung)
                        FROM GiaBan g2
                        WHERE g2.ma_kp = g.ma_kp AND g2.ngay_ap_dung <= CURRENT_DATE);

-- Thực đơn kèm khẩu phần và giá hiện hành (UC01 bước 2)
CREATE VIEW v_ThucDon AS
SELECT m.ma_mon, m.ten_mon, nm.ten_nhom, m.trang_thai AS trang_thai_mon,
       kp.ma_kp, kp.ten_kp, kp.quy_cach, gh.gia
FROM Mon m
JOIN NhomMon nm ON nm.ma_nhom = m.ma_nhom
JOIN KhauPhan kp ON kp.ma_mon = m.ma_mon
LEFT JOIN v_GiaBanHienHanh gh ON gh.ma_kp = kp.ma_kp;

-- Tra cứu / báo cáo tồn kho, đánh dấu dưới mức tối thiểu hoặc tồn quá nhiều (UC12, UC23)
CREATE VIEW v_TonKho AS
SELECT ma_nvl, ten_nvl, nhom_nvl, don_vi_tinh, so_luong_ton, muc_ton_toi_thieu, muc_ton_toi_da,
       CASE WHEN so_luong_ton < muc_ton_toi_thieu THEN 'Dưới mức tối thiểu'
            WHEN so_luong_ton > muc_ton_toi_da    THEN 'Tồn quá nhiều'
            ELSE 'Bình thường' END AS canh_bao
FROM NguyenVatLieu
WHERE trang_thai = 'Đang sử dụng';

-- Doanh thu theo ngày (UC21) – chỉ tính hóa đơn đã thanh toán
CREATE VIEW v_DoanhThuNgay AS
SELECT DATE(thoi_gian_thanh_toan) AS ngay,
       COUNT(*)       AS so_hoa_don,
       SUM(tong_tien) AS doanh_thu
FROM HoaDon
WHERE trang_thai = 'Đã thanh toán'
GROUP BY DATE(thoi_gian_thanh_toan);

-- Doanh thu theo món (UC21) – bỏ các dòng đã trả / đã đổi
CREATE VIEW v_DoanhThuTheoMon AS
SELECT m.ma_mon, m.ten_mon, SUM(ct.so_luong) AS so_luong_ban, SUM(ct.thanh_tien) AS doanh_thu_gop
FROM HoaDon hd
JOIN ChiTietHoaDon ct ON ct.ma_hd = hd.ma_hd
JOIN KhauPhan kp ON kp.ma_kp = ct.ma_kp
JOIN Mon m ON m.ma_mon = kp.ma_mon
WHERE hd.trang_thai = 'Đã thanh toán' AND ct.trang_thai NOT IN ('Đã trả','Đã đổi')
GROUP BY m.ma_mon, m.ten_mon;

-- Doanh thu theo nhân viên lập hóa đơn (UC21)
CREATE VIEW v_DoanhThuNhanVien AS
SELECT nv.ma_nv, nv.ho_ten, COUNT(*) AS so_hoa_don, SUM(hd.tong_tien) AS doanh_thu
FROM HoaDon hd
JOIN NhanVien nv ON nv.ma_nv = hd.ma_nv
WHERE hd.trang_thai = 'Đã thanh toán'
GROUP BY nv.ma_nv, nv.ho_ten;



-- =====================================================================
--  DỮ LIỆU MẪU
-- =====================================================================

-- ---------------------------------------------------------------------
-- NhanVien
-- ---------------------------------------------------------------------
INSERT INTO NhanVien (ma_nv, ho_ten, ngay_sinh, so_dien_thoai, dia_chi, chuc_vu, ngay_vao_lam, trang_thai) VALUES
  (1, 'Nguyễn Minh Quân', '1988-03-14', '0903124578', '25 Nguyễn Huệ, Quận 1, TP.HCM', 'Quản lý', '2022-06-01', 'Đang làm việc'),
  (2, 'Trần Thị Thu Hà', '1996-07-22', '0912345671', '112 Lê Văn Sỹ, Quận 3, TP.HCM', 'Thu ngân', '2023-02-15', 'Đang làm việc'),
  (3, 'Lê Hoàng Nam', '2001-11-05', '0987654322', '37 Nguyễn Thị Minh Khai, Quận 1, TP.HCM', 'Phục vụ', '2024-01-10', 'Đang làm việc'),
  (4, 'Phạm Ngọc Anh', '2002-04-18', '0935123489', '9 Hoàng Văn Thụ, Quận Phú Nhuận, TP.HCM', 'Phục vụ', '2024-05-20', 'Đang làm việc'),
  (5, 'Võ Thành Đạt', '1993-09-30', '0978456123', '210 Cách Mạng Tháng Tám, Quận 10, TP.HCM', 'Thủ kho', '2023-08-01', 'Đang làm việc'),
  (6, 'Đặng Thị Mỹ Linh', '1999-12-09', '0966777812', '64 Trần Hưng Đạo, Quận 5, TP.HCM', 'Pha chế', '2023-11-06', 'Đang làm việc'),
  (7, 'Bùi Quốc Huy', '1997-02-27', '0944321987', '18 Điện Biên Phủ, Quận Bình Thạnh, TP.HCM', 'Thu ngân', '2024-09-02', 'Đang làm việc'),
  (8, 'Nguyễn Văn Tâm', '2000-06-16', '0921987345', '5 Phan Văn Trị, Quận Gò Vấp, TP.HCM', 'Phục vụ', '2024-03-11', 'Đã nghỉ việc'),
  (9, 'Hoàng Gia Bảo', '2003-08-25', '0399123456', '77 Lý Thường Kiệt, Quận 11, TP.HCM', 'Phục vụ', '2025-07-14', 'Đang làm việc');


-- ---------------------------------------------------------------------
-- TaiKhoan
-- ---------------------------------------------------------------------
INSERT INTO TaiKhoan (ma_tk, ma_nv, ten_dang_nhap, mat_khau_ma_hoa, vai_tro, trang_thai, ngay_tao, lan_dang_nhap_cuoi) VALUES
  (1, 1, 'quanly.quan', 'ebfe71e0595571db6a1d7fba9a25d499ccc07ea0285391344f8278490de5e857', 'Quản lý', 'Hoạt động', '2022-06-01 09:00:00', '2026-11-28 07:55:00'),
  (2, 2, 'thungan.ha', 'ebfe71e0595571db6a1d7fba9a25d499ccc07ea0285391344f8278490de5e857', 'Nhân viên', 'Hoạt động', '2023-02-15 09:00:00', '2026-11-28 06:40:00'),
  (3, 3, 'phucvu.nam', 'ebfe71e0595571db6a1d7fba9a25d499ccc07ea0285391344f8278490de5e857', 'Nhân viên', 'Hoạt động', '2024-01-10 09:00:00', '2026-11-27 17:25:00'),
  (4, 4, 'phucvu.anh', 'ebfe71e0595571db6a1d7fba9a25d499ccc07ea0285391344f8278490de5e857', 'Nhân viên', 'Hoạt động', '2024-05-20 09:00:00', '2026-11-28 12:00:00'),
  (5, 5, 'kho.dat', 'ebfe71e0595571db6a1d7fba9a25d499ccc07ea0285391344f8278490de5e857', 'Kho', 'Hoạt động', '2023-08-01 09:00:00', '2026-11-26 08:20:00'),
  (6, 6, 'phache.linh', 'ebfe71e0595571db6a1d7fba9a25d499ccc07ea0285391344f8278490de5e857', 'Nhân viên', 'Hoạt động', '2023-11-06 09:00:00', '2026-11-28 17:28:00'),
  (7, 7, 'thungan.huy', 'ebfe71e0595571db6a1d7fba9a25d499ccc07ea0285391344f8278490de5e857', 'Nhân viên', 'Hoạt động', '2024-09-02 09:00:00', '2026-11-28 12:02:00'),
  (8, 8, 'phucvu.tam', 'ebfe71e0595571db6a1d7fba9a25d499ccc07ea0285391344f8278490de5e857', 'Nhân viên', 'Bị khóa', '2024-03-11 09:00:00', '2026-10-30 21:50:00'),
  (9, 9, 'phucvu.bao', 'ebfe71e0595571db6a1d7fba9a25d499ccc07ea0285391344f8278490de5e857', 'Nhân viên', 'Hoạt động', '2025-07-14 09:00:00', '2026-11-28 17:31:00');


-- ---------------------------------------------------------------------
-- ChucNang (23 use case)
-- ---------------------------------------------------------------------
INSERT INTO ChucNang (ma_cn, ma_uc, ten_chuc_nang, nhom_chuc_nang) VALUES
  (1, 'UC01', 'Lập / hủy hóa đơn', 'Bán hàng'),
  (2, 'UC02', 'Thanh toán & in bill', 'Bán hàng'),
  (3, 'UC03', 'Quản lý bàn (ghép / chuyển)', 'Bán hàng'),
  (4, 'UC04', 'Đổi / trả món', 'Bán hàng'),
  (5, 'UC05', 'Tạo phiếu đặt bàn', 'Đặt bàn & Khách hàng'),
  (6, 'UC06', 'Hủy / sửa phiếu đặt', 'Đặt bàn & Khách hàng'),
  (7, 'UC07', 'Thêm khách hàng', 'Đặt bàn & Khách hàng'),
  (8, 'UC08', 'Cập nhật thông tin khách hàng', 'Đặt bàn & Khách hàng'),
  (9, 'UC09', 'Lập phiếu nhập kho', 'Kho & Định mức'),
  (10, 'UC10', 'Quản lý nguyên vật liệu', 'Kho & Định mức'),
  (11, 'UC11', 'Thiết lập định mức', 'Kho & Định mức'),
  (12, 'UC12', 'Tra cứu tồn kho', 'Kho & Định mức'),
  (13, 'UC13', 'Quản lý món', 'Thực đơn & Khuyến mãi'),
  (14, 'UC14', 'Quản lý khẩu phần', 'Thực đơn & Khuyến mãi'),
  (15, 'UC15', 'Cập nhật giá bán', 'Thực đơn & Khuyến mãi'),
  (16, 'UC16', 'Quản lý khuyến mãi', 'Thực đơn & Khuyến mãi'),
  (17, 'UC17', 'Quản lý hồ sơ nhân viên', 'Nhân sự & Phân quyền'),
  (18, 'UC18', 'Phân ca làm việc', 'Nhân sự & Phân quyền'),
  (19, 'UC19', 'Quản lý tài khoản', 'Nhân sự & Phân quyền'),
  (20, 'UC20', 'Phân quyền hệ thống', 'Nhân sự & Phân quyền'),
  (21, 'UC21', 'Thống kê doanh thu', 'Thống kê báo cáo'),
  (22, 'UC22', 'Thống kê nhập kho', 'Thống kê báo cáo'),
  (23, 'UC23', 'Báo cáo tồn kho', 'Thống kê báo cáo');


-- ---------------------------------------------------------------------
-- PhanQuyen (mặc định theo vai trò: Nhân viên UC01-08, Kho UC09-12, Quản lý toàn bộ)
-- ---------------------------------------------------------------------
INSERT INTO PhanQuyen (ma_tk, ma_cn) VALUES
  (1, 1),
  (1, 2),
  (1, 3),
  (1, 4),
  (1, 5),
  (1, 6),
  (1, 7),
  (1, 8),
  (1, 9),
  (1, 10),
  (1, 11),
  (1, 12),
  (1, 13),
  (1, 14),
  (1, 15),
  (1, 16),
  (1, 17),
  (1, 18),
  (1, 19),
  (1, 20),
  (1, 21),
  (1, 22),
  (1, 23),
  (2, 1),
  (2, 2),
  (2, 3),
  (2, 4),
  (2, 5),
  (2, 6),
  (2, 7),
  (2, 8),
  (3, 1),
  (3, 2),
  (3, 3),
  (3, 4),
  (3, 5),
  (3, 6),
  (3, 7),
  (3, 8),
  (4, 1),
  (4, 2),
  (4, 3),
  (4, 4),
  (4, 5),
  (4, 6),
  (4, 7),
  (4, 8),
  (5, 9),
  (5, 10),
  (5, 11),
  (5, 12),
  (6, 1),
  (6, 2),
  (6, 3),
  (6, 4),
  (6, 5),
  (6, 6),
  (6, 7),
  (6, 8),
  (7, 1),
  (7, 2),
  (7, 3),
  (7, 4),
  (7, 5),
  (7, 6),
  (7, 7),
  (7, 8),
  (8, 1),
  (8, 2),
  (8, 3),
  (8, 4),
  (8, 5),
  (8, 6),
  (8, 7),
  (8, 8),
  (9, 1),
  (9, 2),
  (9, 3),
  (9, 4),
  (9, 5),
  (9, 6),
  (9, 7),
  (9, 8);


-- ---------------------------------------------------------------------
-- CaLam
-- ---------------------------------------------------------------------
INSERT INTO CaLam (ma_ca, ten_ca, gio_bat_dau, gio_ket_thuc, so_nv_toi_thieu) VALUES
  (1, 'Sáng', '06:30:00', '12:00:00', 2),
  (2, 'Chiều', '12:00:00', '17:30:00', 2),
  (3, 'Tối', '17:30:00', '22:30:00', 2);


-- ---------------------------------------------------------------------
-- PhanCa (tuần 16/11 - 29/11/2026)
-- ---------------------------------------------------------------------
INSERT INTO PhanCa (ma_pc, ma_nv, ma_ca, ngay_lam) VALUES
  (1, 2, 1, '2026-11-16'),
  (2, 3, 1, '2026-11-16'),
  (3, 4, 2, '2026-11-16'),
  (4, 6, 2, '2026-11-16'),
  (5, 7, 3, '2026-11-16'),
  (6, 9, 3, '2026-11-16'),
  (7, 3, 1, '2026-11-17'),
  (8, 4, 1, '2026-11-17'),
  (9, 6, 2, '2026-11-17'),
  (10, 7, 2, '2026-11-17'),
  (11, 9, 3, '2026-11-17'),
  (12, 2, 3, '2026-11-17'),
  (13, 4, 1, '2026-11-18'),
  (14, 6, 1, '2026-11-18'),
  (15, 7, 2, '2026-11-18'),
  (16, 9, 2, '2026-11-18'),
  (17, 2, 3, '2026-11-18'),
  (18, 3, 3, '2026-11-18'),
  (19, 6, 1, '2026-11-19'),
  (20, 7, 1, '2026-11-19'),
  (21, 9, 2, '2026-11-19'),
  (22, 2, 2, '2026-11-19'),
  (23, 3, 3, '2026-11-19'),
  (24, 4, 3, '2026-11-19'),
  (25, 7, 1, '2026-11-20'),
  (26, 9, 1, '2026-11-20'),
  (27, 2, 2, '2026-11-20'),
  (28, 3, 2, '2026-11-20'),
  (29, 4, 3, '2026-11-20'),
  (30, 6, 3, '2026-11-20'),
  (31, 9, 1, '2026-11-21'),
  (32, 2, 1, '2026-11-21'),
  (33, 3, 2, '2026-11-21'),
  (34, 4, 2, '2026-11-21'),
  (35, 6, 3, '2026-11-21'),
  (36, 7, 3, '2026-11-21'),
  (37, 2, 1, '2026-11-22'),
  (38, 3, 1, '2026-11-22'),
  (39, 4, 2, '2026-11-22'),
  (40, 6, 2, '2026-11-22'),
  (41, 7, 3, '2026-11-22'),
  (42, 9, 3, '2026-11-22'),
  (43, 3, 1, '2026-11-23'),
  (44, 4, 1, '2026-11-23'),
  (45, 6, 2, '2026-11-23'),
  (46, 7, 2, '2026-11-23'),
  (47, 9, 3, '2026-11-23'),
  (48, 2, 3, '2026-11-23'),
  (49, 4, 1, '2026-11-24'),
  (50, 6, 1, '2026-11-24'),
  (51, 7, 2, '2026-11-24'),
  (52, 9, 2, '2026-11-24'),
  (53, 2, 3, '2026-11-24'),
  (54, 3, 3, '2026-11-24'),
  (55, 6, 1, '2026-11-25'),
  (56, 7, 1, '2026-11-25'),
  (57, 9, 2, '2026-11-25'),
  (58, 2, 2, '2026-11-25'),
  (59, 3, 3, '2026-11-25'),
  (60, 4, 3, '2026-11-25'),
  (61, 7, 1, '2026-11-26'),
  (62, 9, 1, '2026-11-26'),
  (63, 2, 2, '2026-11-26'),
  (64, 3, 2, '2026-11-26'),
  (65, 4, 3, '2026-11-26'),
  (66, 6, 3, '2026-11-26'),
  (67, 9, 1, '2026-11-27'),
  (68, 2, 1, '2026-11-27'),
  (69, 3, 2, '2026-11-27'),
  (70, 4, 2, '2026-11-27'),
  (71, 6, 3, '2026-11-27'),
  (72, 7, 3, '2026-11-27'),
  (73, 2, 1, '2026-11-28'),
  (74, 3, 1, '2026-11-28'),
  (75, 4, 2, '2026-11-28'),
  (76, 6, 2, '2026-11-28'),
  (77, 7, 3, '2026-11-28'),
  (78, 9, 3, '2026-11-28'),
  (79, 3, 1, '2026-11-29'),
  (80, 4, 1, '2026-11-29'),
  (81, 6, 2, '2026-11-29'),
  (82, 7, 2, '2026-11-29'),
  (83, 9, 3, '2026-11-29'),
  (84, 2, 3, '2026-11-29');


-- ---------------------------------------------------------------------
-- KhachHang
-- ---------------------------------------------------------------------
INSERT INTO KhachHang (ma_kh, ho_ten, so_dien_thoai, email, ngay_tao) VALUES
  (1, 'Nguyễn Thị Lan Anh', '0908112233', 'lananh.nguyen@example.com', '2026-03-12 10:15:00'),
  (2, 'Trần Văn Khoa', '0918223344', 'khoa.tran@example.com', '2026-04-02 15:40:00'),
  (3, 'Lê Thị Bích Ngọc', '0938334455', 'bichngoc.le@example.com', '2026-04-20 09:05:00'),
  (4, 'Phạm Đức Thịnh', '0948445566', NULL, '2026-05-08 19:30:00'),
  (5, 'Võ Thị Hồng Nhung', '0958556677', 'hongnhung.vo@example.com', '2026-06-15 14:00:00'),
  (6, 'Đỗ Quang Vinh', '0968667788', NULL, '2026-07-03 08:45:00'),
  (7, 'Huỳnh Thanh Thảo', '0978778899', 'thanhthao.huynh@example.com', '2026-08-21 16:20:00'),
  (8, 'Ngô Minh Châu', '0988889900', 'minhchau.ngo@example.com', '2026-09-09 11:10:00'),
  (9, 'Bùi Anh Tuấn', '0898990011', NULL, '2026-10-01 20:05:00'),
  (10, 'Phan Thùy Dương', '0868001122', 'thuyduong.phan@example.com', '2026-11-05 13:35:00');


-- ---------------------------------------------------------------------
-- Ban (trạng thái tại 28/11/2026 17:30)
-- ---------------------------------------------------------------------
INSERT INTO Ban (ma_ban, ten_ban, khu_vuc, suc_chua, trang_thai) VALUES
  (1, 'Bàn 01', 'Tầng trệt', 2, 'Trống'),
  (2, 'Bàn 02', 'Tầng trệt', 2, 'Đang phục vụ'),
  (3, 'Bàn 03', 'Tầng trệt', 4, 'Trống'),
  (4, 'Bàn 04', 'Tầng trệt', 4, 'Trống'),
  (5, 'Bàn 05', 'Tầng trệt', 4, 'Trống'),
  (6, 'Bàn 06', 'Tầng trệt', 6, 'Trống'),
  (7, 'Bàn 07', 'Tầng 1', 4, 'Đang phục vụ'),
  (8, 'Bàn 08', 'Tầng 1', 4, 'Đang phục vụ'),
  (9, 'Bàn 09', 'Tầng 1', 6, 'Đã đặt'),
  (10, 'Bàn 10', 'Sân vườn', 4, 'Trống'),
  (11, 'Bàn 11', 'Sân vườn', 4, 'Đang phục vụ'),
  (12, 'Bàn 12', 'Sân vườn', 8, 'Đã đặt');


-- ---------------------------------------------------------------------
-- PhieuDatBan
-- ---------------------------------------------------------------------
INSERT INTO PhieuDatBan (ma_phieu, ma_kh, ma_ban, ma_nv, thoi_gian_den, thoi_gian_het, so_nguoi, ghi_chu, trang_thai, ngay_tao) VALUES
  (1, 3, 10, 2, '2026-11-21 18:30:00', '2026-11-21 20:30:00', 4, 'Sinh nhật bạn, cần trang trí nhẹ', 'Đã sử dụng', '2026-11-19 14:20:00'),
  (2, 5, 8, 7, '2026-11-23 19:00:00', '2026-11-23 21:00:00', 3, NULL, 'Đã hủy', '2026-11-21 10:05:00'),
  (3, 1, 6, 3, '2026-11-25 09:00:00', '2026-11-25 10:30:00', 2, 'Họp nhóm nhỏ, cần chỗ yên tĩnh', 'Đã sử dụng', '2026-11-24 16:40:00'),
  (4, 2, 9, 4, '2026-11-28 19:00:00', '2026-11-28 21:00:00', 5, 'Cần ghế trẻ em', 'Đã đặt', '2026-11-26 11:15:00'),
  (5, 7, 12, 9, '2026-11-28 20:30:00', '2026-11-28 22:30:00', 8, 'Tiệc sinh nhật, khách tự mang bánh kem', 'Đã đặt', '2026-11-27 15:30:00');


-- ---------------------------------------------------------------------
-- NhomMon
-- ---------------------------------------------------------------------
INSERT INTO NhomMon (ma_nhom, ten_nhom) VALUES
  (1, 'Cà phê'),
  (2, 'Trà'),
  (3, 'Nước ép'),
  (4, 'Đá xay'),
  (5, 'Bánh Âu'),
  (6, 'Món Ý'),
  (7, 'Món Anh');


-- ---------------------------------------------------------------------
-- Mon
-- ---------------------------------------------------------------------
INSERT INTO Mon (ma_mon, ten_mon, ma_nhom, mo_ta, phong_cach, hinh_anh, trang_thai) VALUES
  (1, 'Espresso', 1, 'Espresso đậm đà kiểu Ý, crema vàng nâu mịn', 'Ý', 'https://images.unsplash.com/photo-1510707577719-ae7c14805e3a?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (2, 'Caffè Latte', 1, 'Espresso hòa cùng sữa nóng mềm mượt, uống nóng hoặc đá', 'Ý', 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (3, 'Flat White', 1, 'Nhiều sữa, ít cà phê, vị ngọt béo kiểu Úc – Anh', 'Anh', 'https://images.unsplash.com/photo-1534778101976-62847782c213?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (4, 'Americano', 1, 'Espresso Arabica pha loãng với nước nóng', 'Ý', 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (5, 'Cappuccino', 1, 'Espresso Arabica với sữa tươi đánh bọt, rắc cacao', 'Ý', 'https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (6, 'Peach Iced Tea', 2, 'Trà đen, đào ngâm, cam tươi, thanh mát kiểu Anh', 'Anh', 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (7, 'English Milk Tea', 2, 'Trà ô long ủ lạnh pha sữa tươi, vị dịu', 'Anh', 'https://images.unsplash.com/photo-1558160074-4d7d8bdf4256?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (8, 'Matcha Latte', 2, 'Bột matcha Nhật pha sữa tươi', 'Âu', 'https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (9, 'Fresh Orange Juice', 3, 'Cam tươi vắt nguyên chất', 'Âu', 'https://images.unsplash.com/photo-1600271886742-f049cd451bba?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (10, 'Homemade Lemonade', 3, 'Chanh tươi vắt, đường cát, kiểu limonata truyền thống', 'Âu', 'https://images.unsplash.com/photo-1621263764928-df1444c5e859?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (11, 'Frozen Chocolate', 4, 'Cacao xay đá, phủ kem béo', 'Âu', 'https://images.unsplash.com/photo-1542990253-0d0f5be5f0ed?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (12, 'Caffè Frappé', 4, 'Cà phê xay đá, phủ kem béo', 'Ý', 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (13, 'Butter Croissant', 5, 'Bánh sừng bò bơ nướng nóng, vỏ giòn nhiều lớp', 'Pháp', 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (14, 'Tiramisu', 5, 'Bánh tiramisu vị cà phê – cacao, nguyên bản Ý', 'Ý', 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (15, 'Rose Lychee Tea', 2, 'Món theo mùa, tạm ngừng', 'Anh', 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=800&h=600&q=80', 'Ngừng bán'),
  (16, 'Spaghetti Carbonara', 6, 'Mì Ý sốt trứng, phô mai Parmesan và thịt xông khói', 'Ý', 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (17, 'Pizza Margherita', 6, 'Đế mỏng nướng lò, sốt cà chua và phô mai Mozzarella', 'Ý', 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (18, 'Beef Wellington', 7, 'Thăn bò phi lê bọc bột nghiền và bánh ngàn lớp nướng vàng', 'Anh', 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (19, 'Scones kem đông', 5, 'Hai chiếc scone nướng nóng kèm kem đông và mứt dâu', 'Anh', 'https://images.unsplash.com/photo-1558303420-f814d8a5e0a6?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán'),
  (20, 'English Breakfast Tea', 2, 'Trà đen đậm vị kiểu Anh, dùng kèm sữa tươi', 'Anh', 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=800&h=600&q=80', 'Đang bán');


-- ---------------------------------------------------------------------
-- KhauPhan
-- ---------------------------------------------------------------------
INSERT INTO KhauPhan (ma_kp, ma_mon, ten_kp, quy_cach) VALUES
  (1, 1, 'S', 'Ly 260ml'),
  (2, 1, 'M', 'Ly 360ml'),
  (3, 1, 'L', 'Ly 480ml'),
  (4, 2, 'S', 'Ly 260ml'),
  (5, 2, 'M', 'Ly 360ml'),
  (6, 2, 'L', 'Ly 480ml'),
  (7, 3, 'S', 'Ly 260ml'),
  (8, 3, 'M', 'Ly 360ml'),
  (9, 3, 'L', 'Ly 480ml'),
  (10, 4, 'S', 'Ly 260ml'),
  (11, 4, 'M', 'Ly 360ml'),
  (12, 4, 'L', 'Ly 480ml'),
  (13, 5, 'S', 'Ly 260ml'),
  (14, 5, 'M', 'Ly 360ml'),
  (15, 5, 'L', 'Ly 480ml'),
  (16, 6, 'M', 'Ly 360ml'),
  (17, 6, 'L', 'Ly 480ml'),
  (18, 7, 'M', 'Ly 360ml'),
  (19, 7, 'L', 'Ly 480ml'),
  (20, 8, 'M', 'Ly 360ml'),
  (21, 8, 'L', 'Ly 480ml'),
  (22, 9, 'M', 'Ly 360ml'),
  (23, 9, 'L', 'Ly 480ml'),
  (24, 10, 'M', 'Ly 360ml'),
  (25, 10, 'L', 'Ly 480ml'),
  (26, 11, 'M', 'Ly 360ml'),
  (27, 11, 'L', 'Ly 480ml'),
  (28, 12, 'M', 'Ly 360ml'),
  (29, 12, 'L', 'Ly 480ml'),
  (30, 13, 'Phần', '1 cái (~80g)'),
  (31, 14, 'Phần', '1 miếng (~110g)'),
  (32, 15, 'M', 'Ly 360ml'),
  (33, 16, 'Phần', '1 dĩa (~320g)'),
  (34, 17, 'Phần', 'Pizza 20cm'),
  (35, 18, 'Phần', '1 phần (~280g)'),
  (36, 19, 'Phần', '2 chiếc kèm kem đông'),
  (37, 20, 'M', 'Ấm trà 360ml'),
  (38, 20, 'L', 'Ấm trà 480ml');


-- ---------------------------------------------------------------------
-- GiaBan (lịch sử giá; có 1 mức giá sẽ có hiệu lực từ 01/12/2026)
-- ---------------------------------------------------------------------
INSERT INTO GiaBan (ma_gia, ma_kp, gia, ngay_ap_dung, ngay_tao, ma_nv) VALUES
  (1, 1, 20000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (2, 2, 25000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (3, 3, 32000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (4, 4, 22000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (5, 4, 24000, '2026-11-20', '2026-11-18 09:30:00', 1),
  (6, 5, 27000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (7, 5, 29000, '2026-11-20', '2026-11-18 09:30:00', 1),
  (8, 6, 34000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (9, 6, 36000, '2026-11-20', '2026-11-18 09:30:00', 1),
  (10, 7, 27000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (11, 8, 32000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (12, 9, 39000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (13, 10, 34000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (14, 11, 39000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (15, 12, 46000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (16, 13, 40000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (17, 14, 45000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (18, 15, 52000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (19, 16, 42000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (20, 16, 45000, '2026-11-22', '2026-11-20 10:00:00', 1),
  (21, 17, 49000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (22, 17, 52000, '2026-11-22', '2026-11-20 10:00:00', 1),
  (23, 18, 42000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (24, 19, 49000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (25, 20, 49000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (26, 21, 56000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (27, 22, 42000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (28, 23, 49000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (29, 24, 28000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (30, 25, 35000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (31, 26, 49000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (32, 27, 56000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (33, 28, 52000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (34, 29, 59000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (35, 30, 35000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (36, 31, 45000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (37, 32, 45000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (38, 13, 42000, '2026-12-01', '2026-11-26 14:00:00', 1),
  (39, 14, 47000, '2026-12-01', '2026-11-26 14:00:00', 1),
  (40, 15, 54000, '2026-12-01', '2026-11-26 14:00:00', 1),
  (41, 33, 89000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (42, 34, 99000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (43, 35, 189000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (44, 36, 55000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (45, 37, 45000, '2026-01-01', '2025-12-28 09:00:00', 1),
  (46, 38, 55000, '2026-01-01', '2025-12-28 09:00:00', 1);


-- ---------------------------------------------------------------------
-- NguyenVatLieu (tồn kho = tổng BienDongKho)
-- ---------------------------------------------------------------------
INSERT INTO NguyenVatLieu (ma_nvl, ten_nvl, nhom_nvl, don_vi_tinh, so_luong_ton, muc_ton_toi_thieu, muc_ton_toi_da, trang_thai) VALUES
  (1, 'Cà phê Robusta rang xay', 'Cà phê', 'kg', 4.83, 2, 15, 'Đang sử dụng'),
  (2, 'Cà phê Arabica rang xay', 'Cà phê', 'kg', 2.3322, 1.5, 10, 'Đang sử dụng'),
  (3, 'Sữa đặc', 'Sữa & kem', 'kg', 2.9035, 2, 12, 'Đang sử dụng'),
  (4, 'Sữa tươi không đường', 'Sữa & kem', 'lít', 24.322, 8, 40, 'Đang sử dụng'),
  (5, 'Kem béo (whipping cream)', 'Sữa & kem', 'lít', 4.592, 1.5, 8, 'Đang sử dụng'),
  (6, 'Đường cát trắng', 'Đường & syrup', 'kg', 11.4315, 3, 20, 'Đang sử dụng'),
  (7, 'Syrup đào', 'Đường & syrup', 'lít', 0.918, 1, 6, 'Đang sử dụng'),
  (8, 'Trà đen', 'Trà', 'kg', 1.3448, 0.5, 4, 'Đang sử dụng'),
  (9, 'Trà ô long', 'Trà', 'kg', 0.894, 0.5, 3, 'Đang sử dụng'),
  (10, 'Bột matcha', 'Bột', 'kg', 0.2624, 0.3, 2, 'Đang sử dụng'),
  (11, 'Bột cacao', 'Bột', 'kg', 1.054, 0.5, 4, 'Đang sử dụng'),
  (12, 'Cam tươi', 'Trái cây', 'kg', 12.41, 4, 25, 'Đang sử dụng'),
  (13, 'Chanh tươi', 'Trái cây', 'kg', 4.46, 1.5, 8, 'Đang sử dụng'),
  (14, 'Bánh croissant', 'Bánh', 'cái', 40, 8, 30, 'Đang sử dụng'),
  (15, 'Bánh tiramisu', 'Bánh', 'phần', 15, 6, 24, 'Đang sử dụng'),
  (16, 'Mì Ý spaghetti', 'Bột & tinh bột', 'kg', 10, 2, 20, 'Đang sử dụng'),
  (17, 'Thịt xông khói bacon', 'Thịt & hải sản', 'kg', 4, 1, 8, 'Đang sử dụng'),
  (18, 'Phô mai Parmesan', 'Sữa & kem', 'kg', 2, 0.5, 4, 'Đang sử dụng'),
  (19, 'Phô mai Mozzarella', 'Sữa & kem', 'kg', 4, 1, 8, 'Đang sử dụng'),
  (20, 'Thịt bò phi lê', 'Thịt & hải sản', 'kg', 5, 1.5, 10, 'Đang sử dụng'),
  (21, 'Bột mì đa dụng', 'Bột', 'kg', 15, 3, 30, 'Đang sử dụng'),
  (22, 'Trứng gà', 'Trứng', 'quả', 120, 30, 240, 'Đang sử dụng'),
  (23, 'Bơ lạt', 'Sữa & kem', 'kg', 3, 0.8, 6, 'Đang sử dụng');


-- ---------------------------------------------------------------------
-- DinhMuc (khẩu phần S = 75%, M = 100%, L = 130% định mức gốc)
-- ---------------------------------------------------------------------
INSERT INTO DinhMuc (ma_kp, ma_nvl, so_luong) VALUES
  (1, 1, 0.015),
  (1, 6, 0.0075),
  (2, 1, 0.02),
  (2, 6, 0.01),
  (3, 1, 0.026),
  (3, 6, 0.013),
  (4, 1, 0.015),
  (4, 3, 0.0225),
  (5, 1, 0.02),
  (5, 3, 0.03),
  (6, 1, 0.026),
  (6, 3, 0.039),
  (7, 1, 0.009),
  (7, 3, 0.0225),
  (7, 4, 0.045),
  (8, 1, 0.012),
  (8, 3, 0.03),
  (8, 4, 0.06),
  (9, 1, 0.0156),
  (9, 3, 0.039),
  (9, 4, 0.078),
  (10, 2, 0.0135),
  (11, 2, 0.018),
  (12, 2, 0.0234),
  (13, 2, 0.0135),
  (13, 4, 0.1125),
  (14, 2, 0.018),
  (14, 4, 0.15),
  (15, 2, 0.0234),
  (15, 4, 0.195),
  (16, 8, 0.008),
  (16, 7, 0.03),
  (16, 12, 0.05),
  (16, 6, 0.015),
  (17, 8, 0.0104),
  (17, 7, 0.039),
  (17, 12, 0.065),
  (17, 6, 0.0195),
  (18, 9, 0.01),
  (18, 4, 0.12),
  (18, 6, 0.015),
  (19, 9, 0.013),
  (19, 4, 0.156),
  (19, 6, 0.0195),
  (20, 10, 0.008),
  (20, 4, 0.18),
  (20, 6, 0.01),
  (21, 10, 0.0104),
  (21, 4, 0.234),
  (21, 6, 0.013),
  (22, 12, 0.3),
  (22, 6, 0.015),
  (23, 12, 0.39),
  (23, 6, 0.0195),
  (24, 13, 0.06),
  (24, 6, 0.025),
  (25, 13, 0.078),
  (25, 6, 0.0325),
  (26, 11, 0.02),
  (26, 4, 0.1),
  (26, 5, 0.03),
  (26, 6, 0.02),
  (27, 11, 0.026),
  (27, 4, 0.13),
  (27, 5, 0.039),
  (27, 6, 0.026),
  (28, 1, 0.02),
  (28, 4, 0.1),
  (28, 5, 0.03),
  (28, 6, 0.02),
  (29, 1, 0.026),
  (29, 4, 0.13),
  (29, 5, 0.039),
  (29, 6, 0.026),
  (30, 14, 1),
  (31, 15, 1),
  (32, 8, 0.008),
  (32, 6, 0.015),
  (33, 16, 0.12),
  (33, 17, 0.05),
  (33, 18, 0.02),
  (33, 22, 1),
  (33, 5, 0.03),
  (34, 21, 0.15),
  (34, 19, 0.12),
  (35, 20, 0.2),
  (35, 23, 0.03),
  (35, 21, 0.1),
  (35, 22, 1),
  (36, 21, 0.08),
  (36, 23, 0.03),
  (36, 5, 0.02),
  (37, 8, 0.008),
  (37, 4, 0.05),
  (37, 6, 0.01),
  (38, 8, 0.0104),
  (38, 4, 0.065),
  (38, 6, 0.013);


-- ---------------------------------------------------------------------
-- NhaCungCap
-- ---------------------------------------------------------------------
INSERT INTO NhaCungCap (ma_ncc, ten_ncc, so_dien_thoai, dia_chi) VALUES
  (1, 'Công ty TNHH Cà phê Tây Nguyên Xanh', '02623851234', '128 Phan Chu Trinh, TP. Buôn Ma Thuột, Đắk Lắk'),
  (2, 'Cửa hàng Nguyên liệu Pha chế Sài Gòn', '02838221188', '45 Hậu Giang, Quận 6, TP.HCM'),
  (3, 'Trang trại Rau quả Đà Lạt Fresh', '02633822456', '12 Nguyễn Văn Trỗi, TP. Đà Lạt, Lâm Đồng'),
  (4, 'Tiệm bánh Maison Bơ Vàng', '0909123456', '88 Cao Thắng, Quận 3, TP.HCM'),
  (5, 'Europa Fine Foods', '02839112233', '210 Điện Biên Phủ, Quận Bình Thạnh, TP.HCM');


-- ---------------------------------------------------------------------
-- PhieuNhap
-- ---------------------------------------------------------------------
INSERT INTO PhieuNhap (ma_phieu_nhap, ma_ncc, ma_nv, ngay_nhap, tong_gia_tri, ghi_chu) VALUES
  (1, 1, 5, '2026-11-16 08:30:00', 2240000, 'Nhập đầu kỳ'),
  (2, 2, 5, '2026-11-16 09:15:00', 1995500, 'Nhập đầu kỳ'),
  (3, 3, 5, '2026-11-16 10:00:00', 440000, 'Nhập đầu kỳ'),
  (4, 4, 5, '2026-11-16 10:30:00', 800000, 'Nhập đầu kỳ'),
  (5, 3, 5, '2026-11-21 07:45:00', 346000, 'Bổ sung trái cây cuối tuần'),
  (6, 4, 5, '2026-11-24 08:10:00', 460000, 'Bổ sung bánh'),
  (7, 2, 5, '2026-11-25 09:00:00', 785000, 'Bổ sung sữa, đường'),
  (8, 5, 5, '2026-11-26 09:00:00', 7040000, 'Nhập nguyên liệu món Ý – Anh');


-- ---------------------------------------------------------------------
-- ChiTietPhieuNhap (thanh_tien là cột tự tính)
-- ---------------------------------------------------------------------
INSERT INTO ChiTietPhieuNhap (ma_phieu_nhap, ma_nvl, so_luong, don_gia) VALUES
  (1, 1, 6, 165000),
  (1, 2, 3, 240000),
  (1, 8, 1.5, 180000),
  (1, 9, 1, 260000),
  (2, 3, 4, 48000),
  (2, 4, 20, 29000),
  (2, 5, 3, 120000),
  (2, 6, 8, 22000),
  (2, 7, 1.5, 85000),
  (2, 10, 0.4, 950000),
  (2, 11, 1.2, 150000),
  (3, 12, 10, 32000),
  (3, 13, 3, 40000),
  (4, 14, 30, 12000),
  (4, 15, 20, 22000),
  (5, 12, 8, 33000),
  (5, 13, 2, 41000),
  (6, 14, 20, 12000),
  (6, 15, 10, 22000),
  (7, 4, 15, 29000),
  (7, 6, 5, 22000),
  (7, 5, 2, 120000),
  (8, 16, 10, 45000),
  (8, 17, 4, 220000),
  (8, 18, 2, 600000),
  (8, 19, 4, 190000),
  (8, 20, 5, 480000),
  (8, 21, 15, 20000),
  (8, 22, 120, 3500),
  (8, 23, 3, 210000);


-- ---------------------------------------------------------------------
-- KhuyenMai
-- ---------------------------------------------------------------------
INSERT INTO KhuyenMai (ma_km, ten_km, hinh_thuc_giam, gia_tri_giam, pham_vi_ap_dung, ma_mon, gia_tri_don_toi_thieu, giam_toi_da, ngay_bat_dau, ngay_ket_thuc, trang_thai) VALUES
  (1, 'Giảm 10% hóa đơn từ 150.000đ', 'Phần trăm', 10, 'Toàn hóa đơn', NULL, 150000, 30000, '2026-11-01', '2026-12-31', 'Đang áp dụng'),
  (2, 'Croissant giảm 20% tuần cuối tháng 11', 'Phần trăm', 20, 'Theo món', 13, 0, NULL, '2026-11-20', '2026-11-30', 'Đang áp dụng'),
  (3, 'Chào hè 2026 - giảm 15% toàn menu', 'Phần trăm', 15, 'Toàn hóa đơn', NULL, 0, 40000, '2026-06-01', '2026-08-31', 'Đã kết thúc'),
  (4, 'Giáng sinh 2026 - giảm 20.000đ từ 200.000đ', 'Số tiền', 20000, 'Toàn hóa đơn', NULL, 200000, NULL, '2026-12-20', '2026-12-26', 'Đang áp dụng');


-- ---------------------------------------------------------------------
-- HoaDon (56+ hóa đơn: đã thanh toán, đã hủy và 3 hóa đơn đang phục vụ)
-- ---------------------------------------------------------------------
INSERT INTO HoaDon (ma_hd, ma_ban, ma_nv, ma_kh, ma_km, ma_phieu_dat, thoi_gian_lap, tam_tinh, tien_giam, tong_tien, trang_thai, ly_do_huy, thoi_gian_huy, ma_nv_huy, thoi_gian_thanh_toan, so_lan_in, bill_dien_tu) VALUES
  (1, 2, 7, 4, 1, NULL, '2026-11-17 16:10:00', 170000, 17000, 153000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-17 17:20:00', 1, 0),
  (2, 9, 7, 1, 1, NULL, '2026-11-17 16:13:00', 185000, 18500, 166500, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-17 16:57:00', 1, 0),
  (3, 5, 9, 1, 1, NULL, '2026-11-17 17:35:00', 242000, 24200, 217800, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-17 18:27:00', 1, 0),
  (4, 10, 9, NULL, 1, NULL, '2026-11-17 19:38:00', 167000, 16700, 150300, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-17 20:23:00', 1, 0),
  (5, 2, 4, NULL, NULL, NULL, '2026-11-18 09:55:00', 39000, 0, 39000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-18 11:09:00', 2, 0),
  (6, 3, 7, NULL, NULL, NULL, '2026-11-18 16:16:00', 99000, 0, 99000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-18 17:02:00', 1, 0),
  (7, 9, 3, 8, NULL, NULL, '2026-11-18 18:42:00', 101000, 0, 101000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-18 19:27:00', 1, 0),
  (8, 8, 2, 10, NULL, NULL, '2026-11-18 19:50:00', 90000, 0, 90000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-18 20:37:00', 1, 0),
  (9, 3, 6, NULL, 1, NULL, '2026-11-19 08:09:00', 306000, 30000, 276000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-19 08:42:00', 1, 0),
  (10, 12, 7, NULL, NULL, NULL, '2026-11-19 08:21:00', 161000, 0, 161000, 'Đã hủy', 'Khách đổi ý, rời quán trước khi món được phục vụ', '2026-11-19 08:31:00', 7, NULL, 0, 0),
  (11, 3, 2, NULL, NULL, NULL, '2026-11-19 12:58:00', 122000, 0, 122000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-19 13:38:00', 1, 0),
  (12, 9, 9, 5, NULL, NULL, '2026-11-19 15:17:00', 56000, 0, 56000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-19 15:50:00', 1, 1),
  (13, 12, 2, NULL, NULL, NULL, '2026-11-19 16:40:00', 84000, 0, 84000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-19 17:04:00', 1, 0),
  (14, 8, 7, 7, NULL, NULL, '2026-11-20 11:42:00', 139000, 0, 139000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-20 12:10:00', 1, 0),
  (15, 5, 3, 9, NULL, NULL, '2026-11-20 12:36:00', 80000, 0, 80000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-20 13:22:00', 1, 0),
  (16, 10, 2, 3, NULL, NULL, '2026-11-20 13:12:00', 32000, 0, 32000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-20 14:15:00', 1, 0),
  (17, 5, 2, 3, 2, NULL, '2026-11-20 16:54:00', 179000, 21000, 158000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-20 17:34:00', 1, 0),
  (18, 1, 6, NULL, NULL, NULL, '2026-11-20 20:07:00', 20000, 0, 20000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-20 20:42:00', 1, 0),
  (19, 4, 9, NULL, 2, NULL, '2026-11-21 08:27:00', 63000, 7000, 56000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-21 09:19:00', 1, 0),
  (20, 8, 9, NULL, 1, NULL, '2026-11-21 11:52:00', 165000, 16500, 148500, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-21 12:17:00', 1, 0),
  (21, 3, 3, NULL, NULL, NULL, '2026-11-21 14:52:00', 117000, 0, 117000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-21 15:50:00', 1, 0),
  (22, 11, 3, NULL, 1, NULL, '2026-11-21 16:14:00', 186000, 18600, 167400, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-21 17:15:00', 1, 1),
  (23, 10, 3, 3, 1, 1, '2026-11-21 18:40:00', 272000, 27200, 244800, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-21 20:15:00', 1, 0),
  (24, 2, 6, 1, NULL, NULL, '2026-11-21 19:16:00', 77000, 0, 77000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-21 19:50:00', 1, 0),
  (25, 5, 7, 6, 1, NULL, '2026-11-21 19:19:00', 275000, 27500, 247500, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-21 19:46:00', 1, 0),
  (26, 12, 7, 7, NULL, NULL, '2026-11-21 20:03:00', 90000, 0, 90000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-21 20:47:00', 1, 0),
  (27, 6, 3, NULL, 1, NULL, '2026-11-22 09:46:00', 192000, 19200, 172800, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-22 10:08:00', 1, 0),
  (28, 3, 4, NULL, NULL, NULL, '2026-11-22 15:02:00', 40000, 0, 40000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-22 15:37:00', 1, 0),
  (29, 12, 4, NULL, NULL, NULL, '2026-11-22 15:51:00', 39000, 0, 39000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-22 16:30:00', 1, 0),
  (30, 4, 4, NULL, NULL, NULL, '2026-11-22 16:29:00', 130000, 0, 130000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-22 17:06:00', 1, 0),
  (31, 5, 9, NULL, NULL, NULL, '2026-11-22 19:25:00', 52000, 0, 52000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-22 20:22:00', 1, 0),
  (32, 3, 9, NULL, 1, NULL, '2026-11-22 19:33:00', 222000, 22200, 199800, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-22 20:46:00', 1, 0),
  (33, 5, 9, NULL, 1, NULL, '2026-11-22 20:44:00', 259000, 25900, 233100, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-22 21:12:00', 1, 0),
  (34, 11, 4, 8, 1, NULL, '2026-11-23 07:02:00', 201000, 20100, 180900, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-23 07:57:00', 1, 0),
  (35, 7, 3, NULL, 1, NULL, '2026-11-23 10:09:00', 217000, 21700, 195300, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-23 11:01:00', 1, 0),
  (36, 8, 7, 3, NULL, NULL, '2026-11-23 16:44:00', 105000, 0, 105000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-23 17:53:00', 1, 0),
  (37, 11, 9, NULL, NULL, NULL, '2026-11-23 18:18:00', 56000, 0, 56000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-23 18:56:00', 1, 0),
  (38, 4, 9, NULL, NULL, NULL, '2026-11-24 12:57:00', 136000, 0, 136000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-24 13:38:00', 1, 0),
  (39, 7, 9, 10, NULL, NULL, '2026-11-24 14:30:00', 98000, 0, 98000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-24 14:52:00', 1, 0),
  (40, 11, 9, NULL, NULL, NULL, '2026-11-24 15:20:00', 108000, 0, 108000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-24 16:34:00', 1, 0),
  (41, 2, 2, 8, NULL, NULL, '2026-11-24 20:34:00', 143000, 0, 143000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-24 21:31:00', 1, 0),
  (42, 6, 6, 1, NULL, 3, '2026-11-25 09:05:00', 133000, 0, 133000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-25 10:15:00', 1, 0),
  (43, 9, 7, NULL, NULL, NULL, '2026-11-25 10:44:00', 93000, 0, 93000, 'Đã hủy', 'Gọi nhầm bàn, nhân viên lập lại hóa đơn mới', '2026-11-25 10:58:00', 7, NULL, 0, 0),
  (44, 11, 2, NULL, NULL, NULL, '2026-11-25 12:42:00', 122000, 0, 122000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-25 13:15:00', 1, 0),
  (45, 11, 9, NULL, NULL, NULL, '2026-11-25 15:20:00', 85000, 0, 85000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-25 15:43:00', 1, 0),
  (46, 12, 2, NULL, 2, NULL, '2026-11-25 16:33:00', 149000, 7000, 142000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-25 17:27:00', 1, 0),
  (47, 2, 4, NULL, NULL, NULL, '2026-11-25 18:02:00', 98000, 0, 98000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-25 18:27:00', 1, 0),
  (48, 6, 9, NULL, 1, NULL, '2026-11-26 11:12:00', 180000, 18000, 162000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-26 12:26:00', 1, 0),
  (49, 8, 3, NULL, NULL, NULL, '2026-11-26 13:42:00', 77000, 0, 77000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-26 14:19:00', 1, 0),
  (50, 6, 2, NULL, NULL, NULL, '2026-11-26 16:19:00', 69000, 0, 69000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-26 16:57:00', 1, 0),
  (51, 2, 2, NULL, NULL, NULL, '2026-11-26 17:16:00', 97000, 0, 97000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-26 17:38:00', 1, 0),
  (52, 6, 6, 3, NULL, NULL, '2026-11-26 20:28:00', 139000, 0, 139000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-26 20:55:00', 1, 0),
  (53, 7, 2, 3, NULL, NULL, '2026-11-27 11:12:00', 85000, 0, 85000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-27 12:11:00', 1, 0),
  (54, 12, 4, NULL, NULL, NULL, '2026-11-27 12:53:00', 138000, 0, 138000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-27 13:36:00', 1, 0),
  (55, 9, 4, NULL, 1, NULL, '2026-11-27 13:38:00', 198000, 19800, 178200, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-27 14:32:00', 1, 0),
  (56, 4, 3, NULL, NULL, NULL, '2026-11-27 14:51:00', 56000, 0, 56000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-27 15:34:00', 1, 0),
  (57, 6, 6, NULL, 2, NULL, '2026-11-27 17:32:00', 88000, 7000, 81000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-27 18:36:00', 1, 0),
  (58, 5, 7, NULL, NULL, NULL, '2026-11-27 19:03:00', 56000, 0, 56000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-27 19:29:00', 1, 0),
  (59, 1, 2, 4, NULL, NULL, '2026-11-28 08:12:00', 73000, 0, 73000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-28 08:53:00', 1, 0),
  (60, 5, 2, NULL, NULL, NULL, '2026-11-28 10:29:00', 76000, 0, 76000, 'Đã thanh toán', NULL, NULL, NULL, '2026-11-28 11:05:00', 1, 0),
  (61, 2, 4, 4, 1, NULL, '2026-11-28 16:40:00', 154000, 15400, 138600, 'Chưa thanh toán', NULL, NULL, NULL, NULL, 0, 0),
  (62, 7, 6, 2, 1, NULL, '2026-11-28 16:55:00', 338000, 30000, 308000, 'Chưa thanh toán', NULL, NULL, NULL, NULL, 0, 0),
  (63, 11, 4, NULL, NULL, NULL, '2026-11-28 17:10:00', 112000, 0, 112000, 'Chưa thanh toán', NULL, NULL, NULL, NULL, 0, 0);


-- ---------------------------------------------------------------------
-- HoaDonBan (bàn ghép thêm vào hóa đơn)
-- ---------------------------------------------------------------------
INSERT INTO HoaDonBan (ma_hd, ma_ban, thoi_gian_ghep) VALUES
  (62, 8, '2026-11-28 17:03:00');


-- ---------------------------------------------------------------------
-- ChiTietHoaDon (thanh_tien là cột tự tính; don_gia chụp theo giá hiệu lực tại ngày bán)
-- ---------------------------------------------------------------------
INSERT INTO ChiTietHoaDon (ma_cthd, ma_hd, ma_kp, so_luong, don_gia, trang_thai) VALUES
  (1, 1, 31, 2, 45000, 'Đã chế biến'),
  (2, 1, 13, 2, 40000, 'Đã chế biến'),
  (3, 2, 31, 1, 45000, 'Đã chế biến'),
  (4, 2, 16, 1, 42000, 'Đã chế biến'),
  (5, 2, 26, 2, 49000, 'Đã chế biến'),
  (6, 3, 30, 2, 35000, 'Đã chế biến'),
  (7, 3, 15, 1, 52000, 'Đã chế biến'),
  (8, 3, 26, 2, 49000, 'Đã chế biến'),
  (9, 3, 4, 1, 22000, 'Đã chế biến'),
  (10, 4, 14, 3, 45000, 'Đã chế biến'),
  (11, 4, 3, 1, 32000, 'Đã chế biến'),
  (12, 5, 11, 1, 39000, 'Đã chế biến'),
  (13, 6, 29, 1, 59000, 'Đã chế biến'),
  (14, 6, 1, 2, 20000, 'Đã chế biến'),
  (15, 7, 21, 1, 56000, 'Đã chế biến'),
  (16, 7, 31, 1, 45000, 'Đã chế biến'),
  (17, 8, 14, 2, 45000, 'Đã chế biến'),
  (18, 9, 18, 1, 42000, 'Đã chế biến'),
  (19, 9, 23, 3, 49000, 'Đã chế biến'),
  (20, 9, 11, 3, 39000, 'Đã chế biến'),
  (21, 10, 4, 1, 22000, 'Đã chế biến'),
  (22, 10, 26, 1, 49000, 'Đã chế biến'),
  (23, 10, 14, 2, 45000, 'Đã chế biến'),
  (24, 11, 19, 1, 49000, 'Đã chế biến'),
  (25, 11, 5, 1, 27000, 'Đã chế biến'),
  (26, 11, 12, 1, 46000, 'Đã chế biến'),
  (27, 12, 24, 2, 28000, 'Đã chế biến'),
  (28, 13, 18, 2, 42000, 'Đã chế biến'),
  (29, 14, 5, 2, 29000, 'Đã chế biến'),
  (30, 14, 16, 1, 42000, 'Đã chế biến'),
  (31, 14, 9, 1, 39000, 'Đã chế biến'),
  (32, 15, 13, 2, 40000, 'Đã chế biến'),
  (33, 16, 8, 1, 32000, 'Đã chế biến'),
  (34, 17, 30, 3, 35000, 'Đã chế biến'),
  (35, 17, 8, 1, 32000, 'Đã chế biến'),
  (36, 17, 16, 1, 42000, 'Đã chế biến'),
  (37, 18, 1, 1, 20000, 'Đã chế biến'),
  (38, 19, 30, 1, 35000, 'Đã chế biến'),
  (39, 19, 24, 1, 28000, 'Đã chế biến'),
  (40, 20, 14, 1, 45000, 'Đã chế biến'),
  (41, 20, 8, 2, 32000, 'Đã chế biến'),
  (42, 20, 24, 2, 28000, 'Đã chế biến'),
  (43, 21, 26, 1, 49000, 'Đã chế biến'),
  (44, 21, 5, 1, 29000, 'Đã chế biến'),
  (45, 21, 9, 1, 39000, 'Đã chế biến'),
  (46, 22, 3, 1, 32000, 'Đã chế biến'),
  (47, 22, 21, 1, 56000, 'Đã chế biến'),
  (48, 22, 23, 1, 49000, 'Đã chế biến'),
  (49, 22, 20, 1, 49000, 'Đã chế biến'),
  (50, 23, 17, 2, 49000, 'Đã chế biến'),
  (51, 23, 31, 1, 45000, 'Đã chế biến'),
  (52, 23, 15, 2, 52000, 'Đã chế biến'),
  (53, 23, 2, 1, 25000, 'Đã chế biến'),
  (54, 24, 8, 1, 32000, 'Đã chế biến'),
  (55, 24, 31, 1, 45000, 'Đã chế biến'),
  (56, 25, 11, 1, 39000, 'Đã chế biến'),
  (57, 25, 22, 4, 42000, 'Đã chế biến'),
  (58, 25, 6, 1, 36000, 'Đã chế biến'),
  (59, 25, 3, 1, 32000, 'Đã chế biến'),
  (60, 26, 18, 1, 42000, 'Đã chế biến'),
  (61, 26, 4, 2, 24000, 'Đã chế biến'),
  (62, 27, 31, 1, 45000, 'Đã chế biến'),
  (63, 27, 20, 3, 49000, 'Đã chế biến'),
  (64, 28, 13, 1, 40000, 'Đã chế biến'),
  (65, 29, 11, 1, 39000, 'Đã chế biến'),
  (66, 30, 9, 2, 39000, 'Đã chế biến'),
  (67, 30, 17, 1, 52000, 'Đã chế biến'),
  (68, 31, 28, 1, 52000, 'Đã chế biến'),
  (69, 32, 24, 1, 28000, 'Đã chế biến'),
  (70, 32, 28, 2, 52000, 'Đã chế biến'),
  (71, 32, 16, 2, 45000, 'Đã chế biến'),
  (72, 33, 18, 2, 42000, 'Đã chế biến'),
  (73, 33, 3, 1, 32000, 'Đã chế biến'),
  (74, 33, 20, 1, 49000, 'Đã chế biến'),
  (75, 33, 23, 1, 49000, 'Đã chế biến'),
  (76, 33, 14, 1, 45000, 'Đã chế biến'),
  (77, 34, 17, 3, 52000, 'Đã chế biến'),
  (78, 34, 16, 1, 45000, 'Đã chế biến'),
  (79, 35, 14, 1, 45000, 'Đã chế biến'),
  (80, 35, 10, 3, 34000, 'Đã chế biến'),
  (81, 35, 2, 1, 25000, 'Đã chế biến'),
  (82, 35, 31, 1, 45000, 'Đã chế biến'),
  (83, 36, 15, 1, 52000, 'Đã chế biến'),
  (84, 36, 24, 1, 28000, 'Đã chế biến'),
  (85, 36, 2, 1, 25000, 'Đã chế biến'),
  (86, 37, 4, 1, 24000, 'Đã chế biến'),
  (87, 37, 3, 1, 32000, 'Đã chế biến'),
  (88, 38, 5, 3, 29000, 'Đã chế biến'),
  (89, 38, 23, 1, 49000, 'Đã chế biến'),
  (90, 39, 20, 2, 49000, 'Đã chế biến'),
  (91, 40, 6, 3, 36000, 'Đã chế biến'),
  (92, 41, 18, 1, 42000, 'Đã chế biến'),
  (93, 41, 20, 1, 49000, 'Đã chế biến'),
  (94, 41, 15, 1, 52000, 'Đã chế biến'),
  (95, 42, 28, 1, 52000, 'Đã chế biến'),
  (96, 42, 23, 1, 49000, 'Đã chế biến'),
  (97, 42, 8, 1, 32000, 'Đã chế biến'),
  (98, 43, 4, 2, 24000, 'Đã chế biến'),
  (99, 43, 31, 1, 45000, 'Đã chế biến'),
  (100, 44, 6, 2, 36000, 'Đã chế biến'),
  (101, 44, 2, 2, 25000, 'Đã chế biến'),
  (102, 45, 31, 1, 45000, 'Đã chế biến'),
  (103, 45, 1, 2, 20000, 'Đã chế biến'),
  (104, 46, 30, 1, 35000, 'Đã chế biến'),
  (105, 46, 8, 2, 32000, 'Đã chế biến'),
  (106, 46, 2, 2, 25000, 'Đã chế biến'),
  (107, 47, 20, 1, 49000, 'Đã chế biến'),
  (108, 47, 19, 1, 49000, 'Đã chế biến'),
  (109, 48, 14, 3, 45000, 'Đã chế biến'),
  (110, 48, 16, 1, 45000, 'Đã chế biến'),
  (111, 49, 31, 1, 45000, 'Đã chế biến'),
  (112, 49, 8, 1, 32000, 'Đã chế biến'),
  (113, 50, 31, 1, 45000, 'Đã chế biến'),
  (114, 50, 4, 1, 24000, 'Đã chế biến'),
  (115, 51, 15, 1, 52000, 'Đã chế biến'),
  (116, 51, 16, 1, 45000, 'Đã chế biến'),
  (117, 52, 26, 1, 49000, 'Đã chế biến'),
  (118, 52, 16, 1, 45000, 'Đã chế biến'),
  (119, 52, 31, 1, 45000, 'Đã chế biến'),
  (120, 53, 13, 1, 40000, 'Đã chế biến'),
  (121, 53, 14, 1, 45000, 'Đã chế biến'),
  (122, 54, 13, 1, 40000, 'Đã chế biến'),
  (123, 54, 20, 2, 49000, 'Đã chế biến'),
  (124, 55, 3, 2, 32000, 'Đã chế biến'),
  (125, 55, 13, 1, 40000, 'Đã chế biến'),
  (126, 55, 28, 1, 52000, 'Đã chế biến'),
  (127, 55, 22, 1, 42000, 'Đã chế biến'),
  (128, 56, 21, 1, 56000, 'Đã chế biến'),
  (129, 57, 5, 1, 29000, 'Đã chế biến'),
  (130, 57, 4, 1, 24000, 'Đã chế biến'),
  (131, 57, 30, 1, 35000, 'Đã chế biến'),
  (132, 58, 21, 1, 56000, 'Đã chế biến'),
  (133, 59, 20, 1, 49000, 'Đã chế biến'),
  (134, 59, 4, 1, 24000, 'Đã chế biến'),
  (135, 60, 10, 1, 34000, 'Đã chế biến'),
  (136, 60, 18, 1, 42000, 'Đã chế biến'),
  (137, 61, 6, 1, 36000, 'Đã đổi'),
  (138, 61, 9, 1, 39000, 'Chờ chế biến'),
  (139, 61, 14, 1, 45000, 'Đã chế biến'),
  (140, 61, 30, 2, 35000, 'Đã chế biến'),
  (141, 62, 17, 2, 52000, 'Đã chế biến'),
  (142, 62, 23, 1, 49000, 'Đã chế biến'),
  (143, 62, 31, 3, 45000, 'Chờ chế biến'),
  (144, 62, 2, 2, 25000, 'Chờ chế biến'),
  (145, 63, 20, 1, 49000, 'Đã trả'),
  (146, 63, 27, 1, 56000, 'Chờ chế biến'),
  (147, 63, 24, 2, 28000, 'Chờ chế biến');


-- ---------------------------------------------------------------------
-- LichSuDoiTra
-- ---------------------------------------------------------------------
INSERT INTO LichSuDoiTra (ma_ls, ma_hd, ma_cthd, loai, ma_cthd_moi, so_luong, ly_do, chenh_lech, ma_nv, ma_nv_duyet, thoi_gian) VALUES
  (1, 61, 137, 'Đổi', 138, 1, 'Khách muốn đổi sang bạc xỉu, món chưa pha chế', 3000, 4, NULL, '2026-11-28 16:52:00'),
  (2, 63, 145, 'Trả', NULL, 1, 'Khách đổi ý, món chưa pha chế', -49000, 4, NULL, '2026-11-28 17:18:00');


-- ---------------------------------------------------------------------
-- GiaoDich (có 2 giao dịch thất bại rồi thanh toán lại)
-- ---------------------------------------------------------------------
INSERT INTO GiaoDich (ma_gd, ma_hd, ma_nv, hinh_thuc, so_tien_thanh_toan, so_tien_khach_dua, tien_thua, trang_thai, ma_tham_chieu, ghi_chu, thoi_gian) VALUES
  (1, 2, 7, 'Thẻ', 166500, 166500, 0, 'Thành công', 'POS5476363868', NULL, '2026-11-17 16:57:00'),
  (2, 1, 7, 'Tiền mặt', 153000, 200000, 47000, 'Thành công', NULL, NULL, '2026-11-17 17:20:00'),
  (3, 3, 2, 'Tiền mặt', 217800, 220000, 2200, 'Thành công', NULL, NULL, '2026-11-17 18:27:00'),
  (4, 4, 9, 'Thẻ', 150300, 150300, 0, 'Thành công', 'POS8341008535', NULL, '2026-11-17 20:23:00'),
  (5, 5, 4, 'Chuyển khoản', 39000, 39000, 0, 'Thành công', 'VCB3242754215', NULL, '2026-11-18 11:09:00'),
  (6, 6, 7, 'Tiền mặt', 99000, 100000, 1000, 'Thành công', NULL, NULL, '2026-11-18 17:02:00'),
  (7, 7, 3, 'Tiền mặt', 101000, 150000, 49000, 'Thành công', NULL, NULL, '2026-11-18 19:27:00'),
  (8, 8, 2, 'Thẻ', 90000, 0, 0, 'Thất bại', NULL, 'Thẻ bị từ chối, khách đổi sang tiền mặt', '2026-11-18 20:35:00'),
  (9, 8, 2, 'Tiền mặt', 90000, 90000, 0, 'Thành công', NULL, NULL, '2026-11-18 20:37:00'),
  (10, 9, 7, 'Thẻ', 276000, 276000, 0, 'Thành công', 'POS2070865932', NULL, '2026-11-19 08:42:00'),
  (11, 11, 2, 'Chuyển khoản', 122000, 122000, 0, 'Thành công', 'VCB8052988458', NULL, '2026-11-19 13:38:00'),
  (12, 12, 9, 'Chuyển khoản', 56000, 56000, 0, 'Thành công', 'VCB5069673241', NULL, '2026-11-19 15:50:00'),
  (13, 13, 9, 'Chuyển khoản', 84000, 0, 0, 'Thất bại', NULL, 'Quá thời gian chờ xác nhận chuyển khoản', '2026-11-19 17:02:00'),
  (14, 13, 9, 'Chuyển khoản', 84000, 84000, 0, 'Thành công', 'VCB4993465130', NULL, '2026-11-19 17:04:00'),
  (15, 14, 2, 'Tiền mặt', 139000, 200000, 61000, 'Thành công', NULL, NULL, '2026-11-20 12:10:00'),
  (16, 15, 3, 'Thẻ', 80000, 80000, 0, 'Thành công', 'POS8031382678', NULL, '2026-11-20 13:22:00'),
  (17, 16, 3, 'Tiền mặt', 32000, 40000, 8000, 'Thành công', NULL, NULL, '2026-11-20 14:15:00'),
  (18, 17, 6, 'Tiền mặt', 158000, 160000, 2000, 'Thành công', NULL, NULL, '2026-11-20 17:34:00'),
  (19, 18, 4, 'Tiền mặt', 20000, 20000, 0, 'Thành công', NULL, NULL, '2026-11-20 20:42:00'),
  (20, 19, 2, 'Chuyển khoản', 56000, 56000, 0, 'Thành công', 'VCB7546065469', NULL, '2026-11-21 09:19:00'),
  (21, 20, 4, 'Tiền mặt', 148500, 150000, 1500, 'Thành công', NULL, NULL, '2026-11-21 12:17:00'),
  (22, 21, 3, 'Tiền mặt', 117000, 120000, 3000, 'Thành công', NULL, NULL, '2026-11-21 15:50:00'),
  (23, 22, 3, 'Tiền mặt', 167400, 170000, 2600, 'Thành công', NULL, NULL, '2026-11-21 17:15:00'),
  (24, 25, 7, 'Tiền mặt', 247500, 250000, 2500, 'Thành công', NULL, NULL, '2026-11-21 19:46:00'),
  (25, 24, 7, 'Tiền mặt', 77000, 80000, 3000, 'Thành công', NULL, NULL, '2026-11-21 19:50:00'),
  (26, 23, 7, 'Tiền mặt', 244800, 250000, 5200, 'Thành công', NULL, NULL, '2026-11-21 20:15:00'),
  (27, 26, 7, 'Chuyển khoản', 90000, 90000, 0, 'Thành công', 'VCB2934055634', NULL, '2026-11-21 20:47:00'),
  (28, 27, 3, 'Chuyển khoản', 172800, 172800, 0, 'Thành công', 'VCB4115725725', NULL, '2026-11-22 10:08:00'),
  (29, 28, 6, 'Tiền mặt', 40000, 100000, 60000, 'Thành công', NULL, NULL, '2026-11-22 15:37:00'),
  (30, 29, 6, 'Tiền mặt', 39000, 40000, 1000, 'Thành công', NULL, NULL, '2026-11-22 16:30:00'),
  (31, 30, 6, 'Tiền mặt', 130000, 130000, 0, 'Thành công', NULL, NULL, '2026-11-22 17:06:00'),
  (32, 31, 9, 'Chuyển khoản', 52000, 52000, 0, 'Thành công', 'VCB5345845169', NULL, '2026-11-22 20:22:00'),
  (33, 32, 7, 'Chuyển khoản', 199800, 199800, 0, 'Thành công', 'VCB6263779943', NULL, '2026-11-22 20:46:00'),
  (34, 33, 9, 'Tiền mặt', 233100, 300000, 66900, 'Thành công', NULL, NULL, '2026-11-22 21:12:00'),
  (35, 34, 3, 'Chuyển khoản', 180900, 180900, 0, 'Thành công', 'VCB1347643364', NULL, '2026-11-23 07:57:00'),
  (36, 35, 4, 'Tiền mặt', 195300, 200000, 4700, 'Thành công', NULL, NULL, '2026-11-23 11:01:00'),
  (37, 36, 9, 'Tiền mặt', 105000, 150000, 45000, 'Thành công', NULL, NULL, '2026-11-23 17:53:00'),
  (38, 37, 2, 'Thẻ', 56000, 56000, 0, 'Thành công', 'POS5902011895', NULL, '2026-11-23 18:56:00'),
  (39, 38, 7, 'Tiền mặt', 136000, 150000, 14000, 'Thành công', NULL, NULL, '2026-11-24 13:38:00'),
  (40, 39, 9, 'Chuyển khoản', 98000, 98000, 0, 'Thành công', 'VCB6827192978', NULL, '2026-11-24 14:52:00'),
  (41, 40, 9, 'Chuyển khoản', 108000, 108000, 0, 'Thành công', 'VCB9583543997', NULL, '2026-11-24 16:34:00'),
  (42, 41, 2, 'Tiền mặt', 143000, 150000, 7000, 'Thành công', NULL, NULL, '2026-11-24 21:31:00'),
  (43, 42, 6, 'Thẻ', 133000, 133000, 0, 'Thành công', 'POS9772085445', NULL, '2026-11-25 10:15:00'),
  (44, 44, 2, 'Thẻ', 122000, 122000, 0, 'Thành công', 'POS5961339640', NULL, '2026-11-25 13:15:00'),
  (45, 45, 2, 'Chuyển khoản', 85000, 85000, 0, 'Thành công', 'VCB3503046137', NULL, '2026-11-25 15:43:00'),
  (46, 46, 2, 'Tiền mặt', 142000, 200000, 58000, 'Thành công', NULL, NULL, '2026-11-25 17:27:00'),
  (47, 47, 4, 'Tiền mặt', 98000, 100000, 2000, 'Thành công', NULL, NULL, '2026-11-25 18:27:00'),
  (48, 48, 2, 'Tiền mặt', 162000, 170000, 8000, 'Thành công', NULL, NULL, '2026-11-26 12:26:00'),
  (49, 49, 3, 'Tiền mặt', 77000, 80000, 3000, 'Thành công', NULL, NULL, '2026-11-26 14:19:00'),
  (50, 50, 3, 'Thẻ', 69000, 69000, 0, 'Thành công', 'POS1361471526', NULL, '2026-11-26 16:57:00'),
  (51, 51, 6, 'Tiền mặt', 97000, 100000, 3000, 'Thành công', NULL, NULL, '2026-11-26 17:38:00'),
  (52, 52, 6, 'Thẻ', 139000, 139000, 0, 'Thành công', 'POS5087907081', NULL, '2026-11-26 20:55:00'),
  (53, 53, 3, 'Tiền mặt', 85000, 100000, 15000, 'Thành công', NULL, NULL, '2026-11-27 12:11:00'),
  (54, 54, 3, 'Tiền mặt', 138000, 140000, 2000, 'Thành công', NULL, NULL, '2026-11-27 13:36:00'),
  (55, 55, 3, 'Thẻ', 178200, 178200, 0, 'Thành công', 'POS5842013262', NULL, '2026-11-27 14:32:00'),
  (56, 56, 4, 'Chuyển khoản', 56000, 56000, 0, 'Thành công', 'VCB7934233069', NULL, '2026-11-27 15:34:00'),
  (57, 57, 6, 'Tiền mặt', 81000, 100000, 19000, 'Thành công', NULL, NULL, '2026-11-27 18:36:00'),
  (58, 58, 7, 'Tiền mặt', 56000, 60000, 4000, 'Thành công', NULL, NULL, '2026-11-27 19:29:00'),
  (59, 59, 2, 'Tiền mặt', 73000, 80000, 7000, 'Thành công', NULL, NULL, '2026-11-28 08:53:00'),
  (60, 60, 2, 'Chuyển khoản', 76000, 76000, 0, 'Thành công', 'VCB4173461729', NULL, '2026-11-28 11:05:00');


-- ---------------------------------------------------------------------
-- BienDongKho (sổ nhập / xuất / hoàn kho)
-- ---------------------------------------------------------------------
INSERT INTO BienDongKho (ma_bd, ma_nvl, loai, so_luong, thoi_gian, ma_phieu_nhap, ma_hd, ghi_chu) VALUES
  (1, 1, 'Nhập kho', 6, '2026-11-16 08:30:00', 1, NULL, 'Nhập kho theo phiếu nhập'),
  (2, 2, 'Nhập kho', 3, '2026-11-16 08:30:00', 1, NULL, 'Nhập kho theo phiếu nhập'),
  (3, 8, 'Nhập kho', 1.5, '2026-11-16 08:30:00', 1, NULL, 'Nhập kho theo phiếu nhập'),
  (4, 9, 'Nhập kho', 1, '2026-11-16 08:30:00', 1, NULL, 'Nhập kho theo phiếu nhập'),
  (5, 3, 'Nhập kho', 4, '2026-11-16 09:15:00', 2, NULL, 'Nhập kho theo phiếu nhập'),
  (6, 4, 'Nhập kho', 20, '2026-11-16 09:15:00', 2, NULL, 'Nhập kho theo phiếu nhập'),
  (7, 5, 'Nhập kho', 3, '2026-11-16 09:15:00', 2, NULL, 'Nhập kho theo phiếu nhập'),
  (8, 6, 'Nhập kho', 8, '2026-11-16 09:15:00', 2, NULL, 'Nhập kho theo phiếu nhập'),
  (9, 7, 'Nhập kho', 1.5, '2026-11-16 09:15:00', 2, NULL, 'Nhập kho theo phiếu nhập'),
  (10, 10, 'Nhập kho', 0.4, '2026-11-16 09:15:00', 2, NULL, 'Nhập kho theo phiếu nhập'),
  (11, 11, 'Nhập kho', 1.2, '2026-11-16 09:15:00', 2, NULL, 'Nhập kho theo phiếu nhập'),
  (12, 12, 'Nhập kho', 10, '2026-11-16 10:00:00', 3, NULL, 'Nhập kho theo phiếu nhập'),
  (13, 13, 'Nhập kho', 3, '2026-11-16 10:00:00', 3, NULL, 'Nhập kho theo phiếu nhập'),
  (14, 14, 'Nhập kho', 30, '2026-11-16 10:30:00', 4, NULL, 'Nhập kho theo phiếu nhập'),
  (15, 15, 'Nhập kho', 20, '2026-11-16 10:30:00', 4, NULL, 'Nhập kho theo phiếu nhập'),
  (16, 15, 'Xuất bán', -2, '2026-11-17 16:13:00', NULL, 1, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (17, 2, 'Xuất bán', -0.027, '2026-11-17 16:13:00', NULL, 1, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (18, 4, 'Xuất bán', -0.225, '2026-11-17 16:13:00', NULL, 1, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (19, 15, 'Xuất bán', -1, '2026-11-17 16:16:00', NULL, 2, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (20, 8, 'Xuất bán', -0.008, '2026-11-17 16:16:00', NULL, 2, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (21, 7, 'Xuất bán', -0.03, '2026-11-17 16:16:00', NULL, 2, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (22, 12, 'Xuất bán', -0.05, '2026-11-17 16:16:00', NULL, 2, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (23, 6, 'Xuất bán', -0.055, '2026-11-17 16:16:00', NULL, 2, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (24, 11, 'Xuất bán', -0.04, '2026-11-17 16:16:00', NULL, 2, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (25, 4, 'Xuất bán', -0.2, '2026-11-17 16:16:00', NULL, 2, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (26, 5, 'Xuất bán', -0.06, '2026-11-17 16:16:00', NULL, 2, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (27, 14, 'Xuất bán', -2, '2026-11-17 17:38:00', NULL, 3, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (28, 2, 'Xuất bán', -0.0234, '2026-11-17 17:38:00', NULL, 3, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (29, 4, 'Xuất bán', -0.395, '2026-11-17 17:38:00', NULL, 3, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (30, 11, 'Xuất bán', -0.04, '2026-11-17 17:38:00', NULL, 3, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (31, 5, 'Xuất bán', -0.06, '2026-11-17 17:38:00', NULL, 3, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (32, 6, 'Xuất bán', -0.04, '2026-11-17 17:38:00', NULL, 3, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (33, 1, 'Xuất bán', -0.015, '2026-11-17 17:38:00', NULL, 3, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (34, 3, 'Xuất bán', -0.0225, '2026-11-17 17:38:00', NULL, 3, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (35, 2, 'Xuất bán', -0.054, '2026-11-17 19:41:00', NULL, 4, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (36, 4, 'Xuất bán', -0.45, '2026-11-17 19:41:00', NULL, 4, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (37, 1, 'Xuất bán', -0.026, '2026-11-17 19:41:00', NULL, 4, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (38, 6, 'Xuất bán', -0.013, '2026-11-17 19:41:00', NULL, 4, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (39, 2, 'Xuất bán', -0.018, '2026-11-18 09:58:00', NULL, 5, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (40, 1, 'Xuất bán', -0.056, '2026-11-18 16:19:00', NULL, 6, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (41, 4, 'Xuất bán', -0.13, '2026-11-18 16:19:00', NULL, 6, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (42, 5, 'Xuất bán', -0.039, '2026-11-18 16:19:00', NULL, 6, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (43, 6, 'Xuất bán', -0.041, '2026-11-18 16:19:00', NULL, 6, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (44, 10, 'Xuất bán', -0.0104, '2026-11-18 18:45:00', NULL, 7, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (45, 4, 'Xuất bán', -0.234, '2026-11-18 18:45:00', NULL, 7, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (46, 6, 'Xuất bán', -0.013, '2026-11-18 18:45:00', NULL, 7, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (47, 15, 'Xuất bán', -1, '2026-11-18 18:45:00', NULL, 7, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (48, 2, 'Xuất bán', -0.036, '2026-11-18 19:53:00', NULL, 8, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (49, 4, 'Xuất bán', -0.3, '2026-11-18 19:53:00', NULL, 8, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (50, 9, 'Xuất bán', -0.01, '2026-11-19 08:12:00', NULL, 9, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (51, 4, 'Xuất bán', -0.12, '2026-11-19 08:12:00', NULL, 9, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (52, 6, 'Xuất bán', -0.0735, '2026-11-19 08:12:00', NULL, 9, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (53, 12, 'Xuất bán', -1.17, '2026-11-19 08:12:00', NULL, 9, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (54, 2, 'Xuất bán', -0.054, '2026-11-19 08:12:00', NULL, 9, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (55, 1, 'Xuất bán', -0.015, '2026-11-19 08:24:00', NULL, 10, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (56, 3, 'Xuất bán', -0.0225, '2026-11-19 08:24:00', NULL, 10, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (57, 11, 'Xuất bán', -0.02, '2026-11-19 08:24:00', NULL, 10, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (58, 4, 'Xuất bán', -0.4, '2026-11-19 08:24:00', NULL, 10, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (59, 5, 'Xuất bán', -0.03, '2026-11-19 08:24:00', NULL, 10, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (60, 6, 'Xuất bán', -0.02, '2026-11-19 08:24:00', NULL, 10, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (61, 2, 'Xuất bán', -0.036, '2026-11-19 08:24:00', NULL, 10, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (62, 1, 'Hoàn kho', 0.015, '2026-11-19 08:31:00', NULL, 10, 'Hoàn kho do hủy hóa đơn'),
  (63, 3, 'Hoàn kho', 0.0225, '2026-11-19 08:31:00', NULL, 10, 'Hoàn kho do hủy hóa đơn'),
  (64, 11, 'Hoàn kho', 0.02, '2026-11-19 08:31:00', NULL, 10, 'Hoàn kho do hủy hóa đơn'),
  (65, 4, 'Hoàn kho', 0.4, '2026-11-19 08:31:00', NULL, 10, 'Hoàn kho do hủy hóa đơn'),
  (66, 5, 'Hoàn kho', 0.03, '2026-11-19 08:31:00', NULL, 10, 'Hoàn kho do hủy hóa đơn'),
  (67, 6, 'Hoàn kho', 0.02, '2026-11-19 08:31:00', NULL, 10, 'Hoàn kho do hủy hóa đơn'),
  (68, 2, 'Hoàn kho', 0.036, '2026-11-19 08:31:00', NULL, 10, 'Hoàn kho do hủy hóa đơn'),
  (69, 9, 'Xuất bán', -0.013, '2026-11-19 13:01:00', NULL, 11, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (70, 4, 'Xuất bán', -0.156, '2026-11-19 13:01:00', NULL, 11, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (71, 6, 'Xuất bán', -0.0195, '2026-11-19 13:01:00', NULL, 11, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (72, 1, 'Xuất bán', -0.02, '2026-11-19 13:01:00', NULL, 11, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (73, 3, 'Xuất bán', -0.03, '2026-11-19 13:01:00', NULL, 11, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (74, 2, 'Xuất bán', -0.0234, '2026-11-19 13:01:00', NULL, 11, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (75, 13, 'Xuất bán', -0.12, '2026-11-19 15:20:00', NULL, 12, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (76, 6, 'Xuất bán', -0.05, '2026-11-19 15:20:00', NULL, 12, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (77, 9, 'Xuất bán', -0.02, '2026-11-19 16:43:00', NULL, 13, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (78, 4, 'Xuất bán', -0.24, '2026-11-19 16:43:00', NULL, 13, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (79, 6, 'Xuất bán', -0.03, '2026-11-19 16:43:00', NULL, 13, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (80, 1, 'Xuất bán', -0.0556, '2026-11-20 11:45:00', NULL, 14, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (81, 3, 'Xuất bán', -0.099, '2026-11-20 11:45:00', NULL, 14, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (82, 8, 'Xuất bán', -0.008, '2026-11-20 11:45:00', NULL, 14, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (83, 7, 'Xuất bán', -0.03, '2026-11-20 11:45:00', NULL, 14, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (84, 12, 'Xuất bán', -0.05, '2026-11-20 11:45:00', NULL, 14, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (85, 6, 'Xuất bán', -0.015, '2026-11-20 11:45:00', NULL, 14, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (86, 4, 'Xuất bán', -0.078, '2026-11-20 11:45:00', NULL, 14, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (87, 2, 'Xuất bán', -0.027, '2026-11-20 12:39:00', NULL, 15, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (88, 4, 'Xuất bán', -0.225, '2026-11-20 12:39:00', NULL, 15, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (89, 1, 'Xuất bán', -0.012, '2026-11-20 13:15:00', NULL, 16, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (90, 3, 'Xuất bán', -0.03, '2026-11-20 13:15:00', NULL, 16, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (91, 4, 'Xuất bán', -0.06, '2026-11-20 13:15:00', NULL, 16, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (92, 14, 'Xuất bán', -3, '2026-11-20 16:57:00', NULL, 17, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (93, 1, 'Xuất bán', -0.012, '2026-11-20 16:57:00', NULL, 17, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (94, 3, 'Xuất bán', -0.03, '2026-11-20 16:57:00', NULL, 17, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (95, 4, 'Xuất bán', -0.06, '2026-11-20 16:57:00', NULL, 17, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (96, 8, 'Xuất bán', -0.008, '2026-11-20 16:57:00', NULL, 17, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (97, 7, 'Xuất bán', -0.03, '2026-11-20 16:57:00', NULL, 17, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (98, 12, 'Xuất bán', -0.05, '2026-11-20 16:57:00', NULL, 17, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (99, 6, 'Xuất bán', -0.015, '2026-11-20 16:57:00', NULL, 17, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (100, 1, 'Xuất bán', -0.015, '2026-11-20 20:10:00', NULL, 18, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (101, 6, 'Xuất bán', -0.0075, '2026-11-20 20:10:00', NULL, 18, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (102, 12, 'Nhập kho', 8, '2026-11-21 07:45:00', 5, NULL, 'Nhập kho theo phiếu nhập'),
  (103, 13, 'Nhập kho', 2, '2026-11-21 07:45:00', 5, NULL, 'Nhập kho theo phiếu nhập'),
  (104, 14, 'Xuất bán', -1, '2026-11-21 08:30:00', NULL, 19, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (105, 13, 'Xuất bán', -0.06, '2026-11-21 08:30:00', NULL, 19, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (106, 6, 'Xuất bán', -0.025, '2026-11-21 08:30:00', NULL, 19, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (107, 2, 'Xuất bán', -0.018, '2026-11-21 11:55:00', NULL, 20, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (108, 4, 'Xuất bán', -0.27, '2026-11-21 11:55:00', NULL, 20, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (109, 1, 'Xuất bán', -0.024, '2026-11-21 11:55:00', NULL, 20, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (110, 3, 'Xuất bán', -0.06, '2026-11-21 11:55:00', NULL, 20, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (111, 13, 'Xuất bán', -0.12, '2026-11-21 11:55:00', NULL, 20, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (112, 6, 'Xuất bán', -0.05, '2026-11-21 11:55:00', NULL, 20, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (113, 11, 'Xuất bán', -0.02, '2026-11-21 14:55:00', NULL, 21, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (114, 4, 'Xuất bán', -0.178, '2026-11-21 14:55:00', NULL, 21, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (115, 5, 'Xuất bán', -0.03, '2026-11-21 14:55:00', NULL, 21, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (116, 6, 'Xuất bán', -0.02, '2026-11-21 14:55:00', NULL, 21, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (117, 1, 'Xuất bán', -0.0356, '2026-11-21 14:55:00', NULL, 21, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (118, 3, 'Xuất bán', -0.069, '2026-11-21 14:55:00', NULL, 21, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (119, 1, 'Xuất bán', -0.026, '2026-11-21 16:17:00', NULL, 22, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (120, 6, 'Xuất bán', -0.0555, '2026-11-21 16:17:00', NULL, 22, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (121, 10, 'Xuất bán', -0.0184, '2026-11-21 16:17:00', NULL, 22, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (122, 4, 'Xuất bán', -0.414, '2026-11-21 16:17:00', NULL, 22, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (123, 12, 'Xuất bán', -0.39, '2026-11-21 16:17:00', NULL, 22, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (124, 8, 'Xuất bán', -0.0208, '2026-11-21 18:43:00', NULL, 23, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (125, 7, 'Xuất bán', -0.078, '2026-11-21 18:43:00', NULL, 23, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (126, 12, 'Xuất bán', -0.13, '2026-11-21 18:43:00', NULL, 23, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (127, 6, 'Xuất bán', -0.049, '2026-11-21 18:43:00', NULL, 23, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (128, 15, 'Xuất bán', -1, '2026-11-21 18:43:00', NULL, 23, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (129, 2, 'Xuất bán', -0.0468, '2026-11-21 18:43:00', NULL, 23, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (130, 4, 'Xuất bán', -0.39, '2026-11-21 18:43:00', NULL, 23, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (131, 1, 'Xuất bán', -0.02, '2026-11-21 18:43:00', NULL, 23, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (132, 1, 'Xuất bán', -0.012, '2026-11-21 19:19:00', NULL, 24, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (133, 3, 'Xuất bán', -0.03, '2026-11-21 19:19:00', NULL, 24, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (134, 4, 'Xuất bán', -0.06, '2026-11-21 19:19:00', NULL, 24, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (135, 15, 'Xuất bán', -1, '2026-11-21 19:19:00', NULL, 24, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (136, 2, 'Xuất bán', -0.018, '2026-11-21 19:22:00', NULL, 25, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (137, 12, 'Xuất bán', -1.2, '2026-11-21 19:22:00', NULL, 25, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (138, 6, 'Xuất bán', -0.073, '2026-11-21 19:22:00', NULL, 25, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (139, 1, 'Xuất bán', -0.052, '2026-11-21 19:22:00', NULL, 25, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (140, 3, 'Xuất bán', -0.039, '2026-11-21 19:22:00', NULL, 25, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (141, 9, 'Xuất bán', -0.01, '2026-11-21 20:06:00', NULL, 26, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (142, 4, 'Xuất bán', -0.12, '2026-11-21 20:06:00', NULL, 26, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (143, 6, 'Xuất bán', -0.015, '2026-11-21 20:06:00', NULL, 26, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (144, 1, 'Xuất bán', -0.03, '2026-11-21 20:06:00', NULL, 26, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (145, 3, 'Xuất bán', -0.045, '2026-11-21 20:06:00', NULL, 26, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (146, 15, 'Xuất bán', -1, '2026-11-22 09:49:00', NULL, 27, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (147, 10, 'Xuất bán', -0.024, '2026-11-22 09:49:00', NULL, 27, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (148, 4, 'Xuất bán', -0.54, '2026-11-22 09:49:00', NULL, 27, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (149, 6, 'Xuất bán', -0.03, '2026-11-22 09:49:00', NULL, 27, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (150, 2, 'Xuất bán', -0.0135, '2026-11-22 15:05:00', NULL, 28, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (151, 4, 'Xuất bán', -0.1125, '2026-11-22 15:05:00', NULL, 28, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (152, 2, 'Xuất bán', -0.018, '2026-11-22 15:54:00', NULL, 29, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (153, 1, 'Xuất bán', -0.0312, '2026-11-22 16:32:00', NULL, 30, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (154, 3, 'Xuất bán', -0.078, '2026-11-22 16:32:00', NULL, 30, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (155, 4, 'Xuất bán', -0.156, '2026-11-22 16:32:00', NULL, 30, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (156, 8, 'Xuất bán', -0.0104, '2026-11-22 16:32:00', NULL, 30, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (157, 7, 'Xuất bán', -0.039, '2026-11-22 16:32:00', NULL, 30, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (158, 12, 'Xuất bán', -0.065, '2026-11-22 16:32:00', NULL, 30, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (159, 6, 'Xuất bán', -0.0195, '2026-11-22 16:32:00', NULL, 30, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (160, 1, 'Xuất bán', -0.02, '2026-11-22 19:28:00', NULL, 31, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (161, 4, 'Xuất bán', -0.1, '2026-11-22 19:28:00', NULL, 31, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (162, 5, 'Xuất bán', -0.03, '2026-11-22 19:28:00', NULL, 31, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (163, 6, 'Xuất bán', -0.02, '2026-11-22 19:28:00', NULL, 31, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (164, 13, 'Xuất bán', -0.06, '2026-11-22 19:36:00', NULL, 32, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (165, 6, 'Xuất bán', -0.095, '2026-11-22 19:36:00', NULL, 32, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (166, 1, 'Xuất bán', -0.04, '2026-11-22 19:36:00', NULL, 32, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (167, 4, 'Xuất bán', -0.2, '2026-11-22 19:36:00', NULL, 32, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (168, 5, 'Xuất bán', -0.06, '2026-11-22 19:36:00', NULL, 32, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (169, 8, 'Xuất bán', -0.016, '2026-11-22 19:36:00', NULL, 32, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (170, 7, 'Xuất bán', -0.06, '2026-11-22 19:36:00', NULL, 32, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (171, 12, 'Xuất bán', -0.1, '2026-11-22 19:36:00', NULL, 32, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (172, 9, 'Xuất bán', -0.02, '2026-11-22 20:47:00', NULL, 33, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (173, 4, 'Xuất bán', -0.57, '2026-11-22 20:47:00', NULL, 33, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (174, 6, 'Xuất bán', -0.0725, '2026-11-22 20:47:00', NULL, 33, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (175, 1, 'Xuất bán', -0.026, '2026-11-22 20:47:00', NULL, 33, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (176, 10, 'Xuất bán', -0.008, '2026-11-22 20:47:00', NULL, 33, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (177, 12, 'Xuất bán', -0.39, '2026-11-22 20:47:00', NULL, 33, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (178, 2, 'Xuất bán', -0.018, '2026-11-22 20:47:00', NULL, 33, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (179, 8, 'Xuất bán', -0.0392, '2026-11-23 07:05:00', NULL, 34, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (180, 7, 'Xuất bán', -0.147, '2026-11-23 07:05:00', NULL, 34, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (181, 12, 'Xuất bán', -0.245, '2026-11-23 07:05:00', NULL, 34, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (182, 6, 'Xuất bán', -0.0735, '2026-11-23 07:05:00', NULL, 34, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (183, 2, 'Xuất bán', -0.0585, '2026-11-23 10:12:00', NULL, 35, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (184, 4, 'Xuất bán', -0.15, '2026-11-23 10:12:00', NULL, 35, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (185, 1, 'Xuất bán', -0.02, '2026-11-23 10:12:00', NULL, 35, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (186, 6, 'Xuất bán', -0.01, '2026-11-23 10:12:00', NULL, 35, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (187, 15, 'Xuất bán', -1, '2026-11-23 10:12:00', NULL, 35, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (188, 2, 'Xuất bán', -0.0234, '2026-11-23 16:47:00', NULL, 36, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (189, 4, 'Xuất bán', -0.195, '2026-11-23 16:47:00', NULL, 36, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (190, 13, 'Xuất bán', -0.06, '2026-11-23 16:47:00', NULL, 36, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (191, 6, 'Xuất bán', -0.035, '2026-11-23 16:47:00', NULL, 36, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (192, 1, 'Xuất bán', -0.02, '2026-11-23 16:47:00', NULL, 36, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (193, 1, 'Xuất bán', -0.041, '2026-11-23 18:21:00', NULL, 37, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (194, 3, 'Xuất bán', -0.0225, '2026-11-23 18:21:00', NULL, 37, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (195, 6, 'Xuất bán', -0.013, '2026-11-23 18:21:00', NULL, 37, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (196, 14, 'Nhập kho', 20, '2026-11-24 08:10:00', 6, NULL, 'Nhập kho theo phiếu nhập'),
  (197, 15, 'Nhập kho', 10, '2026-11-24 08:10:00', 6, NULL, 'Nhập kho theo phiếu nhập'),
  (198, 1, 'Xuất bán', -0.06, '2026-11-24 13:00:00', NULL, 38, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (199, 3, 'Xuất bán', -0.09, '2026-11-24 13:00:00', NULL, 38, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (200, 12, 'Xuất bán', -0.39, '2026-11-24 13:00:00', NULL, 38, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (201, 6, 'Xuất bán', -0.0195, '2026-11-24 13:00:00', NULL, 38, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (202, 10, 'Xuất bán', -0.016, '2026-11-24 14:33:00', NULL, 39, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (203, 4, 'Xuất bán', -0.36, '2026-11-24 14:33:00', NULL, 39, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (204, 6, 'Xuất bán', -0.02, '2026-11-24 14:33:00', NULL, 39, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (205, 1, 'Xuất bán', -0.078, '2026-11-24 15:23:00', NULL, 40, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (206, 3, 'Xuất bán', -0.117, '2026-11-24 15:23:00', NULL, 40, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (207, 9, 'Xuất bán', -0.01, '2026-11-24 20:37:00', NULL, 41, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (208, 4, 'Xuất bán', -0.495, '2026-11-24 20:37:00', NULL, 41, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (209, 6, 'Xuất bán', -0.025, '2026-11-24 20:37:00', NULL, 41, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (210, 10, 'Xuất bán', -0.008, '2026-11-24 20:37:00', NULL, 41, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (211, 2, 'Xuất bán', -0.0234, '2026-11-24 20:37:00', NULL, 41, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (212, 4, 'Nhập kho', 15, '2026-11-25 09:00:00', 7, NULL, 'Nhập kho theo phiếu nhập'),
  (213, 6, 'Nhập kho', 5, '2026-11-25 09:00:00', 7, NULL, 'Nhập kho theo phiếu nhập'),
  (214, 5, 'Nhập kho', 2, '2026-11-25 09:00:00', 7, NULL, 'Nhập kho theo phiếu nhập'),
  (215, 1, 'Xuất bán', -0.032, '2026-11-25 09:08:00', NULL, 42, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (216, 4, 'Xuất bán', -0.16, '2026-11-25 09:08:00', NULL, 42, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (217, 5, 'Xuất bán', -0.03, '2026-11-25 09:08:00', NULL, 42, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (218, 6, 'Xuất bán', -0.0395, '2026-11-25 09:08:00', NULL, 42, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (219, 12, 'Xuất bán', -0.39, '2026-11-25 09:08:00', NULL, 42, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (220, 3, 'Xuất bán', -0.03, '2026-11-25 09:08:00', NULL, 42, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (221, 1, 'Xuất bán', -0.03, '2026-11-25 10:47:00', NULL, 43, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (222, 3, 'Xuất bán', -0.045, '2026-11-25 10:47:00', NULL, 43, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (223, 15, 'Xuất bán', -1, '2026-11-25 10:47:00', NULL, 43, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (224, 1, 'Hoàn kho', 0.03, '2026-11-25 10:58:00', NULL, 43, 'Hoàn kho do hủy hóa đơn'),
  (225, 3, 'Hoàn kho', 0.045, '2026-11-25 10:58:00', NULL, 43, 'Hoàn kho do hủy hóa đơn'),
  (226, 15, 'Hoàn kho', 1, '2026-11-25 10:58:00', NULL, 43, 'Hoàn kho do hủy hóa đơn'),
  (227, 1, 'Xuất bán', -0.092, '2026-11-25 12:45:00', NULL, 44, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (228, 3, 'Xuất bán', -0.078, '2026-11-25 12:45:00', NULL, 44, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (229, 6, 'Xuất bán', -0.02, '2026-11-25 12:45:00', NULL, 44, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (230, 15, 'Xuất bán', -1, '2026-11-25 15:23:00', NULL, 45, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (231, 1, 'Xuất bán', -0.03, '2026-11-25 15:23:00', NULL, 45, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (232, 6, 'Xuất bán', -0.015, '2026-11-25 15:23:00', NULL, 45, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (233, 14, 'Xuất bán', -1, '2026-11-25 16:36:00', NULL, 46, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (234, 1, 'Xuất bán', -0.064, '2026-11-25 16:36:00', NULL, 46, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (235, 3, 'Xuất bán', -0.06, '2026-11-25 16:36:00', NULL, 46, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (236, 4, 'Xuất bán', -0.12, '2026-11-25 16:36:00', NULL, 46, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (237, 6, 'Xuất bán', -0.02, '2026-11-25 16:36:00', NULL, 46, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (238, 10, 'Xuất bán', -0.008, '2026-11-25 18:05:00', NULL, 47, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (239, 4, 'Xuất bán', -0.336, '2026-11-25 18:05:00', NULL, 47, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (240, 6, 'Xuất bán', -0.0295, '2026-11-25 18:05:00', NULL, 47, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (241, 9, 'Xuất bán', -0.013, '2026-11-25 18:05:00', NULL, 47, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (242, 2, 'Xuất bán', -0.054, '2026-11-26 11:15:00', NULL, 48, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (243, 4, 'Xuất bán', -0.45, '2026-11-26 11:15:00', NULL, 48, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (244, 8, 'Xuất bán', -0.008, '2026-11-26 11:15:00', NULL, 48, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (245, 7, 'Xuất bán', -0.03, '2026-11-26 11:15:00', NULL, 48, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (246, 12, 'Xuất bán', -0.05, '2026-11-26 11:15:00', NULL, 48, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (247, 6, 'Xuất bán', -0.015, '2026-11-26 11:15:00', NULL, 48, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (248, 15, 'Xuất bán', -1, '2026-11-26 13:45:00', NULL, 49, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (249, 1, 'Xuất bán', -0.012, '2026-11-26 13:45:00', NULL, 49, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (250, 3, 'Xuất bán', -0.03, '2026-11-26 13:45:00', NULL, 49, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (251, 4, 'Xuất bán', -0.06, '2026-11-26 13:45:00', NULL, 49, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (252, 15, 'Xuất bán', -1, '2026-11-26 16:22:00', NULL, 50, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (253, 1, 'Xuất bán', -0.015, '2026-11-26 16:22:00', NULL, 50, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (254, 3, 'Xuất bán', -0.0225, '2026-11-26 16:22:00', NULL, 50, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (255, 2, 'Xuất bán', -0.0234, '2026-11-26 17:19:00', NULL, 51, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (256, 4, 'Xuất bán', -0.195, '2026-11-26 17:19:00', NULL, 51, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (257, 8, 'Xuất bán', -0.008, '2026-11-26 17:19:00', NULL, 51, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (258, 7, 'Xuất bán', -0.03, '2026-11-26 17:19:00', NULL, 51, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (259, 12, 'Xuất bán', -0.05, '2026-11-26 17:19:00', NULL, 51, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (260, 6, 'Xuất bán', -0.015, '2026-11-26 17:19:00', NULL, 51, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (261, 11, 'Xuất bán', -0.02, '2026-11-26 20:31:00', NULL, 52, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (262, 4, 'Xuất bán', -0.1, '2026-11-26 20:31:00', NULL, 52, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (263, 5, 'Xuất bán', -0.03, '2026-11-26 20:31:00', NULL, 52, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (264, 6, 'Xuất bán', -0.035, '2026-11-26 20:31:00', NULL, 52, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (265, 8, 'Xuất bán', -0.008, '2026-11-26 20:31:00', NULL, 52, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (266, 7, 'Xuất bán', -0.03, '2026-11-26 20:31:00', NULL, 52, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (267, 12, 'Xuất bán', -0.05, '2026-11-26 20:31:00', NULL, 52, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (268, 15, 'Xuất bán', -1, '2026-11-26 20:31:00', NULL, 52, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (269, 2, 'Xuất bán', -0.0315, '2026-11-27 11:15:00', NULL, 53, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (270, 4, 'Xuất bán', -0.2625, '2026-11-27 11:15:00', NULL, 53, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (271, 2, 'Xuất bán', -0.0135, '2026-11-27 12:56:00', NULL, 54, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (272, 4, 'Xuất bán', -0.4725, '2026-11-27 12:56:00', NULL, 54, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (273, 10, 'Xuất bán', -0.016, '2026-11-27 12:56:00', NULL, 54, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (274, 6, 'Xuất bán', -0.02, '2026-11-27 12:56:00', NULL, 54, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (275, 1, 'Xuất bán', -0.072, '2026-11-27 13:41:00', NULL, 55, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (276, 6, 'Xuất bán', -0.061, '2026-11-27 13:41:00', NULL, 55, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (277, 2, 'Xuất bán', -0.0135, '2026-11-27 13:41:00', NULL, 55, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (278, 4, 'Xuất bán', -0.2125, '2026-11-27 13:41:00', NULL, 55, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (279, 5, 'Xuất bán', -0.03, '2026-11-27 13:41:00', NULL, 55, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (280, 12, 'Xuất bán', -0.3, '2026-11-27 13:41:00', NULL, 55, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (281, 10, 'Xuất bán', -0.0104, '2026-11-27 14:54:00', NULL, 56, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (282, 4, 'Xuất bán', -0.234, '2026-11-27 14:54:00', NULL, 56, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (283, 6, 'Xuất bán', -0.013, '2026-11-27 14:54:00', NULL, 56, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (284, 1, 'Xuất bán', -0.035, '2026-11-27 17:35:00', NULL, 57, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (285, 3, 'Xuất bán', -0.0525, '2026-11-27 17:35:00', NULL, 57, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (286, 14, 'Xuất bán', -1, '2026-11-27 17:35:00', NULL, 57, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (287, 10, 'Xuất bán', -0.0104, '2026-11-27 19:06:00', NULL, 58, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (288, 4, 'Xuất bán', -0.234, '2026-11-27 19:06:00', NULL, 58, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (289, 6, 'Xuất bán', -0.013, '2026-11-27 19:06:00', NULL, 58, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (290, 10, 'Xuất bán', -0.008, '2026-11-28 08:15:00', NULL, 59, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (291, 4, 'Xuất bán', -0.18, '2026-11-28 08:15:00', NULL, 59, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (292, 6, 'Xuất bán', -0.01, '2026-11-28 08:15:00', NULL, 59, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (293, 1, 'Xuất bán', -0.015, '2026-11-28 08:15:00', NULL, 59, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (294, 3, 'Xuất bán', -0.0225, '2026-11-28 08:15:00', NULL, 59, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (295, 2, 'Xuất bán', -0.0135, '2026-11-28 10:32:00', NULL, 60, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (296, 9, 'Xuất bán', -0.01, '2026-11-28 10:32:00', NULL, 60, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (297, 4, 'Xuất bán', -0.12, '2026-11-28 10:32:00', NULL, 60, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (298, 6, 'Xuất bán', -0.015, '2026-11-28 10:32:00', NULL, 60, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (299, 1, 'Xuất bán', -0.026, '2026-11-28 16:43:00', NULL, 61, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (300, 3, 'Xuất bán', -0.039, '2026-11-28 16:43:00', NULL, 61, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (301, 2, 'Xuất bán', -0.018, '2026-11-28 16:43:00', NULL, 61, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (302, 4, 'Xuất bán', -0.15, '2026-11-28 16:43:00', NULL, 61, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (303, 14, 'Xuất bán', -2, '2026-11-28 16:43:00', NULL, 61, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (304, 1, 'Hoàn kho', 0.026, '2026-11-28 16:52:00', NULL, 61, 'Hoàn kho do đổi món'),
  (305, 3, 'Hoàn kho', 0.039, '2026-11-28 16:52:00', NULL, 61, 'Hoàn kho do đổi món'),
  (306, 1, 'Xuất bán', -0.0156, '2026-11-28 16:52:00', NULL, 61, 'Trừ kho món thay thế'),
  (307, 3, 'Xuất bán', -0.039, '2026-11-28 16:52:00', NULL, 61, 'Trừ kho món thay thế'),
  (308, 4, 'Xuất bán', -0.078, '2026-11-28 16:52:00', NULL, 61, 'Trừ kho món thay thế'),
  (309, 8, 'Xuất bán', -0.0208, '2026-11-28 16:58:00', NULL, 62, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (310, 7, 'Xuất bán', -0.078, '2026-11-28 16:58:00', NULL, 62, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (311, 12, 'Xuất bán', -0.52, '2026-11-28 16:58:00', NULL, 62, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (312, 6, 'Xuất bán', -0.0785, '2026-11-28 16:58:00', NULL, 62, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (313, 15, 'Xuất bán', -3, '2026-11-28 16:58:00', NULL, 62, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (314, 1, 'Xuất bán', -0.04, '2026-11-28 16:58:00', NULL, 62, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (315, 10, 'Xuất bán', -0.008, '2026-11-28 17:13:00', NULL, 63, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (316, 4, 'Xuất bán', -0.31, '2026-11-28 17:13:00', NULL, 63, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (317, 6, 'Xuất bán', -0.086, '2026-11-28 17:13:00', NULL, 63, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (318, 11, 'Xuất bán', -0.026, '2026-11-28 17:13:00', NULL, 63, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (319, 5, 'Xuất bán', -0.039, '2026-11-28 17:13:00', NULL, 63, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (320, 13, 'Xuất bán', -0.12, '2026-11-28 17:13:00', NULL, 63, 'Trừ kho theo định mức khi xác nhận hóa đơn'),
  (321, 10, 'Hoàn kho', 0.008, '2026-11-28 17:18:00', NULL, 63, 'Hoàn kho do trả món'),
  (322, 4, 'Hoàn kho', 0.18, '2026-11-28 17:18:00', NULL, 63, 'Hoàn kho do trả món'),
  (323, 6, 'Hoàn kho', 0.01, '2026-11-28 17:18:00', NULL, 63, 'Hoàn kho do trả món'),
  (324, 16, 'Nhập kho', 10, '2026-11-26 09:00:00', 8, NULL, 'Nhập kho theo phiếu nhập'),
  (325, 17, 'Nhập kho', 4, '2026-11-26 09:00:00', 8, NULL, 'Nhập kho theo phiếu nhập'),
  (326, 18, 'Nhập kho', 2, '2026-11-26 09:00:00', 8, NULL, 'Nhập kho theo phiếu nhập'),
  (327, 19, 'Nhập kho', 4, '2026-11-26 09:00:00', 8, NULL, 'Nhập kho theo phiếu nhập'),
  (328, 20, 'Nhập kho', 5, '2026-11-26 09:00:00', 8, NULL, 'Nhập kho theo phiếu nhập'),
  (329, 21, 'Nhập kho', 15, '2026-11-26 09:00:00', 8, NULL, 'Nhập kho theo phiếu nhập'),
  (330, 22, 'Nhập kho', 120, '2026-11-26 09:00:00', 8, NULL, 'Nhập kho theo phiếu nhập'),
  (331, 23, 'Nhập kho', 3, '2026-11-26 09:00:00', 8, NULL, 'Nhập kho theo phiếu nhập');


-- =====================================================================
--  TRIGGER (MySQL) – ràng buộc nghiệp vụ không diễn đạt được bằng CHECK
--  Tạo SAU khi nạp dữ liệu mẫu để không cản trở việc INSERT hàng loạt.
-- =====================================================================
DELIMITER $$

-- UC05/UC06: không cho hai phiếu đặt 'Đã đặt' trùng khung giờ trên cùng một bàn
CREATE TRIGGER trg_PhieuDatBan_bi BEFORE INSERT ON PhieuDatBan
FOR EACH ROW
BEGIN
  IF NEW.trang_thai = 'Đã đặt' AND EXISTS (
       SELECT 1 FROM PhieuDatBan p
       WHERE p.ma_ban = NEW.ma_ban AND p.trang_thai = 'Đã đặt'
         AND p.thoi_gian_den < NEW.thoi_gian_het AND p.thoi_gian_het > NEW.thoi_gian_den) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Bàn đã có phiếu đặt trùng khung giờ';
  END IF;
END$$

CREATE TRIGGER trg_PhieuDatBan_bu BEFORE UPDATE ON PhieuDatBan
FOR EACH ROW
BEGIN
  IF OLD.trang_thai IN ('Đã sử dụng','Đã hủy') AND NEW.trang_thai <> OLD.trang_thai THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Phiếu đặt đã sử dụng hoặc đã hủy, không được thay đổi trạng thái';
  END IF;
  IF NEW.trang_thai = 'Đã đặt' AND EXISTS (
       SELECT 1 FROM PhieuDatBan p
       WHERE p.ma_ban = NEW.ma_ban AND p.trang_thai = 'Đã đặt' AND p.ma_phieu <> NEW.ma_phieu
         AND p.thoi_gian_den < NEW.thoi_gian_het AND p.thoi_gian_het > NEW.thoi_gian_den) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Bàn đã có phiếu đặt trùng khung giờ';
  END IF;
END$$

-- UC01 H2: hóa đơn đã thanh toán hoặc đã hủy là trạng thái cuối, không được đổi nữa
CREATE TRIGGER trg_HoaDon_bu BEFORE UPDATE ON HoaDon
FOR EACH ROW
BEGIN
  IF OLD.trang_thai IN ('Đã thanh toán','Đã hủy') AND NEW.trang_thai <> OLD.trang_thai THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Hóa đơn đã thanh toán hoặc đã hủy, không thể đổi trạng thái';
  END IF;
END$$

DELIMITER ;
