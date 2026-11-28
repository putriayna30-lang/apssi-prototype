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
          name: string
          verified: boolean
        }
        Insert: {
          city?: string
          created_at?: string
          id?: string
          name: string
          verified?: boolean
        }
        Update: {
          city?: string
          created_at?: string
          id?: string
          name?: string
          verified?: boolean
        }
        Relationships: []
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
          away_team: string
          category: string
          created_at: string
          home_team: string
          id: string
          kickoff_at: string
          tournament_name: string
          venue: string
        }
        Insert: {
          away_team: string
          category: string
          created_at?: string
          home_team: string
          id?: string
          kickoff_at: string
          tournament_name: string
          venue?: string
        }
        Update: {
          away_team?: string
          category?: string
          created_at?: string
          home_team?: string
          id?: string
          kickoff_at?: string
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
      check_in_player: {
        Args: { _code: string; _match_id: string; _method?: string }
        Returns: Json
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
      log_consent_audit: {
        Args: { p_action: string; p_details: Json; p_player_id: string }
        Returns: undefined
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
