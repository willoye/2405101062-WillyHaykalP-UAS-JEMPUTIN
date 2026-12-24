# 2405101062-WillyHaykalP-UAS-JEMPUTIN
# Pengumpulan UAS Pemrograman Web Dasar

## Identitas Mahasiswa

- Nama: Willy Haykal P.
- NIM: 2405101062
- Kelas: 5D
- Program Studi: S1 Informatika
- Mata Kuliah: Pemrograman Web Dasar
- Tahun Akademik: 2026/2027 (Semester Ganjil)

## Deskripsi Aplikasi

**JEMPUTIN** adalah website pemesanan ojek online dan antar-jemput dengan slogan
*"Tinggal Pesan, Kami Jemput."* Aplikasi ini merupakan lanjutan dari prototipe UTS (`uts/`).
Data yang sebelumnya disimpan di `localStorage` kini disimpan di database MySQL dan diakses
melalui API PHP. Aplikasi memiliki tiga peran: pelanggan, pengemudi, dan admin.

## Teknologi yang Digunakan

- Frontend: HTML5, CSS3, JavaScript (tanpa framework), Leaflet 1.9.4, OpenStreetMap
- Backend: PHP Native (PDO)
- Database: MySQL / MariaDB
- Tools: Visual Studio Code, XAMPP, phpMyAdmin

## Fitur yang Diimplementasikan

1. **Autentikasi**: login semua peran, registrasi pelanggan dan pengemudi, logout, dan hak akses
   per peran. Pengemudi baru harus disetujui admin.
2. **Pemesanan**: pilih lokasi jemput dan tujuan di peta, layanan motor atau mobil, jadwal, dan
   metode pembayaran. Jarak dan tarif dihitung di server.
3. **Perjalanan**: status pesanan, pembatalan, chat, serta rating dan ulasan.
4. **Riwayat dan profil**: riwayat pesanan, ubah profil, dan ganti kata sandi.
5. **Dashboard pengemudi**: status online/offline, terima pesanan, ubah status perjalanan,
   dan pendapatan.
6. **Dashboard admin**: statistik, pengelolaan pengguna, pesanan, dan tarif.
7. **Keamanan**: hash kata sandi, prepared statement, cookie sesi `HttpOnly`, dan transaksi
   database untuk mencegah pesanan ganda.

Pembayaran, panggilan telepon, balasan chat, dan penugasan otomatis pengemudi masih simulasi.

## Struktur Folder

```
├── README.md
├── uas/
│   ├── *.html            # halaman pelanggan, pengemudi, dan admin
│   ├── api/              # auth, orders, profile, admin, chat, state, helpers
│   ├── config/           # database.php (koneksi database)
│   ├── css/              # style.css
│   ├── database/         # database.sql
│   ├── js/               # script.js
│   └── screenshots/      # screenshot hasil implementasi
└── uts/                  # prototipe frontend (UTS)
```

## Cara Instalasi dan Menjalankan Aplikasi

1. Clone repository GitHub.
2. Salin folder `uas` ke `C:\xampp\htdocs\`, lalu ubah namanya menjadi `jemputin`.
3. Jalankan **Apache** dan **MySQL** melalui XAMPP Control Panel.
4. Buka `http://localhost/phpmyadmin`.
5. Pilih tab **Import**, pilih file `database/database.sql`, lalu klik **Import/Go**.
   Database `jemputin` dibuat otomatis. Perhatian: import ulang akan menghapus data lama.
6. Jika user atau password MySQL berbeda, sesuaikan `config/database.php`.
7. Buka `http://localhost/jemputin/login.html`. Jangan memakai Live Server karena tidak
   menjalankan PHP. Peta membutuhkan koneksi internet.

### Akun Demo

| Peran | Email | Kata sandi |
|---|---|---|
| Pelanggan | willy@jemputin.com | user123 |
| Pengemudi (motor) | budi@jemputin.com | driver123 |
| Pengemudi (mobil) | andi@jemputin.com | driver123 |
| Admin | admin@jemputin.com | admin123 |

Untuk mencoba pelanggan dan pengemudi sekaligus, gunakan jendela Incognito atau browser kedua.

## Database

- DBMS: MySQL / MariaDB
- Versi Database: bawaan XAMPP
- Nama Database: `jemputin`
- File Database: `uas/database/database.sql`
- Tabel: `users`, `tarif`, `orders`, `chats`

## Screenshot Hasil Implementasi

Seluruh screenshot hasil implementasi aplikasi
tersedia di folder `uas/screenshots/`.

## Referensi

- Dokumentasi PHP: https://www.php.net/manual/id/
- Dokumentasi MySQL: https://dev.mysql.com/doc/
- MDN Web Docs: https://developer.mozilla.org
- Leaflet: https://leafletjs.com
- OpenStreetMap: https://www.openstreetmap.org
