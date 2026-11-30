import { disciplineSupabase as supabase } from "@/integrations/supabase/discipline.types";

export const southSulawesiApssiChapters = [
  {
    code: "APSSI-PROV-73",
    name: "APSSI Provinsi Sulawesi Selatan",
    level: "provinsi",
    parentCode: null,
    cityRegency: "Sulawesi Selatan",
  },
  { code: "APSSI-KAB-7371", name: "APSSI Kota Makassar", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Kota Makassar" },
  { code: "APSSI-KAB-7306", name: "APSSI Kab. Gowa", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Gowa" },
  { code: "APSSI-KAB-7309", name: "APSSI Kab. Maros", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Maros" },
  { code: "APSSI-KAB-7310", name: "APSSI Kab. Pangkajene dan Kepulauan", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Pangkajene dan Kepulauan" },
  { code: "APSSI-KAB-7311", name: "APSSI Kab. Barru", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Barru" },
  { code: "APSSI-KAB-7308", name: "APSSI Kab. Bone", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Bone" },
  { code: "APSSI-KAB-7312", name: "APSSI Kab. Soppeng", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Soppeng" },
  { code: "APSSI-KAB-7313", name: "APSSI Kab. Wajo", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Wajo" },
  { code: "APSSI-KAB-7302", name: "APSSI Kab. Bulukumba", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Bulukumba" },
  { code: "APSSI-KAB-7303", name: "APSSI Kab. Bantaeng", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Bantaeng" },
  { code: "APSSI-KAB-7304", name: "APSSI Kab. Jeneponto", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Jeneponto" },
  { code: "APSSI-KAB-7305", name: "APSSI Kab. Takalar", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Takalar" },
  { code: "APSSI-KAB-7307", name: "APSSI Kab. Sinjai", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Sinjai" },
  { code: "APSSI-KAB-7301", name: "APSSI Kab. Kepulauan Selayar", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Kepulauan Selayar" },
  { code: "APSSI-KAB-7372", name: "APSSI Kota Parepare", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Kota Parepare" },
  { code: "APSSI-KAB-7315", name: "APSSI Kab. Pinrang", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Pinrang" },
  { code: "APSSI-KAB-7314", name: "APSSI Kab. Sidenreng Rappang", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Sidenreng Rappang" },
  { code: "APSSI-KAB-7316", name: "APSSI Kab. Enrekang", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Enrekang" },
  { code: "APSSI-KAB-7317", name: "APSSI Kab. Luwu", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Luwu" },
  { code: "APSSI-KAB-7322", name: "APSSI Kab. Luwu Utara", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Luwu Utara" },
  { code: "APSSI-KAB-7324", name: "APSSI Kab. Luwu Timur", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Luwu Timur" },
  { code: "APSSI-KAB-7373", name: "APSSI Kota Palopo", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Kota Palopo" },
  { code: "APSSI-KAB-7318", name: "APSSI Kab. Tana Toraja", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Tana Toraja" },
  { code: "APSSI-KAB-7326", name: "APSSI Kab. Toraja Utara", level: "kab_kota", parentCode: "APSSI-PROV-73", cityRegency: "Toraja Utara" },
] as const;

export type ApssiChapterLevel = "provinsi" | "kab_kota";

export async function fetchApssiChapters(level?: ApssiChapterLevel) {
  let query = supabase
    .from("apssi_chapters")
    .select("id, code, name, level, parent_id, city_regency, province, created_at")
    .order("level")
    .order("city_regency");
  if (level) query = query.eq("level", level);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}