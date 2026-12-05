import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Btn } from "@/components/kit";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { submitCoachLicense } from "@/lib/apssi";
import { coachLicenseLevels, type CoachLicenseLevel } from "@/lib/coach-lifecycle";

const licenseLabels: Record<CoachLicenseLevel, string> = {
  AFC_PRO: "AFC Pro",
  AFC_A: "AFC A",
  AFC_B: "AFC B",
  AFC_C: "AFC C",
  PSSI_D: "PSSI D",
  GRASSROOTS: "Grassroots",
};

export function CoachLicenseDialog({
  coachUserId,
  coachName,
}: {
  coachUserId: string;
  coachName: string;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [licenseLevel, setLicenseLevel] = useState<CoachLicenseLevel>("GRASSROOTS");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [issuedYear, setIssuedYear] = useState(new Date().getFullYear());
  const [expiryDate, setExpiryDate] = useState("");

  const submission = useMutation({
    mutationFn: () =>
      submitCoachLicense({
        coachUserId,
        coachName,
        licenseLevel,
        licenseNumber,
        issuedYear,
        expiryDate: expiryDate || null,
      }),
    onSuccess: async () => {
      toast.success("Pengajuan lisensi berhasil dikirim ke asosiasi untuk diverifikasi.");
      setOpen(false);
      setLicenseNumber("");
      setExpiryDate("");
      await queryClient.invalidateQueries({ queryKey: ["coach-dashboard", coachUserId] });
      await queryClient.invalidateQueries({ queryKey: ["coach-full-cv", coachUserId] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submission.mutate();
  };

  return (
    <>
      <Btn type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" /> Tambah Lisensi
      </Btn>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={submit}>
            <DialogHeader>
              <DialogTitle>Pengajuan Lisensi Pelatih</DialogTitle>
              <DialogDescription>
                Lisensi akan berstatus menunggu sampai diverifikasi asosiasi.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium sm:col-span-2">
                Tingkat lisensi
                <select
                  className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3"
                  value={licenseLevel}
                  onChange={(event) => setLicenseLevel(event.target.value as CoachLicenseLevel)}
                >
                  {coachLicenseLevels.map((level) => (
                    <option key={level} value={level}>
                      {licenseLabels[level]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-medium sm:col-span-2">
                Nomor lisensi / sertifikat
                <input
                  required
                  maxLength={100}
                  className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3"
                  value={licenseNumber}
                  onChange={(event) => setLicenseNumber(event.target.value)}
                  placeholder="PSSI-D-2024-0012"
                />
              </label>
              <label className="text-sm font-medium">
                Tahun terbit
                <input
                  required
                  type="number"
                  min="1950"
                  max={new Date().getFullYear()}
                  className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3"
                  value={issuedYear}
                  onChange={(event) => setIssuedYear(Number(event.target.value))}
                />
              </label>
              <label className="text-sm font-medium">
                Tanggal kedaluwarsa{" "}
                <span className="font-normal text-muted-foreground">(opsional)</span>
                <input
                  type="date"
                  className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3"
                  value={expiryDate}
                  onChange={(event) => setExpiryDate(event.target.value)}
                />
              </label>
            </div>
            <DialogFooter className="mt-5">
              <Btn type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Btn>
              <Btn type="submit" disabled={submission.isPending}>
                {submission.isPending ? "Mengirim…" : "Kirim Pengajuan"}
              </Btn>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
