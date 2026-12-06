# Konfigurasi SMTP APSSI BolaID

## Supabase Auth

1. Buka **Project Settings → Authentication → SMTP Settings** (atau **Authentication → SMTP Settings**, tergantung tampilan Dashboard).
2. Aktifkan **Enable Custom SMTP**.
3. Isi **Sender email** dan **Sender name** dengan alamat/domain resmi, misalnya `noreply@domain-anda.com` dan `APSSI BolaID`.
4. Masukkan host SMTP dari penyedia hosting, port `465` untuk SSL/TLS atau `587` untuk STARTTLS, username, dan password mailbox.
5. Simpan pengaturan. Untuk pengiriman produksi, periksa juga batas pengiriman di Authentication → Rate Limits.

Gunakan mailbox yang memang diizinkan oleh penyedia hosting. Nama host, port, user, dan password harus mengikuti panel hosting; jangan menyalin contoh sebagai kredensial nyata.

## Email Transaksional Aplikasi

Tambahkan konfigurasi berikut ke environment server aplikasi (`.env` lokal atau secret environment deployment). Jangan memakai prefix `VITE_` dan jangan memasukkan kredensial ke browser.

```dotenv
SMTP_HOST=mail.domain-anda.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=noreply@domain-anda.com
SMTP_PASS=isi-dari-panel-hosting
SMTP_FROM_NAME=APSSI BolaID
SMTP_FROM_EMAIL=noreply@domain-anda.com
APP_URL=https://apssi.id
```

Untuk port `587`, gunakan `SMTP_SECURE=false`; koneksi akan meminta STARTTLS. Pengaturan `SMTP_DKIM_DOMAIN`, `SMTP_DKIM_SELECTOR`, dan `SMTP_DKIM_PRIVATE_KEY` bersifat opsional dan hanya diisi jika Anda mengelola kunci DKIM signing sendiri. Nodemailer akan menandatangani pesan dengan DKIM jika ketiganya tersedia.

SPF bukan header email dan tidak dapat ditambahkan oleh aplikasi. Tambahkan record SPF dan DKIM DNS yang diberikan penyedia hosting, serta kebijakan DMARC, pada DNS domain pengirim. Jangan membuat header DKIM secara manual. Pastikan juga fitur tracking/rewriting tautan email dimatikan untuk email autentikasi Supabase agar tautan konfirmasi tetap valid.

## Uji Koneksi

Jalankan dari root repository menggunakan Bun:

```bash
bun run scripts/test-smtp.ts alamat-uji@example.com
```

Skrip memeriksa environment, memverifikasi handshake SMTP, lalu mengirim contoh email konfirmasi bermerek. Tautan contoh mengarah ke halaman autentikasi aplikasi dan bukan token konfirmasi yang valid. Jika email tidak tiba, cek folder spam, log server, record DNS SPF/DKIM/DMARC, dan batas pengiriman provider.

## Template Auth Supabase

Di **Authentication → Email Templates**, gunakan `supabaseConfirmSignupTemplate` dari `src/lib/email-templates.ts` untuk Confirm signup dan `supabaseResetPasswordTemplate` untuk Reset password. Kedua template menggunakan `{{ .ConfirmationURL }}` sesuai variabel Go template Supabase. Tautan reset kata sandi diberi keterangan masa berlaku 60 menit; sesuaikan masa berlaku token di konfigurasi Auth bila nilai project berbeda.