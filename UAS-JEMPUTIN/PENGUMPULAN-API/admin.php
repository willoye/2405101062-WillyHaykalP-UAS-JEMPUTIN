<?php
require __DIR__ . '/helpers.php';

$d = input();
$me = requireRole('admin');
$id = (int) ($d['id'] ?? 0);

function target(int $id): array
{
    $u = q('SELECT * FROM users WHERE id = ?', [$id])->fetch();
    if (!$u) fail('Pengguna tidak ditemukan.', 404);
    return $u;
}

db()->beginTransaction();

switch ($_GET['action'] ?? '') {
    case 'user_save':
        $old = $id ? target($id) : null;
        $a = validateAccount($d, $id ?: null);
        $status = text($d, 'status', 20);
        if (!in_array($status, ['aktif', 'menunggu', 'nonaktif'], true)) fail('Status tidak dikenal.');
        $pw = (string) ($d['password'] ?? '');
        if (!$old) {
            insertUser($a, checkPassword($pw), $status);
            break;
        }
        if ($id === (int) $me['id'] && ($a['role'] !== 'admin' || $status !== 'aktif')) {
            fail('Anda tidak bisa mencabut akses admin akun sendiri.');
        }
        if ($status !== 'aktif' || $a['role'] !== $old['role']) cancelActiveOrders($id);
        q('UPDATE users SET nama = ?, email = ?, hp = ?, role = ?, status = ?, jenis = ?, kendaraan = ?, plat = ? WHERE id = ?',
            [$a['nama'], $a['email'], $a['hp'], $a['role'], $status, $a['jenis'], $a['kendaraan'], $a['plat'], $id]);
        if ($status !== 'aktif') q('UPDATE users SET online = 0 WHERE id = ?', [$id]);
        if ($pw !== '') q('UPDATE users SET password = ? WHERE id = ?', [checkPassword($pw), $id]);
        break;

    case 'user_status':
        target($id);
        $status = text($d, 'status', 20);
        if (!in_array($status, ['aktif', 'nonaktif'], true)) fail('Status tidak dikenal.');
        if ($id === (int) $me['id']) fail('Anda tidak bisa mengubah status akun sendiri.');
        if ($status !== 'aktif') cancelActiveOrders($id);
        q('UPDATE users SET status = ?, online = 0 WHERE id = ?', [$status, $id]);
        break;

    case 'user_delete':
        target($id);
        if ($id === (int) $me['id']) fail('Anda tidak bisa menghapus akun sendiri.');
        cancelActiveOrders($id);
        q('DELETE FROM users WHERE id = ?', [$id]);
        break;

    case 'tarif_save':
        foreach (['motor', 'mobil'] as $k) {
            $t = $d['tarif'][$k] ?? [];
            foreach (['dasar', 'perKm'] as $f) {
                if (!isset($t[$f]) || !is_numeric($t[$f]) || $t[$f] < 0 || $t[$f] > 1000000) fail('Tarif harus berupa angka 0 sampai 1.000.000.');
            }
            q('UPDATE tarif SET dasar = ?, per_km = ? WHERE kode = ?', [(int) $t['dasar'], (int) $t['perKm'], $k]);
        }
        break;

    default:
        fail('Aksi tidak dikenal.', 404);
}

db()->commit();
respond();
