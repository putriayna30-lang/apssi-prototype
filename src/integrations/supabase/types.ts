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
      apssi_certificates: {
        Row: {
          certificate_no: string
          certificate_type: string
          cpd_points: number
          created_at: string
          event_id: string | null
          id: string
          issue_date: string
          metadata: NonNullable<Json>
          recipient_name: string
          registration_id: string | null
          signatory_name: string
          signatory_position: string
          status: string
          title: string
          user_id: string
          verification_token: string
        }
        ComputedFields: never
        Insert: {
          certificate_no: string
          certificate_type: string
          cpd_points?: number
          created_at?: string
          event_id?: string | null
          id?: string
          issue_date?: string
          metadata?: NonNullable<Json>
          recipient_name: string
          registration_id?: string | null
          signatory_name: string
          signatory_position: string
          status?: string
          title: string
          user_id: string
          verification_token?: string
        }
        Update: {
          certificate_no?: string
          certificate_type?: string
          cpd_points?: number
          created_at?: string
          event_id?: string | null
          id?: string
          issue_date?: string
          metadata?: NonNullable<Json>
          recipient_name?: string
          registration_id?: string | null
          signatory_name?: string
          signatory_position?: string
          status?: string
          title?: string
          user_id?: string
          verification_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "apssi_certificates_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "apssi_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apssi_certificates_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "apssi_event_registrations"
            referencedColumns: ["id"]
          },
        ]
      }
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
        ComputedFields: never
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
      apssi_event_registrations: {
        Row: {
          attended_at: string | null
          created_at: string
          event_id: string
          id: string
          notes: string | null
          payment_status: string
          qr_token: string
          registration_status: string
          ticket_number: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attended_at?: string | null
          created_at?: string
          event_id: string
          id?: string
          notes?: string | null
          payment_status?: string
          qr_token?: string
          registration_status?: string
          ticket_number: string
          user_id: string
        }
        Update: {
          attended_at?: string | null
          created_at?: string
          event_id?: string
          id?: string
          notes?: string | null
          payment_status?: string
          qr_token?: string
          registration_status?: string
          ticket_number?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "apssi_event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "apssi_events"
            referencedColumns: ["id"]
          },
        ]
      }
      apssi_events: {
        Row: {
          banner_url: string | null
          category: string | null
          chapter_id: string
          cpd_points: number
          created_at: string
          created_by: string
          end_date: string
          event_type: string
          fee_amount: number
          fee_type: string
          id: string
          instructor_name: string | null
          quota: number
          registered_count: number
          slug: string | null
          start_date: string
          status: string
          title: string
          venue: string
        }
        ComputedFields: never
        Insert: {
          banner_url?: string | null
          category?: string | null
          chapter_id: string
          cpd_points?: number
          created_at?: string
          created_by: string
          end_date: string
          event_type: string
          fee_amount?: number
          fee_type?: string
          id?: string
          instructor_name?: string | null
          quota?: number
          registered_count?: number
          slug?: string | null
          start_date: string
          status?: string
          title: string
          venue: string
        }
        Update: {
          banner_url?: string | null
          category?: string | null
          chapter_id?: string
          cpd_points?: number
          created_at?: string
          created_by?: string
          end_date?: string
          event_type?: string
          fee_amount?: number
          fee_type?: string
          id?: string
          instructor_name?: string | null
          quota?: number
          registered_count?: number
          slug?: string | null
          start_date?: string
          status?: string
          title?: string
          venue?: string
        }
        Relationships: [
          {
            foreignKeyName: "apssi_events_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "apssi_chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      apssi_letters: {
        Row: {
          chapter_id: string
          created_at: string
          created_by: string
          document_path: string | null
          id: string
          issue_date: string
          letter_number: string
          letter_type: string
          recipient: string | null
          signer_name: string
          signer_position: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          created_at?: string
          created_by: string
          document_path?: string | null
          id?: string
          issue_date: string
          letter_number: string
          letter_type: string
          recipient?: string | null
          signer_name: string
          signer_position: string
          status?: string
          title: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          created_by?: string
          document_path?: string | null
          id?: string
          issue_date?: string
          letter_number?: string
          letter_type?: string
          recipient?: string | null
          signer_name?: string
          signer_position?: string
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "apssi_letters_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "apssi_chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      apssi_officials: {
        Row: {
          chapter_id: string
          created_at: string
          id: string
          position: string
          sk_document_url: string | null
          sk_number: string
          status: string
          tenure_end: string
          tenure_start: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          created_at?: string
          id?: string
          position: string
          sk_document_url?: string | null
          sk_number: string
          status?: string
          tenure_end: string
          tenure_start: string
          updated_at?: string
          user_id: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          id?: string
          position?: string
          sk_document_url?: string | null
          sk_number?: string
          status?: string
          tenure_end?: string
          tenure_start?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "apssi_officials_chapter_id_fkey"
            columns: ["chapter_id"]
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
          address: string | null
          applicant_user_id: string | null
          city: string
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          document_url: string | null
          email: string | null
          founded_year: number | null
          id: string
          legal_entity_type: string | null
          legal_status: string
          logo_url: string | null
          name: string
          registration_number: string | null
          rejection_reason: string | null
          verification_status: string
          verified: boolean
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          applicant_user_id?: string | null
          city?: string
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          document_url?: string | null
          email?: string | null
          founded_year?: number | null
          id?: string
          legal_entity_type?: string | null
          legal_status?: string
          logo_url?: string | null
          name: string
          registration_number?: string | null
          rejection_reason?: string | null
          verification_status?: string
          verified?: boolean
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          address?: string | null
          applicant_user_id?: string | null
          city?: string
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          document_url?: string | null
          email?: string | null
          founded_year?: number | null
          id?: string
          legal_entity_type?: string | null
          legal_status?: string
          logo_url?: string | null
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
      coach_achievements: {
        Row: {
          coach_user_id: string
          created_at: string
          description: string | null
          id: string
          title: string
          year: number
        }
        ComputedFields: never
        Insert: {
          coach_user_id: string
          created_at?: string
          description?: string | null
          id?: string
          title: string
          year: number
        }
        Update: {
          coach_user_id?: string
          created_at?: string
          description?: string | null
          id?: string
          title?: string
          year?: number
        }
        Relationships: []
      }
      coach_apssi_profiles: {
        Row: {
          bio: string
          birth_date: string | null
          birth_place: string | null
          chapter_id: string
          coach_user_id: string
          created_at: string
          cv_slug: string | null
          domicile: string
          dpc_notes: string | null
          dpc_reviewed_at: string | null
          dpc_reviewed_by: string | null
          dpc_verified_at: string | null
          dpc_verified_by: string | null
          draft_name: string | null
          full_name: string
          gender: string | null
          headline: string
          id: string
          id_card_url: string | null
          issued_at: string | null
          kta_number: string | null
          license_doc_url: string | null
          license_level: string | null
          license_number: string | null
          license_year: number | null
          nik: string | null
          phone_contact: string
          photo_url: string | null
          registration_status: string
          rejection_reason: string | null
          specializations: string[]
          target_age_groups: string[]
          updated_at: string
          valid_until: string | null
          verification_token: string | null
        }
        ComputedFields: never
        Insert: {
          bio?: string
          birth_date?: string | null
          birth_place?: string | null
          chapter_id: string
          coach_user_id: string
          created_at?: string
          cv_slug?: string | null
          domicile?: string
          dpc_notes?: string | null
          dpc_reviewed_at?: string | null
          dpc_reviewed_by?: string | null
          dpc_verified_at?: string | null
          dpc_verified_by?: string | null
          draft_name?: string | null
          full_name: string
          gender?: string | null
          headline?: string
          id?: string
          id_card_url?: string | null
          issued_at?: string | null
          kta_number?: string | null
          license_doc_url?: string | null
          license_level?: string | null
          license_number?: string | null
          license_year?: number | null
          nik?: string | null
          phone_contact?: string
          photo_url?: string | null
          registration_status?: string
          rejection_reason?: string | null
          specializations?: string[]
          target_age_groups?: string[]
          updated_at?: string
          valid_until?: string | null
          verification_token?: string | null
        }
        Update: {
          bio?: string
          birth_date?: string | null
          birth_place?: string | null
          chapter_id?: string
          coach_user_id?: string
          created_at?: string
          cv_slug?: string | null
          domicile?: string
          dpc_notes?: string | null
          dpc_reviewed_at?: string | null
          dpc_reviewed_by?: string | null
          dpc_verified_at?: string | null
          dpc_verified_by?: string | null
          draft_name?: string | null
          full_name?: string
          gender?: string | null
          headline?: string
          id?: string
          id_card_url?: string | null
          issued_at?: string | null
          kta_number?: string | null
          license_doc_url?: string | null
          license_level?: string | null
          license_number?: string | null
          license_year?: number | null
          nik?: string | null
          phone_contact?: string
          photo_url?: string | null
          registration_status?: string
          rejection_reason?: string | null
          specializations?: string[]
          target_age_groups?: string[]
          updated_at?: string
          valid_until?: string | null
          verification_token?: string | null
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
      coach_community_categories: {
        Row: {
          created_at: string | null
          description: string | null
          focus_area: string
          icon: string | null
          id: string
          name: string
          slug: string
          sort_order: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          focus_area: string
          icon?: string | null
          id?: string
          name: string
          slug: string
          sort_order?: number | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          focus_area?: string
          icon?: string | null
          id?: string
          name?: string
          slug?: string
          sort_order?: number | null
        }
        Relationships: []
      }
      coach_community_posts: {
        Row: {
          author_user_id: string
          category_id: string
          content: string
          created_at: string | null
          id: string
          is_locked: boolean | null
          is_pinned: boolean | null
          reply_count: number | null
          status: string
          tactical_notes: string | null
          tags: string[] | null
          title: string
          updated_at: string | null
          upvote_count: number | null
        }
        ComputedFields: never
        Insert: {
          author_user_id: string
          category_id: string
          content: string
          created_at?: string | null
          id?: string
          is_locked?: boolean | null
          is_pinned?: boolean | null
          reply_count?: number | null
          status?: string
          tactical_notes?: string | null
          tags?: string[] | null
          title: string
          updated_at?: string | null
          upvote_count?: number | null
        }
        Update: {
          author_user_id?: string
          category_id?: string
          content?: string
          created_at?: string | null
          id?: string
          is_locked?: boolean | null
          is_pinned?: boolean | null
          reply_count?: number | null
          status?: string
          tactical_notes?: string | null
          tags?: string[] | null
          title?: string
          updated_at?: string | null
          upvote_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "coach_community_posts_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "coach_community_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_community_reactions: {
        Row: {
          created_at: string | null
          id: string
          post_id: string | null
          reaction_type: string
          reply_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          post_id?: string | null
          reaction_type: string
          reply_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          post_id?: string | null
          reaction_type?: string
          reply_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_community_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "coach_community_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_community_reactions_reply_id_fkey"
            columns: ["reply_id"]
            isOneToOne: false
            referencedRelation: "coach_community_replies"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_community_replies: {
        Row: {
          author_user_id: string
          content: string
          created_at: string | null
          id: string
          parent_reply_id: string | null
          post_id: string
          status: string
          updated_at: string | null
          upvote_count: number | null
        }
        ComputedFields: never
        Insert: {
          author_user_id: string
          content: string
          created_at?: string | null
          id?: string
          parent_reply_id?: string | null
          post_id: string
          status?: string
          updated_at?: string | null
          upvote_count?: number | null
        }
        Update: {
          author_user_id?: string
          content?: string
          created_at?: string | null
          id?: string
          parent_reply_id?: string | null
          post_id?: string
          status?: string
          updated_at?: string | null
          upvote_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "coach_community_replies_parent_reply_id_fkey"
            columns: ["parent_reply_id"]
            isOneToOne: false
            referencedRelation: "coach_community_replies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_community_replies_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "coach_community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_community_reports: {
        Row: {
          created_at: string | null
          id: string
          notes: string | null
          post_id: string | null
          reason: string
          reply_id: string | null
          reporter_user_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          notes?: string | null
          post_id?: string | null
          reason: string
          reply_id?: string | null
          reporter_user_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string | null
          id?: string
          notes?: string | null
          post_id?: string | null
          reason?: string
          reply_id?: string | null
          reporter_user_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_community_reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "coach_community_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_community_reports_reply_id_fkey"
            columns: ["reply_id"]
            isOneToOne: false
            referencedRelation: "coach_community_replies"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_cpd_records: {
        Row: {
          certificate_id: string | null
          coach_user_id: string
          completion_date: string
          cpd_points: number
          created_at: string
          event_id: string
          event_title: string
          id: string
          notes: string | null
          verified_by_official_id: string | null
        }
        ComputedFields: never
        Insert: {
          certificate_id?: string | null
          coach_user_id: string
          completion_date: string
          cpd_points?: number
          created_at?: string
          event_id: string
          event_title: string
          id?: string
          notes?: string | null
          verified_by_official_id?: string | null
        }
        Update: {
          certificate_id?: string | null
          coach_user_id?: string
          completion_date?: string
          cpd_points?: number
          created_at?: string
          event_id?: string
          event_title?: string
          id?: string
          notes?: string | null
          verified_by_official_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coach_cpd_records_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "apssi_events"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_experiences: {
        Row: {
          achievements: string | null
          age_group: string | null
          coach_user_id: string
          created_at: string
          end_year: number | null
          id: string
          is_current: boolean
          organization_name: string
          role_title: string
          start_year: number
        }
        ComputedFields: never
        Insert: {
          achievements?: string | null
          age_group?: string | null
          coach_user_id: string
          created_at?: string
          end_year?: number | null
          id?: string
          is_current?: boolean
          organization_name: string
          role_title: string
          start_year: number
        }
        Update: {
          achievements?: string | null
          age_group?: string | null
          coach_user_id?: string
          created_at?: string
          end_year?: number | null
          id?: string
          is_current?: boolean
          organization_name?: string
          role_title?: string
          start_year?: number
        }
        Relationships: []
      }
      coach_job_applications: {
        Row: {
          applied_license_level: string
          coach_user_id: string
          cover_letter: string
          created_at: string
          id: string
          job_id: string
          kta_profile_id: string | null
          portfolio_summary: string | null
          review_notes: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          applied_license_level: string
          coach_user_id: string
          cover_letter: string
          created_at?: string
          id?: string
          job_id: string
          kta_profile_id?: string | null
          portfolio_summary?: string | null
          review_notes?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          applied_license_level?: string
          coach_user_id?: string
          cover_letter?: string
          created_at?: string
          id?: string
          job_id?: string
          kta_profile_id?: string | null
          portfolio_summary?: string | null
          review_notes?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_job_applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "coach_job_postings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_job_applications_kta_profile_id_fkey"
            columns: ["kta_profile_id"]
            isOneToOne: false
            referencedRelation: "coach_apssi_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_job_postings: {
        Row: {
          age_groups: string[]
          club_id: string
          created_at: string
          created_by: string
          deadline: string
          description: string
          employment_type: string
          id: string
          location_details: string
          min_license: string
          preferred_chapter_id: string | null
          requirements: string | null
          salary_range: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          age_groups?: string[]
          club_id: string
          created_at?: string
          created_by: string
          deadline: string
          description: string
          employment_type: string
          id?: string
          location_details?: string
          min_license: string
          preferred_chapter_id?: string | null
          requirements?: string | null
          salary_range?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          age_groups?: string[]
          club_id?: string
          created_at?: string
          created_by?: string
          deadline?: string
          description?: string
          employment_type?: string
          id?: string
          location_details?: string
          min_license?: string
          preferred_chapter_id?: string | null
          requirements?: string | null
          salary_range?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_job_postings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_job_postings_preferred_chapter_id_fkey"
            columns: ["preferred_chapter_id"]
            isOneToOne: false
            referencedRelation: "apssi_chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_licenses: {
        Row: {
          certificate_url: string | null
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
        ComputedFields: never
        Insert: {
          certificate_url?: string | null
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
          certificate_url?: string | null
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
      coaching_bookmarks: {
        Row: {
          created_at: string
          id: string
          item_id: string
          item_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          item_type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          item_type?: string
          user_id?: string
        }
        Relationships: []
      }
      coaching_comments: {
        Row: {
          comment: string
          created_at: string
          id: string
          plan_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment: string
          created_at?: string
          id?: string
          plan_id: string
          user_id: string
        }
        Update: {
          comment?: string
          created_at?: string
          id?: string
          plan_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coaching_comments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "coaching_session_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      coaching_drills: {
        Row: {
          age_category: string
          author_user_id: string
          coaching_points: string[]
          created_at: string
          description: string
          diagram_url: string | null
          duration_minutes: number
          equipment: string[]
          filanesia_moment: string
          id: string
          is_official_apssi: boolean
          is_public: boolean
          phase_type: string
          player_count_max: number
          player_count_min: number
          title: string
          topic: string
          updated_at: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          age_category: string
          author_user_id: string
          coaching_points?: string[]
          created_at?: string
          description?: string
          diagram_url?: string | null
          duration_minutes?: number
          equipment?: string[]
          filanesia_moment: string
          id?: string
          is_official_apssi?: boolean
          is_public?: boolean
          phase_type: string
          player_count_max?: number
          player_count_min?: number
          title: string
          topic: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          age_category?: string
          author_user_id?: string
          coaching_points?: string[]
          created_at?: string
          description?: string
          diagram_url?: string | null
          duration_minutes?: number
          equipment?: string[]
          filanesia_moment?: string
          id?: string
          is_official_apssi?: boolean
          is_public?: boolean
          phase_type?: string
          player_count_max?: number
          player_count_min?: number
          title?: string
          topic?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: []
      }
      coaching_session_plans: {
        Row: {
          age_group: string
          author_user_id: string
          category: string
          clone_count: number
          club_id: string | null
          coaching_points: string[]
          created_at: string
          description: string
          diagram_url: string | null
          equipment: string[]
          filanesia_moment: string
          id: string
          phases: NonNullable<Json>
          player_count: number
          publication_status: string
          title: string
          total_duration_minutes: number
          training_objective: string
          updated_at: string
          video_url: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          age_group: string
          author_user_id: string
          category?: string
          clone_count?: number
          club_id?: string | null
          coaching_points?: string[]
          created_at?: string
          description?: string
          diagram_url?: string | null
          equipment?: string[]
          filanesia_moment: string
          id?: string
          phases?: NonNullable<Json>
          player_count?: number
          publication_status?: string
          title: string
          total_duration_minutes?: number
          training_objective: string
          updated_at?: string
          video_url?: string | null
          visibility?: string
        }
        Update: {
          age_group?: string
          author_user_id?: string
          category?: string
          clone_count?: number
          club_id?: string | null
          coaching_points?: string[]
          created_at?: string
          description?: string
          diagram_url?: string | null
          equipment?: string[]
          filanesia_moment?: string
          id?: string
          phases?: NonNullable<Json>
          player_count?: number
          publication_status?: string
          title?: string
          total_duration_minutes?: number
          training_objective?: string
          updated_at?: string
          video_url?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "coaching_session_plans_club_id_fkey"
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
        ComputedFields: never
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
          invoice_no: string | null
          match_id: string | null
          notes: string | null
          paid_at: string | null
          player_id: string
          status: string
          title: string
          tournament_id: string | null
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
          invoice_no?: string | null
          match_id?: string | null
          notes?: string | null
          paid_at?: string | null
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
          paid_at?: string | null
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
          tournament_id: string | null
          tournament_name: string
          venue: string
        }
        ComputedFields: never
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
          tournament_id?: string | null
          tournament_name: string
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
          tournament_id?: string | null
          tournament_name?: string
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
      notifications: {
        Row: {
          action_url: string | null
          created_at: string
          created_by: string
          id: string
          message: string
          metadata: NonNullable<Json>
          recipient_user_id: string
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          action_url?: string | null
          created_at?: string
          created_by: string
          id?: string
          message: string
          metadata?: NonNullable<Json>
          recipient_user_id: string
          title: string
          type: string
        }
        Update: {
          action_url?: string | null
          created_at?: string
          created_by?: string
          id?: string
          message?: string
          metadata?: NonNullable<Json>
          recipient_user_id?: string
          title?: string
          type?: string
        }
        Relationships: []
      }
      parent_link_claims: {
        Row: {
          claimant_user_id: string
          created_at: string
          id: string
          player_id: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          claimant_user_id: string
          created_at?: string
          id?: string
          player_id: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          claimant_user_id?: string
          created_at?: string
          id?: string
          player_id?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_link_claims_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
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
          dominant_foot: string | null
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
          dominant_foot?: string | null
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
          dominant_foot?: string | null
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
          bola_id: string
          created_at: string
          display_name: string
          id: string
          preferences: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bola_id?: string
          created_at?: string
          display_name?: string
          id: string
          preferences?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          bola_id?: string
          created_at?: string
          display_name?: string
          id?: string
          preferences?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      account_onboarding: {
        Row: {
          completed_at: string | null
          created_at: string
          selected_intent: string | null
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          selected_intent?: string | null
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          selected_intent?: string | null
          user_id?: string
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
      scout_contact_requests: {
        Row: {
          created_at: string
          guardian_contact_email: string | null
          id: string
          message: string
          player_id: string
          purpose: string
          responded_at: string | null
          response_note: string | null
          scout_user_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          guardian_contact_email?: string | null
          id?: string
          message: string
          player_id: string
          purpose: string
          responded_at?: string | null
          response_note?: string | null
          scout_user_id: string
          status?: string
        }
        Update: {
          created_at?: string
          guardian_contact_email?: string | null
          id?: string
          message?: string
          player_id?: string
          purpose?: string
          responded_at?: string | null
          response_note?: string | null
          scout_user_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "scout_contact_requests_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      scout_profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          license_number: string | null
          organization_name: string
          phone: string | null
          updated_at: string
          user_id: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id?: string
          license_number?: string | null
          organization_name: string
          phone?: string | null
          updated_at?: string
          user_id: string
          verification_status?: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          license_number?: string | null
          organization_name?: string
          phone?: string | null
          updated_at?: string
          user_id?: string
          verification_status?: string
        }
        Relationships: []
      }
      scout_watchlists: {
        Row: {
          created_at: string
          id: string
          notes: string
          player_id: string
          priority: string
          scout_user_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notes?: string
          player_id: string
          priority?: string
          scout_user_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string
          player_id?: string
          priority?: string
          scout_user_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scout_watchlists_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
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
      tournament_draws: {
        Row: {
          category_id: string
          drawn_at: string
          drawn_by: string
          format: string
          id: string
          settings: NonNullable<Json>
          status: string
          total_teams: number
          tournament_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          drawn_at?: string
          drawn_by: string
          format: string
          id?: string
          settings?: NonNullable<Json>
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
          settings?: NonNullable<Json>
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
        ComputedFields: never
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
        ComputedFields: never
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
          session_plan_id: string | null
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
          session_plan_id?: string | null
          starts_at: string
          team: string
          title: string
          venue?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          session_plan_id?: string | null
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
          {
            foreignKeyName: "training_sessions_session_plan_id_fkey"
            columns: ["session_plan_id"]
            isOneToOne: false
            referencedRelation: "coaching_session_plans"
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
      apply_coach_job: {
        Args: {
          _cover_letter: string
          _job_id: string
          _portfolio_summary?: string
        }
        Returns: Json
      }
      assign_match_referee: {
        Args: { p_match_id: string; p_referee_user_id: string }
        Returns: undefined
      }
      can_manage_apssi_chapter: {
        Args: { _target_chapter_id: string; _user_id: string }
        Returns: boolean
      }
      can_record_match_event: {
        Args: {
          p_assisted_by_player_id: string
          p_event_type: string
          p_match_id: string
          p_player_id: string
          p_sub_in_player_id: string
          p_team_id: string
        }
        Returns: boolean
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
      check_in_event_participant: {
        Args: { p_event_id: string; p_qr_token: string }
        Returns: Json
      }
      check_in_player: {
        Args: { _code: string; _match_id: string; _method?: string }
        Returns: Json
      }
      complete_account_onboarding: {
        Args: { p_selected_intent: string }
        Returns: Json
      }
      clone_session_plan: { Args: { _source_id: string }; Returns: string }
      confirm_match_assignment: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      dispatch_notification: {
        Args: {
          p_action_url?: string
          p_message: string
          p_metadata?: Json
          p_recipient_user_id: string
          p_title: string
          p_type: string
        }
        Returns: string
      }
      generate_tournament_draw: {
        Args: {
          p_category_id: string
          p_format: string
          p_settings?: Json
          p_tournament_id: string
        }
        Returns: string
      }
      get_apssi_intelligence_metrics: {
        Args: { p_chapter_id?: string }
        Returns: Json
      }
      get_club_verification_queue: {
        Args: Record<PropertyKey, never>
        Returns: {
          address: string
          applicant_user_id: string
          city: string
          contact_name: string
          contact_phone: string
          created_at: string
          document_url: string
          founded_year: number
          id: string
          legal_entity_type: string
          legal_status: string
          logo_url: string
          name: string
          registration_number: string
          rejection_reason: string
          verified: boolean
        }[]
      }
      get_current_apssi_officer_context: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_fine_notification_recipients: {
        Args: { p_invoice_id: string }
        Returns: {
          recipient_user_id: string
        }[]
      }
      get_match_referee_reports: {
        Args: { p_match_ids: string[] }
        Returns: {
          id: string
          incident_report: string
          referee_notes: string
        }[]
      }
      get_my_parent_link_claims: {
        Args: Record<PropertyKey, never>
        Returns: {
          claim_id: string
          player_id: string
          player_name: string
          football_id: string
          category: string
          club_id: string
          club_name: string
          status: string
          review_note: string | null
          created_at: string
          reviewed_at: string | null
        }[]
      }
      get_parent_scout_contact_requests: {
        Args: { p_player_id: string }
        Returns: {
          created_at: string
          message: string
          player_id: string
          purpose: string
          request_id: string
          responded_at: string
          scout_license_number: string
          scout_name: string
          scout_organization: string
          scout_verified: boolean
          status: string
        }[]
      }
      get_pending_parent_link_claims: {
        Args: Record<PropertyKey, never>
        Returns: {
          claim_id: string
          claimant_email: string
          claimant_user_id: string
          club_id: string
          club_name: string
          created_at: string
          football_id: string
          player_id: string
          player_name: string
        }[]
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
      get_public_coach_cv: { Args: { p_kta_token: string }; Returns: Json }
      get_scouting_talent_pool: {
        Args: {
          p_age_group: string
          p_dominant_foot: string
          p_min_matches: number
          p_position: string
        }
        Returns: {
          age: number
          birth_year: number
          category: string
          club_name: string
          contact_request_status: string
          development_score: number
          dominant_foot: string
          goals_count: number
          initials: string
          is_in_watchlist: boolean
          masked_football_id: string
          official_matches_count: number
          player_id: string
          position: string
          red_cards_count: number
          region: string
          trend: string
          yellow_cards_count: number
        }[]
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
      get_verified_clubs_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          city: string
          contact_name: string
          contact_phone: string
          id: string
          legal_status: string
          logo_url: string
          name: string
          registration_number: string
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
      issue_event_certificates: { Args: { p_event_id: string }; Returns: Json }
      issue_participation_certificates: {
        Args: { p_tournament_id: string }
        Returns: number
      }
      log_consent_audit: {
        Args: { p_action: string; p_details: Json; p_player_id: string }
        Returns: undefined
      }
      next_coach_kta_number: { Args: { _chapter_id: string }; Returns: string }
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
      register_apssi_event: { Args: { p_event_id: string }; Returns: Json }
      register_club_application: {
        Args: {
          _address?: string
          _city: string
          _contact_name: string
          _contact_phone: string
          _document_url?: string
          _founded_year?: number
          _legal_entity_type?: string
          _logo_url?: string
          _name: string
          _registration_number?: string
        }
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
      request_parent_link_claim: {
        Args: { p_birth_date: string; p_football_id: string }
        Returns: Json
      }
      request_scout_contact: {
        Args: { p_message: string; p_player_id: string; p_purpose: string }
        Returns: string
      }
      reset_tournament_draw: { Args: { p_draw_id: string }; Returns: undefined }
      respond_scout_contact: {
        Args: { p_note: string; p_request_id: string; p_status: string }
        Returns: undefined
      }
      resubmit_club_verification: {
        Args: {
          _club_id: string
          _document_url: string
          _notes?: string
          _registration_number: string
        }
        Returns: undefined
      }
      review_club_verification: {
        Args: { p_club_id: string; p_reason?: string; p_status: string }
        Returns: undefined
      }
      review_coach_job_application: {
        Args: {
          _application_id: string
          _new_status: string
          _review_notes?: string
        }
        Returns: Json
      }
      review_coach_kta_application: {
        Args: {
          _action: string
          _notes?: string
          _profile_id: string
          _rejection_reason?: string
        }
        Returns: Json
      }
      review_coach_license: {
        Args: { p_license_id: string; p_reason?: string; p_status: string }
        Returns: undefined
      }
      review_parent_link_claim: {
        Args: { p_claim_id: string; p_decision: string; p_note?: string }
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
      revoke_disciplinary_sanction: {
        Args: { p_revoke_reason: string; p_sanction_id: string }
        Returns: undefined
      }
      search_apssi_official_candidates: {
        Args: { p_chapter_id: string; p_query: string }
        Returns: {
          display_name: string
          user_id: string
        }[]
      }
      submit_coach_kta_application: {
        Args: {
          _birth_date?: string
          _birth_place?: string
          _chapter_id: string
          _expiry_date?: string
          _full_name: string
          _gender?: string
          _id_card_url?: string
          _issued_year?: number
          _license_doc_url?: string
          _license_level?: string
          _license_number?: string
          _nik?: string
          _phone_contact?: string
          _photo_url?: string
        }
        Returns: Json
      }
      submit_match_referee_report: {
        Args: {
          p_incident_report: string
          p_match_id: string
          p_referee_notes: string
        }
        Returns: undefined
      }
      toggle_scout_watchlist: {
        Args: { p_notes: string; p_player_id: string; p_priority: string }
        Returns: boolean
      }
      update_tournament_referee_delegation: {
        Args: { p_authority: string; p_tournament_id: string }
        Returns: undefined
      }
      upsert_apssi_official: {
        Args: {
          p_chapter_id: string
          p_position: string
          p_sk_document_url?: string
          p_sk_number: string
          p_status?: string
          p_tenure_end: string
          p_tenure_start: string
          p_user_id: string
        }
        Returns: {
          chapter_id: string
          created_at: string
          id: string
          position: string
          sk_document_url: string | null
          sk_number: string
          status: string
          tenure_end: string
          tenure_start: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "apssi_officials"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_match_evaluations: {
        Args: { p_evaluations: Json }
        Returns: number
      }
      verify_apssi_certificate: { Args: { p_token: string }; Returns: Json }
      verify_coach_kta: { Args: { _token: string }; Returns: Json }
      verify_invoice_payment: {
        Args: { p_payment_id: string }
        Returns: undefined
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
