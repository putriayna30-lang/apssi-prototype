import { supabase } from "@/integrations/supabase/client";

export type PrivateStorageBucket =
  | "payment-proofs"
  | "coach-documents"
  | "club-documents"
  | "apssi-documents";

const privateBuckets: PrivateStorageBucket[] = [
  "payment-proofs",
  "coach-documents",
  "club-documents",
  "apssi-documents",
];

function parseLegacyStorageUrl(bucket: PrivateStorageBucket, value: string): string | null {
  try {
    const url = new URL(value);
    const projectUrl = new URL(
      (supabase as unknown as { supabaseUrl: string }).supabaseUrl,
    );
    if (url.origin !== projectUrl.origin) return null;

    const prefix = /^\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/;
    const match = url.pathname.match(prefix);
    if (!match || decodeURIComponent(match[1] ?? "") !== bucket) return null;
    return decodeURIComponent(match[2] ?? "");
  } catch {
    return null;
  }
}

export function sanitizeStoragePath(path: string): string {
  if (typeof path !== "string") throw new Error("Path dokumen tidak valid.");

  const withoutLeadingSlashes = path.trim().replace(/^\/+/, "");
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(withoutLeadingSlashes);
  } catch {
    throw new Error("Path dokumen tidak valid.");
  }

  if (
    !decodedPath ||
    decodedPath.includes("..") ||
    /[\\%?#:\u0000-\u001f\u007f]/.test(decodedPath) ||
    !/^[A-Za-z0-9._ /-]+$/.test(decodedPath)
  ) {
    throw new Error("Path dokumen tidak valid.");
  }

  const segments = decodedPath.split("/");
  if (segments.some((segment) => !segment || segment === ".")) {
    throw new Error("Path dokumen tidak valid.");
  }
  return decodedPath;
}

function resolveStoragePath(bucket: PrivateStorageBucket, path: string): string {
  if (/^https?:\/\//i.test(path)) {
    const legacyPath = parseLegacyStorageUrl(bucket, path);
    if (!legacyPath) throw new Error("Tautan dokumen bukan berasal dari storage BolaID.");
    return sanitizeStoragePath(legacyPath);
  }
  return sanitizeStoragePath(path);
}

export function isStoragePath(value: string): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  return privateBuckets.some((bucket) => {
    try {
      resolveStoragePath(bucket, value.trim());
      return true;
    } catch {
      return false;
    }
  });
}

export async function getSecureSignedUrl(
  bucket: PrivateStorageBucket,
  path: string,
  expiresIn = 300,
): Promise<string> {
  const cleanPath = resolveStoragePath(bucket, path);
  if (!Number.isInteger(expiresIn) || expiresIn <= 0) {
    throw new Error("Masa berlaku tautan dokumen tidak valid.");
  }

  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(cleanPath, expiresIn);
  if (error) {
    if (error.message.toLowerCase().includes("not found")) {
      throw new Error("Dokumen tidak ditemukan atau aksesnya sudah dicabut.");
    }
    throw new Error("Dokumen gagal dibuka. Periksa hak akses Anda lalu coba lagi.");
  }
  if (!data?.signedUrl) throw new Error("Dokumen tidak ditemukan atau aksesnya sudah dicabut.");
  return data.signedUrl;
}