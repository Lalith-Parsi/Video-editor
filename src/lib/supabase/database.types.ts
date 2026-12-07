export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      ai_calls: {
        Row: {
          created_at: string;
          duration_ms: number | null;
          error: string | null;
          feature: string;
          id: number;
          input_tokens: number | null;
          model: string | null;
          ok: boolean;
          output_tokens: number | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          duration_ms?: number | null;
          error?: string | null;
          feature: string;
          id?: never;
          input_tokens?: number | null;
          model?: string | null;
          ok: boolean;
          output_tokens?: number | null;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          duration_ms?: number | null;
          error?: string | null;
          feature?: string;
          id?: never;
          input_tokens?: number | null;
          model?: string | null;
          ok?: boolean;
          output_tokens?: number | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ai_calls_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_flags: {
        Row: {
          category: string;
          confidence: number;
          created_at: string;
          details: string | null;
          id: number;
          reviewed_at: string | null;
          reviewed_by: string | null;
          source: string;
          status: string;
          subject_id: string;
          subject_type: string;
          subject_user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          confidence: number;
          created_at?: string;
          details?: string | null;
          id?: never;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          source: string;
          status?: string;
          subject_id: string;
          subject_type: string;
          subject_user_id?: string | null;
        };
        Update: {
          category?: string;
          confidence?: number;
          created_at?: string;
          details?: string | null;
          id?: never;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          source?: string;
          status?: string;
          subject_id?: string;
          subject_type?: string;
          subject_user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ai_flags_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ai_flags_subject_user_id_fkey";
            columns: ["subject_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_match_cache: {
        Row: {
          cache_key: string;
          created_at: string;
          feature: string;
          payload: NonNullable<Json>;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          cache_key: string;
          created_at?: string;
          feature: string;
          payload: NonNullable<Json>;
          user_id: string;
        };
        Update: {
          cache_key?: string;
          created_at?: string;
          feature?: string;
          payload?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_match_cache_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      creator_embeddings: {
        Row: {
          content_hash: string;
          embedding: string;
          embedding_updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          content_hash: string;
          embedding: string;
          embedding_updated_at?: string;
          user_id: string;
        };
        Update: {
          content_hash?: string;
          embedding?: string;
          embedding_updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "creator_embeddings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "editor_profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      disciplines: {
        Row: {
          label: string;
          slug: string;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          label: string;
          slug: string;
          sort?: number;
        };
        Update: {
          label?: string;
          slug?: string;
          sort?: number;
        };
        Relationships: [];
      };
      editor_profiles: {
        Row: {
          availability: string | null;
          bio: string | null;
          budget_max_cents: number | null;
          budget_min_cents: number | null;
          created_at: string;
          handle: string;
          headline: string | null;
          kind: string;
          languages: string[];
          niches: string[];
          other_countries: string[];
          plan: string;
          primary_discipline: string;
          rate_min_cents: number | null;
          secondary_disciplines: string[];
          services: string[];
          styles: string[];
          team_size: string | null;
          tools: string[];
          turnaround_days: number | null;
          updated_at: string;
          user_id: string;
          website: string | null;
        };
        ComputedFields: never;
        Insert: {
          availability?: string | null;
          bio?: string | null;
          budget_max_cents?: number | null;
          budget_min_cents?: number | null;
          created_at?: string;
          handle: string;
          headline?: string | null;
          kind?: string;
          languages?: string[];
          niches?: string[];
          other_countries?: string[];
          plan?: string;
          primary_discipline?: string;
          rate_min_cents?: number | null;
          secondary_disciplines?: string[];
          services?: string[];
          styles?: string[];
          team_size?: string | null;
          tools?: string[];
          turnaround_days?: number | null;
          updated_at?: string;
          user_id: string;
          website?: string | null;
        };
        Update: {
          availability?: string | null;
          bio?: string | null;
          budget_max_cents?: number | null;
          budget_min_cents?: number | null;
          created_at?: string;
          handle?: string;
          headline?: string | null;
          kind?: string;
          languages?: string[];
          niches?: string[];
          other_countries?: string[];
          plan?: string;
          primary_discipline?: string;
          rate_min_cents?: number | null;
          secondary_disciplines?: string[];
          services?: string[];
          styles?: string[];
          team_size?: string | null;
          tools?: string[];
          turnaround_days?: number | null;
          updated_at?: string;
          user_id?: string;
          website?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "editor_profiles_primary_discipline_fkey";
            columns: ["primary_discipline"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["slug"];
          },
          {
            foreignKeyName: "editor_profiles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      events: {
        Row: {
          created_at: string;
          id: number;
          target_id: string | null;
          type: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          target_id?: string | null;
          type: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: never;
          target_id?: string | null;
          type?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "events_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      hire_request_embeddings: {
        Row: {
          embedding: string;
          embedding_updated_at: string;
          request_id: string;
        };
        ComputedFields: never;
        Insert: {
          embedding: string;
          embedding_updated_at?: string;
          request_id: string;
        };
        Update: {
          embedding?: string;
          embedding_updated_at?: string;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hire_request_embeddings_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: true;
            referencedRelation: "hire_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      hire_requests: {
        Row: {
          budget_cents: number | null;
          budget_max_cents: number | null;
          created_at: string;
          deadline: string | null;
          description: string | null;
          discipline: string | null;
          editor_id: string;
          footage_url: string | null;
          held_for_review: boolean;
          hirer_id: string;
          id: string;
          message: string;
          package: string | null;
          project_scope: string | null;
          replied_at: string | null;
          reply: string | null;
          services_needed: string[];
          status: Database["public"]["Enums"]["hire_status"];
          target_kind: string;
          timeline: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          budget_cents?: number | null;
          budget_max_cents?: number | null;
          created_at?: string;
          deadline?: string | null;
          description?: string | null;
          discipline?: string | null;
          editor_id: string;
          footage_url?: string | null;
          held_for_review?: boolean;
          hirer_id?: string;
          id?: string;
          message: string;
          package?: string | null;
          project_scope?: string | null;
          replied_at?: string | null;
          reply?: string | null;
          services_needed?: string[];
          status?: Database["public"]["Enums"]["hire_status"];
          target_kind?: string;
          timeline?: string | null;
          updated_at?: string;
        };
        Update: {
          budget_cents?: number | null;
          budget_max_cents?: number | null;
          created_at?: string;
          deadline?: string | null;
          description?: string | null;
          discipline?: string | null;
          editor_id?: string;
          footage_url?: string | null;
          held_for_review?: boolean;
          hirer_id?: string;
          id?: string;
          message?: string;
          package?: string | null;
          project_scope?: string | null;
          replied_at?: string | null;
          reply?: string | null;
          services_needed?: string[];
          status?: Database["public"]["Enums"]["hire_status"];
          target_kind?: string;
          timeline?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hire_requests_discipline_fkey";
            columns: ["discipline"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["slug"];
          },
          {
            foreignKeyName: "hire_requests_editor_id_fkey";
            columns: ["editor_id"];
            isOneToOne: false;
            referencedRelation: "editor_profiles";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "hire_requests_hirer_id_fkey";
            columns: ["hirer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      hirer_needs: {
        Row: {
          budget_max_cents: number | null;
          budget_min_cents: number | null;
          content_hash: string | null;
          description: string;
          disciplines: string[];
          embedding: string | null;
          embedding_updated_at: string | null;
          hirer_id: string;
          share_with_creators: boolean;
          talent_kind: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          budget_max_cents?: number | null;
          budget_min_cents?: number | null;
          content_hash?: string | null;
          description: string;
          disciplines?: string[];
          embedding?: string | null;
          embedding_updated_at?: string | null;
          hirer_id: string;
          share_with_creators?: boolean;
          talent_kind?: string;
          updated_at?: string;
        };
        Update: {
          budget_max_cents?: number | null;
          budget_min_cents?: number | null;
          content_hash?: string | null;
          description?: string;
          disciplines?: string[];
          embedding?: string | null;
          embedding_updated_at?: string | null;
          hirer_id?: string;
          share_with_creators?: boolean;
          talent_kind?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "hirer_needs_hirer_id_fkey";
            columns: ["hirer_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          city: string | null;
          company: string | null;
          country: string | null;
          created_at: string;
          email: string | null;
          id: string;
          is_demo: boolean;
          name: string | null;
          role: Database["public"]["Enums"]["user_role"] | null;
          timezone: string | null;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          city?: string | null;
          company?: string | null;
          country?: string | null;
          created_at?: string;
          email?: string | null;
          id: string;
          is_demo?: boolean;
          name?: string | null;
          role?: Database["public"]["Enums"]["user_role"] | null;
          timezone?: string | null;
        };
        Update: {
          avatar_url?: string | null;
          city?: string | null;
          company?: string | null;
          country?: string | null;
          created_at?: string;
          email?: string | null;
          id?: string;
          is_demo?: boolean;
          name?: string | null;
          role?: Database["public"]["Enums"]["user_role"] | null;
          timezone?: string | null;
        };
        Relationships: [];
      };
      reel_fingerprints: {
        Row: {
          created_at: string;
          editor_id: string;
          hashes: string[];
          reel_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          editor_id: string;
          hashes: string[];
          reel_id: string;
        };
        Update: {
          created_at?: string;
          editor_id?: string;
          hashes?: string[];
          reel_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reel_fingerprints_editor_id_fkey";
            columns: ["editor_id"];
            isOneToOne: false;
            referencedRelation: "editor_profiles";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "reel_fingerprints_reel_id_fkey";
            columns: ["reel_id"];
            isOneToOne: true;
            referencedRelation: "reels";
            referencedColumns: ["id"];
          },
        ];
      };
      reel_pairs: {
        Row: {
          after_reel_id: string;
          before_reel_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          after_reel_id: string;
          before_reel_id: string;
          created_at?: string;
        };
        Update: {
          after_reel_id?: string;
          before_reel_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reel_pairs_after_reel_id_fkey";
            columns: ["after_reel_id"];
            isOneToOne: true;
            referencedRelation: "reels";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reel_pairs_before_reel_id_fkey";
            columns: ["before_reel_id"];
            isOneToOne: false;
            referencedRelation: "reels";
            referencedColumns: ["id"];
          },
        ];
      };
      reels: {
        Row: {
          created_at: string;
          discipline: string | null;
          duration_s: number | null;
          editor_id: string;
          format: Database["public"]["Enums"]["reel_format"];
          id: string;
          niche: string | null;
          poster_path: string | null;
          source_url: string | null;
          status: Database["public"]["Enums"]["reel_status"];
          storage_path: string | null;
          style: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          discipline?: string | null;
          duration_s?: number | null;
          editor_id: string;
          format?: Database["public"]["Enums"]["reel_format"];
          id?: string;
          niche?: string | null;
          poster_path?: string | null;
          source_url?: string | null;
          status?: Database["public"]["Enums"]["reel_status"];
          storage_path?: string | null;
          style?: string | null;
          title: string;
        };
        Update: {
          created_at?: string;
          discipline?: string | null;
          duration_s?: number | null;
          editor_id?: string;
          format?: Database["public"]["Enums"]["reel_format"];
          id?: string;
          niche?: string | null;
          poster_path?: string | null;
          source_url?: string | null;
          status?: Database["public"]["Enums"]["reel_status"];
          storage_path?: string | null;
          style?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reels_discipline_fkey";
            columns: ["discipline"];
            isOneToOne: false;
            referencedRelation: "disciplines";
            referencedColumns: ["slug"];
          },
          {
            foreignKeyName: "reels_editor_id_fkey";
            columns: ["editor_id"];
            isOneToOne: false;
            referencedRelation: "editor_profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      saves: {
        Row: {
          created_at: string;
          editor_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          editor_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          editor_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "saves_editor_id_fkey";
            columns: ["editor_id"];
            isOneToOne: false;
            referencedRelation: "editor_profiles";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "saves_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      hire_request_editor_email: {
        Args: { request_id: string };
        Returns: string;
      };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      match_creators_for_me: {
        Args: {
          p_include_demo?: boolean;
          p_kind?: string;
          p_limit?: number;
          p_query?: string;
        };
        Returns: {
          similarity: number;
          user_id: string;
        }[];
      };
      match_hirers_for_me: {
        Args: { p_include_demo?: boolean; p_limit?: number };
        Returns: {
          budget_max_cents: number;
          budget_min_cents: number;
          description: string;
          disciplines: string[];
          hirer_id: string;
          similarity: number;
        }[];
      };
      price_stats: {
        Args: { p_country?: string; p_discipline?: string; p_kind?: string };
        Returns: {
          p25_cents: number;
          p50_cents: number;
          p75_cents: number;
          sample_size: number;
          source: string;
        }[];
      };
      similar_reels: {
        Args: { p_hashes: string[]; p_max_distance?: number };
        Returns: {
          editor_id: string;
          min_distance: number;
          reel_id: string;
        }[];
      };
    };
    Enums: {
      hire_status: "new" | "accepted" | "declined" | "withdrawn";
      reel_format: "short" | "long";
      reel_status: "processing" | "live" | "removed";
      user_role: "editor" | "hirer" | "admin" | "agency";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      hire_status: ["new", "accepted", "declined", "withdrawn"],
      reel_format: ["short", "long"],
      reel_status: ["processing", "live", "removed"],
      user_role: ["editor", "hirer", "admin", "agency"],
    },
  },
} as const;
