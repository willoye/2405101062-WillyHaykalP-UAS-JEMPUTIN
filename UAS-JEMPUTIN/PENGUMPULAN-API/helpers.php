<?php
require_once __DIR__ . '/../config/database.php';

date_default_timezone_set('Asia/Jakarta');
ini_set('display_errors', '0');

const ST_CARI    = 'Mencari pengemudi';
const ST_JEMPUT  = 'Pengemudi menuju lokasi';
const ST_JALAN   = 'Dalam perjalanan';
const ST_SELESAI = 'Selesai';
const ST_BATAL   = 'Dibatalkan';
const PAYMENTS   = ['Tunai', 'E-Wallet (simulasi)', 'Transfer Bank (simulasi)'];

session_name('JEMPUTINSESS');
session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'path' => '/']);
session_start();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(array $data = [], int $code = 200): void
{
    http_response_code($code);
    echo json_encode(['ok' => $code < 400] + $data, JSON_UNESCAPED_UNICODE);
    exit;
}

function fail(string $message, int $code = 422, array $extra = []): void
{
    if (function_exists('db')) {
        try { if (db()->inTransaction()) db()->rollBack(); } catch (Throwable $e) { /* koneksi gagal */ }
    }
    respond(['error' => $message] + $extra, $code);
}

set_exception_handler(function (Throwable $e) {
    error_log('[jemputin] ' . $e->getMessage());
    fail('Terjadi kesalahan di server. Pastikan MySQL aktif dan database jemputin sudah diimpor.', 500);
});

/** Menjalankan query dengan prepared statement. */
function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}

/** Data JSON dari permintaan POST. Header khusus mencegah form dari situs lain (CSRF). */
function input(): array
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Metode tidak diizinkan.', 405);
    if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'jemputin') fail('Permintaan ditolak.', 403);
    $data = json_decode(file_get_contents('php://input'), true);
    return is_array($data) ? $data : [];
}

function text(array $d, string $key, int $max = 150): string
{
    $v = $d[$key] ?? '';
    return is_scalar($v) ? mb_substr(trim((string) $v), 0, $max) : '';
}

/** User yang sedang login (dibaca ulang dari database), atau null. */
function currentUser(): ?array
{
    if (empty($_SESSION['uid'])) return null;
    $u = q('SELECT * FROM users WHERE id = ?', [$_SESSION['uid']])->fetch();
    if (!$u || $u['status'] !== 'aktif') {
        $_SESSION = [];
        return null;
    }
    return $u;
}

function requireRole(string ...$roles): array
{
    $u = currentUser();
    if (!$u) fail('Sesi berakhir. Silakan login lagi.', 401);
    if ($roles && !in_array($u['role'], $roles, true)) fail('Anda tidak punya hak akses.', 403);
    return $u;
}

function orderCode(int $id): string
{
    return 'ORD-' . str_pad((string) $id, 4, '0', STR_PAD_LEFT);
}

function orderId(array $d): int
{
    return (int) preg_replace('/\D/', '', text($d, 'id', 20));
}

function userJson(array $u): array
{
    $out = [
        'id' => (int) $u['id'], 'nama' => $u['nama'], 'email' => $u['email'], 'hp' => $u['hp'],
        'role' => $u['role'], 'status' => $u['status'],
    ];
    if ($u['role'] === 'pengemudi') {
        $avg = q('SELECT AVG(rating) FROM orders WHERE driver_id = ? AND rating IS NOT NULL', [$u['id']])->fetchColumn();
        $out += [
            'online' => (bool) $u['online'], 'jenis' => $u['jenis'], 'kendaraan' => $u['kendaraan'],
            'plat' => $u['plat'], 'rating' => round((float) ($avg ?: $u['rating']), 1),
        ];
    }
    return $out;
}

function orderJson(array $o): array
{
    $place = fn(string $p) => [
        'nama' => $o[$p . '_nama'], 'alamat' => $o[$p . '_alamat'],
        'lat' => (float) $o[$p . '_lat'], 'lng' => (float) $o[$p . '_lng'],
    ];
    return [
        'id' => orderCode((int) $o['id']),
        'userId' => $o['user_id'] === null ? null : (int) $o['user_id'],
        'driverId' => $o['driver_id'] === null ? null : (int) $o['driver_id'],
        'pickup' => $place('pickup'), 'dest' => $place('dest'),
        'service' => $o['service'], 'km' => (float) $o['km'], 'fare' => (int) $o['fare'],
        'tarifDasar' => (int) $o['tarif_dasar'],
        'schedule' => $o['schedule_at'] ? date('c', strtotime($o['schedule_at'])) : 'Sekarang',
        'payment' => $o['payment'], 'status' => $o['status'],
        'createdAt' => date('c', strtotime($o['created_at'])),
        'rating' => $o['rating'] === null ? null : (int) $o['rating'], 'review' => $o['review'],
    ];
}

function tarifJson(): array
{
    $out = [];
    foreach (q('SELECT * FROM tarif ORDER BY kode')->fetchAll() as $t) {
        $out[$t['kode']] = [
            'nama' => $t['nama'], 'dasar' => (int) $t['dasar'], 'perKm' => (int) $t['per_km'],
            'eta' => (int) $t['eta'], 'kapasitas' => $t['kapasitas'],
        ];
    }
    return $out;
}

/** Jarak garis lurus x 1,3 (perkiraan jalan berkelok), minimal 1 km. Sama dengan rumus di script.js. */
function distanceKm(array $a, array $b): float
{
    $dLat = deg2rad($b['lat'] - $a['lat']);
    $dLng = deg2rad($b['lng'] - $a['lng']);
    $h = sin($dLat / 2) ** 2 + cos(deg2rad($a['lat'])) * cos(deg2rad($b['lat'])) * sin($dLng / 2) ** 2;
    return max(1.0, round(2 * 6371 * asin(sqrt($h)) * 1.3, 1));
}

/** Pengemudi aktif, online, sesuai jenis, dan tidak sedang membawa pesanan. */
function availableDrivers(string $service): array
{
    return q(
        "SELECT * FROM users WHERE role = 'pengemudi' AND status = 'aktif' AND online = 1 AND jenis = ?
         AND id NOT IN (SELECT driver_id FROM orders WHERE driver_id IS NOT NULL AND status IN (?, ?))
         ORDER BY id",
        [$service, ST_JEMPUT, ST_JALAN]
    )->fetchAll();
}

function cancelActiveOrders(int $userId): void
{
    q('UPDATE orders SET status = ?, fare = 0 WHERE (user_id = ? OR driver_id = ?) AND status IN (?, ?, ?)',
        [ST_BATAL, $userId, $userId, ST_CARI, ST_JEMPUT, ST_JALAN]);
}

/** Validasi data akun, dipakai registrasi dan panel admin. */
function validateAccount(array $d, ?int $exceptId = null): array
{
    $a = [
        'nama' => text($d, 'nama', 100), 'email' => strtolower(text($d, 'email', 150)), 'hp' => text($d, 'hp', 20),
        'role' => text($d, 'role', 20), 'jenis' => null, 'kendaraan' => null, 'plat' => null,
    ];
    if (mb_strlen($a['nama']) < 3) fail('Nama minimal 3 karakter.', 422, ['field' => 'nama']);
    if (!filter_var($a['email'], FILTER_VALIDATE_EMAIL)) fail('Format email tidak valid.', 422, ['field' => 'email']);
    if (q('SELECT id FROM users WHERE email = ? AND id <> ?', [$a['email'], $exceptId ?? 0])->fetch()) {
        fail('Email sudah terdaftar.', 422, ['field' => 'email']);
    }
    if (!preg_match('/^\d{9,15}$/', $a['hp'])) fail('Nomor HP 9-15 digit angka.', 422, ['field' => 'hp']);
    if (!in_array($a['role'], ['pelanggan', 'pengemudi', 'admin'], true)) fail('Peran tidak dikenal.');
    if ($a['role'] === 'pengemudi') {
        $a['jenis'] = text($d, 'jenis', 10);
        $a['kendaraan'] = text($d, 'kendaraan', 60);
        $a['plat'] = strtoupper(text($d, 'plat', 15));
        if (!in_array($a['jenis'], ['motor', 'mobil'], true)) fail('Jenis kendaraan tidak dikenal.');
        if ($a['kendaraan'] === '') fail('Isi tipe kendaraan.', 422, ['field' => 'kendaraan']);
        if ($a['plat'] === '') fail('Isi plat nomor.', 422, ['field' => 'plat']);
    }
    return $a;
}

function checkPassword(string $pw): string
{
    if (strlen($pw) < 6) fail('Kata sandi minimal 6 karakter.', 422, ['field' => 'password']);
    return password_hash($pw, PASSWORD_DEFAULT);
}

function insertUser(array $a, string $hash, string $status): void
{
    q('INSERT INTO users (nama, email, hp, password, role, status, online, jenis, kendaraan, plat, rating, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 5, ?)',
        [$a['nama'], $a['email'], $a['hp'], $hash, $a['role'], $status, $a['jenis'], $a['kendaraan'], $a['plat'], date('Y-m-d H:i:s')]);
}
