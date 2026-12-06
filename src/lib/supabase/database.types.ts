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
          created_at: string;
          handle: string;
          headline: string | null;
          languages: string[];
          niches: string[];
          plan: string;
          primary_discipline: string;
          rate_min_cents: number | null;
          secondary_disciplines: string[];
          styles: string[];
          tools: string[];
          turnaround_days: number | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          availability?: string | null;
          bio?: string | null;
          created_at?: string;
          handle: string;
          headline?: string | null;
          languages?: string[];
          niches?: string[];
          plan?: string;
          primary_discipline?: string;
          rate_min_cents?: number | null;
          secondary_disciplines?: string[];
          styles?: string[];
          tools?: string[];
          turnaround_days?: number | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          availability?: string | null;
          bio?: string | null;
          created_at?: string;
          handle?: string;
          headline?: string | null;
          languages?: string[];
          niches?: string[];
          plan?: string;
          primary_discipline?: string;
          rate_min_cents?: number | null;
          secondary_disciplines?: string[];
          styles?: string[];
          tools?: string[];
          turnaround_days?: number | null;
          updated_at?: string;
          user_id?: string;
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
      hire_requests: {
        Row: {
          budget_cents: number | null;
          created_at: string;
          deadline: string | null;
          description: string | null;
          discipline: string | null;
          editor_id: string;
          footage_url: string | null;
          hirer_id: string;
          id: string;
          message: string;
          package: string | null;
          status: Database["public"]["Enums"]["hire_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          budget_cents?: number | null;
          created_at?: string;
          deadline?: string | null;
          description?: string | null;
          discipline?: string | null;
          editor_id: string;
          footage_url?: string | null;
          hirer_id?: string;
          id?: string;
          message: string;
          package?: string | null;
          status?: Database["public"]["Enums"]["hire_status"];
          updated_at?: string;
        };
        Update: {
          budget_cents?: number | null;
          created_at?: string;
          deadline?: string | null;
          description?: string | null;
          discipline?: string | null;
          editor_id?: string;
          footage_url?: string | null;
          hirer_id?: string;
          id?: string;
          message?: string;
          package?: string | null;
          status?: Database["public"]["Enums"]["hire_status"];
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
    };
    Enums: {
      hire_status: "new" | "accepted" | "declined" | "withdrawn";
      reel_format: "short" | "long";
      reel_status: "processing" | "live" | "removed";
      user_role: "editor" | "hirer" | "admin";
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
      user_role: ["editor", "hirer", "admin"],
    },
  },
} as const;
