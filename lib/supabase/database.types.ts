// Application queries across schema.sql and the optional journal migration.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      daily_notes: {
        Row:{user_id:string;day:string;body:string;revision:string};
        Insert:{user_id:string;day:string;body:string;revision?:string};
        Update:{body?:string;revision?:string};
        Relationships:[];
      };
      profiles: {
        Row: {
          id: string;
          preferences: Json;
          name: string | null;
          created_at: string | null;
        };
        Insert: {
          id: string;
          preferences?: Json;
          name?: string | null;
          created_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Insert"]>;
        Relationships: [];
      };
      habit_categories: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          icon: string;
          color: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          icon?: string;
          color?: string;
          created_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["habit_categories"]["Insert"]>;
        Relationships: [];
      };
      habits: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          type: string;
          category_id: string | null;
          color: string;
          days_active: number[];
          next_habit_id: string | null;
          tracking_mode: string;
          target_count: number | null;
          unit: string | null;
          counters: Json | null;
          chain_name: string | null;
          chain_time: string | null;
          archived: boolean;
          increment_by?: number;
          initial_day?: string | null;
          trashed_at?: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          type: string;
          category_id?: string | null;
          color?: string;
          days_active?: number[];
          next_habit_id?: string | null;
          tracking_mode?: string;
          target_count?: number | null;
          unit?: string | null;
          counters?: Json | null;
          chain_name?: string | null;
          chain_time?: string | null;
          archived?: boolean;
          increment_by?: number;
          initial_day?: string | null;
          trashed_at?: string | null;
          created_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["habits"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "habits_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "habit_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "habits_next_habit_id_fkey";
            columns: ["next_habit_id"];
            isOneToOne: false;
            referencedRelation: "habits";
            referencedColumns: ["id"];
          }
        ];
      };
      habit_logs: {
        Row: {
          revision?: string;
          version_id?: string | null;
          id: string;
          user_id: string;
          habit_id: string;
          date: string;
          status: string;
          count: number | null;
          counts: Json | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          habit_id: string;
          date: string;
          status: string;
          count?: number | null;
          counts?: Json | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["habit_logs"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "habit_logs_habit_id_fkey";
            columns: ["habit_id"];
            isOneToOne: false;
            referencedRelation: "habits";
            referencedColumns: ["id"];
          }
        ];
      };
    };
    Views: Record<never, never>;
    Functions: {
      save_personal_preferences: { Args: { p_settings: Json }; Returns: boolean };
      delete_my_account: { Args: Record<PropertyKey, never>; Returns: undefined };
      set_push_device:{Args:{p_device:string;p_subscription:Json};Returns:boolean};
      defer_push:{Args:{p_device:string;p_habit:string;p_skip:boolean};Returns:boolean};
      configure_activity:{Args:{p_id:string;p_chain:boolean;p_data:Json};Returns:boolean};
      finish_session:{Args:{p_id:string;p_habit:string;p_day:string;p_ms:number};Returns:boolean};
      save_routine: {
        Args: { p_id: string | null; p_name: string; p_time: string | null; p_steps: Json; p_disable: boolean };
        Returns: string;
      };
      journal_enabled: { Args: Record<PropertyKey, never>; Returns: boolean };
      journal_summary: { Args: { p_before: string }; Returns: Json };
      journal_model: { Args: Record<PropertyKey, never>; Returns: Json };
      reset_current_streaks: { Args: Record<PropertyKey, never>; Returns: undefined };
      apply_log_command: {
        Args: { p_habit: string; p_day: string; p_operation: string; p_expected: string | null; p_command: Json };
        Returns: Json;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
