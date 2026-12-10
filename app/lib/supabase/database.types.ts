// Gerado pelo Supabase a partir das migrações locais; regenerar ao alterar o esquema.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      ceu_student_verifications: {
        Row: {
          created_at: string;
          expires_at: string;
          id: string;
          token_hash: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string;
          id: string;
          token_hash?: string | null;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          id?: string;
          token_hash?: string | null;
        };
        Relationships: [];
      };
      commercial_step_notices: {
        Row: {
          notice_key: string;
          opportunity_id: string;
          recipient_id: string | null;
          sent_at: string;
        };
        ComputedFields: never;
        Insert: {
          notice_key: string;
          opportunity_id: string;
          recipient_id?: string | null;
          sent_at?: string;
        };
        Update: {
          notice_key?: string;
          opportunity_id?: string;
          recipient_id?: string | null;
          sent_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_step_notices_opportunity_id_fkey";
            columns: ["opportunity_id"];
            isOneToOne: false;
            referencedRelation: "crm_opportunities";
            referencedColumns: ["id"];
          },
        ];
      };
      crm_contacts: {
        Row: {
          company_id: string | null;
          contact_type: string;
          created_at: string;
          created_by: string | null;
          email: string | null;
          id: string;
          name: string;
          owner_id: string | null;
          phone: string | null;
          source: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          company_id?: string | null;
          contact_type: string;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          id?: string;
          name: string;
          owner_id?: string | null;
          phone?: string | null;
          source?: string;
          updated_at?: string;
        };
        Update: {
          company_id?: string | null;
          contact_type?: string;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          id?: string;
          name?: string;
          owner_id?: string | null;
          phone?: string | null;
          source?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "crm_contacts_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "crm_contacts";
            referencedColumns: ["id"];
          },
        ];
      };
      crm_opportunities: {
        Row: {
          amount_kz: number | null;
          contact_id: string;
          converted_at: string | null;
          created_at: string;
          created_by: string | null;
          follow_up_at: string | null;
          id: string;
          lost_at: string | null;
          lost_reason: string | null;
          notes: string;
          payment_reason: string | null;
          payment_reference: string | null;
          payment_status: string | null;
          product_slug: string | null;
          product_title: string | null;
          service_id: string | null;
          source: string;
          stage: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_kz?: number | null;
          contact_id: string;
          converted_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          follow_up_at?: string | null;
          id?: string;
          lost_at?: string | null;
          lost_reason?: string | null;
          notes?: string;
          payment_reason?: string | null;
          payment_reference?: string | null;
          payment_status?: string | null;
          product_slug?: string | null;
          product_title?: string | null;
          service_id?: string | null;
          source?: string;
          stage?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          amount_kz?: number | null;
          contact_id?: string;
          converted_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          follow_up_at?: string | null;
          id?: string;
          lost_at?: string | null;
          lost_reason?: string | null;
          notes?: string;
          payment_reason?: string | null;
          payment_reference?: string | null;
          payment_status?: string | null;
          product_slug?: string | null;
          product_title?: string | null;
          service_id?: string | null;
          source?: string;
          stage?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "crm_opportunities_contact_id_fkey";
            columns: ["contact_id"];
            isOneToOne: false;
            referencedRelation: "crm_contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "crm_opportunities_payment_reference_fkey";
            columns: ["payment_reference"];
            isOneToOne: true;
            referencedRelation: "payment_orders";
            referencedColumns: ["reference"];
          },
          {
            foreignKeyName: "crm_opportunities_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      crm_opportunity_history: {
        Row: {
          changed_by: string | null;
          changed_by_email: string;
          created_at: string;
          details: string;
          event_type: string;
          from_stage: string | null;
          id: string;
          opportunity_id: string;
          payment_status: string | null;
          to_stage: string | null;
        };
        ComputedFields: never;
        Insert: {
          changed_by?: string | null;
          changed_by_email?: string;
          created_at?: string;
          details?: string;
          event_type: string;
          from_stage?: string | null;
          id?: string;
          opportunity_id: string;
          payment_status?: string | null;
          to_stage?: string | null;
        };
        Update: {
          changed_by?: string | null;
          changed_by_email?: string;
          created_at?: string;
          details?: string;
          event_type?: string;
          from_stage?: string | null;
          id?: string;
          opportunity_id?: string;
          payment_status?: string | null;
          to_stage?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "crm_opportunity_history_opportunity_id_fkey";
            columns: ["opportunity_id"];
            isOneToOne: false;
            referencedRelation: "crm_opportunities";
            referencedColumns: ["id"];
          },
        ];
      };
      expenses: {
        Row: {
          amount_kz: number;
          category: string;
          created_at: string;
          created_by: string | null;
          description: string;
          fixed_month: string | null;
          id: string;
          proof_reference: string | null;
          recurring_expense_id: string | null;
          spent_on: string;
          status: string;
          supplier: string;
          updated_at: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_kz: number;
          category: string;
          created_at?: string;
          created_by?: string | null;
          description: string;
          fixed_month?: string | null;
          id?: string;
          proof_reference?: string | null;
          recurring_expense_id?: string | null;
          spent_on: string;
          status?: string;
          supplier: string;
          updated_at?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          amount_kz?: number;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          fixed_month?: string | null;
          id?: string;
          proof_reference?: string | null;
          recurring_expense_id?: string | null;
          spent_on?: string;
          status?: string;
          supplier?: string;
          updated_at?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "expenses_recurring_expense_id_fkey";
            columns: ["recurring_expense_id"];
            isOneToOne: false;
            referencedRelation: "recurring_expenses";
            referencedColumns: ["id"];
          },
        ];
      };
      objective_activity_history: {
        Row: {
          actor_email: string;
          actor_id: string | null;
          area_id: string | null;
          assigned_to: string | null;
          created_at: string;
          event_type: string;
          id: string;
          objective_id: string | null;
          objective_title: string;
          period_start: string | null;
          period_type: string | null;
          scope_type: string;
        };
        ComputedFields: never;
        Insert: {
          actor_email?: string;
          actor_id?: string | null;
          area_id?: string | null;
          assigned_to?: string | null;
          created_at?: string;
          event_type: string;
          id?: string;
          objective_id?: string | null;
          objective_title: string;
          period_start?: string | null;
          period_type?: string | null;
          scope_type: string;
        };
        Update: {
          actor_email?: string;
          actor_id?: string | null;
          area_id?: string | null;
          assigned_to?: string | null;
          created_at?: string;
          event_type?: string;
          id?: string;
          objective_id?: string | null;
          objective_title?: string;
          period_start?: string | null;
          period_type?: string | null;
          scope_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "objective_activity_history_area_id_fkey";
            columns: ["area_id"];
            isOneToOne: false;
            referencedRelation: "objective_areas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "objective_activity_history_objective_id_fkey";
            columns: ["objective_id"];
            isOneToOne: false;
            referencedRelation: "objectives";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "objective_activity_history_objective_id_fkey";
            columns: ["objective_id"];
            isOneToOne: false;
            referencedRelation: "objectives_with_collaborators";
            referencedColumns: ["id"];
          },
        ];
      };
      objective_area_members: {
        Row: {
          area_id: string;
          assigned_at: string;
          assigned_by: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          area_id: string;
          assigned_at?: string;
          assigned_by?: string | null;
          user_id: string;
        };
        Update: {
          area_id?: string;
          assigned_at?: string;
          assigned_by?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "objective_area_members_area_id_fkey";
            columns: ["area_id"];
            isOneToOne: false;
            referencedRelation: "objective_areas";
            referencedColumns: ["id"];
          },
        ];
      };
      objective_areas: {
        Row: {
          active: boolean;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          slug: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          slug: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      objective_checkin_edits: {
        Row: {
          checkin_id: string;
          edited_at: string;
          edited_by: string | null;
          edited_by_email: string;
          id: string;
          previous_note: string;
          previous_value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          checkin_id: string;
          edited_at?: string;
          edited_by?: string | null;
          edited_by_email?: string;
          id?: string;
          previous_note?: string;
          previous_value: NonNullable<Json>;
        };
        Update: {
          checkin_id?: string;
          edited_at?: string;
          edited_by?: string | null;
          edited_by_email?: string;
          id?: string;
          previous_note?: string;
          previous_value?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "objective_checkin_edits_checkin_id_fkey";
            columns: ["checkin_id"];
            isOneToOne: false;
            referencedRelation: "objective_checkins";
            referencedColumns: ["id"];
          },
        ];
      };
      objective_checkins: {
        Row: {
          checked_in_by: string | null;
          checked_in_by_email: string;
          checkin_date: string;
          created_at: string;
          id: string;
          note: string;
          objective_id: string;
          updated_at: string;
          updated_by: string | null;
          updated_by_email: string;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          checked_in_by?: string | null;
          checked_in_by_email?: string;
          checkin_date: string;
          created_at?: string;
          id?: string;
          note?: string;
          objective_id: string;
          updated_at?: string;
          updated_by?: string | null;
          updated_by_email?: string;
          value: NonNullable<Json>;
        };
        Update: {
          checked_in_by?: string | null;
          checked_in_by_email?: string;
          checkin_date?: string;
          created_at?: string;
          id?: string;
          note?: string;
          objective_id?: string;
          updated_at?: string;
          updated_by?: string | null;
          updated_by_email?: string;
          value?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "objective_checkins_objective_id_fkey";
            columns: ["objective_id"];
            isOneToOne: false;
            referencedRelation: "objectives";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "objective_checkins_objective_id_fkey";
            columns: ["objective_id"];
            isOneToOne: false;
            referencedRelation: "objectives_with_collaborators";
            referencedColumns: ["id"];
          },
        ];
      };
      objective_progress_from_purchase: {
        Row: {
          created_at: string;
          id: string;
          objective_id: string;
          payment_reference: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          objective_id: string;
          payment_reference: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          objective_id?: string;
          payment_reference?: string;
        };
        Relationships: [
          {
            foreignKeyName: "objective_progress_from_purchase_objective_id_fkey";
            columns: ["objective_id"];
            isOneToOne: false;
            referencedRelation: "objectives";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "objective_progress_from_purchase_objective_id_fkey";
            columns: ["objective_id"];
            isOneToOne: false;
            referencedRelation: "objectives_with_collaborators";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "objective_progress_from_purchase_payment_reference_fkey";
            columns: ["payment_reference"];
            isOneToOne: false;
            referencedRelation: "payment_orders";
            referencedColumns: ["reference"];
          },
        ];
      };
      objectives: {
        Row: {
          active: boolean;
          aligned_objective_id: string | null;
          archived: boolean;
          area_id: string | null;
          assigned_to: string | null;
          created_at: string;
          created_by: string | null;
          description: string;
          due_date: string | null;
          id: string;
          parent_objective_id: string | null;
          period_start: string | null;
          period_type: string | null;
          product_id: string | null;
          scope_type: string;
          target_value: Json | null;
          title: string;
          unit: string;
          updated_at: string;
          updated_by: string | null;
          value_type: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          aligned_objective_id?: string | null;
          archived?: boolean;
          area_id?: string | null;
          assigned_to?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          due_date?: string | null;
          id?: string;
          parent_objective_id?: string | null;
          period_start?: string | null;
          period_type?: string | null;
          product_id?: string | null;
          scope_type?: string;
          target_value?: Json | null;
          title: string;
          unit?: string;
          updated_at?: string;
          updated_by?: string | null;
          value_type?: string;
        };
        Update: {
          active?: boolean;
          aligned_objective_id?: string | null;
          archived?: boolean;
          area_id?: string | null;
          assigned_to?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          due_date?: string | null;
          id?: string;
          parent_objective_id?: string | null;
          period_start?: string | null;
          period_type?: string | null;
          product_id?: string | null;
          scope_type?: string;
          target_value?: Json | null;
          title?: string;
          unit?: string;
          updated_at?: string;
          updated_by?: string | null;
          value_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "objectives_aligned_objective_id_fkey";
            columns: ["aligned_objective_id"];
            isOneToOne: false;
            referencedRelation: "objectives";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "objectives_aligned_objective_id_fkey";
            columns: ["aligned_objective_id"];
            isOneToOne: false;
            referencedRelation: "objectives_with_collaborators";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "objectives_area_id_fkey";
            columns: ["area_id"];
            isOneToOne: false;
            referencedRelation: "objective_areas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "objectives_parent_objective_id_fkey";
            columns: ["parent_objective_id"];
            isOneToOne: false;
            referencedRelation: "objectives";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "objectives_parent_objective_id_fkey";
            columns: ["parent_objective_id"];
            isOneToOne: false;
            referencedRelation: "objectives_with_collaborators";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "objectives_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["slug"];
          },
        ];
      };
      payment_orders: {
        Row: {
          amount_kz: number;
          analytics_session_id: string | null;
          cart_items: Json | null;
          checked_in: boolean;
          checked_in_at: string | null;
          checked_in_by: string | null;
          course_slug: string;
          created_at: string;
          created_by: string | null;
          currency: string;
          customer_company: string | null;
          customer_email: string;
          customer_name: string;
          customer_phone: string;
          discount_amount_kz: number;
          ebook_downloaded_at: string | null;
          edition: string | null;
          email_provider_message_id: string | null;
          email_sent_at: string | null;
          item_type: string;
          original_amount_kz: number | null;
          paid_at: string | null;
          payment_method: string | null;
          payment_provider: string;
          product_title: string;
          provider_status: string | null;
          provider_transaction_id: string | null;
          reason: string | null;
          reconciled_at: string | null;
          reconciled_by: string | null;
          reference: string;
          refunded_at: string | null;
          refunded_by: string | null;
          service_id: string | null;
          status: string;
          student_discount_percent: number | null;
          updated_at: string;
          variant_id: string;
          variant_label: string;
          voucher_code: string | null;
          voucher_id: string | null;
          sync_payment_order_to_crm: undefined | null;
        };
        ComputedFields: "sync_payment_order_to_crm";
        Insert: {
          amount_kz: number;
          analytics_session_id?: string | null;
          cart_items?: Json | null;
          checked_in?: boolean;
          checked_in_at?: string | null;
          checked_in_by?: string | null;
          course_slug: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          customer_company?: string | null;
          customer_email: string;
          customer_name: string;
          customer_phone: string;
          discount_amount_kz?: number;
          ebook_downloaded_at?: string | null;
          edition?: string | null;
          email_provider_message_id?: string | null;
          email_sent_at?: string | null;
          item_type?: string;
          original_amount_kz?: number | null;
          paid_at?: string | null;
          payment_method?: string | null;
          payment_provider?: string;
          product_title: string;
          provider_status?: string | null;
          provider_transaction_id?: string | null;
          reason?: string | null;
          reconciled_at?: string | null;
          reconciled_by?: string | null;
          reference: string;
          refunded_at?: string | null;
          refunded_by?: string | null;
          service_id?: string | null;
          status?: string;
          student_discount_percent?: number | null;
          updated_at?: string;
          variant_id: string;
          variant_label: string;
          voucher_code?: string | null;
          voucher_id?: string | null;
        };
        Update: {
          amount_kz?: number;
          analytics_session_id?: string | null;
          cart_items?: Json | null;
          checked_in?: boolean;
          checked_in_at?: string | null;
          checked_in_by?: string | null;
          course_slug?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          customer_company?: string | null;
          customer_email?: string;
          customer_name?: string;
          customer_phone?: string;
          discount_amount_kz?: number;
          ebook_downloaded_at?: string | null;
          edition?: string | null;
          email_provider_message_id?: string | null;
          email_sent_at?: string | null;
          item_type?: string;
          original_amount_kz?: number | null;
          paid_at?: string | null;
          payment_method?: string | null;
          payment_provider?: string;
          product_title?: string;
          provider_status?: string | null;
          provider_transaction_id?: string | null;
          reason?: string | null;
          reconciled_at?: string | null;
          reconciled_by?: string | null;
          reference?: string;
          refunded_at?: string | null;
          refunded_by?: string | null;
          service_id?: string | null;
          status?: string;
          student_discount_percent?: number | null;
          updated_at?: string;
          variant_id?: string;
          variant_label?: string;
          voucher_code?: string | null;
          voucher_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payment_orders_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_orders_voucher_id_fkey";
            columns: ["voucher_id"];
            isOneToOne: false;
            referencedRelation: "vouchers";
            referencedColumns: ["id"];
          },
        ];
      };
      period_closures: {
        Row: {
          action: string;
          created_at: string;
          entries_kz: number | null;
          expenses_kz: number | null;
          id: number;
          month: string;
          reason: string | null;
          refunds_kz: number | null;
          result_kz: number | null;
          user_id: string | null;
          withdrawals_kz: number | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          created_at?: string;
          entries_kz?: number | null;
          expenses_kz?: number | null;
          id?: never;
          month: string;
          reason?: string | null;
          refunds_kz?: number | null;
          result_kz?: number | null;
          user_id?: string | null;
          withdrawals_kz?: number | null;
        };
        Update: {
          action?: string;
          created_at?: string;
          entries_kz?: number | null;
          expenses_kz?: number | null;
          id?: never;
          month?: string;
          reason?: string | null;
          refunds_kz?: number | null;
          result_kz?: number | null;
          user_id?: string | null;
          withdrawals_kz?: number | null;
        };
        Relationships: [];
      };
      product_waitlist: {
        Row: {
          created_at: string;
          email: string;
          id: string;
          name: string;
          phone: string;
          product_slug: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          id?: string;
          name: string;
          phone: string;
          product_slug: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          id?: string;
          name?: string;
          phone?: string;
          product_slug?: string;
        };
        Relationships: [
          {
            foreignKeyName: "product_waitlist_product_slug_fkey";
            columns: ["product_slug"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["slug"];
          },
        ];
      };
      products: {
        Row: {
          created_at: string;
          data: NonNullable<Json>;
          published: boolean;
          slug: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          data: NonNullable<Json>;
          published?: boolean;
          slug: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          data?: NonNullable<Json>;
          published?: boolean;
          slug?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      recurring_expenses: {
        Row: {
          amount_kz: number;
          category: string;
          created_at: string;
          created_by: string | null;
          day_of_month: number;
          description: string;
          end_month: string | null;
          id: string;
          start_month: string;
          supplier: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_kz: number;
          category: string;
          created_at?: string;
          created_by?: string | null;
          day_of_month: number;
          description: string;
          end_month?: string | null;
          id?: string;
          start_month: string;
          supplier: string;
          updated_at?: string;
        };
        Update: {
          amount_kz?: number;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          day_of_month?: number;
          description?: string;
          end_month?: string | null;
          id?: string;
          start_month?: string;
          supplier?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      relatorio_bloqueios: {
        Row: {
          descricao: string;
          id: string;
          mitigacao: string;
          precisa_do: boolean | null;
          relatorio_id: string;
          urgencia: string | null;
        };
        ComputedFields: never;
        Insert: {
          descricao?: string;
          id?: string;
          mitigacao?: string;
          precisa_do?: boolean | null;
          relatorio_id: string;
          urgencia?: string | null;
        };
        Update: {
          descricao?: string;
          id?: string;
          mitigacao?: string;
          precisa_do?: boolean | null;
          relatorio_id?: string;
          urgencia?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "relatorio_bloqueios_relatorio_id_fkey";
            columns: ["relatorio_id"];
            isOneToOne: false;
            referencedRelation: "relatorios";
            referencedColumns: ["id"];
          },
        ];
      };
      relatorio_pendentes_abertos: {
        Row: {
          dono: string;
          id: string;
          prazo: string | null;
          proximo_passo: string;
          relatorio_id: string;
          tarefa: string;
        };
        ComputedFields: never;
        Insert: {
          dono?: string;
          id?: string;
          prazo?: string | null;
          proximo_passo?: string;
          relatorio_id: string;
          tarefa?: string;
        };
        Update: {
          dono?: string;
          id?: string;
          prazo?: string | null;
          proximo_passo?: string;
          relatorio_id?: string;
          tarefa?: string;
        };
        Relationships: [
          {
            foreignKeyName: "relatorio_pendentes_abertos_relatorio_id_fkey";
            columns: ["relatorio_id"];
            isOneToOne: false;
            referencedRelation: "relatorios";
            referencedColumns: ["id"];
          },
        ];
      };
      relatorio_pendentes_ontem: {
        Row: {
          estado: string | null;
          id: string;
          incluir_top3: boolean;
          motivo: string | null;
          nova_data: string | null;
          precisa_do: boolean | null;
          precisa_do_detalhe: string | null;
          relatorio_id: string;
          tipo_causa: string | null;
          top3_id: string;
        };
        ComputedFields: never;
        Insert: {
          estado?: string | null;
          id?: string;
          incluir_top3?: boolean;
          motivo?: string | null;
          nova_data?: string | null;
          precisa_do?: boolean | null;
          precisa_do_detalhe?: string | null;
          relatorio_id: string;
          tipo_causa?: string | null;
          top3_id: string;
        };
        Update: {
          estado?: string | null;
          id?: string;
          incluir_top3?: boolean;
          motivo?: string | null;
          nova_data?: string | null;
          precisa_do?: boolean | null;
          precisa_do_detalhe?: string | null;
          relatorio_id?: string;
          tipo_causa?: string | null;
          top3_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "relatorio_pendentes_ontem_relatorio_id_fkey";
            columns: ["relatorio_id"];
            isOneToOne: false;
            referencedRelation: "relatorios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "relatorio_pendentes_ontem_top3_id_fkey";
            columns: ["top3_id"];
            isOneToOne: true;
            referencedRelation: "pendentes_em_aberto";
            referencedColumns: ["top3_id"];
          },
          {
            foreignKeyName: "relatorio_pendentes_ontem_top3_id_fkey";
            columns: ["top3_id"];
            isOneToOne: true;
            referencedRelation: "tarefas_top3";
            referencedColumns: ["id"];
          },
        ];
      };
      relatorio_resultados: {
        Row: {
          descricao: string;
          id: string;
          posicao: number;
          relatorio_id: string;
          valor: string | null;
        };
        ComputedFields: never;
        Insert: {
          descricao?: string;
          id?: string;
          posicao: number;
          relatorio_id: string;
          valor?: string | null;
        };
        Update: {
          descricao?: string;
          id?: string;
          posicao?: number;
          relatorio_id?: string;
          valor?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "relatorio_resultados_relatorio_id_fkey";
            columns: ["relatorio_id"];
            isOneToOne: false;
            referencedRelation: "relatorios";
            referencedColumns: ["id"];
          },
        ];
      };
      relatorios: {
        Row: {
          colaborador_id: string;
          criado_em: string;
          data: string;
          estado: string;
          id: string;
          resumo_texto: string;
          semaforo: string | null;
          semaforo_motivo: string | null;
          submetido_em: string | null;
          versao: number;
        };
        ComputedFields: never;
        Insert: {
          colaborador_id: string;
          criado_em?: string;
          data: string;
          estado?: string;
          id?: string;
          resumo_texto?: string;
          semaforo?: string | null;
          semaforo_motivo?: string | null;
          submetido_em?: string | null;
          versao?: number;
        };
        Update: {
          colaborador_id?: string;
          criado_em?: string;
          data?: string;
          estado?: string;
          id?: string;
          resumo_texto?: string;
          semaforo?: string | null;
          semaforo_motivo?: string | null;
          submetido_em?: string | null;
          versao?: number;
        };
        Relationships: [
          {
            foreignKeyName: "relatorios_colaborador_id_fkey";
            columns: ["colaborador_id"];
            isOneToOne: false;
            referencedRelation: "staff_profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      services: {
        Row: {
          active: boolean;
          created_at: string;
          created_by: string | null;
          description: string;
          id: string;
          name: string;
          reference_amount_kz: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          id?: string;
          name: string;
          reference_amount_kz?: number | null;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          id?: string;
          name?: string;
          reference_amount_kz?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      site_analytics_events: {
        Row: {
          channel: string | null;
          created_at: string;
          event_type: string;
          id: string;
          page_path: string;
          product_slug: string | null;
          session_id: string;
        };
        ComputedFields: never;
        Insert: {
          channel?: string | null;
          created_at?: string;
          event_type: string;
          id?: string;
          page_path: string;
          product_slug?: string | null;
          session_id: string;
        };
        Update: {
          channel?: string | null;
          created_at?: string;
          event_type?: string;
          id?: string;
          page_path?: string;
          product_slug?: string | null;
          session_id?: string;
        };
        Relationships: [];
      };
      staff_notification_dismissals: {
        Row: {
          dismissed_at: string;
          notice_key: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          dismissed_at?: string;
          notice_key: string;
          user_id: string;
        };
        Update: {
          dismissed_at?: string;
          notice_key?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      staff_profiles: {
        Row: {
          activo: boolean;
          display_name: string;
          funcao: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          activo?: boolean;
          display_name: string;
          funcao?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          activo?: boolean;
          display_name?: string;
          funcao?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      tarefas_top3: {
        Row: {
          encerrado: boolean;
          estado_final: string | null;
          id: string;
          origem_id: string | null;
          posicao: number;
          relatorio_id: string;
          resultado_esperado: string;
          tarefa: string;
          vezes_adiada: number;
        };
        ComputedFields: never;
        Insert: {
          encerrado?: boolean;
          estado_final?: string | null;
          id?: string;
          origem_id?: string | null;
          posicao: number;
          relatorio_id: string;
          resultado_esperado?: string;
          tarefa?: string;
          vezes_adiada?: number;
        };
        Update: {
          encerrado?: boolean;
          estado_final?: string | null;
          id?: string;
          origem_id?: string | null;
          posicao?: number;
          relatorio_id?: string;
          resultado_esperado?: string;
          tarefa?: string;
          vezes_adiada?: number;
        };
        Relationships: [
          {
            foreignKeyName: "tarefas_top3_origem_id_fkey";
            columns: ["origem_id"];
            isOneToOne: false;
            referencedRelation: "pendentes_em_aberto";
            referencedColumns: ["top3_id"];
          },
          {
            foreignKeyName: "tarefas_top3_origem_id_fkey";
            columns: ["origem_id"];
            isOneToOne: false;
            referencedRelation: "tarefas_top3";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tarefas_top3_relatorio_id_fkey";
            columns: ["relatorio_id"];
            isOneToOne: false;
            referencedRelation: "relatorios";
            referencedColumns: ["id"];
          },
        ];
      };
      voucher_redemptions: {
        Row: {
          created_at: string;
          customer_email: string;
          discount_amount_kz: number;
          id: string;
          payment_reference: string;
          redeemed_at: string | null;
          status: string;
          voucher_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          customer_email: string;
          discount_amount_kz: number;
          id?: string;
          payment_reference: string;
          redeemed_at?: string | null;
          status?: string;
          voucher_id: string;
        };
        Update: {
          created_at?: string;
          customer_email?: string;
          discount_amount_kz?: number;
          id?: string;
          payment_reference?: string;
          redeemed_at?: string | null;
          status?: string;
          voucher_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "voucher_redemptions_voucher_id_fkey";
            columns: ["voucher_id"];
            isOneToOne: false;
            referencedRelation: "vouchers";
            referencedColumns: ["id"];
          },
        ];
      };
      vouchers: {
        Row: {
          active: boolean;
          code: string;
          created_at: string;
          created_by: string | null;
          discount_type: string | null;
          discount_value: number | null;
          expires_at: string | null;
          id: string;
          kind: string;
          max_uses: number;
          product_slug: string | null;
          recipient_email: string | null;
          variant_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          code: string;
          created_at?: string;
          created_by?: string | null;
          discount_type?: string | null;
          discount_value?: number | null;
          expires_at?: string | null;
          id?: string;
          kind: string;
          max_uses?: number;
          product_slug?: string | null;
          recipient_email?: string | null;
          variant_id?: string | null;
        };
        Update: {
          active?: boolean;
          code?: string;
          created_at?: string;
          created_by?: string | null;
          discount_type?: string | null;
          discount_value?: number | null;
          expires_at?: string | null;
          id?: string;
          kind?: string;
          max_uses?: number;
          product_slug?: string | null;
          recipient_email?: string | null;
          variant_id?: string | null;
        };
        Relationships: [];
      };
      wipay_signature_token_cache: {
        Row: {
          encrypted_token: string | null;
          encryption_iv: string | null;
          encryption_tag: string | null;
          expires_at: string | null;
          id: boolean;
          refresh_lock_expires_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          encrypted_token?: string | null;
          encryption_iv?: string | null;
          encryption_tag?: string | null;
          expires_at?: string | null;
          id?: boolean;
          refresh_lock_expires_at?: string | null;
          updated_at?: string;
        };
        Update: {
          encrypted_token?: string | null;
          encryption_iv?: string | null;
          encryption_tag?: string | null;
          expires_at?: string | null;
          id?: boolean;
          refresh_lock_expires_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      wipay_withdrawals: {
        Row: {
          amount_kz: number;
          created_at: string;
          created_by: string | null;
          id: string;
          provider_reference: string;
          reconciled_at: string | null;
          reconciled_by: string | null;
          status: string;
          updated_at: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
          withdrawn_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_kz: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          provider_reference: string;
          reconciled_at?: string | null;
          reconciled_by?: string | null;
          status?: string;
          updated_at?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
          withdrawn_at: string;
        };
        Update: {
          amount_kz?: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          provider_reference?: string;
          reconciled_at?: string | null;
          reconciled_by?: string | null;
          status?: string;
          updated_at?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
          withdrawn_at?: string;
        };
        Relationships: [];
      };
      work_block_people: {
        Row: {
          block_id: string;
          created_at: string;
          email_sent_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          block_id: string;
          created_at?: string;
          email_sent_at?: string | null;
          user_id: string;
        };
        Update: {
          block_id?: string;
          created_at?: string;
          email_sent_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "work_block_people_block_id_fkey";
            columns: ["block_id"];
            isOneToOne: false;
            referencedRelation: "work_blocks";
            referencedColumns: ["id"];
          },
        ];
      };
      work_blocks: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          lifted_at: string | null;
          lifted_by: string | null;
          reason: string;
          subject_id: string;
          subject_type: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          lifted_at?: string | null;
          lifted_by?: string | null;
          reason: string;
          subject_id: string;
          subject_type: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          lifted_at?: string | null;
          lifted_by?: string | null;
          reason?: string;
          subject_id?: string;
          subject_type?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      objectives_with_collaborators: {
        Row: {
          active: boolean;
          aligned_objective_id: string | null;
          archived: boolean;
          area_id: string | null;
          assigned_to: string | null;
          assigned_to_email: string | null;
          created_at: string;
          created_by: string | null;
          description: string;
          id: string;
          period_start: string | null;
          period_type: string | null;
          product_id: string | null;
          scope_type: string;
          target_value: Json | null;
          title: string;
          unit: string;
          updated_at: string;
          updated_by: string | null;
          value_type: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "objectives_aligned_objective_id_fkey";
            columns: ["aligned_objective_id"];
            isOneToOne: false;
            referencedRelation: "objectives";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "objectives_aligned_objective_id_fkey";
            columns: ["aligned_objective_id"];
            isOneToOne: false;
            referencedRelation: "objectives_with_collaborators";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "objectives_area_id_fkey";
            columns: ["area_id"];
            isOneToOne: false;
            referencedRelation: "objective_areas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "objectives_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["slug"];
          },
        ];
      };
      pendentes_em_aberto: {
        Row: {
          colaborador: string;
          colaborador_id: string;
          data_relatorio: string;
          estado_final: string | null;
          funcao: string;
          motivo: string | null;
          nova_data: string | null;
          precisa_do: boolean | null;
          precisa_do_detalhe: string | null;
          tarefa: string;
          tipo_causa: string | null;
          top3_id: string;
          vezes_adiada: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "relatorios_colaborador_id_fkey";
            columns: ["colaborador_id"];
            isOneToOne: false;
            referencedRelation: "staff_profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
    };
    Functions: {
      backoffice_cash_summary: {
        Args: Record<PropertyKey, never>;
        Returns: {
          entries_count: number;
          entries_kz: number;
          manual_entries_count: number;
          manual_entries_kz: number;
          reconciled_entries_kz: number;
          reconciled_withdrawals_kz: number;
          unreconciled_entries_count: number;
          unreconciled_withdrawals_count: number;
          withdrawals_count: number;
          withdrawals_kz: number;
        }[];
      };
      backoffice_close_period: {
        Args: { p_month: string; p_user: string };
        Returns: {
          action: string;
          created_at: string;
          entries_kz: number | null;
          expenses_kz: number | null;
          id: number;
          month: string;
          reason: string | null;
          refunds_kz: number | null;
          result_kz: number | null;
          user_id: string | null;
          withdrawals_kz: number | null;
        };
        SetofOptions: {
          from: "*";
          to: "period_closures";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      backoffice_create_crm_opportunity: {
        Args: { p_actor_email: string; p_actor_id: string; p_contact: Json; p_opportunity: Json };
        Returns: string;
      };
      backoffice_launch_recurring_expenses: {
        Args: { p_items: Json; p_month: string; p_user: string };
        Returns: number;
      };
      backoffice_move_crm_contact_stage: {
        Args: {
          p_actor_email: string;
          p_actor_id: string;
          p_contact_id: string;
          p_edit_opportunity_id: string;
          p_follow_up_at: string;
          p_from_stage: string;
          p_lost_reason?: string;
          p_notes: string;
          p_stage_change_reason?: string;
          p_to_stage: string;
        };
        Returns: number;
      };
      backoffice_payment_summary: {
        Args: Record<PropertyKey, never>;
        Returns: {
          accepted_amount_kz: number;
          accepted_count: number;
          average_ticket_kz: number;
          checkout_accepted_kz: number;
          failed_count: number;
          manual_accepted_kz: number;
          pending_amount_kz: number;
          pending_count: number;
          refunded_amount_kz: number;
          refunded_count: number;
          success_rate: number;
          total_count: number;
        }[];
      };
      backoffice_period_summaries: {
        Args: { p_months?: number };
        Returns: {
          checkout_entries_kz: number;
          entries_count: number;
          entries_kz: number;
          expenses_count: number;
          expenses_kz: number;
          manual_entries_kz: number;
          month: string;
          pending_fixed_count: number;
          refunds_count: number;
          refunds_kz: number;
          unreconciled_entries_count: number;
          unreconciled_withdrawals_count: number;
          withdrawals_count: number;
          withdrawals_kz: number;
        }[];
      };
      backoffice_period_summary: {
        Args: { p_month: string };
        Returns: {
          checkout_entries_kz: number;
          entries_count: number;
          entries_kz: number;
          expenses_count: number;
          expenses_kz: number;
          manual_entries_kz: number;
          month: string;
          pending_fixed_count: number;
          refunds_count: number;
          refunds_kz: number;
          unreconciled_entries_count: number;
          unreconciled_withdrawals_count: number;
          withdrawals_count: number;
          withdrawals_kz: number;
        }[];
      };
      backoffice_register_crm_opportunity_payment: {
        Args: {
          p_actor_email: string;
          p_actor_id: string;
          p_amount_kz: number;
          p_course_slug: string;
          p_customer_email: string;
          p_customer_name: string;
          p_customer_phone: string;
          p_edition: string;
          p_item_type: string;
          p_opportunity_id: string;
          p_paid_at: string;
          p_payment_method: string;
          p_product_title: string;
          p_provider_transaction_id: string;
          p_reference: string;
          p_service_id: string;
          p_variant_id: string;
          p_variant_label: string;
        };
        Returns: Json;
      };
      backoffice_reopen_period: {
        Args: { p_month: string; p_reason: string; p_user: string };
        Returns: {
          action: string;
          created_at: string;
          entries_kz: number | null;
          expenses_kz: number | null;
          id: number;
          month: string;
          reason: string | null;
          refunds_kz: number | null;
          result_kz: number | null;
          user_id: string | null;
          withdrawals_kz: number | null;
        };
        SetofOptions: {
          from: "*";
          to: "period_closures";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      backoffice_site_analytics: { Args: { p_since: string }; Returns: Json };
      backoffice_update_crm_opportunity: {
        Args: {
          p_actor_email: string;
          p_actor_id: string;
          p_follow_up_at: string;
          p_notes: string;
          p_opportunity_id: string;
          p_stage: string;
        };
        Returns: boolean;
      };
      finance_action_at: { Args: { p_chosen: string; p_created: string }; Returns: string };
      finance_month_of: { Args: { p_instant: string }; Returns: string };
      finance_period_is_closed: { Args: { p_month: string }; Returns: boolean };
      latest_objective_checkins: {
        Args: { objective_ids: string[] };
        Returns: {
          checked_in_by: string | null;
          checked_in_by_email: string;
          checkin_date: string;
          created_at: string;
          id: string;
          note: string;
          objective_id: string;
          updated_at: string;
          updated_by: string | null;
          updated_by_email: string;
          value: NonNullable<Json>;
        }[];
        SetofOptions: {
          from: "*";
          to: "objective_checkins";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      objective_checkin_snapshots: {
        Args: { cutoff: string; objective_ids: string[] };
        Returns: {
          checkin_date: string;
          objective_id: string;
          snapshot: string;
          value: Json;
        }[];
      };
      relatorios_actualizar_perfil: {
        Args: { p_activo: boolean; p_funcao: string; p_user_id: string };
        Returns: undefined;
      };
      relatorios_encerrar_pendente: { Args: { p_top3_id: string }; Returns: undefined };
      relatorios_equipa: {
        Args: Record<PropertyKey, never>;
        Returns: {
          activo: boolean;
          email: string;
          funcao: string;
          nome: string;
          user_id: string;
        }[];
      };
      relatorios_guardar_rascunho: {
        Args: { p_dados: Json; p_id: string; p_versao: number };
        Returns: number;
      };
      relatorios_actualizar_submetido: {
        Args: { p_dados: Json; p_id: string; p_versao: number };
        Returns: undefined;
      };
      relatorios_top3_usado: { Args: { p_id: string }; Returns: boolean };
      relatorios_iniciar: { Args: Record<PropertyKey, never>; Returns: string };
      relatorios_papel_actual: { Args: Record<PropertyKey, never>; Returns: string };
      relatorios_pendente_valido: {
        Args: { p_relatorio_id: string; p_top3_id: string };
        Returns: boolean;
      };
      relatorios_pode_editar: { Args: { p_relatorio_id: string }; Returns: boolean };
      relatorios_pode_ver: { Args: { p_relatorio_id: string }; Returns: boolean };
      relatorios_submeter: {
        Args: { p_relatorio_id: string; p_resumo_texto: string };
        Returns: undefined;
      };
      relatorios_submeter_versao: {
        Args: { p_id: string; p_resumo: string; p_versao: number };
        Returns: undefined;
      };
      replace_objective_area_memberships: {
        Args: {
          p_area_ids: string[];
          p_assigned_by: string;
          p_scope_ids?: string[];
          p_user_id: string;
        };
        Returns: undefined;
      };
      reserve_ceu_student_validation: { Args: { p_id: string }; Returns: boolean };
      reserve_voucher_redemption: {
        Args: {
          p_code: string;
          p_customer_email: string;
          p_discount_amount_kz: number;
          p_payment_reference: string;
          p_subtotal_kz: number;
        };
        Returns: string;
      };
      sync_payment_order_to_crm: {
        Args: {
          p_order: Omit<
            Database["public"]["Tables"]["payment_orders"]["Row"],
            Database["public"]["Tables"]["payment_orders"]["ComputedFields"]
          >;
        };
        Returns: undefined;
      };
      update_objective_checkin: {
        Args: {
          p_checkin_id: string;
          p_editor_email: string;
          p_editor_id: string;
          p_note: string;
          p_value: Json;
        };
        Returns: {
          checked_in_by: string | null;
          checked_in_by_email: string;
          checkin_date: string;
          created_at: string;
          id: string;
          note: string;
          objective_id: string;
          updated_at: string;
          updated_by: string | null;
          updated_by_email: string;
          value: NonNullable<Json>;
        };
        SetofOptions: {
          from: "*";
          to: "objective_checkins";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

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
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
