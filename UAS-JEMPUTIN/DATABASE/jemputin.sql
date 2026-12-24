-- JEMPUTIN: struktur database dan data demo (MySQL / MariaDB)
-- Impor lewat phpMyAdmin (tab Import). PERHATIAN: tabel lama di database jemputin akan dibuat ulang.

CREATE DATABASE IF NOT EXISTS jemputin CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE jemputin;

DROP TABLE IF EXISTS chats;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS tarif;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nama       VARCHAR(100) NOT NULL,
  email      VARCHAR(150) NOT NULL UNIQUE,
  hp         VARCHAR(20)  NOT NULL,
  password   VARCHAR(255) NOT NULL,
  role       ENUM('pelanggan','pengemudi','admin') NOT NULL DEFAULT 'pelanggan',
  status     ENUM('aktif','menunggu','nonaktif') NOT NULL DEFAULT 'aktif',
  online     TINYINT(1) NOT NULL DEFAULT 0,
  jenis      ENUM('motor','mobil') NULL,
  kendaraan  VARCHAR(60) NULL,
  plat       VARCHAR(15) NULL,
  rating     DECIMAL(2,1) NOT NULL DEFAULT 5.0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE tarif (
  kode      ENUM('motor','mobil') PRIMARY KEY,
  nama      VARCHAR(50) NOT NULL,
  dasar     INT UNSIGNED NOT NULL,
  per_km    INT UNSIGNED NOT NULL,
  eta       TINYINT UNSIGNED NOT NULL,
  kapasitas VARCHAR(30) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE orders (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id       INT UNSIGNED NULL,
  driver_id     INT UNSIGNED NULL,
  pickup_nama   VARCHAR(80)  NOT NULL,
  pickup_alamat VARCHAR(200) NOT NULL,
  pickup_lat    DECIMAL(10,7) NOT NULL,
  pickup_lng    DECIMAL(10,7) NOT NULL,
  dest_nama     VARCHAR(80)  NOT NULL,
  dest_alamat   VARCHAR(200) NOT NULL,
  dest_lat      DECIMAL(10,7) NOT NULL,
  dest_lng      DECIMAL(10,7) NOT NULL,
  service       ENUM('motor','mobil') NOT NULL,
  km            DECIMAL(7,1) NOT NULL,
  tarif_dasar   INT UNSIGNED NOT NULL,
  fare          INT UNSIGNED NOT NULL,
  schedule_at   DATETIME NULL,
  payment       VARCHAR(40) NOT NULL,
  status        ENUM('Mencari pengemudi','Pengemudi menuju lokasi','Dalam perjalanan','Selesai','Dibatalkan') NOT NULL,
  rating        TINYINT UNSIGNED NULL,
  review        VARCHAR(500) NOT NULL DEFAULT '',
  created_at    DATETIME NOT NULL,
  INDEX idx_status (status, service),
  FOREIGN KEY (user_id)   REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (driver_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE chats (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id   INT UNSIGNED NOT NULL,
  sender     ENUM('me','them') NOT NULL,
  message    VARCHAR(500) NOT NULL,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Kata sandi disimpan sebagai hash bcrypt (password_hash PHP)
INSERT INTO users (id, nama, email, hp, password, role, status, online, jenis, kendaraan, plat, rating) VALUES
(1, 'Admin Jemputin', 'admin@jemputin.com', '081100000000', '$2y$10$x2ca7P4t9/W7TZ69elmd1uewO5lil5kU0yCtpqRLk68Uy/v6zS1ga', 'admin', 'aktif', 0, NULL, NULL, NULL, 5.0),
(2, 'Budi Santoso', 'budi@jemputin.com', '081211111111', '$2y$10$xkfRnZ7tS4yi/6p6ARX8Bu9i2d4JVlm4KxFR5a5mgNCuQyaLnHrPu', 'pengemudi', 'aktif', 1, 'motor', 'Honda Vario', 'AB 1234 CD', 4.9),
(3, 'Andi Wijaya', 'andi@jemputin.com', '081222222222', '$2y$10$qENR5QyhH545cXzCQb18wuh.LRSWWPHRrQLsNwV5J1GKEYsQkixDa', 'pengemudi', 'aktif', 1, 'mobil', 'Toyota Avanza', 'AB 5678 EF', 4.8),
(4, 'Willy Haykal P', 'willy@jemputin.com', '081234567890', '$2y$10$dQ7MrzlJsQJ/I8za/tmbduCZO8OFIq4Py2./ZMl7/erBbH2onRsmu', 'pelanggan', 'aktif', 0, NULL, NULL, NULL, 5.0);

INSERT INTO tarif (kode, nama, dasar, per_km, eta, kapasitas) VALUES
('motor', 'JemputMotor', 5000, 2000, 3, '1 penumpang'),
('mobil', 'JemputMobil', 8000, 4000, 6, '4 penumpang');

INSERT INTO orders (user_id, driver_id, pickup_nama, pickup_alamat, pickup_lat, pickup_lng, dest_nama, dest_alamat, dest_lat, dest_lng, service, km, tarif_dasar, fare, payment, status, rating, review, created_at) VALUES
(4, 2, 'Kost Mawar', 'Jl. Melati No. 12', -7.7830, 110.3670, 'Kampus Universitas', 'Jl. Pendidikan No. 1', -7.7713, 110.3775, 'motor', 2.3, 5000, 9500, 'Tunai', 'Selesai', 5, '', DATE_SUB(CURDATE(), INTERVAL 5 DAY) + INTERVAL 7 HOUR),
(4, 3, 'Kampus Universitas', 'Jl. Pendidikan No. 1', -7.7713, 110.3775, 'Stasiun Kota', 'Jl. Stasiun No. 5', -7.7893, 110.3636, 'mobil', 3.3, 8000, 21000, 'Tunai', 'Selesai', 5, '', DATE_SUB(CURDATE(), INTERVAL 3 DAY) + INTERVAL 16 HOUR),
(4, 2, 'Kost Mawar', 'Jl. Melati No. 12', -7.7830, 110.3670, 'Mall Central', 'Jl. Raya Utama No. 20', -7.7829, 110.4009, 'motor', 4.9, 5000, 15000, 'Tunai', 'Selesai', 4, '', DATE_SUB(CURDATE(), INTERVAL 2 DAY) + INTERVAL 19 HOUR),
(4, NULL, 'Kampus Universitas', 'Jl. Pendidikan No. 1', -7.7713, 110.3775, 'Kost Mawar', 'Jl. Melati No. 12', -7.7830, 110.3670, 'motor', 2.3, 5000, 0, 'Tunai', 'Dibatalkan', NULL, '', DATE_SUB(CURDATE(), INTERVAL 1 DAY) + INTERVAL 12 HOUR);
