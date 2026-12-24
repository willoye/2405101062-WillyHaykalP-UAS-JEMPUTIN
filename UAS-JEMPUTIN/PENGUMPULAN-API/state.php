<?php
// Mengirim data yang boleh dilihat oleh user yang sedang login.
require __DIR__ . '/helpers.php';

$me = currentUser();
session_write_close(); // hanya membaca, agar permintaan lain tidak menunggu

$orders = [];
$users = [];
if ($me) {
    if ($me['role'] === 'admin') {
        $orders = q('SELECT * FROM orders ORDER BY id')->fetchAll();
        $users = q('SELECT * FROM users ORDER BY id')->fetchAll();
    } else {
        if ($me['role'] === 'pelanggan') {
            $orders = q('SELECT * FROM orders WHERE user_id = ? ORDER BY id', [$me['id']])->fetchAll();
        } else {
            // pesanan masuk hanya dikirim jika pengemudi online
            $sql = 'SELECT * FROM orders WHERE driver_id = ?';
            $params = [$me['id']];
            if ($me['online']) {
                $sql .= ' OR (status = ? AND service = ?)';
                array_push($params, ST_CARI, $me['jenis']);
            }
            $orders = q($sql . ' ORDER BY id', $params)->fetchAll();
        }
        // hanya akun yang terlibat dalam pesanan di atas
        $ids = [(int) $me['id']];
        foreach ($orders as $o) {
            foreach (['user_id', 'driver_id'] as $k) {
                if ($o[$k] !== null) $ids[] = (int) $o[$k];
            }
        }
        $ids = array_values(array_unique($ids));
        $marks = implode(',', array_fill(0, count($ids), '?'));
        $users = q("SELECT * FROM users WHERE id IN ($marks)", $ids)->fetchAll();
    }
}

$list = [];
foreach ($users as $u) {
    $row = userJson($u);
    // kontak orang lain tidak dikirim ke pelanggan/pengemudi
    if ($me['role'] !== 'admin' && (int) $u['id'] !== (int) $me['id']) {
        unset($row['email'], $row['hp']);
    }
    $list[] = $row;
}

respond([
    'me' => $me ? (int) $me['id'] : null,
    'users' => $list,
    'orders' => array_map('orderJson', $orders),
    'tarif' => tarifJson(),
    'available' => ['motor' => count(availableDrivers('motor')), 'mobil' => count(availableDrivers('mobil'))],
    'demo' => DEMO_MODE,
]);
