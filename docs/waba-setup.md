# Pengaturan WhatsApp Business OTP

## Meta Business Platform

1. Masuk ke Meta for Developers dan buat App bertipe **Business**.
2. Tambahkan produk **WhatsApp**, lalu buka **WhatsApp → API Setup**.
3. Hubungkan WhatsApp Business Account APSSI dan daftarkan nomor bisnis pengirim. Selesaikan verifikasi bisnis dan nomor sesuai instruksi Meta.
4. Catat **Phone Number ID** dan **WhatsApp Business Account ID (WABA ID)**. Endpoint pengiriman memakai Phone Number ID; WABA ID hanya untuk konfigurasi/pengelolaan akun.
5. Buat template pesan kategori **AUTHENTICATION** bernama `apssi_auth_otp`, gunakan bahasa `id`, dan tambahkan tombol **Copy Code**. Pastikan template disetujui sebelum mengirim ke pengguna produksi.
6. Buat System User di Business Settings, berikan aset WhatsApp yang diperlukan, lalu terbitkan token server-side dengan izin `whatsapp_business_messaging`. Gunakan token produksi yang dikelola aman dan atur rotasi sebelum kedaluwarsa.

## Environment Server

Atur nilai berikut hanya pada secret environment server (`.env` lokal atau secret deployment). Jangan memakai prefix `VITE_`, mengekspos token ke browser, atau memasukkan nilai rahasia ke Git.

```dotenv
SUPABASE_URL=https://project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=server-only-service-role-key
WHATSAPP_OTP_SECRET=minimum-32-random-bytes-from-a-secret-manager
META_WABA_PHONE_NUMBER_ID=123456789012345
META_WABA_BUSINESS_ACCOUNT_ID=123456789012345
META_WABA_ACCESS_TOKEN=server-only-system-user-token
META_WABA_OTP_TEMPLATE_NAME=apssi_auth_otp
META_WABA_OTP_TEMPLATE_LANG=id
WHATSAPP_AUTH_REDIRECT_URL=https://apssi.id/auth/callback
META_WABA_ENVIRONMENT=production
META_WABA_ALLOW_TEXT_FALLBACK=false
```

`WHATSAPP_AUTH_REDIRECT_URL` harus HTTPS dan URL-nya harus masuk daftar **Authentication → URL Configuration → Redirect URLs** di Supabase. Link magic login baru dibuat setelah OTP benar untuk nomor yang sudah terverifikasi; aplikasi klien harus langsung menavigasi pengguna ke `actionLink` yang dikembalikan.

Fallback teks biasa dibatasi ke `META_WABA_ENVIRONMENT=development` atau `sandbox` dan harus diaktifkan eksplisit dengan `META_WABA_ALLOW_TEXT_FALLBACK=true`. Jangan aktifkan fallback ini pada produksi. Untuk uji sandbox, nomor penerima harus ditambahkan ke daftar penerima uji Meta.

## Migrasi dan Pembersihan

Terapkan `supabase/migrations/20261215000000_whatsapp_waba_otp_system.sql` melalui alur migrasi project. Padanan Drizzle tercatat di `drizzle/migrations/0052_whatsapp_waba_otp_system.sql`. Tabel OTP tidak dapat dibaca/ditulis dari klien; seluruh RPC OTP hanya dapat dipanggil service role. Jangan memberi grant `anon` atau `authenticated` ke tabel atau fungsi tersebut.

Migrasi menjadwalkan penghapusan setiap jam jika ekstensi `pg_cron` sudah aktif. Jika belum, aktifkan ekstensi tersebut lalu jadwalkan `public.cleanup_expired_phone_otps()`; fungsi hanya menghapus catatan berumur lebih dari 24 jam.

Cooldown 60 detik dan batas 4 permintaan/nomor/jam dikunci atomik di PostgreSQL, dan kode berlaku 5 menit dengan maksimum 3 percobaan. Untuk produksi publik, tambahkan CAPTCHA/WAF atau pembatasan tingkat IP di edge sebagai pertahanan tambahan terhadap penyalahgunaan lintas banyak nomor.

## Uji Lokal

Pastikan kredensial WABA ada pada environment lokal, lalu jalankan:

```bash
bun run scripts/test-waba.ts 0812-3456-7890
```

Skrip akan mengirim OTP uji nyata ke WhatsApp tujuan. Kode tidak dicetak ke terminal. Jalankan hanya dengan nomor pengembang yang diizinkan pada sandbox atau nomor uji yang memang Anda kendalikan.