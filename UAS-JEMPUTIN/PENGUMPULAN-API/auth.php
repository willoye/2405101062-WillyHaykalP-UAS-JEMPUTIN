<?php
require __DIR__ . '/helpers.php';

$d = input();

switch ($_GET['action'] ?? '') {
    case 'login':
        $u = q('SELECT * FROM users WHERE email = ?', [strtolower(text($d, 'email'))])->fetch();
        if (!$u || !password_verify((string) ($d['password'] ?? ''), $u['password'])) {
            fail('Login gagal. Email atau kata sandi salah.');
        }
        if ($u['status'] === 'menunggu') fail('Akun pengemudi Anda masih menunggu persetujuan admin.');
        if ($u['status'] !== 'aktif') fail('Akun Anda dinonaktifkan. Hubungi admin.');
        session_regenerate_id(true);
        $_SESSION['uid'] = (int) $u['id'];
        respond(['user' => userJson($u)]);

    case 'register':
        if (!in_array($d['role'] ?? '', ['pelanggan', 'pengemudi'], true)) fail('Peran tidak diizinkan.', 403);
        $a = validateAccount($d);
        $hash = checkPassword((string) ($d['password'] ?? ''));
        insertUser($a, $hash, $a['role'] === 'pengemudi' ? 'menunggu' : 'aktif');
        respond();

    case 'logout':
        $_SESSION = [];
        session_destroy();
        respond();

    default:
        fail('Aksi tidak dikenal.', 404);
}
