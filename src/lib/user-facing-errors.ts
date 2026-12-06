export type AccessErrorKind = "forbidden" | "unauthorized" | "user-not-found";

type ErrorDetails = {
  code?: unknown;
  message?: unknown;
  status?: unknown;
  statusCode?: unknown;
};

export function classifyAccessError(error: unknown): AccessErrorKind | null {
  const details =
    error && typeof error === "object" ? (error as ErrorDetails) : { message: String(error) };
  const status = Number(details.status ?? details.statusCode);
  const code = typeof details.code === "string" ? details.code.toLowerCase().replaceAll("-", "_") : "";
  const message =
    typeof details.message === "string"
      ? details.message.toLowerCase()
      : error instanceof Error
        ? error.message.toLowerCase()
        : "";

  if (
    status === 403 ||
    code === "forbidden" ||
    message.includes("forbidden") ||
    message.includes("permission denied") ||
    message.includes("akses ditolak")
  ) {
    return "forbidden";
  }

  if (
    code === "user_not_found" ||
    code === "account_not_found" ||
    /\b(user|account|pengguna|akun)\b.*\b(not found|does not exist|tidak ditemukan)\b/.test(message)
  ) {
    return "user-not-found";
  }

  if (status === 401 || code === "unauthorized" || message.includes("unauthorized")) {
    return "unauthorized";
  }

  return null;
}

export function accessErrorMessage(kind: AccessErrorKind): string {
  if (kind === "forbidden") {
    return "Akses ditolak (403). Akun ini belum memiliki izin untuk halaman tersebut.";
  }
  if (kind === "unauthorized") {
    return "Sesi masuk tidak valid atau telah berakhir. Masuk kembali untuk melanjutkan.";
  }
  return "Akun tidak ditemukan. Periksa email Anda atau buat akun BolaID baru.";
}

export function authCallbackErrorMessage(errorCode?: string, description?: string): string {
  const code = errorCode?.toLowerCase().replaceAll("-", "_") ?? "";
  const details = `${code} ${description ?? ""}`.toLowerCase();
  const accessError = classifyAccessError({ code, message: details });
  if (accessError) return accessErrorMessage(accessError);

  if (
    code === "otp_expired" ||
    code === "email_expired" ||
    details.includes("email link is invalid") ||
    details.includes("link has expired") ||
    details.includes("token has expired")
  ) {
    return "Tautan email tidak valid atau sudah kedaluwarsa. Minta tautan konfirmasi atau reset yang baru.";
  }

  if (code === "access_denied" || code === "invalid_request") {
    return "Konfirmasi atau proses masuk tidak berhasil. Periksa tautan email lalu coba lagi.";
  }

  return "Sesi callback tidak dapat diverifikasi. Masuk kembali atau mulai pendaftaran akun.";
}