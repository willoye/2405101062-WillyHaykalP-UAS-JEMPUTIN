<?php
require __DIR__ . '/helpers.php';

$d = input();
$me = requireRole();

switch ($_GET['action'] ?? '') {
    case 'update':
        $nama = text($d, 'nama', 100);
        $hp = text($d, 'hp', 20);
        if (mb_strlen($nama) < 3) fail('Nama minimal 3 karakter.', 422, ['field' => 'nama']);
        if (!preg_match('/^\d{9,15}$/', $hp)) fail('Nomor HP 9-15 digit angka.', 422, ['field' => 'hp']);
        q('UPDATE users SET nama = ?, hp = ? WHERE id = ?', [$nama, $hp, $me['id']]);
        respond();

    case 'password':
        if (!password_verify((string) ($d['old'] ?? ''), $me['password'])) fail('Kata sandi lama salah.', 422, ['field' => 'old']);
        $hash = checkPassword((string) ($d['new'] ?? ''));
        q('UPDATE users SET password = ? WHERE id = ?', [$hash, $me['id']]);
        session_regenerate_id(true);
        respond();

    case 'online':
        if ($me['role'] !== 'pengemudi') fail('Anda tidak punya hak akses.', 403);
        q('UPDATE users SET online = ? WHERE id = ?', [empty($d['online']) ? 0 : 1, $me['id']]);
        respond();

    default:
        fail('Aksi tidak dikenal.', 404);
}
