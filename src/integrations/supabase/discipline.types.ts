import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type Table<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

type AddedTables = {
  invoices: Table<
    {
      id: string;
      invoice_no: string | null;
      tournament_id: string | null;
      match_id: string | null;
      club_id: string;
      player_id: string;
      title: string;
      category: string;
      amount: number;
      due_date: string;
      status: string;
      notes: string | null;
      created_at: string;
      updated_at: string;
    },
    {
      id?: string;
      invoice_no?: string | null;
      tournament_id?: string | null;
      match_id?: string | null;
      club_id: string;
      player_id: string;
      title: string;
      category: string;
      amount: number;
      due_date: string;
      status?: string;
      notes?: string | null;
      created_at?: string;
      updated_at?: string;
    },
    {
      id?: string;
      invoice_no?: string | null;
      tournament_id?: string | null;
      match_id?: string | null;
      club_id?: string;
      player_id?: string;
      title?: string;
      category?: string;
      amount?: number;
      due_date?: string;
      status?: string;
      notes?: string | null;
      created_at?: string;
      updated_at?: string;
    }
  >;
  tournament_rules: Table<
    {
      id: string;
      tournament_id: string;
      yellow_card_fine: number;
      red_card_fine: number;
      two_yellow_fine: number;
      enforce_fine_suspension: boolean;
      payment_deadline_type: string;
      bank_name: string | null;
      bank_account_number: string | null;
      bank_account_holder: string | null;
      qris_image_url: string | null;
      contact_whatsapp: string | null;
      half_duration_minutes: number;
      extra_rules: Record<string, unknown> | null;
      created_at: string;
      updated_at: string;
    },
    {
      id?: string;
      tournament_id: string;
      yellow_card_fine?: number;
      red_card_fine?: number;
      two_yellow_fine?: number;
      enforce_fine_suspension?: boolean;
      payment_deadline_type?: string;
      bank_name?: string | null;
      bank_account_number?: string | null;
      bank_account_holder?: string | null;
      qris_image_url?: string | null;
      contact_whatsapp?: string | null;
      half_duration_minutes?: number;
      extra_rules?: Record<string, unknown> | null;
      created_at?: string;
      updated_at?: string;
    },
    {
      id?: string;
      tournament_id?: string;
      yellow_card_fine?: number;
      red_card_fine?: number;
      two_yellow_fine?: number;
      enforce_fine_suspension?: boolean;
      payment_deadline_type?: string;
      bank_name?: string | null;
      bank_account_number?: string | null;
      bank_account_holder?: string | null;
      qris_image_url?: string | null;
      contact_whatsapp?: string | null;
      half_duration_minutes?: number;
      extra_rules?: Record<string, unknown> | null;
      created_at?: string;
      updated_at?: string;
    }
  >;
  apssi_chapters: Table<
    {
      id: string;
      code: string;
      name: string;
      level: string;
      parent_id: string | null;
      city_regency: string;
      province: string;
      created_at: string;
    },
    {
      id?: string;
      code: string;
      name: string;
      level: string;
      parent_id?: string | null;
      city_regency: string;
      province?: string;
      created_at?: string;
    },
    {
      id?: string;
      code?: string;
      name?: string;
      level?: string;
      parent_id?: string | null;
      city_regency?: string;
      province?: string;
      created_at?: string;
    }
  >;
  apssi_officials: Table<
    {
      id: string;
      user_id: string;
      chapter_id: string;
      position: string;
      sk_number: string;
      sk_document_url: string | null;
      tenure_start: string;
      tenure_end: string;
      status: string;
      created_at: string;
      updated_at: string;
    },
    {
      id?: string;
      user_id: string;
      chapter_id: string;
      position: string;
      sk_number: string;
      sk_document_url?: string | null;
      tenure_start: string;
      tenure_end: string;
      status?: string;
      created_at?: string;
      updated_at?: string;
    },
    {
      id?: string;
      user_id?: string;
      chapter_id?: string;
      position?: string;
      sk_number?: string;
      sk_document_url?: string | null;
      tenure_start?: string;
      tenure_end?: string;
      status?: string;
      created_at?: string;
      updated_at?: string;
    }
  >;
  coach_apssi_profiles: Table<
    {
      id: string;
      coach_user_id: string;
      chapter_id: string;
      kta_number: string | null;
      full_name: string;
      registration_status: string;
      verification_token: string | null;
      issued_at: string | null;
      valid_until: string | null;
      rejection_reason: string | null;
      nik: string | null;
      birth_date: string | null;
      birth_place: string | null;
      gender: string | null;
      photo_url: string | null;
      id_card_url: string | null;
      license_doc_url: string | null;
      phone_contact: string;
      created_at: string;
      updated_at: string;
    },
    {
      id?: string;
      coach_user_id: string;
      chapter_id: string;
      kta_number?: string | null;
      full_name: string;
      registration_status?: string;
      verification_token?: string | null;
      issued_at?: string | null;
      valid_until?: string | null;
      rejection_reason?: string | null;
      nik?: string | null;
      birth_date?: string | null;
      birth_place?: string | null;
      gender?: string | null;
      photo_url?: string | null;
      id_card_url?: string | null;
      license_doc_url?: string | null;
      phone_contact?: string;
      created_at?: string;
      updated_at?: string;
    },
    {
      id?: string;
      coach_user_id?: string;
      chapter_id?: string;
      kta_number?: string | null;
      full_name?: string;
      registration_status?: string;
      verification_token?: string | null;
      issued_at?: string | null;
      valid_until?: string | null;
      rejection_reason?: string | null;
      nik?: string | null;
      birth_date?: string | null;
      birth_place?: string | null;
      gender?: string | null;
      photo_url?: string | null;
      id_card_url?: string | null;
      license_doc_url?: string | null;
      phone_contact?: string;
      created_at?: string;
      updated_at?: string;
    }
  >;
  coach_licenses: Table<
    {
      id: string;
      coach_user_id: string;
      coach_name: string;
      club_id: string | null;
      license_level: string;
      license_number: string;
      issued_year: number;
      expiry_date: string | null;
      status: string;
      verified_at: string | null;
      verified_by: string | null;
      rejection_reason: string | null;
      created_at: string;
    },
    {
      id?: string;
      coach_user_id: string;
      coach_name: string;
      club_id?: string | null;
      license_level: string;
      license_number: string;
      issued_year: number;
      expiry_date?: string | null;
      status?: string;
      verified_at?: string | null;
      verified_by?: string | null;
      rejection_reason?: string | null;
      created_at?: string;
    },
    {
      id?: string;
      coach_user_id?: string;
      coach_name?: string;
      club_id?: string | null;
      license_level?: string;
      license_number?: string;
      issued_year?: number;
      expiry_date?: string | null;
      status?: string;
      verified_at?: string | null;
      verified_by?: string | null;
      rejection_reason?: string | null;
      created_at?: string;
    }
  >;
  disciplinary_sanctions: Table<
    {
      id: string;
      target_type: string;
      target_id: string;
      target_name: string;
      issuer_org: string;
      violation_category: string;
      sanction_type: string;
      sk_decision_number: string;
      start_date: string;
      end_date: string | null;
      status: string;
      reason: string;
      revoke_reason: string | null;
      created_by: string;
      created_at: string;
      updated_at: string;
    },
    {
      id?: string;
      target_type: string;
      target_id: string;
      target_name: string;
      issuer_org: string;
      violation_category: string;
      sanction_type: string;
      sk_decision_number: string;
      start_date?: string;
      end_date?: string | null;
      status?: string;
      reason: string;
      revoke_reason?: string | null;
      created_by: string;
      created_at?: string;
      updated_at?: string;
    },
    {
      id?: string;
      target_type?: string;
      target_id?: string;
      target_name?: string;
      issuer_org?: string;
      violation_category?: string;
      sanction_type?: string;
      sk_decision_number?: string;
      start_date?: string;
      end_date?: string | null;
      status?: string;
      reason?: string;
      revoke_reason?: string | null;
      created_by?: string;
      created_at?: string;
      updated_at?: string;
    }
  >;
  coach_job_postings: Table<
    {
      id: string;
      club_id: string;
      title: string;
      employment_type: string;
      age_groups: string[];
      min_license: string;
      preferred_chapter_id: string | null;
      location_details: string;
      salary_range: string | null;
      description: string;
      requirements: string | null;
      deadline: string;
      status: string;
      created_by: string;
      created_at: string;
      updated_at: string;
    },
    {
      id?: string;
      club_id: string;
      title: string;
      employment_type: string;
      age_groups?: string[];
      min_license: string;
      preferred_chapter_id?: string | null;
      location_details?: string;
      salary_range?: string | null;
      description: string;
      requirements?: string | null;
      deadline: string;
      status?: string;
      created_by: string;
      created_at?: string;
      updated_at?: string;
    },
    {
      id?: string;
      club_id?: string;
      title?: string;
      employment_type?: string;
      age_groups?: string[];
      min_license?: string;
      preferred_chapter_id?: string | null;
      location_details?: string;
      salary_range?: string | null;
      description?: string;
      requirements?: string | null;
      deadline?: string;
      status?: string;
      created_by?: string;
      updated_at?: string;
    }
  >;
  coach_job_applications: Table<
    {
      id: string;
      job_id: string;
      coach_user_id: string;
      kta_profile_id: string | null;
      applied_license_level: string;
      cover_letter: string;
      portfolio_summary: string | null;
      status: string;
      review_notes: string | null;
      created_at: string;
      updated_at: string;
    },
    {
      id?: string;
      job_id: string;
      coach_user_id: string;
      kta_profile_id?: string | null;
      applied_license_level: string;
      cover_letter: string;
      portfolio_summary?: string | null;
      status?: string;
      review_notes?: string | null;
      created_at?: string;
      updated_at?: string;
    },
    {
      id?: string;
      status?: string;
      review_notes?: string | null;
      updated_at?: string;
    }
  >;
};

type AddedFunctions = {
  submit_coach_kta_application: {
    Args: {
      _chapter_id: string;
      _full_name: string;
      _nik?: string | null;
      _birth_date?: string | null;
      _birth_place?: string | null;
      _gender?: string | null;
      _photo_url?: string | null;
      _id_card_url?: string | null;
      _phone_contact?: string | null;
      _license_doc_url?: string | null;
      _license_level?: string | null;
      _license_number?: string | null;
      _issued_year?: number | null;
      _expiry_date?: string | null;
    };
    Returns: { success: boolean; profile_id: string };
  };
  review_coach_kta_application: {
    Args: {
      _profile_id: string;
      _action: string;
      _rejection_reason?: string | null;
      _notes?: string | null;
    };
    Returns: Record<string, unknown>;
  };
  can_manage_apssi_chapter: {
    Args: { _user_id: string; _target_chapter_id: string };
    Returns: boolean;
  };
  get_current_apssi_officer_context: {
    Args: Record<PropertyKey, never>;
    Returns: Record<string, unknown> | null;
  };
  verify_coach_kta: {
    Args: { _token: string };
    Returns: Record<string, unknown>;
  };
  record_tournament_fine_cash_payment: {
    Args: { p_invoice_id: string };
    Returns: string;
  };
  issue_disciplinary_sanction: {
    Args: {
      p_target_type: string;
      p_target_id: string;
      p_target_name: string;
      p_issuer_org: string;
      p_violation_category: string;
      p_sanction_type: string;
      p_sk_decision_number: string;
      p_reason: string;
      p_end_date?: string | null;
    };
    Returns: string;
  };
  revoke_disciplinary_sanction: {
    Args: { p_sanction_id: string; p_revoke_reason: string };
    Returns: undefined;
  };
  apply_coach_job: {
    Args: { _job_id: string; _cover_letter: string; _portfolio_summary?: string | null };
    Returns: { success: boolean; application_id: string };
  };
  review_coach_job_application: {
    Args: { _application_id: string; _new_status: string; _review_notes?: string | null };
    Returns: Record<string, unknown>;
  };
  check_entity_ban_status: {
    Args: { p_target_type: string; p_target_id: string };
    Returns: {
      is_banned: boolean;
      sanction_type: string | null;
      sk_decision_number: string | null;
      violation_category: string | null;
      end_date: string | null;
    }[];
  };
};

type ExistingPublic = Database["public"];
type SupplementalDatabase = Omit<Database, "public"> & {
  public: Omit<ExistingPublic, "Tables" | "Functions"> & {
    Tables: Omit<ExistingPublic["Tables"], keyof AddedTables> & AddedTables;
    Functions: ExistingPublic["Functions"] & AddedFunctions;
  };
};

export const disciplineSupabase = supabase as unknown as SupabaseClient<SupplementalDatabase>;
