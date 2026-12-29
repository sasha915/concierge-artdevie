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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      addresses: {
        Row: {
          address: string | null
          category: string
          city: string | null
          clickup_task_id: string
          created_at: string
          id: string
          instagram: string | null
          latitude: number | null
          longitude: number | null
          name: string
          occasions: string[]
          photo_path: string | null
          photo_source: string | null
          presentation_en: string | null
          presentation_fr: string | null
          price_range: string | null
          specialties: string[]
          synced_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          category: string
          city?: string | null
          clickup_task_id: string
          created_at?: string
          id?: string
          instagram?: string | null
          latitude?: number | null
          longitude?: number | null
          name: string
          occasions?: string[]
          photo_path?: string | null
          photo_source?: string | null
          presentation_en?: string | null
          presentation_fr?: string | null
          price_range?: string | null
          specialties?: string[]
          synced_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          category?: string
          city?: string | null
          clickup_task_id?: string
          created_at?: string
          id?: string
          instagram?: string | null
          latitude?: number | null
          longitude?: number | null
          name?: string
          occasions?: string[]
          photo_path?: string | null
          photo_source?: string | null
          presentation_en?: string | null
          presentation_fr?: string | null
          price_range?: string | null
          specialties?: string[]
          synced_at?: string
          website?: string | null
        }
        Relationships: []
      }
      admin_gate_attempts: {
        Row: {
          created_at: string
          id: number
          succeeded: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          succeeded: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          id?: never
          succeeded?: boolean
          user_id?: string
        }
        Relationships: []
      }
      carnet_sync_runs: {
        Row: {
          error: string | null
          experiences: number | null
          finished_at: string | null
          id: number
          kept: number | null
          offers: number | null
          removed: number | null
          started_at: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          experiences?: number | null
          finished_at?: string | null
          id?: never
          kept?: number | null
          offers?: number | null
          removed?: number | null
          started_at?: string
        }
        Update: {
          error?: string | null
          experiences?: number | null
          finished_at?: string | null
          id?: never
          kept?: number | null
          offers?: number | null
          removed?: number | null
          started_at?: string
        }
        Relationships: []
      }
      carnet_webhook: {
        Row: {
          clickup_webhook_id: string | null
          created_at: string
          endpoint: string | null
          id: number
          last_event_at: string | null
          pending_since: string | null
          secret: string | null
        }
        ComputedFields: never
        Insert: {
          clickup_webhook_id?: string | null
          created_at?: string
          endpoint?: string | null
          id?: number
          last_event_at?: string | null
          pending_since?: string | null
          secret?: string | null
        }
        Update: {
          clickup_webhook_id?: string | null
          created_at?: string
          endpoint?: string | null
          id?: number
          last_event_at?: string | null
          pending_since?: string | null
          secret?: string | null
        }
        Relationships: []
      }
      clickup_outbox: {
        Row: {
          attempts: number
          created_at: string
          kind: string
          last_error: string | null
          next_attempt_at: string
          ref_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          kind: string
          last_error?: string | null
          next_attempt_at?: string
          ref_id: string
          version?: number
        }
        Update: {
          attempts?: number
          created_at?: string
          kind?: string
          last_error?: string | null
          next_attempt_at?: string
          ref_id?: string
          version?: number
        }
        Relationships: []
      }
      experiences: {
        Row: {
          address: string | null
          capacity: string | null
          category: string
          city: string | null
          clickup_task_id: string
          created_at: string
          duration: string | null
          id: string
          latitude: number | null
          longitude: number | null
          name: string
          occasions: string[]
          photo_path: string | null
          photo_source: string | null
          presentation_en: string | null
          presentation_fr: string | null
          season: string | null
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          capacity?: string | null
          category: string
          city?: string | null
          clickup_task_id: string
          created_at?: string
          duration?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          name: string
          occasions?: string[]
          photo_path?: string | null
          photo_source?: string | null
          presentation_en?: string | null
          presentation_fr?: string | null
          season?: string | null
          synced_at?: string
        }
        Update: {
          address?: string | null
          capacity?: string | null
          category?: string
          city?: string | null
          clickup_task_id?: string
          created_at?: string
          duration?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          name?: string
          occasions?: string[]
          photo_path?: string | null
          photo_source?: string | null
          presentation_en?: string | null
          presentation_fr?: string | null
          season?: string | null
          synced_at?: string
        }
        Relationships: []
      }
      invoice_counter: {
        Row: {
          id: number
          last: number
        }
        ComputedFields: never
        Insert: {
          id?: number
          last?: number
        }
        Update: {
          id?: number
          last?: number
        }
        Relationships: []
      }
      invoices: {
        Row: {
          amount_cents: number
          commission_cents: number | null
          commission_rate: number | null
          created_at: string
          id: string
          issued_on: string
          kind: string
          mollie_payment_id: string | null
          number: string
          request_id: string | null
          service_cents: number | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number
          commission_cents?: number | null
          commission_rate?: number | null
          created_at?: string
          id?: string
          issued_on?: string
          kind?: string
          mollie_payment_id?: string | null
          number: string
          request_id?: string | null
          service_cents?: number | null
          status?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          commission_cents?: number | null
          commission_rate?: number | null
          created_at?: string
          id?: string
          issued_on?: string
          kind?: string
          mollie_payment_id?: string | null
          number?: string
          request_id?: string | null
          service_cents?: number | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      member_delegates: {
        Row: {
          decided_at: string | null
          decided_by: string | null
          delegate_id: string | null
          email: string
          full_name: string
          id: string
          invited_at: string
          member_id: string
          relation: string | null
          revoked_at: string | null
          revoked_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          decided_at?: string | null
          decided_by?: string | null
          delegate_id?: string | null
          email: string
          full_name: string
          id?: string
          invited_at?: string
          member_id: string
          relation?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          status?: string
        }
        Update: {
          decided_at?: string | null
          decided_by?: string | null
          delegate_id?: string | null
          email?: string
          full_name?: string
          id?: string
          invited_at?: string
          member_id?: string
          relation?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_delegates_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      member_notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          kind: string
          read_at: string | null
          request_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          kind: string
          read_at?: string | null
          request_id?: string | null
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          kind?: string
          read_at?: string | null
          request_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_notifications_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      member_preferences: {
        Row: {
          calendrier: string
          dates_cles: string
          dates_membre: string
          member_updated_at: string | null
          sejours: string
          sejours_choix: string[]
          tables: string
          tables_choix: string[]
          transferts: string
          transferts_choix: string[]
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calendrier?: string
          dates_cles?: string
          dates_membre?: string
          member_updated_at?: string | null
          sejours?: string
          sejours_choix?: string[]
          tables?: string
          tables_choix?: string[]
          transferts?: string
          transferts_choix?: string[]
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          calendrier?: string
          dates_cles?: string
          dates_membre?: string
          member_updated_at?: string | null
          sejours?: string
          sejours_choix?: string[]
          tables?: string
          tables_choix?: string[]
          transferts?: string
          transferts_choix?: string[]
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_plans: {
        Row: {
          min_commitment_months: number | null
          name: string
          period: string
          price_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          min_commitment_months?: number | null
          name: string
          period: string
          price_cents: number
          updated_at?: string
        }
        Update: {
          min_commitment_months?: number | null
          name?: string
          period?: string
          price_cents?: number
          updated_at?: string
        }
        Relationships: []
      }
      notification_calls: {
        Row: {
          checked_at: string | null
          created_at: string
          net_request_id: number
          request_id: string | null
        }
        ComputedFields: never
        Insert: {
          checked_at?: string | null
          created_at?: string
          net_request_id: number
          request_id?: string | null
        }
        Update: {
          checked_at?: string | null
          created_at?: string
          net_request_id?: number
          request_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_calls_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_failures: {
        Row: {
          created_at: string
          id: string
          kind: string
          reason: string
          request_id: string | null
          resolved_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          reason: string
          request_id?: string | null
          resolved_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          reason?: string
          request_id?: string | null
          resolved_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_failures_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_failures_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      offers: {
        Row: {
          address_id: string | null
          category: string
          clickup_task_id: string | null
          created_at: string
          ends_on: string | null
          experience_id: string | null
          featured: boolean
          id: string
          image_key: string
          image_url: string | null
          partner: string
          photo_source: string | null
          place: string
          promo: string
          published: boolean
          sort_order: number
          title: string
          validity: string
        }
        ComputedFields: never
        Insert: {
          address_id?: string | null
          category: string
          clickup_task_id?: string | null
          created_at?: string
          ends_on?: string | null
          experience_id?: string | null
          featured?: boolean
          id?: string
          image_key?: string
          image_url?: string | null
          partner: string
          photo_source?: string | null
          place: string
          promo: string
          published?: boolean
          sort_order?: number
          title: string
          validity: string
        }
        Update: {
          address_id?: string | null
          category?: string
          clickup_task_id?: string | null
          created_at?: string
          ends_on?: string | null
          experience_id?: string | null
          featured?: boolean
          id?: string
          image_key?: string
          image_url?: string | null
          partner?: string
          photo_source?: string | null
          place?: string
          promo?: string
          published?: boolean
          sort_order?: number
          title?: string
          validity?: string
        }
        Relationships: [
          {
            foreignKeyName: "offers_address_id_fkey"
            columns: ["address_id"]
            isOneToOne: false
            referencedRelation: "addresses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_experience_id_fkey"
            columns: ["experience_id"]
            isOneToOne: false
            referencedRelation: "experiences"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_failures: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          mollie_payment_id: string
          resolved_at: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          mollie_payment_id: string
          resolved_at?: string | null
          status: string
          user_id?: string | null
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          mollie_payment_id?: string
          resolved_at?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_failures_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          clickup_state: Json | null
          clickup_task_id: string | null
          concierge_referent: string | null
          concierge_whatsapp: string | null
          created_at: string
          deletion_requested_at: string | null
          disabled_at: string | null
          email: string | null
          full_name: string
          id: string
          is_demo: boolean
          language: string
          member_number: string
          member_since: string
          mollie_customer_id: string | null
          mollie_subscription_id: string | null
          notify_messages: boolean
          notify_offers: boolean
          notify_requests: boolean
          onboarded_at: string | null
          phone: string | null
          plan: string | null
          role_label: string
          timezone: string
          valid_until: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          clickup_state?: Json | null
          clickup_task_id?: string | null
          concierge_referent?: string | null
          concierge_whatsapp?: string | null
          created_at?: string
          deletion_requested_at?: string | null
          disabled_at?: string | null
          email?: string | null
          full_name?: string
          id: string
          is_demo?: boolean
          language?: string
          member_number?: string
          member_since?: string
          mollie_customer_id?: string | null
          mollie_subscription_id?: string | null
          notify_messages?: boolean
          notify_offers?: boolean
          notify_requests?: boolean
          onboarded_at?: string | null
          phone?: string | null
          plan?: string | null
          role_label?: string
          timezone?: string
          valid_until?: string
        }
        Update: {
          avatar_path?: string | null
          clickup_state?: Json | null
          clickup_task_id?: string | null
          concierge_referent?: string | null
          concierge_whatsapp?: string | null
          created_at?: string
          deletion_requested_at?: string | null
          disabled_at?: string | null
          email?: string | null
          full_name?: string
          id?: string
          is_demo?: boolean
          language?: string
          member_number?: string
          member_since?: string
          mollie_customer_id?: string | null
          mollie_subscription_id?: string | null
          notify_messages?: boolean
          notify_offers?: boolean
          notify_requests?: boolean
          onboarded_at?: string | null
          phone?: string | null
          plan?: string | null
          role_label?: string
          timezone?: string
          valid_until?: string
        }
        Relationships: []
      }
      recurring_requests: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          dates: string[]
          description: string
          end_date: string | null
          guests: number | null
          id: string
          image_key: string
          last_occurrence: string | null
          paused: boolean
          rhythm: string
          scheduled_time: string | null
          start_date: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          created_by?: string | null
          dates?: string[]
          description?: string
          end_date?: string | null
          guests?: number | null
          id?: string
          image_key?: string
          last_occurrence?: string | null
          paused?: boolean
          rhythm: string
          scheduled_time?: string | null
          start_date?: string | null
          title: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          dates?: string[]
          description?: string
          end_date?: string | null
          guests?: number | null
          id?: string
          image_key?: string
          last_occurrence?: string | null
          paused?: boolean
          rhythm?: string
          scheduled_time?: string | null
          start_date?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          converted_member_id: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          inviter_id: string
          message: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          converted_member_id?: string | null
          created_at?: string
          email: string
          full_name: string
          id?: string
          inviter_id: string
          message?: string | null
          status?: string
        }
        Update: {
          converted_member_id?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          inviter_id?: string
          message?: string | null
          status?: string
        }
        Relationships: []
      }
      reply_templates: {
        Row: {
          body: string
          created_at: string
          id: string
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          label: string
          sort_order?: number
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      request_changes: {
        Row: {
          body: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          kind: string
          request_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          kind: string
          request_id: string
          status?: string
        }
        Update: {
          body?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          kind?: string
          request_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_changes_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      request_events: {
        Row: {
          actor_id: string | null
          created_at: string
          detail: string | null
          id: string
          kind: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          detail?: string | null
          id?: string
          kind: string
          request_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          detail?: string | null
          id?: string
          kind?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      request_files: {
        Row: {
          created_at: string
          id: string
          mime: string
          name: string
          path: string
          request_id: string
          size: number
          uploaded_by: string | null
          visible_to_member: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          mime: string
          name: string
          path: string
          request_id: string
          size: number
          uploaded_by?: string | null
          visible_to_member?: boolean
        }
        Update: {
          created_at?: string
          id?: string
          mime?: string
          name?: string
          path?: string
          request_id?: string
          size?: number
          uploaded_by?: string | null
          visible_to_member?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "request_files_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      request_messages: {
        Row: {
          author_id: string | null
          author_role: string
          body: string
          created_at: string
          id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_role: string
          body: string
          created_at?: string
          id?: string
          request_id: string
        }
        Update: {
          author_id?: string | null
          author_role?: string
          body?: string
          created_at?: string
          id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_messages_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      request_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          request_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_notes_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      request_proposal_options: {
        Row: {
          chosen: boolean
          detail: string
          estimate_cents: number | null
          id: string
          label: string
          proposal_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          chosen?: boolean
          detail?: string
          estimate_cents?: number | null
          id?: string
          label: string
          proposal_id: string
          sort_order?: number
        }
        Update: {
          chosen?: boolean
          detail?: string
          estimate_cents?: number | null
          id?: string
          label?: string
          proposal_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "request_proposal_options_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "request_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      request_proposals: {
        Row: {
          created_at: string
          created_by: string | null
          decided_at: string | null
          id: string
          request_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          id?: string
          request_id: string
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          id?: string
          request_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_proposals_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      request_reviews: {
        Row: {
          comment: string
          created_at: string
          rating: string
          request_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string
          created_at?: string
          rating: string
          request_id: string
          user_id: string
        }
        Update: {
          comment?: string
          created_at?: string
          rating?: string
          request_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_reviews_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      requests: {
        Row: {
          address_id: string | null
          amount_cents: number | null
          category: string
          clickup_state: Json | null
          clickup_task_id: string | null
          concierge: string
          concierge_id: string | null
          created_at: string
          delegate_record: string | null
          description: string
          guests: number | null
          id: string
          image_key: string
          recurring_id: string | null
          scheduled_date: string | null
          scheduled_time: string | null
          status: Database["public"]["Enums"]["request_status"]
          team_reply: string | null
          team_reply_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address_id?: string | null
          amount_cents?: number | null
          category?: string
          clickup_state?: Json | null
          clickup_task_id?: string | null
          concierge?: string
          concierge_id?: string | null
          created_at?: string
          delegate_record?: string | null
          description?: string
          guests?: number | null
          id?: string
          image_key?: string
          recurring_id?: string | null
          scheduled_date?: string | null
          scheduled_time?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          team_reply?: string | null
          team_reply_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          address_id?: string | null
          amount_cents?: number | null
          category?: string
          clickup_state?: Json | null
          clickup_task_id?: string | null
          concierge?: string
          concierge_id?: string | null
          created_at?: string
          delegate_record?: string | null
          description?: string
          guests?: number | null
          id?: string
          image_key?: string
          recurring_id?: string | null
          scheduled_date?: string | null
          scheduled_time?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          team_reply?: string | null
          team_reply_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "requests_address_id_fkey"
            columns: ["address_id"]
            isOneToOne: false
            referencedRelation: "addresses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_delegate_record_fkey"
            columns: ["delegate_record"]
            isOneToOne: false
            referencedRelation: "member_delegates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_recurring_id_fkey"
            columns: ["recurring_id"]
            isOneToOne: false
            referencedRelation: "recurring_requests"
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
      account_enabled: { Args: { _user_id: string }; Returns: boolean }
      anonymize_member: { Args: { _user_id: string }; Returns: undefined }
      check_notification_calls: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      clickup_enqueue: {
        Args: { _kind: string; _ref: string }
        Returns: undefined
      }
      clickup_sync_enabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      create_invoice: {
        Args: {
          _amount_cents: number
          _commission_cents?: number
          _commission_rate?: number
          _kind: string
          _mollie_payment_id?: string
          _request_id?: string
          _service_cents?: number
          _status: string
          _user_id: string
        }
        Returns: {
          id: string
          number: string
        }[]
      }
      generate_recurring_requests: {
        Args: { _today?: string }
        Returns: number
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_member: { Args: { _user_id: string }; Returns: boolean }
      is_team: { Args: { _user_id: string }; Returns: boolean }
      kick_carnet_sync: { Args: Record<PropertyKey, never>; Returns: undefined }
      kick_carnet_sync_if_pending: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      kick_clickup_sync: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      mark_request_notifications_read: {
        Args: { _request_id: string }
        Returns: undefined
      }
      next_invoice_number: { Args: Record<PropertyKey, never>; Returns: string }
      notify_webhook_secret: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      post_concierge_notification: {
        Args: { _request_id: string }
        Returns: undefined
      }
      revoke_user_sessions: { Args: { _user_id: string }; Returns: undefined }
      team_member_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          invoices_count: number
          requests_count: number
          user_id: string
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "member" | "concierge"
      request_status:
        | "Nouvelle"
        | "En cours"
        | "Confirmée"
        | "Terminée"
        | "Annulée"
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
      app_role: ["admin", "member", "concierge"],
      request_status: [
        "Nouvelle",
        "En cours",
        "Confirmée",
        "Terminée",
        "Annulée",
      ],
    },
  },
} as const
