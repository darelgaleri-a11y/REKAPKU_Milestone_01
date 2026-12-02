/**
 * Supabase database types for the tables and RPCs used by REKAPKU's browser client.
 *
 * Source of truth:
 * - database/schema_postgres.sql
 * - supabase/migrations/003_cloud_ai_gateway.sql
 * - supabase/migrations/005_cloud_sync.sql
 *
 * Keep these definitions in sync with future SQL migrations.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AppRole = "owner" | "admin" | "reviewer" | "inputter" | "viewer";
export type TransactionType = "income" | "expense";
export type TransactionStatus = "draft" | "confirmed" | "void";

type TableShape<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: TableShape<
        {
          id: string;
          organization_id: string;
          display_name: string;
          role: AppRole;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        },
        {
          id: string;
          organization_id: string;
          display_name: string;
          role?: AppRole;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          display_name?: string;
          role?: AppRole;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        }
      >;
      business_units: TableShape<
        {
          id: string;
          organization_id: string;
          name: string;
          category: string | null;
          description: string | null;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          organization_id: string;
          name: string;
          category?: string | null;
          description?: string | null;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          organization_id?: string;
          name?: string;
          category?: string | null;
          description?: string | null;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        }
      >;
      transactions: TableShape<
        {
          id: string;
          organization_id: string;
          business_unit_id: string;
          occurred_on: string;
          type: TransactionType;
          amount: number;
          category: string | null;
          payment_method: string | null;
          description: string | null;
          status: TransactionStatus;
          source_type: string;
          import_id: string | null;
          import_item_id: string | null;
          source_message_id: string | null;
          idempotency_key: string | null;
          version: number;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          business_unit_id: string;
          occurred_on: string;
          type: TransactionType;
          amount: number;
          category?: string | null;
          payment_method?: string | null;
          description?: string | null;
          status?: TransactionStatus;
          source_type: string;
          import_id?: string | null;
          import_item_id?: string | null;
          source_message_id?: string | null;
          idempotency_key?: string | null;
          version?: number;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        },
        {
          id?: string;
          organization_id?: string;
          business_unit_id?: string;
          occurred_on?: string;
          type?: TransactionType;
          amount?: number;
          category?: string | null;
          payment_method?: string | null;
          description?: string | null;
          status?: TransactionStatus;
          source_type?: string;
          import_id?: string | null;
          import_item_id?: string | null;
          source_message_id?: string | null;
          idempotency_key?: string | null;
          version?: number;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        }
      >;
      device_sessions: TableShape<
        {
          id: string;
          user_id: string;
          device_label: string | null;
          last_seen_at: string | null;
          revoked_at: string | null;
          created_at: string;
        },
        {
          id?: string;
          user_id: string;
          device_label?: string | null;
          last_seen_at?: string | null;
          revoked_at?: string | null;
          created_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          device_label?: string | null;
          last_seen_at?: string | null;
          revoked_at?: string | null;
          created_at?: string;
        }
      >;
      cloud_ai_consents: TableShape<
        {
          organization_id: string;
          consented_by: string;
          policy_version: string;
          scopes: Json;
          enabled: boolean;
          consented_at: string;
          revoked_at: string | null;
          updated_at: string;
        },
        {
          organization_id: string;
          consented_by: string;
          policy_version: string;
          scopes?: Json;
          enabled?: boolean;
          consented_at?: string;
          revoked_at?: string | null;
          updated_at?: string;
        },
        {
          organization_id?: string;
          consented_by?: string;
          policy_version?: string;
          scopes?: Json;
          enabled?: boolean;
          consented_at?: string;
          revoked_at?: string | null;
          updated_at?: string;
        }
      >;
    };
    Views: { [_ in never]: never };
    Functions: {
      touch_rekapku_device_session: {
        Args: { p_session_id: string };
        Returns: undefined;
      };
      revoke_rekapku_device_session: {
        Args: { p_session_id: string };
        Returns: undefined;
      };
      set_analysis_feedback: {
        Args: { p_insight_id: string; p_feedback: string };
        Returns: undefined;
      };
    };
    Enums: {
      app_role: AppRole;
      transaction_type: TransactionType;
      transaction_status: TransactionStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
