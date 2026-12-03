export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      apssi_chapters: {
        Row: {
          city_regency: string
          code: string
          created_at: string
          id: string
          level: string
          name: string
          parent_id: string | null
          province: string
        }
        Insert: {
          city_regency: string
          code: string
          created_at?: string
          id?: string
          level: string
          name: string
          parent_id?: string | null
          province?: string
        }
        Update: {
          city_regency?: string
          code?: string
          created_at?: string
          id?: string
          level?: string
          name?: string
          parent_id?: string | null
          province?: string
        }
        Relationships: [
          {
            foreignKeyName: "apssi_chapters_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "apssi_chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      club_members: {
        Row: {
          club_id: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_members_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      clubs: {
        Row: {
          city: string
          created_at: string
          document_url: string | null
          id: string
          legal_status: string
          name: string
          registration_number: string | null
          rejection_reason: string | null
          verification_status: string
          verified: boolean
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          city?: string
          created_at?: string
          document_url?: string | null
          id?: string
          legal_status?: string
          name: string
          registration_number?: string | null
          rejection_reason?: string | null
          verification_status?: string
          verified?: boolean
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          city?: string
          created_at?: string
          document_url?: string | null
          id?: string
          legal_status?: string
          name?: string
          registration_number?: string | null
          rejection_reason?: string | null
          verification_status?: string
          verified?: boolean
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: []
      }
      coach_apssi_profiles: {
        Row: {
          chapter_id: string
          coach_user_id: string
          created_at: string
          full_name: string
          id: string
          kta_number: string | null
          registration_status: string
          updated_at: string
        }
        Insert: {
          chapter_id: string
          coach_user_id: string
          created_at?: string
          full_name: string
          id?: string
          kta_number?: string | null
          registration_status?: string
          updated_at?: string
        }
        Update: {
          chapter_id?: string
          coach_user_id?: string
          created_at?: string
          full_name?: string
          id?: string
          kta_number?: string | null
          registration_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_apssi_profiles_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "apssi_chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_licenses: {
        Row: {
          club_id: string | null
          coach_name: string
          coach_user_id: string
          created_at: string
          expiry_date: string | null
          id: string
          issued_year: number
          license_level: string
          license_number: string
          rejection_reason: string | null
          status: string
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          club_id?: string | null
          coach_name: string
          coach_user_id: string
          created_at?: string
          expiry_date?: string | null
          id?: string
          issued_year: number
          license_level: string
          license_number: string
          rejection_reason?: string | null
          status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          club_id?: string | null
          coach_name?: string
          coach_user_id?: string
          created_at?: string
          expiry_date?: string | null
          id?: string
          issued_year?: number
          license_level?: string
          license_number?: string
          rejection_reason?: string | null
          status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coach_licenses_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      development_plans: {
        Row: {
          assessment_id: string | null
          created_at: string
          created_by: string
          id: string
          model: string
          plan: Json
          player_id: string
        }
        Insert: {
          assessment_id?: string | null
          created_at?: string
          created_by: string
          id?: string
          model?: string
          plan: Json
          player_id: string
        }
        Update: {
          assessment_id?: string | null
          created_at?: string
          created_by?: string
          id?: string
          model?: string
          plan?: Json
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "development_plans_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "player_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "development_plans_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      disciplinary_sanctions: {
        Row: {
          created_at: string
          created_by: string
          end_date: string | null
          id: string
          issuer_org: string
          reason: string
          revoke_reason: string | null
          sanction_type: string
          sk_decision_number: string
          start_date: string
          status: string
          target_id: string
          target_name: string
          target_type: string
          updated_at: string
          violation_category: string
        }
        Insert: {
          created_at?: string
          created_by: string
          end_date?: string | null
          id?: string
          issuer_org: string
          reason: string
          revoke_reason?: string | null
          sanction_type: string
          sk_decision_number: string
          start_date?: string
          status?: string
          target_id: string
          target_name: string
          target_type: string
          updated_at?: string
          violation_category: string
        }
        Update: {
          created_at?: string
          created_by?: string
          end_date?: string | null
          id?: string
          issuer_org?: string
          reason?: string
          revoke_reason?: string | null
          sanction_type?: string
          sk_decision_number?: string
          start_date?: string
          status?: string
          target_id?: string
          target_name?: string
          target_type?: string
          updated_at?: string
          violation_category?: string
        }
        Relationships: []
      }
      invoice_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          invoice_id: string
          notes: string | null
          payment_date: string
          payment_method: string
          proof_url: string | null
          verified_by: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          invoice_id: string
          notes?: string | null
          payment_date?: string
          payment_method?: string
          proof_url?: string | null
          verified_by?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          invoice_id?: string
          notes?: string | null
          payment_date?: string
          payment_method?: string
          proof_url?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount: number
          category: string
          club_id: string
          created_at: string
          due_date: string
          id: string
          invoice_no: string | null
          match_id: string | null
          notes: string | null
          player_id: string
          status: string
          title: string
          tournament_id: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          category: string
          club_id: string
          created_at?: string
          due_date: string
          id?: string
          invoice_no?: string | null
          match_id?: string | null
          notes?: string | null
          player_id: string
          status?: string
          title: string
          tournament_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: string
          club_id?: string
          created_at?: string
          due_date?: string
          id?: string
          invoice_no?: string | null
          match_id?: string | null
          notes?: string | null
          player_id?: string
          status?: string
          title?: string
          tournament_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      match_checkins: {
        Row: {
          checked_in_at: string
          checked_in_by: string
          id: string
          match_id: string
          method: string
          player_id: string
        }
        Insert: {
          checked_in_at?: string
          checked_in_by: string
          id?: string
          match_id: string
          method?: string
          player_id: string
        }
        Update: {
          checked_in_at?: string
          checked_in_by?: string
          id?: string
          match_id?: string
          method?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_checkins_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_checkins_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      match_evaluations: {
        Row: {
          coach_id: string
          coach_notes: string | null
          created_at: string
          id: string
          improvements: string[]
          match_id: string
          mental_rating: number | null
          physical_rating: number | null
          player_id: string
          strengths: string[]
          tactics_rating: number | null
          technique_rating: number | null
          updated_at: string
        }
        Insert: {
          coach_id: string
          coach_notes?: string | null
          created_at?: string
          id?: string
          improvements?: string[]
          match_id: string
          mental_rating?: number | null
          physical_rating?: number | null
          player_id: string
          strengths?: string[]
          tactics_rating?: number | null
          technique_rating?: number | null
          updated_at?: string
        }
        Update: {
          coach_id?: string
          coach_notes?: string | null
          created_at?: string
          id?: string
          improvements?: string[]
          match_id?: string
          mental_rating?: number | null
          physical_rating?: number | null
          player_id?: string
          strengths?: string[]
          tactics_rating?: number | null
          technique_rating?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_evaluations_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_evaluations_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      match_events: {
        Row: {
          assisted_by_player_id: string | null
          created_at: string
          event_type: string
          id: string
          match_id: string
          minute: number
          notes: string | null
          player_id: string | null
          sub_in_player_id: string | null
          team_id: string
        }
        Insert: {
          assisted_by_player_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          match_id: string
          minute: number
          notes?: string | null
          player_id?: string | null
          sub_in_player_id?: string | null
          team_id: string
        }
        Update: {
          assisted_by_player_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          match_id?: string
          minute?: number
          notes?: string | null
          player_id?: string | null
          sub_in_player_id?: string | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_events_assisted_by_player_id_fkey"
            columns: ["assisted_by_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_sub_in_player_id_fkey"
            columns: ["sub_in_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_events_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      match_lineups: {
        Row: {
          checked_in_at: string | null
          checked_in_by: string | null
          created_at: string
          id: string
          is_captain: boolean
          jersey_number: number
          lineup_type: string
          match_id: string
          player_id: string
          position: string
          registration_id: string
          updated_at: string
        }
        Insert: {
          checked_in_at?: string | null
          checked_in_by?: string | null
          created_at?: string
          id?: string
          is_captain?: boolean
          jersey_number: number
          lineup_type: string
          match_id: string
          player_id: string
          position: string
          registration_id: string
          updated_at?: string
        }
        Update: {
          checked_in_at?: string | null
          checked_in_by?: string | null
          created_at?: string
          id?: string
          is_captain?: boolean
          jersey_number?: number
          lineup_type?: string
          match_id?: string
          player_id?: string
          position?: string
          registration_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_lineups_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_lineups_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_lineups_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "tournament_registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      match_roster: {
        Row: {
          id: string
          match_id: string
          player_id: string
          shirt_number: number | null
          team: string
        }
        Insert: {
          id?: string
          match_id: string
          player_id: string
          shirt_number?: number | null
          team: string
        }
        Update: {
          id?: string
          match_id?: string
          player_id?: string
          shirt_number?: number | null
          team?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_roster_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_roster_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          away_score: number
          away_team: string
          category: string
          category_id: string | null
          created_at: string
          group_name: string | null
          home_score: number
          home_team: string
          id: string
          incident_report: string | null
          kickoff_at: string
          match_order: number | null
          match_report_submitted_at: string | null
          next_match_id: string | null
          referee_confirmed_at: string | null
          referee_id: string | null
          referee_notes: string | null
          round_number: number
          stage: string
          status: string
          tournament_name: string
          tournament_id: string | null
          venue: string
        }
        Insert: {
          away_score?: number
          away_team: string
          category: string
          category_id?: string | null
          created_at?: string
          group_name?: string | null
          home_score?: number
          home_team: string
          id?: string
          incident_report?: string | null
          kickoff_at: string
          match_order?: number | null
          match_report_submitted_at?: string | null
          next_match_id?: string | null
          referee_confirmed_at?: string | null
          referee_id?: string | null
          referee_notes?: string | null
          round_number?: number
          stage?: string
          status?: string
          tournament_name: string
          tournament_id?: string | null
          venue?: string
        }
        Update: {
          away_score?: number
          away_team?: string
          category?: string
          category_id?: string | null
          created_at?: string
          group_name?: string | null
          home_score?: number
          home_team?: string
          id?: string
          incident_report?: string | null
          kickoff_at?: string
          match_order?: number | null
          match_report_submitted_at?: string | null
          next_match_id?: string | null
          referee_confirmed_at?: string | null
          referee_id?: string | null
          referee_notes?: string | null
          round_number?: number
          stage?: string
          status?: string
          tournament_name?: string
          tournament_id?: string | null
          venue?: string
        }
        Relationships: [
          {
            foreignKeyName: "matches_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "tournament_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_next_match_id_fkey"
            columns: ["next_match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      player_assessments: {
        Row: {
          average: number
          coach_id: string
          created_at: string
          id: string
          note: string
          period: string
          player_id: string
          scores: Json
        }
        Insert: {
          average: number
          coach_id: string
          created_at?: string
          id?: string
          note?: string
          period: string
          player_id: string
          scores: Json
        }
        Update: {
          average?: number
          coach_id?: string
          created_at?: string
          id?: string
          note?: string
          period?: string
          player_id?: string
          scores?: Json
        }
        Relationships: [
          {
            foreignKeyName: "player_assessments_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_certificates: {
        Row: {
          award_title: string
          certificate_no: string
          created_at: string
          id: string
          issue_date: string
          metadata: Json
          player_id: string
          registration_id: string
          tournament_id: string
        }
        Insert: {
          award_title: string
          certificate_no: string
          created_at?: string
          id?: string
          issue_date?: string
          metadata?: Json
          player_id: string
          registration_id: string
          tournament_id: string
        }
        Update: {
          award_title?: string
          certificate_no?: string
          created_at?: string
          id?: string
          issue_date?: string
          metadata?: Json
          player_id?: string
          registration_id?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_certificates_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_certificates_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "tournament_registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_certificates_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      player_consent_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json
          id: string
          player_id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          id?: string
          player_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          id?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_consent_audit_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_consents: {
        Row: {
          id: string
          media_allowed: boolean
          medical_share_allowed: boolean
          parent_id: string
          player_id: string
          scouting_allowed: boolean
          updated_at: string
        }
        Insert: {
          id?: string
          media_allowed?: boolean
          medical_share_allowed?: boolean
          parent_id: string
          player_id: string
          scouting_allowed?: boolean
          updated_at?: string
        }
        Update: {
          id?: string
          media_allowed?: boolean
          medical_share_allowed?: boolean
          parent_id?: string
          player_id?: string
          scouting_allowed?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_consents_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_links: {
        Row: {
          created_at: string
          id: string
          player_id: string
          relation: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          player_id: string
          relation?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          player_id?: string
          relation?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_links_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          birth_year: number | null
          category: string
          club_id: string
          created_at: string
          football_id: string
          full_name: string
          id: string
          passport_token: string
          position: string
          team: string
        }
        Insert: {
          birth_year?: number | null
          category: string
          club_id: string
          created_at?: string
          football_id: string
          full_name: string
          id?: string
          passport_token?: string
          position?: string
          team: string
        }
        Update: {
          birth_year?: number | null
          category?: string
          club_id?: string
          created_at?: string
          football_id?: string
          full_name?: string
          id?: string
          passport_token?: string
          position?: string
          team?: string
        }
        Relationships: [
          {
            foreignKeyName: "players_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name?: string
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      referee_licenses: {
        Row: {
          created_at: string
          expiry_date: string | null
          id: string
          issued_year: number
          license_level: string
          referee_id_code: string
          referee_name: string
          referee_user_id: string
          region: string
          rejection_reason: string | null
          status: string
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          created_at?: string
          expiry_date?: string | null
          id?: string
          issued_year: number
          license_level: string
          referee_id_code: string
          referee_name: string
          referee_user_id: string
          region: string
          rejection_reason?: string | null
          status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          created_at?: string
          expiry_date?: string | null
          id?: string
          issued_year?: number
          license_level?: string
          referee_id_code?: string
          referee_name?: string
          referee_user_id?: string
          region?: string
          rejection_reason?: string | null
          status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: []
      }
      tournament_awards: {
        Row: {
          award_type: string
          category_id: string
          created_at: string
          id: string
          notes: string | null
          player_id: string | null
          registration_id: string | null
          tournament_id: string
        }
        Insert: {
          award_type: string
          category_id: string
          created_at?: string
          id?: string
          notes?: string | null
          player_id?: string | null
          registration_id?: string | null
          tournament_id: string
        }
        Update: {
          award_type?: string
          category_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          player_id?: string | null
          registration_id?: string | null
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_awards_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "tournament_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_awards_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_awards_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "tournament_registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_awards_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_draws: {
        Row: {
          category_id: string
          drawn_at: string
          drawn_by: string
          format: string
          id: string
          settings: Json
          status: string
          total_teams: number
          tournament_id: string
        }
        Insert: {
          category_id: string
          drawn_at?: string
          drawn_by: string
          format: string
          id?: string
          settings?: Json
          status?: string
          total_teams: number
          tournament_id: string
        }
        Update: {
          category_id?: string
          drawn_at?: string
          drawn_by?: string
          format?: string
          id?: string
          settings?: Json
          status?: string
          total_teams?: number
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_draws_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "tournament_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_draws_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_categories: {
        Row: {
          code: string
          id: string
          max_birth_year: number
          max_squad_size: number
          min_birth_year: number
          tournament_id: string
        }
        Insert: {
          code: string
          id?: string
          max_birth_year: number
          max_squad_size?: number
          min_birth_year: number
          tournament_id: string
        }
        Update: {
          code?: string
          id?: string
          max_birth_year?: number
          max_squad_size?: number
          min_birth_year?: number
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_categories_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_registrations: {
        Row: {
          category_id: string
          club_id: string
          created_at: string
          id: string
          registered_by: string
          status: string
          tournament_id: string
        }
        Insert: {
          category_id: string
          club_id: string
          created_at?: string
          id?: string
          registered_by: string
          status?: string
          tournament_id: string
        }
        Update: {
          category_id?: string
          club_id?: string
          created_at?: string
          id?: string
          registered_by?: string
          status?: string
          tournament_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_registrations_category_id_tournament_id_fkey"
            columns: ["category_id", "tournament_id"]
            isOneToOne: false
            referencedRelation: "tournament_categories"
            referencedColumns: ["id", "tournament_id"]
          },
          {
            foreignKeyName: "tournament_registrations_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_registrations_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_rules: {
        Row: {
          bank_account_holder: string | null
          bank_account_number: string | null
          bank_name: string | null
          contact_whatsapp: string | null
          created_at: string | null
          enforce_fine_suspension: boolean
          extra_rules: Json | null
          half_duration_minutes: number
          id: string
          payment_deadline_type: string
          qris_image_url: string | null
          red_card_fine: number
          tournament_id: string
          two_yellow_fine: number
          updated_at: string | null
          yellow_card_fine: number
        }
        Insert: {
          bank_account_holder?: string | null
          bank_account_number?: string | null
          bank_name?: string | null
          contact_whatsapp?: string | null
          created_at?: string | null
          enforce_fine_suspension?: boolean
          extra_rules?: Json | null
          half_duration_minutes?: number
          id?: string
          payment_deadline_type?: string
          qris_image_url?: string | null
          red_card_fine?: number
          tournament_id: string
          two_yellow_fine?: number
          updated_at?: string | null
          yellow_card_fine?: number
        }
        Update: {
          bank_account_holder?: string | null
          bank_account_number?: string | null
          bank_name?: string | null
          contact_whatsapp?: string | null
          created_at?: string | null
          enforce_fine_suspension?: boolean
          extra_rules?: Json | null
          half_duration_minutes?: number
          id?: string
          payment_deadline_type?: string
          qris_image_url?: string | null
          red_card_fine?: number
          tournament_id?: string
          two_yellow_fine?: number
          updated_at?: string | null
          yellow_card_fine?: number
        }
        Relationships: [
          {
            foreignKeyName: "tournament_rules_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: true
            referencedRelation: "tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_squad: {
        Row: {
          id: string
          jersey_number: number | null
          player_id: string
          registration_id: string
          screening_status: string
        }
        Insert: {
          id?: string
          jersey_number?: number | null
          player_id: string
          registration_id: string
          screening_status?: string
        }
        Update: {
          id?: string
          jersey_number?: number | null
          player_id?: string
          registration_id?: string
          screening_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_squad_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_squad_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "tournament_registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments: {
        Row: {
          created_at: string
          description: string | null
          end_date: string
          id: string
          name: string
          referee_assignment_authority: string
          rejection_reason: string | null
          sanction_letter_url: string | null
          sanction_number: string | null
          sanction_status: string
          sanctioned_at: string | null
          sanctioned_by: string | null
          slug: string
          start_date: string
          status: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          end_date: string
          id?: string
          name: string
          referee_assignment_authority?: string
          rejection_reason?: string | null
          sanction_letter_url?: string | null
          sanction_number?: string | null
          sanction_status?: string
          sanctioned_at?: string | null
          sanctioned_by?: string | null
          slug: string
          start_date: string
          status?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          end_date?: string
          id?: string
          name?: string
          referee_assignment_authority?: string
          rejection_reason?: string | null
          sanction_letter_url?: string | null
          sanction_number?: string | null
          sanction_status?: string
          sanctioned_at?: string | null
          sanctioned_by?: string | null
          slug?: string
          start_date?: string
          status?: string
        }
        Relationships: []
      }
      training_attendance: {
        Row: {
          id: string
          method: string
          player_id: string
          recorded_at: string
          recorded_by: string
          session_id: string
        }
        Insert: {
          id?: string
          method?: string
          player_id: string
          recorded_at?: string
          recorded_by: string
          session_id: string
        }
        Update: {
          id?: string
          method?: string
          player_id?: string
          recorded_at?: string
          recorded_by?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_attendance_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_attendance_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "training_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      training_sessions: {
        Row: {
          club_id: string
          created_at: string
          id: string
          starts_at: string
          team: string
          title: string
          venue: string
        }
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          starts_at: string
          team: string
          title: string
          venue?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          starts_at?: string
          team?: string
          title?: string
          venue?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_sessions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      assign_match_referee: {
          Args: { p_match_id: string; p_referee_user_id: string | null }
        Returns: undefined
      }
      check_entity_ban_status: {
        Args: { p_target_id: string; p_target_type: string }
        Returns: {
          end_date: string
          is_banned: boolean
          sanction_type: string
          sk_decision_number: string
          violation_category: string
        }[]
      }
      check_in_player: {
        Args: { _code: string; _match_id: string; _method?: string }
        Returns: Json
      }
      confirm_match_assignment: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      get_player_career_stats: {
        Args: { p_player_id: string }
        Returns: {
          assists: number
          caps: number
          goals: number
          minutes_played: number
          red_cards: number
          yellow_cards: number
        }[]
      }
      get_player_suspension_status: {
        Args: { p_match_id: string; p_player_id: string }
        Returns: Json
      }
      get_tournament_standings: {
        Args: { p_category?: string; p_tournament_id: string }
        Returns: {
          club_id: string
          club_name: string
          drawn: number
          goal_difference: number
          goals_against: number
          goals_for: number
          lost: number
          played: number
          points: number
          registration_id: string
          won: number
        }[]
      }
      get_tournament_top_scorers: {
        Args: { p_tournament_id: string }
        Returns: {
          club_name: string
          football_id: string
          goals: number
          player_id: string
          player_name: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_club_member: {
        Args: { p_club_id: string; p_role?: string }
        Returns: boolean
      }
      is_coach: { Args: { _user_id: string }; Returns: boolean }
      is_linked_to_club: {
        Args: { _club_id: string; _user_id: string }
        Returns: boolean
      }
      is_linked_to_match: {
        Args: { _match_id: string; _user_id: string }
        Returns: boolean
      }
      is_linked_to_player: {
        Args: { _player_id: string; _user_id: string }
        Returns: boolean
      }
      issue_disciplinary_sanction: {
        Args: {
          p_end_date?: string
          p_issuer_org: string
          p_reason: string
          p_sanction_type: string
          p_sk_decision_number: string
          p_target_id: string
          p_target_name: string
          p_target_type: string
          p_violation_category: string
        }
        Returns: string
      }
      issue_participation_certificates: {
        Args: { p_tournament_id: string }
        Returns: number
      }
      log_consent_audit: {
        Args: { p_action: string; p_details: Json; p_player_id: string }
        Returns: undefined
      }
      recalculate_match_score: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      record_invoice_payment: {
        Args: {
          p_amount: number
          p_invoice_id: string
          p_notes?: string
          p_payment_date?: string
          p_payment_method?: string
          p_proof_url?: string
        }
        Returns: string
      }
      record_tournament_fine_cash_payment: {
        Args: { p_invoice_id: string }
        Returns: string
      }
      record_training_attendance: {
        Args: { _code: string; _method?: string; _session_id: string }
        Returns: Json
      }
      register_player: {
        Args: {
          _birth_year: number
          _category: string
          _club_id: string
          _full_name: string
          _position: string
        }
        Returns: Json
      }
      register_tournament_squad: {
        Args: {
          _category_id: string
          _club_id: string
          _player_ids: string[]
          _tournament_id: string
        }
        Returns: Json
      }
      review_club_verification: {
        Args: { p_club_id: string; p_reason?: string; p_status: string }
        Returns: undefined
      }
      review_coach_license: {
        Args: { p_license_id: string; p_reason?: string; p_status: string }
        Returns: undefined
      }
      review_referee_license: {
        Args: { p_license_id: string; p_reason?: string; p_status: string }
        Returns: undefined
      }
      review_tournament_sanction: {
        Args: {
          p_reason?: string
          p_referee_assignment_authority?: string
          p_sanction_number?: string
          p_status: string
          p_tournament_id: string
        }
        Returns: undefined
      }
      update_tournament_referee_delegation: {
        Args: { p_authority: string; p_tournament_id: string }
        Returns: undefined
      }
      revoke_disciplinary_sanction: {
        Args: { p_revoke_reason: string; p_sanction_id: string }
        Returns: undefined
      }
      submit_match_referee_report: {
        Args: {
          p_incident_report: string
          p_match_id: string
          p_referee_notes: string
        }
        Returns: undefined
      }
      upsert_match_evaluations: {
        Args: { p_evaluations: Json }
        Returns: number
      }
    }
    Enums: {
      app_role: "organizer" | "admin" | "coach"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">
        Args: {
          p_category_id: string
          p_format: string
          p_settings?: Json
          p_tournament_id: string
        }
        Returns: string
      }
      reset_tournament_draw: {
        Args: { p_draw_id: string }
        Returns: undefined
      }

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["organizer", "admin", "coach"],
    },
  },
} as const
