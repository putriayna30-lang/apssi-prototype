import { disciplineSupabase } from "@/integrations/supabase/discipline.types";

export type PaymentDeadlineType = "before_next_match" | "within_24h" | "before_knockout" | "none";

export type TournamentRules = {
  id: string;
  tournament_id: string;
  yellow_card_fine: number;
  red_card_fine: number;
  two_yellow_fine: number;
  enforce_fine_suspension: boolean;
  payment_deadline_type: PaymentDeadlineType;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_account_holder: string | null;
  qris_image_url: string | null;
  contact_whatsapp: string | null;
  half_duration_minutes: number;
  extra_rules: Record<string, unknown>;
};

export type CardEventType = "yellow_card" | "red_card";

export const createDefaultTournamentRules = (tournamentId: string): TournamentRules => ({
  id: "",
  tournament_id: tournamentId,
  yellow_card_fine: 25_000,
  red_card_fine: 50_000,
  two_yellow_fine: 50_000,
  enforce_fine_suspension: true,
  payment_deadline_type: "before_next_match",
  bank_name: null,
  bank_account_number: null,
  bank_account_holder: null,
  qris_image_url: null,
  contact_whatsapp: null,
  half_duration_minutes: 20,
  extra_rules: {},
});

export async function fetchTournamentRules(tournamentId: string): Promise<TournamentRules> {
  if (!tournamentId.trim()) throw new Error("ID turnamen wajib diisi.");

  const { data, error } = await disciplineSupabase
    .from("tournament_rules")
    .select("*")
    .eq("tournament_id", tournamentId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return createDefaultTournamentRules(tournamentId);

  return {
    ...data,
    yellow_card_fine: Number(data.yellow_card_fine),
    red_card_fine: Number(data.red_card_fine),
    two_yellow_fine: Number(data.two_yellow_fine),
    half_duration_minutes: Number(data.half_duration_minutes),
    payment_deadline_type: data.payment_deadline_type as PaymentDeadlineType,
    extra_rules: data.extra_rules ?? {},
  };
}

export type TournamentRulesInput = Partial<Omit<TournamentRules, "id">> & {
  id?: string;
  tournament_id: string;
};

export function buildTournamentRulesPayload(rules: TournamentRulesInput) {
  if (!rules.tournament_id.trim()) throw new Error("ID turnamen wajib diisi.");
  for (const amount of [rules.yellow_card_fine, rules.red_card_fine, rules.two_yellow_fine]) {
    if (amount !== undefined && (!Number.isFinite(amount) || amount < 0)) {
      throw new Error("Nominal denda tidak boleh negatif.");
    }
  }

  const { id: _id, ...payload } = rules;
  return { ...payload, updated_at: new Date().toISOString() };
}

export async function upsertTournamentRules(rules: TournamentRulesInput) {
  const payload = buildTournamentRulesPayload(rules);

  const { data, error } = await disciplineSupabase
    .from("tournament_rules")
    .upsert(payload, { onConflict: "tournament_id" })
    .select("*")
    .single();
  if (error) throw error;
  return data as TournamentRules;
}

export function calculateCardFine(cardType: CardEventType, rules: TournamentRules) {
  return cardType === "yellow_card" ? rules.yellow_card_fine : rules.red_card_fine;
}
