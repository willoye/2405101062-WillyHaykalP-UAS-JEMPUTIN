<?php
// Konfigurasi koneksi MySQL (nilai bawaan XAMPP). Sesuaikan jika berbeda.
const DB_HOST = '127.0.0.1';
const DB_PORT = 3306;
const DB_NAME = 'jemputin';
const DB_USER = 'root';
const DB_PASS = '';

// true = fitur simulasi aktif (tugas otomatis pengemudi dan tombol "status berikutnya")
const DEMO_MODE = true;

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $dsn = 'mysql:host=' . DB_HOST . ';port=' . DB_PORT . ';dbname=' . DB_NAME . ';charset=utf8mb4';
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
        // setiap query dalam transaksi membaca data terbaru (cegah pesanan/pengemudi ganda)
        $pdo->exec('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED');
    }
    return $pdo;
}
