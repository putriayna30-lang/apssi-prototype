export type TransactionalEmail = {
  subject: string;
  html: string;
  text: string;
};

const escapeHtml = (value: string | number | undefined | null) =>
  String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character] ?? character;
  });

const emailShell = (title: string, preheader: string, body: string) => `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background:#f1f5f2;font-family:Arial,Helvetica,sans-serif;color:#17332a;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f1f5f2;padding:28px 12px;">
      <tr><td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #dce7df;border-radius:8px;overflow:hidden;">
          <tr><td style="background:#075c42;padding:22px 28px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
              <td style="color:#ffffff;font-size:20px;font-weight:700;line-height:1.2;">APSSI <span style="color:#8ce0b1;">BolaID</span></td>
              <td align="right"><span style="display:inline-block;border:1px solid #8ce0b1;border-radius:20px;padding:5px 10px;color:#d9f7e5;font-size:10px;font-weight:700;letter-spacing:1px;">RESMI</span></td>
            </tr></table>
          </td></tr>
          <tr><td style="padding:32px 28px 28px;">${body}</td></tr>
          <tr><td style="border-top:1px solid #e3ebe5;background:#f8faf8;padding:20px 28px;color:#5d7167;font-size:12px;line-height:1.6;">
            <strong style="color:#17332a;">APSSI BolaID</strong><br>
            Asosiasi Pelatih Sepak Bola Seluruh Indonesia<br>
            Pesan ini dikirim otomatis terkait akun atau aktivitas Anda. Mohon jangan membalas email ini.
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;

const emailButton = (
  label: string,
  url: string,
) => `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;"><tr><td bgcolor="#08734f" style="border-radius:5px;">
  <a href="${escapeHtml(url)}" style="display:inline-block;padding:13px 20px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;">${escapeHtml(label)}</a>
</td></tr></table>`;

const emailHeading = (
  title: string,
  description: string,
) => `<h1 style="margin:0 0 12px;color:#123d2e;font-size:24px;line-height:1.3;">${escapeHtml(title)}</h1>
<p style="margin:0;color:#52665c;font-size:15px;line-height:1.7;">${escapeHtml(description)}</p>`;

export const supabaseConfirmSignupTemplate = String.raw`<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#f1f5f2;font-family:Arial,Helvetica,sans-serif;color:#17332a;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="center">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background:#fff;border:1px solid #dce7df;border-radius:8px;overflow:hidden;">
<tr><td style="background:#075c42;padding:22px 28px;color:#fff;font-size:20px;font-weight:bold;">APSSI <span style="color:#8ce0b1;">BolaID</span><span style="float:right;border:1px solid #8ce0b1;border-radius:20px;padding:5px 10px;color:#d9f7e5;font-size:10px;letter-spacing:1px;">RESMI</span></td></tr>
<tr><td style="padding:32px 28px;"><h1 style="margin:0 0 12px;color:#123d2e;font-size:24px;line-height:1.3;">Selamat datang di BolaID</h1>
<p style="margin:0;color:#52665c;font-size:15px;line-height:1.7;">Terima kasih telah membuat akun. Konfirmasikan alamat email Anda untuk mengaktifkan akun sepak bola terintegrasi APSSI BolaID.</p>
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;"><tr><td bgcolor="#08734f" style="border-radius:5px;"><a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:13px 20px;color:#fff;text-decoration:none;font-size:14px;font-weight:bold;">Konfirmasi Email Saya</a></td></tr></table>
<p style="margin:0;color:#718177;font-size:13px;line-height:1.6;">Jika Anda tidak membuat akun ini, abaikan email ini.</p></td></tr>
<tr><td style="border-top:1px solid #e3ebe5;background:#f8faf8;padding:20px 28px;color:#5d7167;font-size:12px;line-height:1.6;"><strong style="color:#17332a;">APSSI BolaID</strong><br>Asosiasi Pelatih Sepak Bola Seluruh Indonesia</td></tr>
</table></td></tr></table></body></html>`;

export const supabaseResetPasswordTemplate = String.raw`<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#f1f5f2;font-family:Arial,Helvetica,sans-serif;color:#17332a;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="center">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background:#fff;border:1px solid #dce7df;border-radius:8px;overflow:hidden;">
<tr><td style="background:#075c42;padding:22px 28px;color:#fff;font-size:20px;font-weight:bold;">APSSI <span style="color:#8ce0b1;">BolaID</span><span style="float:right;border:1px solid #8ce0b1;border-radius:20px;padding:5px 10px;color:#d9f7e5;font-size:10px;letter-spacing:1px;">RESMI</span></td></tr>
<tr><td style="padding:32px 28px;"><h1 style="margin:0 0 12px;color:#123d2e;font-size:24px;line-height:1.3;">Atur ulang kata sandi</h1>
<p style="margin:0;color:#52665c;font-size:15px;line-height:1.7;">Kami menerima permintaan untuk mengatur ulang kata sandi akun BolaID Anda. Tautan ini berlaku selama 60 menit.</p>
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;"><tr><td bgcolor="#08734f" style="border-radius:5px;"><a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:13px 20px;color:#fff;text-decoration:none;font-size:14px;font-weight:bold;">Atur Ulang Kata Sandi</a></td></tr></table>
<p style="margin:0;color:#718177;font-size:13px;line-height:1.6;">Jika Anda tidak meminta perubahan ini, abaikan email ini. Kata sandi Anda tidak akan berubah.</p></td></tr>
<tr><td style="border-top:1px solid #e3ebe5;background:#f8faf8;padding:20px 28px;color:#5d7167;font-size:12px;line-height:1.6;"><strong style="color:#17332a;">APSSI BolaID</strong><br>Asosiasi Pelatih Sepak Bola Seluruh Indonesia</td></tr>
</table></td></tr></table></body></html>`;

export function renderSignupConfirmationPreview(confirmationUrl: string): TransactionalEmail {
  const html = emailShell(
    "Konfirmasi akun BolaID",
    "Aktifkan akun APSSI BolaID Anda.",
    `${emailHeading("Selamat datang di BolaID", "Contoh email konfirmasi akun APSSI BolaID. Tautan tombol ini hanya untuk pengujian tampilan.")}${emailButton("Konfirmasi Email Saya", confirmationUrl)}<p style="margin:0;color:#718177;font-size:13px;line-height:1.6;">Jika Anda tidak membuat akun ini, abaikan email ini.</p>`,
  );
  return {
    subject: "Konfirmasi akun APSSI BolaID",
    html,
    text: `Selamat datang di BolaID. Contoh email konfirmasi akun. Buka: ${confirmationUrl}`,
  };
}

export function renderKtaStatusEmail(input: {
  coachName: string;
  status: "approved" | "rejected";
  registrationNumber: string;
  validUntil?: string | undefined;
  chapterStatus?: string | undefined;
  rejectionReason?: string | undefined;
  nextSteps: string;
}): TransactionalEmail {
  const approved = input.status === "approved";
  const statusLabel = approved ? "Disetujui" : "Ditolak";
  const title = approved ? "KTA Pelatih disahkan" : "Pembaruan pengajuan KTA";
  const html = emailShell(
    title,
    `Status KTA Pelatih Anda: ${statusLabel}.`,
    `${emailHeading(`Halo ${input.coachName}`, `Pengajuan KTA Pelatih APSSI Anda telah ${statusLabel.toLowerCase()}.`)}
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0;background:#f3f8f4;border-left:4px solid ${approved ? "#08734f" : "#c44536"};"><tr><td style="padding:16px 18px;">
        <div style="color:#64766c;font-size:11px;font-weight:bold;letter-spacing:1px;">KARTU ANGGOTA PELATIH</div>
        <div style="margin-top:8px;color:#17332a;font-size:18px;font-weight:bold;">${escapeHtml(input.registrationNumber)}</div>
        <div style="margin-top:8px;font-size:13px;line-height:1.7;color:#52665c;">Status: <strong>${statusLabel}</strong><br>Masa berlaku: ${escapeHtml(input.validUntil || "Sesuai data KTA")}<br>Pengesahan DPD/DPC: ${escapeHtml(input.chapterStatus || statusLabel)}</div>
      </td></tr></table>
      ${input.rejectionReason ? `<p style="color:#52665c;font-size:14px;line-height:1.7;"><strong>Catatan:</strong> ${escapeHtml(input.rejectionReason)}</p>` : ""}
      <p style="margin:0;color:#52665c;font-size:14px;line-height:1.7;"><strong>Langkah selanjutnya:</strong> ${escapeHtml(input.nextSteps)}</p>`,
  );
  return {
    subject: `Status KTA Pelatih APSSI: ${statusLabel}`,
    html,
    text: `Halo ${input.coachName}. Status KTA Pelatih: ${statusLabel}. Nomor registrasi: ${input.registrationNumber}. Masa berlaku: ${input.validUntil || "Sesuai data KTA"}. Pengesahan DPD/DPC: ${input.chapterStatus || statusLabel}. ${input.rejectionReason ? `Catatan: ${input.rejectionReason}. ` : ""}Langkah selanjutnya: ${input.nextSteps}`,
  };
}

export function renderParentClaimApprovedEmail(input: {
  guardianName: string;
  childName: string;
  clubName: string;
}): TransactionalEmail {
  return {
    subject: "Profil pemain telah terhubung ke akun wali",
    html: emailShell(
      "Penautan profil anak disetujui",
      `${input.childName} telah resmi terhubung ke akun wali Anda.`,
      `${emailHeading(`Halo ${input.guardianName}`, "Permohonan penautan profil telah diverifikasi oleh admin SSB.")}
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0;background:#f3f8f4;border:1px solid #dce7df;"><tr><td style="padding:16px 18px;font-size:14px;line-height:1.8;color:#52665c;">Pemain: <strong style="color:#17332a;">${escapeHtml(input.childName)}</strong><br>SSB: <strong style="color:#17332a;">${escapeHtml(input.clubName)}</strong><br>Status: <strong style="color:#08734f;">Terhubung</strong></td></tr></table>
        <p style="margin:0;color:#52665c;font-size:14px;line-height:1.7;">Anda kini dapat melihat informasi pemain yang tersedia untuk wali melalui akun BolaID Anda.</p>`,
    ),
    text: `Halo ${input.guardianName}. ${input.childName} telah resmi terhubung ke akun wali Anda di ${input.clubName}. Admin SSB telah memverifikasi permohonan ini.`,
  };
}

export function renderSsbInvoiceEmail(input: {
  invoiceNumber: string;
  amount: number;
  items: Array<{ description: string; amount: number }>;
  paymentStatus: "paid" | "unpaid" | "partial";
  dueDate?: string;
}): TransactionalEmail {
  const statusLabels = { paid: "Lunas", unpaid: "Belum lunas", partial: "Dibayar sebagian" };
  const money = (amount: number) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(amount);
  const rows = input.items
    .map(
      (item) =>
        `<tr><td style="padding:9px 0;border-bottom:1px solid #e3ebe5;color:#52665c;font-size:13px;">${escapeHtml(item.description)}</td><td align="right" style="padding:9px 0;border-bottom:1px solid #e3ebe5;color:#17332a;font-size:13px;">${escapeHtml(money(item.amount))}</td></tr>`,
    )
    .join("");
  const html = emailShell(
    `Tagihan SSB ${input.invoiceNumber}`,
    `Invoice ${input.invoiceNumber}: ${statusLabels[input.paymentStatus]}.`,
    `${emailHeading("Kuitansi dan tagihan SSB", `Nomor invoice ${input.invoiceNumber}`)}
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0;">
        <tr><td style="padding:9px 0;color:#52665c;font-size:13px;">Nomor invoice</td><td align="right" style="color:#17332a;font-size:13px;font-weight:bold;">${escapeHtml(input.invoiceNumber)}</td></tr>
        ${rows}
        <tr><td style="padding:14px 0;color:#17332a;font-size:14px;font-weight:bold;">Total</td><td align="right" style="padding:14px 0;color:#17332a;font-size:14px;font-weight:bold;">${escapeHtml(money(input.amount))}</td></tr>
      </table>
      <p style="margin:0;color:#52665c;font-size:14px;line-height:1.7;">Status pembayaran: <strong>${statusLabels[input.paymentStatus]}</strong>${input.dueDate ? `<br>Jatuh tempo: ${escapeHtml(input.dueDate)}` : ""}</p>`,
  );
  const itemText = input.items
    .map((item) => `${item.description}: ${money(item.amount)}`)
    .join("\n");
  return {
    subject: `Invoice SSB ${input.invoiceNumber} · ${statusLabels[input.paymentStatus]}`,
    html,
    text: `Invoice ${input.invoiceNumber}\n${itemText}\nTotal: ${money(input.amount)}\nStatus: ${statusLabels[input.paymentStatus]}${input.dueDate ? `\nJatuh tempo: ${input.dueDate}` : ""}`,
  };
}
