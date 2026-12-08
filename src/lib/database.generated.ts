export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      attachments: {
        Row: {
          content_type: string | null
          created_at: string
          daily_log_id: string | null
          file_name: string
          id: string
          project_id: string | null
          service_call_id: string | null
          size_bytes: number | null
          storage_path: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          content_type?: string | null
          created_at?: string
          daily_log_id?: string | null
          file_name: string
          id?: string
          project_id?: string | null
          service_call_id?: string | null
          size_bytes?: number | null
          storage_path: string
          uploaded_by?: string
        }
        Update: {
          content_type?: string | null
          created_at?: string
          daily_log_id?: string | null
          file_name?: string
          id?: string
          project_id?: string | null
          service_call_id?: string | null
          size_bytes?: number | null
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "attachments_daily_log_id_fkey"
            columns: ["daily_log_id"]
            isOneToOne: false
            referencedRelation: "daily_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attachments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attachments_service_call_id_fkey"
            columns: ["service_call_id"]
            isOneToOne: false
            referencedRelation: "service_call_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attachments_service_call_id_fkey"
            columns: ["service_call_id"]
            isOneToOne: false
            referencedRelation: "service_calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      change_order_lines: {
        Row: {
          amount_cents: number | null
          change_order_id: string
          created_at: string
          description: string
          id: string
          position: number
          quantity: number
          rate_cents: number
        }
        ComputedFields: never
        Insert: {
          amount_cents?: never
          change_order_id: string
          created_at?: string
          description: string
          id?: string
          position: number
          quantity: number
          rate_cents: number
        }
        Update: {
          amount_cents?: never
          change_order_id?: string
          created_at?: string
          description?: string
          id?: string
          position?: number
          quantity?: number
          rate_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "change_order_lines_change_order_id_fkey"
            columns: ["change_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      change_order_sends: {
        Row: {
          change_order_id: string
          id: string
          recipients: NonNullable<Json>
          sent_at: string
          sent_by: string
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          change_order_id: string
          id?: string
          recipients: NonNullable<Json>
          sent_at?: string
          sent_by?: string
          subject?: string | null
        }
        Update: {
          change_order_id?: string
          id?: string
          recipients?: NonNullable<Json>
          sent_at?: string
          sent_by?: string
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "change_order_sends_change_order_id_fkey"
            columns: ["change_order_id"]
            isOneToOne: false
            referencedRelation: "change_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_order_sends_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      change_orders: {
        Row: {
          amount_cents: number
          approved_at: string | null
          co_number: string
          cost_cents: number | null
          created_at: string
          created_by: string | null
          description: string
          due_date: string | null
          file_name: string | null
          file_path: string | null
          gc_co_number: string | null
          id: string
          notes: string | null
          project_id: string
          scope: string | null
          sent_at: string | null
          seq: number
          status: Database["public"]["Enums"]["change_order_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number
          approved_at?: string | null
          co_number?: string
          cost_cents?: number | null
          created_at?: string
          created_by?: string | null
          description: string
          due_date?: string | null
          file_name?: string | null
          file_path?: string | null
          gc_co_number?: string | null
          id?: string
          notes?: string | null
          project_id: string
          scope?: string | null
          sent_at?: string | null
          seq?: number
          status?: Database["public"]["Enums"]["change_order_status"]
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          approved_at?: string | null
          co_number?: string
          cost_cents?: number | null
          created_at?: string
          created_by?: string | null
          description?: string
          due_date?: string | null
          file_name?: string | null
          file_path?: string | null
          gc_co_number?: string | null
          id?: string
          notes?: string | null
          project_id?: string
          scope?: string | null
          sent_at?: string | null
          seq?: number
          status?: Database["public"]["Enums"]["change_order_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "change_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          created_at: string
          customer_id: string
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          site_id: string | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          site_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          site_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          billing_address: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          qbo_customer_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_address?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          qbo_customer_id?: string | null
          updated_at?: string
        }
        Update: {
          billing_address?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          qbo_customer_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_log_mentions: {
        Row: {
          daily_log_id: string
          notified_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          daily_log_id: string
          notified_at?: string | null
          user_id: string
        }
        Update: {
          daily_log_id?: string
          notified_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_log_mentions_daily_log_id_fkey"
            columns: ["daily_log_id"]
            isOneToOne: false
            referencedRelation: "daily_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_log_mentions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_logs: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          log_date: string
          project_id: string | null
          service_call_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          log_date?: string
          project_id?: string | null
          service_call_id?: string | null
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          log_date?: string
          project_id?: string | null
          service_call_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_logs_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_logs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_logs_service_call_id_fkey"
            columns: ["service_call_id"]
            isOneToOne: false
            referencedRelation: "service_call_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_logs_service_call_id_fkey"
            columns: ["service_call_id"]
            isOneToOne: false
            referencedRelation: "service_calls"
            referencedColumns: ["id"]
          },
        ]
      }
      inspections: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          notes: string | null
          project_id: string
          result: Database["public"]["Enums"]["inspection_result"]
          scheduled_at: string | null
          stage_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          notes?: string | null
          project_id: string
          result?: Database["public"]["Enums"]["inspection_result"]
          scheduled_at?: string | null
          stage_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          notes?: string | null
          project_id?: string
          result?: Database["public"]["Enums"]["inspection_result"]
          scheduled_at?: string | null
          stage_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspections_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "stages"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunities: {
        Row: {
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          converted_at: string | null
          converted_project_id: string | null
          converted_service_call_id: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          customer_name: string
          description: string
          estimated_value_cents: number | null
          id: string
          job_address: string | null
          lead_source: string | null
          received_on: string
          site_id: string | null
          status: Database["public"]["Enums"]["opportunity_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          converted_at?: string | null
          converted_project_id?: string | null
          converted_service_call_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          customer_name: string
          description: string
          estimated_value_cents?: number | null
          id?: string
          job_address?: string | null
          lead_source?: string | null
          received_on?: string
          site_id?: string | null
          status?: Database["public"]["Enums"]["opportunity_status"]
          updated_at?: string
        }
        Update: {
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          converted_at?: string | null
          converted_project_id?: string | null
          converted_service_call_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          customer_name?: string
          description?: string
          estimated_value_cents?: number | null
          id?: string
          job_address?: string | null
          lead_source?: string | null
          received_on?: string
          site_id?: string | null
          status?: Database["public"]["Enums"]["opportunity_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_converted_project_id_fkey"
            columns: ["converted_project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_converted_service_call_id_fkey"
            columns: ["converted_service_call_id"]
            isOneToOne: false
            referencedRelation: "service_call_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_converted_service_call_id_fkey"
            columns: ["converted_service_call_id"]
            isOneToOne: false
            referencedRelation: "service_calls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active: boolean
          created_at: string
          email: string
          full_name: string
          id: string
          phone: string | null
          position: Database["public"]["Enums"]["user_position"]
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          email: string
          full_name: string
          id: string
          phone?: string | null
          position: Database["public"]["Enums"]["user_position"]
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          phone?: string | null
          position?: Database["public"]["Enums"]["user_position"]
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: []
      }
      project_contacts: {
        Row: {
          contact_id: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id: string
          project_id: string
        }
        Update: {
          contact_id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_contacts_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_contacts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_crew: {
        Row: {
          project_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          project_id: string
          user_id: string
        }
        Update: {
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_crew_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_crew_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      project_financials: {
        Row: {
          billed_to_date_cents: number
          co_actual_cost_cents: number
          open_ar_cents: number
          original_contract_cents: number
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billed_to_date_cents?: number
          co_actual_cost_cents?: number
          open_ar_cents?: number
          original_contract_cents?: number
          project_id: string
          updated_at?: string
        }
        Update: {
          billed_to_date_cents?: number
          co_actual_cost_cents?: number
          open_ar_cents?: number
          original_contract_cents?: number
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_financials_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          created_at: string
          created_by: string | null
          customer_id: string
          end_date: string | null
          foreman_id: string | null
          id: string
          job_type: string | null
          name: string
          notes: string | null
          opportunity_id: string | null
          permit_obtained: boolean
          pm_id: string | null
          project_number: string
          project_seq: number
          project_year: number
          site_id: string
          square_feet: number | null
          start_date: string | null
          status: Database["public"]["Enums"]["project_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_id: string
          end_date?: string | null
          foreman_id?: string | null
          id?: string
          job_type?: string | null
          name: string
          notes?: string | null
          opportunity_id?: string | null
          permit_obtained?: boolean
          pm_id?: string | null
          project_number?: string
          project_seq?: number
          project_year?: number
          site_id: string
          square_feet?: number | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_id?: string
          end_date?: string | null
          foreman_id?: string | null
          id?: string
          job_type?: string | null
          name?: string
          notes?: string | null
          opportunity_id?: string | null
          permit_obtained?: boolean
          pm_id?: string | null
          project_number?: string
          project_seq?: number
          project_year?: number
          site_id?: string
          square_feet?: number | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["project_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_foreman_id_fkey"
            columns: ["foreman_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_pm_id_fkey"
            columns: ["pm_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      qbo_connection: {
        Row: {
          access_expires_at: string
          access_token_enc: string
          company_name: string | null
          connected_at: string
          connected_by: string | null
          connected_by_intuit_email: string | null
          environment: string
          id: boolean
          last_error: string | null
          last_refreshed_at: string | null
          realm_id: string
          refresh_expires_at: string | null
          refresh_token_enc: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_expires_at: string
          access_token_enc: string
          company_name?: string | null
          connected_at?: string
          connected_by?: string | null
          connected_by_intuit_email?: string | null
          environment: string
          id?: boolean
          last_error?: string | null
          last_refreshed_at?: string | null
          realm_id: string
          refresh_expires_at?: string | null
          refresh_token_enc: string
          updated_at?: string
        }
        Update: {
          access_expires_at?: string
          access_token_enc?: string
          company_name?: string | null
          connected_at?: string
          connected_by?: string | null
          connected_by_intuit_email?: string | null
          environment?: string
          id?: boolean
          last_error?: string | null
          last_refreshed_at?: string | null
          realm_id?: string
          refresh_expires_at?: string | null
          refresh_token_enc?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qbo_connection_connected_by_fkey"
            columns: ["connected_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_lines: {
        Row: {
          amount_cents: number | null
          created_at: string
          description: string
          id: string
          position: number
          quantity: number
          quote_id: string
          rate_cents: number
        }
        ComputedFields: never
        Insert: {
          amount_cents?: never
          created_at?: string
          description: string
          id?: string
          position: number
          quantity: number
          quote_id: string
          rate_cents: number
        }
        Update: {
          amount_cents?: never
          created_at?: string
          description?: string
          id?: string
          position?: number
          quantity?: number
          quote_id?: string
          rate_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_lines_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_sends: {
        Row: {
          id: string
          quote_id: string
          recipients: NonNullable<Json>
          sent_at: string
          sent_by: string
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          quote_id: string
          recipients: NonNullable<Json>
          sent_at?: string
          sent_by?: string
          subject?: string | null
        }
        Update: {
          id?: string
          quote_id?: string
          recipients?: NonNullable<Json>
          sent_at?: string
          sent_by?: string
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quote_sends_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_sends_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          approved_at: string | null
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          quote_number: string
          revises_quote_id: string | null
          scope: string | null
          sent_at: string | null
          seq: number
          service_call_id: string
          status: Database["public"]["Enums"]["quote_state"]
          subtotal_cents: number
          updated_at: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          quote_number?: string
          revises_quote_id?: string | null
          scope?: string | null
          sent_at?: string | null
          seq?: number
          service_call_id: string
          status?: Database["public"]["Enums"]["quote_state"]
          subtotal_cents?: number
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          approved_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          quote_number?: string
          revises_quote_id?: string | null
          scope?: string | null
          sent_at?: string | null
          seq?: number
          service_call_id?: string
          status?: Database["public"]["Enums"]["quote_state"]
          subtotal_cents?: number
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quotes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_revises_quote_id_fkey"
            columns: ["revises_quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_service_call_id_fkey"
            columns: ["service_call_id"]
            isOneToOne: false
            referencedRelation: "service_call_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_service_call_id_fkey"
            columns: ["service_call_id"]
            isOneToOne: false
            referencedRelation: "service_calls"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_views: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          id: string
          name: string
          owner_id: string
          page: string
          shared: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config: NonNullable<Json>
          created_at?: string
          id?: string
          name: string
          owner_id?: string
          page: string
          shared?: boolean
          updated_at?: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          page?: string
          shared?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_views_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_calls: {
        Row: {
          completion_status: Database["public"]["Enums"]["completion_status"]
          created_at: string
          created_by: string | null
          customer_id: string
          details: string | null
          flag_reason: string | null
          flagged: boolean
          id: string
          invoicing_status: Database["public"]["Enums"]["invoicing_status"]
          issue_description: string
          job_number: string
          job_seq: number
          job_year: number
          lead_tech_id: string | null
          onsite_contact_email: string | null
          onsite_contact_name: string | null
          onsite_contact_phone: string | null
          opportunity_id: string | null
          quote_status: Database["public"]["Enums"]["quote_status"]
          site_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completion_status?: Database["public"]["Enums"]["completion_status"]
          created_at?: string
          created_by?: string | null
          customer_id: string
          details?: string | null
          flag_reason?: string | null
          flagged?: boolean
          id?: string
          invoicing_status?: Database["public"]["Enums"]["invoicing_status"]
          issue_description: string
          job_number?: string
          job_seq?: number
          job_year?: number
          lead_tech_id?: string | null
          onsite_contact_email?: string | null
          onsite_contact_name?: string | null
          onsite_contact_phone?: string | null
          opportunity_id?: string | null
          quote_status?: Database["public"]["Enums"]["quote_status"]
          site_id: string
          updated_at?: string
        }
        Update: {
          completion_status?: Database["public"]["Enums"]["completion_status"]
          created_at?: string
          created_by?: string | null
          customer_id?: string
          details?: string | null
          flag_reason?: string | null
          flagged?: boolean
          id?: string
          invoicing_status?: Database["public"]["Enums"]["invoicing_status"]
          issue_description?: string
          job_number?: string
          job_seq?: number
          job_year?: number
          lead_tech_id?: string | null
          onsite_contact_email?: string | null
          onsite_contact_name?: string | null
          onsite_contact_phone?: string | null
          opportunity_id?: string | null
          quote_status?: Database["public"]["Enums"]["quote_status"]
          site_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_calls_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_calls_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_calls_lead_tech_id_fkey"
            columns: ["lead_tech_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_calls_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_calls_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      sites: {
        Row: {
          address_line1: string
          address_line2: string | null
          city: string
          created_at: string
          customer_id: string
          id: string
          name: string | null
          notes: string | null
          state: string
          updated_at: string
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address_line1: string
          address_line2?: string | null
          city: string
          created_at?: string
          customer_id: string
          id?: string
          name?: string | null
          notes?: string | null
          state?: string
          updated_at?: string
          zip?: string | null
        }
        Update: {
          address_line1?: string
          address_line2?: string | null
          city?: string
          created_at?: string
          customer_id?: string
          id?: string
          name?: string | null
          notes?: string | null
          state?: string
          updated_at?: string
          zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sites_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      stage_budgets: {
        Row: {
          actual_cents: number
          budget_cents: number
          stage_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_cents?: number
          budget_cents?: number
          stage_id: string
          updated_at?: string
        }
        Update: {
          actual_cents?: number
          budget_cents?: number
          stage_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stage_budgets_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: true
            referencedRelation: "stages"
            referencedColumns: ["id"]
          },
        ]
      }
      stages: {
        Row: {
          finish_date: string | null
          id: string
          name: string
          notes: string | null
          percent_complete: number | null
          position: number
          project_id: string
          start_date: string | null
          status: Database["public"]["Enums"]["stage_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          finish_date?: string | null
          id?: string
          name: string
          notes?: string | null
          percent_complete?: number | null
          position: number
          project_id: string
          start_date?: string | null
          status?: Database["public"]["Enums"]["stage_status"]
          updated_at?: string
        }
        Update: {
          finish_date?: string | null
          id?: string
          name?: string
          notes?: string | null
          percent_complete?: number | null
          position?: number
          project_id?: string
          start_date?: string | null
          status?: Database["public"]["Enums"]["stage_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      visit_helpers: {
        Row: {
          user_id: string
          visit_id: string
        }
        ComputedFields: never
        Insert: {
          user_id: string
          visit_id: string
        }
        Update: {
          user_id?: string
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visit_helpers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_helpers_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      visits: {
        Row: {
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          lead_tech_id: string
          notes: string | null
          service_call_id: string
          starts_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          lead_tech_id: string
          notes?: string | null
          service_call_id: string
          starts_at: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          lead_tech_id?: string
          notes?: string | null
          service_call_id?: string
          starts_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "visits_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_lead_tech_id_fkey"
            columns: ["lead_tech_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_service_call_id_fkey"
            columns: ["service_call_id"]
            isOneToOne: false
            referencedRelation: "service_call_list"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_service_call_id_fkey"
            columns: ["service_call_id"]
            isOneToOne: false
            referencedRelation: "service_calls"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      service_call_list: {
        Row: {
          address_line1: string
          city: string
          completion_status: Database["public"]["Enums"]["completion_status"]
          created_at: string
          customer_id: string
          customer_name: string
          flag_reason: string | null
          flagged: boolean
          id: string
          invoicing_status: Database["public"]["Enums"]["invoicing_status"]
          issue_description: string
          job_number: string
          job_seq: number
          job_year: number
          lead_tech_id: string | null
          lead_tech_name: string | null
          quote_status: Database["public"]["Enums"]["quote_status"]
          scheduled_at: string | null
          site_id: string
          site_label: string | null
          visit_count: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "service_calls_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_calls_lead_tech_id_fkey"
            columns: ["lead_tech_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_calls_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      project_percent_complete: {
        Args: { p_project_ids: string[] }
        Returns: {
          percent: number
          project_id: string
        }[]
      }
      revise_quote: { Args: { p_quote_id: string }; Returns: string }
      save_change_order: {
        Args: {
          p_change_order_id?: string
          p_description: string
          p_due_date?: string
          p_gc_co_number?: string
          p_lines: Json
          p_notes?: string
          p_project_id: string
          p_scope?: string
        }
        Returns: string
      }
      save_quote: {
        Args: {
          p_lines: Json
          p_notes?: string
          p_quote_id?: string
          p_scope?: string
          p_service_call_id: string
          p_valid_until?: string
        }
        Returns: string
      }
    }
    Enums: {
      app_role: "admin" | "office" | "field"
      change_order_status: "draft" | "sent" | "approved" | "rejected"
      completion_status: "open" | "in_progress" | "on_hold" | "complete"
      inspection_result: "scheduled" | "passed" | "failed"
      invoicing_status:
        | "not_invoiced"
        | "ready_to_invoice"
        | "partially_invoiced"
        | "fully_invoiced"
      opportunity_status: "new" | "quoted" | "approved" | "lost"
      project_status: "upcoming" | "active" | "on_hold" | "complete"
      quote_state: "draft" | "sent" | "approved" | "rejected" | "revised"
      quote_status:
        "no_quote" | "quote_needed" | "quote_in_draft" | "quote_approved"
      stage_status: "not_started" | "in_progress" | "complete" | "blocked"
      user_position: "owner" | "office" | "foreman" | "technician"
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: ["admin", "office", "field"],
      change_order_status: ["draft", "sent", "approved", "rejected"],
      completion_status: ["open", "in_progress", "on_hold", "complete"],
      inspection_result: ["scheduled", "passed", "failed"],
      invoicing_status: [
        "not_invoiced",
        "ready_to_invoice",
        "partially_invoiced",
        "fully_invoiced",
      ],
      opportunity_status: ["new", "quoted", "approved", "lost"],
      project_status: ["upcoming", "active", "on_hold", "complete"],
      quote_state: ["draft", "sent", "approved", "rejected", "revised"],
      quote_status: [
        "no_quote",
        "quote_needed",
        "quote_in_draft",
        "quote_approved",
      ],
      stage_status: ["not_started", "in_progress", "complete", "blocked"],
      user_position: ["owner", "office", "foreman", "technician"],
    },
  },
} as const
