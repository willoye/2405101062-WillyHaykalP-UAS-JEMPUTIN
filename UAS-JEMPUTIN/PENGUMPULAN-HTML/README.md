# JEMPUTIN - Backend PHP dan MySQL

Lanjutan dari prototipe UTS (`../uts/`). Data yang dulu disimpan di `localStorage` kini disimpan
di database MySQL dan diakses lewat API PHP.

## Cara Menjalankan (XAMPP)

1. Buka **XAMPP Control Panel**, jalankan **Apache** dan **MySQL**.
2. Salin folder `uas` ke `C:\xampp\htdocs\`, lalu ubah namanya menjadi `jemputin`.
3. Buka `http://localhost/phpmyadmin`, pilih tab **Import**, pilih `database/jemputin.sql`, klik **Import/Go**.
4. Buka `http://localhost/jemputin/login.html`.

Jangan memakai Live Server karena Live Server tidak menjalankan PHP.
Jika user/kata sandi MySQL berbeda, ubah `config/database.php`.

## Akun Demo

| Peran | Email | Kata sandi |
|---|---|---|
| Pelanggan | willy@jemputin.com | user123 |
| Pengemudi (motor) | budi@jemputin.com | driver123 |
| Pengemudi (mobil) | andi@jemputin.com | driver123 |
| Admin | admin@jemputin.com | admin123 |

Sesi login memakai cookie, jadi dua tab di browser yang sama berbagi satu akun. Untuk demo
pelanggan dan pengemudi sekaligus, pakai jendela **Incognito** atau browser kedua.

## Struktur

| Berkas | Isi |
|---|---|
| `database/jemputin.sql` | Struktur tabel dan data demo |
| `config/database.php` | Koneksi PDO dan saklar `DEMO_MODE` |
| `api/helpers.php` | Sesi, respons JSON, validasi, fungsi bersama |
| `api/auth.php` | `login`, `register`, `logout` |
| `api/state.php` | Data sesuai peran user yang login (GET) |
| `api/orders.php` | `create`, `accept`, `auto_assign`, `advance`, `cancel`, `rate`, `delete` |
| `api/profile.php` | `update`, `password`, `online` |
| `api/chat.php` | `list`, `send` |
| `api/admin.php` | `user_save`, `user_status`, `user_delete`, `tarif_save` |
| `js/script.js` | Frontend, memanggil API dengan `fetch()` |

Aksi dipilih lewat parameter, contoh `api/orders.php?action=create`. Selain `state.php`,
semua endpoint memakai POST berformat JSON.

## Database

| Tabel | Isi | Relasi |
|---|---|---|
| `users` | Pelanggan, pengemudi, admin | - |
| `tarif` | Tarif motor dan mobil | - |
| `orders` | Pesanan dan rating | `user_id`, `driver_id` ke `users` |
| `chats` | Pesan chat per pesanan | `order_id` ke `orders` |

## Keamanan

- Kata sandi disimpan sebagai hash (`password_hash` / `password_verify`).
- Semua input masuk ke query lewat prepared statement (PDO).
- Hak akses diperiksa di server untuk setiap aksi.
- Jarak dan tarif dihitung di server.
- Cookie sesi `HttpOnly` dan `SameSite=Lax`; ID sesi diganti saat login.
- Transaksi dan penguncian baris mencegah satu pesanan diambil dua pengemudi.
- Folder `config/` dan `database/` ditutup lewat `.htaccess`.

## Masih Simulasi

Pembayaran, panggilan telepon, balasan chat, penugasan otomatis setelah 8 detik, dan tombol
"Simulasikan status berikutnya". Dua fitur terakhir bisa dimatikan dengan `DEMO_MODE = false`.
