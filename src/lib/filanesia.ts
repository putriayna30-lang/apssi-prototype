import { z } from "zod";

export const FILANESIA_MOMENTS = {
  attacking: "Membangun Serangan / Build-up",
  defending: "Bertahan / Pressing",
  transition_to_defend: "Transisi Menyerang ke Bertahan / Reaksi",
  transition_to_attack: "Transisi Bertahan ke Menyerang / Counter",
  general: "Umum / Komprehensif",
} as const;

export const AGE_GROUPS = {
  "U6-U9": "Kegembiraan & Sentuhan Bola",
  "U10-U13": "Pengembangan Teknik Dasar",
  "U14-U17": "Pengembangan Taktik & Permainan 4-3-3",
  "U18+": "Pemantapan & Performa",
} as const;

export type FilanesiaMoment = keyof typeof FILANESIA_MOMENTS;
export type AgeGroup = keyof typeof AGE_GROUPS;
export type PhaseType = "warmup" | "main_1" | "main_2" | "cooldown";

export type FilanesiaPhase = {
  type: PhaseType;
  title: string;
  duration_minutes: number;
  description: string;
  coaching_points: string[];
  diagram_url: string;
  video_url: string;
};

export const DEFAULT_PHASES: FilanesiaPhase[] = [
  {
    type: "warmup",
    title: "Pemanasan & Aktivasi Kognitif",
    duration_minutes: 15,
    description: "Pengenalan topik, orientasi lapangan, dan aktivasi gerak dengan sentuhan bola.",
    coaching_points: ["Pertahankan kualitas sentuhan", "Arahkan mata ke ruang bermain"],
    diagram_url: "",
    video_url: "",
  },
  {
    type: "main_1",
    title: "Latihan Teknik / Positional Play",
    duration_minutes: 25,
    description: "Drill passing, receiving, dan positional play atau rondo sesuai momen Filanesia.",
    coaching_points: ["Support angle", "Bola cepat dan akurat", "Pemindaian sebelum menerima"],
    diagram_url: "",
    video_url: "",
  },
  {
    type: "main_2",
    title: "Situasi Pertandingan / SSG",
    duration_minutes: 30,
    description: "Small-sided game dengan prinsip permainan yang berhubungan langsung dengan tujuan sesi.",
    coaching_points: ["Baca situasi 4-3-3", "Keputusan cepat", "Transisi setelah kehilangan/meraih bola"],
    diagram_url: "",
    video_url: "",
  },
  {
    type: "cooldown",
    title: "Pendinginan & Refleksi Filanesia",
    duration_minutes: 10,
    description: "Peregangan statis dan tanya-jawab evaluasi tentang keputusan serta prinsip permainan.",
    coaching_points: ["Atur napas", "Tanyakan apa, mengapa, dan apa berikutnya"],
    diagram_url: "",
    video_url: "",
  },
];

export const filanesiaPhaseSchema = z.object({
  type: z.enum(["warmup", "main_1", "main_2", "cooldown"]),
  title: z.string().trim().min(1),
  duration_minutes: z.number().int().min(1).max(120),
  description: z.string().trim().min(1),
  coaching_points: z.array(z.string().trim()).default([]),
  diagram_url: z.string().url().or(z.literal("")).default(""),
  video_url: z.string().url().or(z.literal("")).default(""),
});

export const filanesiaSessionPlanSchema = z.object({
  title: z.string().trim().min(1, "Judul sesi wajib diisi"),
  training_objective: z.string().trim().min(1, "Tujuan latihan wajib diisi"),
  age_group: z.enum(["U6-U9", "U10-U13", "U14-U17", "U18+"]),
  filanesia_moment: z.enum(["attacking", "defending", "transition_to_defend", "transition_to_attack", "general"]),
  category: z.string().trim().default("Filanesia Grassroots"),
  player_count: z.number().int().min(1).max(99),
  equipment: z.array(z.string().trim()).default([]),
  coaching_points: z.array(z.string().trim()).default([]),
  diagram_url: z.string().url().or(z.literal("")).default(""),
  video_url: z.string().url().or(z.literal("")).default(""),
  visibility: z.enum(["private", "club", "public"]),
  publication_status: z.enum(["draft", "published"]),
  phases: z.array(filanesiaPhaseSchema).superRefine((phases, context) => {
    const required: PhaseType[] = ["warmup", "main_1", "main_2", "cooldown"];
    if (phases.length !== 4) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Minimal dan tepat 4 fase terstruktur wajib ada" });
      return;
    }
    required.forEach((type) => {
      if (!phases.some((phase) => phase.type === type)) {
        context.addIssue({ code: z.ZodIssueCode.custom, message: `Fase ${type} wajib ada` });
      }
    });
  }),
});

export function calculateTotalDuration(phases: Array<{ duration_minutes: number }>) {
  return phases.reduce((total, phase) => total + (Number.isFinite(phase.duration_minutes) ? phase.duration_minutes : 0), 0);
}

export function recommendCoachingPoints(moment: FilanesiaMoment): string[] {
  const points: Record<FilanesiaMoment, string[]> = {
    attacking: ["Buka lebar dan cari kedalaman", "Pemain ketiga memasuki ruang", "Selesaikan serangan secara bergantian"],
    defending: ["Susun garis press secara kolektif", "Tutup passing lane", "Reaksi loss-back"],
    transition_to_defend: ["Serangan pertama saat kehilangan bola", "Jatuh cepat dan tutup pusat", "Bentuk rest defense"],
    transition_to_attack: ["Meraih bola dan serang secara vertikal", "Support maksimal dalam 3 detik", "Eksploitasi transisi lawan"],
    general: ["Pemindaian sebelum menerima", "Komunikasi dua arah", "Baca situasi sebelum eksekusi"],
  };
  return points[moment];
}

export type ExerciseCatalogItem = {
  id: string;
  topic?: string;
  title: string;
  age_group?: AgeGroup;
  age_category?: AgeGroup;
  filanesia_moment: FilanesiaMoment;
  total_duration_minutes?: number;
  duration_minutes?: number;
  clone_count?: number;
};

export function filterExerciseCatalog<T extends ExerciseCatalogItem>(
  items: T[],
  age: AgeGroup | "all",
  moment: FilanesiaMoment | "all",
  search: string,
) {
  const normalizedSearch = search.trim().toLowerCase();
  return items.filter((item) => {
    const itemAge = item.age_group ?? item.age_category;
    const matchesAge = age === "all" || itemAge === age;
    const matchesMoment = moment === "all" || item.filanesia_moment === moment;
    const matchesSearch = !normalizedSearch
    || item.title.toLowerCase().includes(normalizedSearch)
    || (item.topic ?? "").toLowerCase().includes(normalizedSearch);
    return matchesAge && matchesMoment && matchesSearch;
  });
}

export function canCreateCoachingContent(isCoach: boolean, isAssociationAdmin: boolean) {
  return isCoach || isAssociationAdmin;
}
