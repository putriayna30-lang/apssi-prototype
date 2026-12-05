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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      club_members: {
        Row: {
          club_id: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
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
          id: string
          legal_doc_url: string | null
          name: string
          verification_notes: string | null
          verification_status: string
          verified: boolean
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string
          created_at?: string
          id?: string
          legal_doc_url?: string | null
          name: string
          verification_notes?: string | null
          verification_status?: string
          verified?: boolean
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          city?: string
          created_at?: string
          id?: string
          legal_doc_url?: string | null
          name?: string
          verification_notes?: string | null
          verification_status?: string
          verified?: boolean
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: []
      }
      coach_licenses: {
        Row: {
          club_id: string | null
          coach_name: string
          created_at: string
          document_url: string | null
          id: string
          issuer: string
          license_number: string
          license_type: string
          status: string
          updated_at: string
          user_id: string
          valid_until: string | null
          verification_notes: string | null
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          club_id?: string | null
          coach_name: string
          created_at?: string
          document_url?: string | null
          id?: string
          issuer?: string
          license_number: string
          license_type: string
          status?: string
          updated_at?: string
          user_id: string
          valid_until?: string | null
          verification_notes?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          club_id?: string | null
          coach_name?: string
          created_at?: string
          document_url?: string | null
          id?: string
          issuer?: string
          license_number?: string
          license_type?: string
          status?: string
          updated_at?: string
          user_id?: string
          valid_until?: string | null
          verification_notes?: string | null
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
          plan: NonNullable<Json>
          player_id: string
        }
        ComputedFields: never
        Insert: {
          assessment_id?: string | null
          created_at?: string
          created_by: string
          id?: string
          model?: string
          plan: NonNullable<Json>
          player_id: string
        }
        Update: {
          assessment_id?: string | null
          created_at?: string
          created_by?: string
          id?: string
          model?: string
          plan?: NonNullable<Json>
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
        ComputedFields: never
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
          notes: string | null
          player_id: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: string
          club_id: string
          created_at?: string
          due_date: string
          id?: string
          notes?: string | null
          player_id: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: string
          club_id?: string
          created_at?: string
          due_date?: string
          id?: string
          notes?: string | null
          player_id?: string
          status?: string
          title?: string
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
            foreignKeyName: "invoices_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
          created_at: string
          home_score: number
          home_team: string
          id: string
          kickoff_at: string
          referee_id: string | null
          status: string
          tournament_name: string
          venue: string
        }
        ComputedFields: never
        Insert: {
          away_score?: number
          away_team: string
          category: string
          created_at?: string
          home_score?: number
          home_team: string
          id?: string
          kickoff_at: string
          referee_id?: string | null
          status?: string
          tournament_name: string
          venue?: string
        }
        Update: {
          away_score?: number
          away_team?: string
          category?: string
          created_at?: string
          home_score?: number
          home_team?: string
          id?: string
          kickoff_at?: string
          referee_id?: string | null
          status?: string
          tournament_name?: string
          venue?: string
        }
        Relationships: []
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
          scores: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          average: number
          coach_id: string
          created_at?: string
          id?: string
          note?: string
          period: string
          player_id: string
          scores: NonNullable<Json>
        }
        Update: {
          average?: number
          coach_id?: string
          created_at?: string
          id?: string
          note?: string
          period?: string
          player_id?: string
          scores?: NonNullable<Json>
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
          metadata: NonNullable<Json>
          player_id: string
          registration_id: string
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          award_title: string
          certificate_no: string
          created_at?: string
          id?: string
          issue_date?: string
          metadata?: NonNullable<Json>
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
          metadata?: NonNullable<Json>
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
          details: NonNullable<Json>
          id: string
          player_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          player_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
      tournament_categories: {
        Row: {
          code: string
          id: string
          max_birth_year: number
          max_squad_size: number
          min_birth_year: number
          tournament_id: string
        }
        ComputedFields: never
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
        ComputedFields: never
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
      tournament_squad: {
        Row: {
          id: string
          jersey_number: number | null
          player_id: string
          registration_id: string
          screening_status: string
        }
        ComputedFields: never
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
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          end_date: string
          id?: string
          name: string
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
      check_in_player: {
        Args: { _code: string; _match_id: string; _method?: string }
        Returns: Json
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
      review_referee_license: {
        Args: { p_license_id: string; p_reason?: string; p_status: string }
        Returns: undefined
      }
      review_tournament_sanction: {
        Args: {
          p_reason?: string
          p_sanction_number?: string
          p_status: string
          p_tournament_id: string
        }
        Returns: undefined
      }
      submit_coach_license: {
        Args: {
          _club_id?: string
          _coach_name: string
          _doc_url?: string
          _license_number: string
          _license_type: string
          _valid_until?: string
        }
        Returns: Json
      }
      upsert_match_evaluations: {
        Args: { p_evaluations: Json }
        Returns: number
      }
      verify_club_status: {
        Args: { _club_id: string; _notes?: string; _status: string }
        Returns: Json
      }
      verify_coach_license: {
        Args: { _license_id: string; _notes?: string; _status: string }
        Returns: Json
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
