import type { EligibleReferee, VerifiedClubDirectoryEntry } from "@/lib/association";
import type { ActiveSanction } from "@/lib/discipline";

function escapeCsvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  return `"${text.replaceAll('"', '""').replace(/\r?\n/g, " ")}"`;
}

function buildCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(","));
  return `\uFEFF${lines.join("\r\n")}`;
}

export function exportClubsDirectoryCsv(clubs: VerifiedClubDirectoryEntry[]): string {
  return buildCsv(
    ["Nama SSB", "Kota/Kabupaten", "Nomor Registrasi", "Kontak", "WhatsApp", "Status Legal"],
    clubs.map((club) => [club.name, club.city, club.registration_number, club.contact_name, club.contact_phone, club.legal_status]),
  );
}

export function exportRefereesDirectoryCsv(referees: EligibleReferee[]): string {
  return buildCsv(
    ["Nama Wasit", "Kode Wasit", "Lisensi", "Wilayah", "Tanggal Kedaluwarsa"],
    referees.map((referee) => [referee.referee_name, referee.referee_id_code, referee.license_level, referee.region, referee.expiry_date]),
  );
}

export function exportTournamentsMonitoringCsv(tournaments: any[]): string {
  return buildCsv(
    ["Nama Turnamen", "Status", "Tanggal Mulai", "Tanggal Selesai", "Status Sanction", "Nomor Sanction", "Wewenang Wasit"],
    tournaments.map((tournament) => [
      tournament.name,
      tournament.status,
      tournament.start_date,
      tournament.end_date,
      tournament.sanction_status,
      tournament.sanction_number,
      tournament.referee_assignment_authority,
    ]),
  );
}

export function exportActiveSanctionsCsv(sanctions: ActiveSanction[]): string {
  return buildCsv(
    ["Nama Target", "Tipe Target", "Nomor SK", "Kategori Pelanggaran", "Jenis Sanksi", "Tanggal Mulai", "Tanggal Berakhir", "Alasan"],
    sanctions
      .filter((sanction) => sanction.status === "active")
      .map((sanction) => [
        sanction.target_name,
        sanction.target_type,
        sanction.sk_decision_number,
        sanction.violation_category,
        sanction.sanction_type,
        sanction.start_date,
        sanction.end_date,
        sanction.reason,
      ]),
  );
}

export function downloadCsvReport(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
