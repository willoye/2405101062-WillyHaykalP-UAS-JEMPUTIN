<?php
require __DIR__ . '/helpers.php';

$d = input();
$me = requireRole('pelanggan');
$id = orderId($d);
$o = q('SELECT * FROM orders WHERE id = ? AND user_id = ?', [$id, $me['id']])->fetch();
if (!$o) fail('Pesanan tidak ditemukan.', 404);

$action = $_GET['action'] ?? '';
if ($action === 'send') {
    $msg = text($d, 'text', 500);
    if ($msg === '') fail('Pesan kosong.');
    if (!in_array($o['status'], [ST_JEMPUT, ST_JALAN], true)) fail('Chat hanya tersedia saat perjalanan aktif.', 409);
    $sql = 'INSERT INTO chats (order_id, sender, message, created_at) VALUES (?, ?, ?, ?)';
    q($sql, [$id, 'me', $msg, date('Y-m-d H:i:s')]);
    if (DEMO_MODE) { // balasan pengemudi disimulasikan
        $replies = ['Baik, saya segera sampai.', 'Siap, mohon ditunggu ya.', 'Saya sudah dekat dari lokasi jemput.', 'Oke, terima kasih infonya.'];
        q($sql, [$id, 'them', $replies[array_rand($replies)], date('Y-m-d H:i:s')]);
    }
} elseif ($action !== 'list') {
    fail('Aksi tidak dikenal.', 404);
}

$rows = q('SELECT sender, message FROM chats WHERE order_id = ? ORDER BY id', [$id])->fetchAll();
respond(['messages' => array_map(fn($r) => ['from' => $r['sender'], 'text' => $r['message']], $rows)]);
