<?php
require __DIR__ . '/helpers.php';

$d = input();
$action = $_GET['action'] ?? '';
$me = requireRole();

function place(array $d, string $key): array
{
    $p = is_array($d[$key] ?? null) ? $d[$key] : [];
    $lat = $p['lat'] ?? null;
    $lng = $p['lng'] ?? null;
    if (!is_numeric($lat) || !is_numeric($lng) || abs((float) $lat) > 90 || abs((float) $lng) > 180 || text($p, 'nama', 80) === '') {
        fail('Lokasi tidak valid.');
    }
    return ['nama' => text($p, 'nama', 80), 'alamat' => text($p, 'alamat', 200), 'lat' => (float) $lat, 'lng' => (float) $lng];
}

/** Mengambil pesanan dan menguncinya sampai transaksi selesai. */
function lockOrder(int $id): array
{
    $o = q('SELECT * FROM orders WHERE id = ? FOR UPDATE', [$id])->fetch();
    if (!$o) fail('Pesanan tidak ditemukan.', 404);
    return $o;
}

function assertOwner(array $o, array $me, string $column): void
{
    if ((int) $o[$column] !== (int) $me['id']) fail('Pesanan ini bukan milik Anda.', 403);
}

function assignDriver(int $orderId, int $driverId, string $service): void
{
    q('SELECT id FROM users WHERE id = ? FOR UPDATE', [$driverId]);
    foreach (availableDrivers($service) as $drv) {
        if ((int) $drv['id'] === $driverId) {
            q('UPDATE orders SET driver_id = ?, status = ? WHERE id = ?', [$driverId, ST_JEMPUT, $orderId]);
            return;
        }
    }
    fail('Anda sedang offline atau masih punya pesanan berjalan.', 409);
}

db()->beginTransaction();
$result = [];

switch ($action) {
    case 'create':
        if ($me['role'] !== 'pelanggan') fail('Hanya pelanggan yang bisa memesan.', 403);
        $pickup = place($d, 'pickup');
        $dest = place($d, 'dest');
        if ($pickup['lat'] === $dest['lat'] && $pickup['lng'] === $dest['lng']) fail('Lokasi jemput dan tujuan tidak boleh sama.');
        $service = text($d, 'service', 10);
        $tarif = tarifJson();
        if (!isset($tarif[$service])) fail('Layanan tidak dikenal.');
        $payment = text($d, 'payment', 40);
        if (!in_array($payment, PAYMENTS, true)) fail('Metode pembayaran tidak dikenal.');

        $schedule = null;
        if (text($d, 'schedule', 40) !== 'Sekarang') {
            $t = strtotime(text($d, 'schedule', 40));
            if (!$t || $t <= time()) fail('Pilih jadwal di waktu yang akan datang.');
            $schedule = date('Y-m-d H:i:s', $t);
        }

        q('SELECT id FROM users WHERE id = ? FOR UPDATE', [$me['id']]); // cegah pesanan ganda
        if (q('SELECT id FROM orders WHERE user_id = ? AND status IN (?, ?, ?)', [$me['id'], ST_CARI, ST_JEMPUT, ST_JALAN])->fetch()) {
            fail('Masih ada pesanan aktif. Selesaikan atau batalkan dulu.', 409);
        }
        if ($schedule === null && !availableDrivers($service)) {
            fail('Belum ada pengemudi ' . $service . ' yang tersedia saat ini.', 409);
        }

        // jarak dan tarif SELALU dihitung server, bukan dikirim dari browser
        $km = distanceKm($pickup, $dest);
        $fare = (int) (round(($tarif[$service]['dasar'] + $tarif[$service]['perKm'] * $km) / 500) * 500);
        q('INSERT INTO orders (user_id, pickup_nama, pickup_alamat, pickup_lat, pickup_lng, dest_nama, dest_alamat, dest_lat, dest_lng,
             service, km, tarif_dasar, fare, schedule_at, payment, status, review, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$me['id'], $pickup['nama'], $pickup['alamat'], $pickup['lat'], $pickup['lng'],
             $dest['nama'], $dest['alamat'], $dest['lat'], $dest['lng'],
             $service, $km, $tarif[$service]['dasar'], $fare, $schedule, $payment, ST_CARI, '', date('Y-m-d H:i:s')]);
        $result = ['id' => orderCode((int) db()->lastInsertId())];
        break;

    case 'accept':
        if ($me['role'] !== 'pengemudi') fail('Hanya pengemudi yang bisa menerima pesanan.', 403);
        $o = lockOrder(orderId($d));
        if ($o['status'] !== ST_CARI || $o['service'] !== $me['jenis']) fail('Pesanan sudah tidak tersedia.', 409);
        assignDriver((int) $o['id'], (int) $me['id'], $o['service']);
        break;

    case 'auto_assign': // simulasi: tugaskan pengemudi setelah 8 detik
        if (!DEMO_MODE) fail('Mode demo dimatikan.', 403);
        $o = lockOrder(orderId($d));
        assertOwner($o, $me, 'user_id');
        if ($o['status'] === ST_CARI && time() - strtotime($o['created_at']) >= 8) {
            $av = availableDrivers($o['service']);
            if ($av) assignDriver((int) $o['id'], (int) $av[0]['id'], $o['service']);
        }
        break;

    case 'advance':
        $o = lockOrder(orderId($d));
        if ($me['role'] === 'pengemudi') {
            assertOwner($o, $me, 'driver_id');
        } else {
            if (!DEMO_MODE) fail('Mode demo dimatikan.', 403);
            assertOwner($o, $me, 'user_id');
        }
        $next = [ST_JEMPUT => ST_JALAN, ST_JALAN => ST_SELESAI];
        // "from" mencegah klik ganda melompati satu status
        if (!isset($next[$o['status']]) || text($d, 'from', 40) !== $o['status']) fail('Status pesanan sudah berubah.', 409);
        q('UPDATE orders SET status = ? WHERE id = ?', [$next[$o['status']], $o['id']]);
        break;

    case 'cancel':
        $o = lockOrder(orderId($d));
        if ($me['role'] === 'admin') {
            $allowed = [ST_CARI, ST_JEMPUT, ST_JALAN];
        } else {
            assertOwner($o, $me, 'user_id');
            $allowed = [ST_CARI, ST_JEMPUT];
        }
        $from = text($d, 'from', 40);
        if (!in_array($o['status'], $allowed, true) || ($from !== '' && $from !== $o['status'])) {
            fail('Pesanan tidak bisa dibatalkan pada status ini.', 409);
        }
        q('UPDATE orders SET status = ?, fare = 0 WHERE id = ?', [ST_BATAL, $o['id']]);
        break;

    case 'rate':
        $o = lockOrder(orderId($d));
        assertOwner($o, $me, 'user_id');
        $rating = (int) ($d['rating'] ?? 0);
        if ($rating < 1 || $rating > 5) fail('Pilih jumlah bintang dulu.');
        if ($o['status'] !== ST_SELESAI || $o['rating'] !== null) fail('Pesanan ini tidak bisa diberi rating.', 409);
        q('UPDATE orders SET rating = ?, review = ? WHERE id = ?', [$rating, text($d, 'review', 500), $o['id']]);
        break;

    case 'delete':
        if ($me['role'] !== 'admin') fail('Anda tidak punya hak akses.', 403);
        q('DELETE FROM orders WHERE id = ?', [orderId($d)]);
        break;

    default:
        fail('Aksi tidak dikenal.', 404);
}

db()->commit();
respond($result);
