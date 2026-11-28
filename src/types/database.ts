
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_name": string | null,"changes": Json | null,"entity_id": string | null,"entity_label": string | null,"entity_type": string,"id": string,"is_sensitive": boolean,"metadata": Json | null,"occurred_at": string,"summary": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_name"?: string | null,"changes"?: Json | null,"entity_id"?: string | null,"entity_label"?: string | null,"entity_type": string,"id"?: string,"is_sensitive"?: boolean,"metadata"?: Json | null,"occurred_at"?: string,"summary": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_name"?: string | null,"changes"?: Json | null,"entity_id"?: string | null,"entity_label"?: string | null,"entity_type"?: string,"id"?: string,"is_sensitive"?: boolean,"metadata"?: Json | null,"occurred_at"?: string,"summary"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"company_settings": {
                  Row: {
                    "address": string | null,"ai_enabled": boolean,"allow_financial_emails": boolean,"auto_send_invoice_on_approval": boolean,"bank_account_name": string | null,"bank_account_number": string | null,"bank_account_type": string | null,"bank_branch_code": string | null,"bank_name": string | null,"company_name": string,"default_daily_rate": number,"default_hourly_rate": number,"default_labour_rate": number,"default_minimum_hours": number,"default_transport_rate": number,"depot_location": string,"email": string | null,"email_from_name": string,"email_reply_to": string | null,"id": number,"invoice_footer": string | null,"invoice_next_number": number,"invoice_number_padding": number,"invoice_prefix": string,"invoice_terms": string | null,"job_card_prefix": string,"job_prefix": string,"logo_path": string | null,"payment_terms_days": number,"phone": string | null,"registration_number": string | null,"tagline": string,"updated_at": string,"updated_by": string | null,"vat_number": string | null,"vat_rate": number,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"ai_enabled"?: boolean,"allow_financial_emails"?: boolean,"auto_send_invoice_on_approval"?: boolean,"bank_account_name"?: string | null,"bank_account_number"?: string | null,"bank_account_type"?: string | null,"bank_branch_code"?: string | null,"bank_name"?: string | null,"company_name"?: string,"default_daily_rate"?: number,"default_hourly_rate"?: number,"default_labour_rate"?: number,"default_minimum_hours"?: number,"default_transport_rate"?: number,"depot_location"?: string,"email"?: string | null,"email_from_name"?: string,"email_reply_to"?: string | null,"id"?: number,"invoice_footer"?: string | null,"invoice_next_number"?: number,"invoice_number_padding"?: number,"invoice_prefix"?: string,"invoice_terms"?: string | null,"job_card_prefix"?: string,"job_prefix"?: string,"logo_path"?: string | null,"payment_terms_days"?: number,"phone"?: string | null,"registration_number"?: string | null,"tagline"?: string,"updated_at"?: string,"updated_by"?: string | null,"vat_number"?: string | null,"vat_rate"?: number,"website"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"ai_enabled"?: boolean,"allow_financial_emails"?: boolean,"auto_send_invoice_on_approval"?: boolean,"bank_account_name"?: string | null,"bank_account_number"?: string | null,"bank_account_type"?: string | null,"bank_branch_code"?: string | null,"bank_name"?: string | null,"company_name"?: string,"default_daily_rate"?: number,"default_hourly_rate"?: number,"default_labour_rate"?: number,"default_minimum_hours"?: number,"default_transport_rate"?: number,"depot_location"?: string,"email"?: string | null,"email_from_name"?: string,"email_reply_to"?: string | null,"id"?: number,"invoice_footer"?: string | null,"invoice_next_number"?: number,"invoice_number_padding"?: number,"invoice_prefix"?: string,"invoice_terms"?: string | null,"job_card_prefix"?: string,"job_prefix"?: string,"logo_path"?: string | null,"payment_terms_days"?: number,"phone"?: string | null,"registration_number"?: string | null,"tagline"?: string,"updated_at"?: string,"updated_by"?: string | null,"vat_number"?: string | null,"vat_rate"?: number,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"customer_sites": {
                  Row: {
                    "address": string | null,"contact_person": string | null,"contact_phone": string | null,"created_at": string,"customer_id": string,"id": string,"is_active": boolean,"name": string,"notes": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"contact_person"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"customer_id": string,"id"?: string,"is_active"?: boolean,"name": string,"notes"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"contact_person"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"customer_id"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"notes"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_sites_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customer_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_sites_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    }
                  ]
                },"customers": {
                  Row: {
                    "address": string | null,"billing_address": string | null,"billing_email": string | null,"contact_person": string | null,"created_at": string,"created_by": string | null,"default_transport_rate": number | null,"email": string | null,"id": string,"is_active": boolean,"name": string,"notes": string | null,"payment_terms_days": number | null,"phone": string | null,"registration_number": string | null,"updated_at": string,"vat_number": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"billing_address"?: string | null,"billing_email"?: string | null,"contact_person"?: string | null,"created_at"?: string,"created_by"?: string | null,"default_transport_rate"?: number | null,"email"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"notes"?: string | null,"payment_terms_days"?: number | null,"phone"?: string | null,"registration_number"?: string | null,"updated_at"?: string,"vat_number"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"billing_address"?: string | null,"billing_email"?: string | null,"contact_person"?: string | null,"created_at"?: string,"created_by"?: string | null,"default_transport_rate"?: number | null,"email"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"notes"?: string | null,"payment_terms_days"?: number | null,"phone"?: string | null,"registration_number"?: string | null,"updated_at"?: string,"vat_number"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "customers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"document_counters": {
                  Row: {
                    "kind": string,"last_value": number,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "kind": string,"last_value"?: number,"year": number
                  }
                  Update: {
                    "kind"?: string,"last_value"?: number,"year"?: number
                  }
                  Relationships: [
                    
                  ]
                },"email_logs": {
                  Row: {
                    "created_at": string,"email_type": string,"entity_id": string | null,"entity_type": string | null,"error": string | null,"id": string,"provider": string | null,"provider_message_id": string | null,"recipient": string,"sent_by": string | null,"status": string,"subject": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email_type": string,"entity_id"?: string | null,"entity_type"?: string | null,"error"?: string | null,"id"?: string,"provider"?: string | null,"provider_message_id"?: string | null,"recipient": string,"sent_by"?: string | null,"status": string,"subject": string
                  }
                  Update: {
                    "created_at"?: string,"email_type"?: string,"entity_id"?: string | null,"entity_type"?: string | null,"error"?: string | null,"id"?: string,"provider"?: string | null,"provider_message_id"?: string | null,"recipient"?: string,"sent_by"?: string | null,"status"?: string,"subject"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_logs_sent_by_fkey"
      columns: ["sent_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment": {
                  Row: {
                    "asset_number": string,"created_at": string,"created_by": string | null,"current_job_id": string | null,"current_location": string | null,"daily_rate": number,"default_operator_id": string | null,"equipment_type": string,"hourly_rate": number,"id": string,"is_active": boolean,"maintenance_notes": string | null,"make": string | null,"meter_reading": number | null,"model": string | null,"name": string,"notes": string | null,"photo_path": string | null,"registration_number": string | null,"serial_number": string | null,"status": Database["public"]['Enums']["equipment_status"],"transport_rate": number,"updated_at": string,"weekly_rate": number,"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_number": string,"created_at"?: string,"created_by"?: string | null,"current_job_id"?: string | null,"current_location"?: string | null,"daily_rate"?: number,"default_operator_id"?: string | null,"equipment_type": string,"hourly_rate"?: number,"id"?: string,"is_active"?: boolean,"maintenance_notes"?: string | null,"make"?: string | null,"meter_reading"?: number | null,"model"?: string | null,"name": string,"notes"?: string | null,"photo_path"?: string | null,"registration_number"?: string | null,"serial_number"?: string | null,"status"?: Database["public"]['Enums']["equipment_status"],"transport_rate"?: number,"updated_at"?: string,"weekly_rate"?: number,"year"?: number | null
                  }
                  Update: {
                    "asset_number"?: string,"created_at"?: string,"created_by"?: string | null,"current_job_id"?: string | null,"current_location"?: string | null,"daily_rate"?: number,"default_operator_id"?: string | null,"equipment_type"?: string,"hourly_rate"?: number,"id"?: string,"is_active"?: boolean,"maintenance_notes"?: string | null,"make"?: string | null,"meter_reading"?: number | null,"model"?: string | null,"name"?: string,"notes"?: string | null,"photo_path"?: string | null,"registration_number"?: string | null,"serial_number"?: string | null,"status"?: Database["public"]['Enums']["equipment_status"],"transport_rate"?: number,"updated_at"?: string,"weekly_rate"?: number,"year"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_current_job_fk"
      columns: ["current_job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_current_job_fk"
      columns: ["current_job_id"]
isOneToOne: false
      referencedRelation: "jobs_awaiting_invoice"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_current_job_fk"
      columns: ["current_job_id"]
isOneToOne: false
      referencedRelation: "operator_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_default_operator_id_fkey"
      columns: ["default_operator_id"]
isOneToOne: false
      referencedRelation: "operators"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment_rates": {
                  Row: {
                    "created_at": string,"customer_id": string,"daily_rate": number | null,"equipment_id": string,"hourly_rate": number | null,"id": string,"notes": string | null,"transport_rate": number | null,"updated_at": string,"weekly_rate": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_id": string,"daily_rate"?: number | null,"equipment_id": string,"hourly_rate"?: number | null,"id"?: string,"notes"?: string | null,"transport_rate"?: number | null,"updated_at"?: string,"weekly_rate"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"customer_id"?: string,"daily_rate"?: number | null,"equipment_id"?: string,"hourly_rate"?: number | null,"id"?: string,"notes"?: string | null,"transport_rate"?: number | null,"updated_at"?: string,"weekly_rate"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_rates_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customer_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_rates_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_rates_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_rates_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_summary"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment_status_history": {
                  Row: {
                    "changed_at": string,"changed_by": string | null,"equipment_id": string,"from_status": Database["public"]['Enums']["equipment_status"] | null,"id": string,"job_id": string | null,"reason": string | null,"to_status": Database["public"]['Enums']["equipment_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by"?: string | null,"equipment_id": string,"from_status"?: Database["public"]['Enums']["equipment_status"] | null,"id"?: string,"job_id"?: string | null,"reason"?: string | null,"to_status": Database["public"]['Enums']["equipment_status"]
                  }
                  Update: {
                    "changed_at"?: string,"changed_by"?: string | null,"equipment_id"?: string,"from_status"?: Database["public"]['Enums']["equipment_status"] | null,"id"?: string,"job_id"?: string | null,"reason"?: string | null,"to_status"?: Database["public"]['Enums']["equipment_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_status_history_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_status_history_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_status_history_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_status_history_job_fk"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_status_history_job_fk"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs_awaiting_invoice"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "equipment_status_history_job_fk"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "operator_jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"invoice_items": {
                  Row: {
                    "amount": number | null,"created_at": string,"description": string,"equipment_id": string | null,"id": string,"invoice_id": string,"job_card_id": string | null,"line_type": Database["public"]['Enums']["invoice_line_type"],"quantity": number,"sort_order": number,"unit": string | null,"unit_price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: never,"created_at"?: string,"description": string,"equipment_id"?: string | null,"id"?: string,"invoice_id": string,"job_card_id"?: string | null,"line_type"?: Database["public"]['Enums']["invoice_line_type"],"quantity"?: number,"sort_order"?: number,"unit"?: string | null,"unit_price"?: number
                  }
                  Update: {
                    "amount"?: never,"created_at"?: string,"description"?: string,"equipment_id"?: string | null,"id"?: string,"invoice_id"?: string,"job_card_id"?: string | null,"line_type"?: Database["public"]['Enums']["invoice_line_type"],"quantity"?: number,"sort_order"?: number,"unit"?: string | null,"unit_price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoice_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_items_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoice_drafts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_items_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoice_items_job_card_id_fkey"
      columns: ["job_card_id"]
isOneToOne: false
      referencedRelation: "job_cards"
      referencedColumns: ["id"]
    }
                  ]
                },"invoices": {
                  Row: {
                    "accounting_exported_at": string | null,"accounting_reference": string | null,"amount_paid": number,"approved_at": string | null,"approved_by": string | null,"billing_address": string | null,"billing_email": string | null,"cancelled_at": string | null,"cancelled_reason": string | null,"contact_person": string | null,"created_at": string,"created_by": string | null,"customer_id": string,"customer_name": string,"customer_reference": string | null,"customer_registration_number": string | null,"customer_vat_number": string | null,"description": string | null,"due_date": string | null,"hire_period_end": string | null,"hire_period_start": string | null,"id": string,"internal_notes": string | null,"invoice_date": string,"invoice_number": string | null,"job_id": string,"notes": string | null,"paid_at": string | null,"purchase_order_number": string | null,"sent_at": string | null,"sent_by": string | null,"site_address": string | null,"site_name": string | null,"status": Database["public"]['Enums']["invoice_status"],"submitted_for_approval_at": string | null,"subtotal": number,"total": number,"updated_at": string,"vat_amount": number,"vat_rate": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accounting_exported_at"?: string | null,"accounting_reference"?: string | null,"amount_paid"?: number,"approved_at"?: string | null,"approved_by"?: string | null,"billing_address"?: string | null,"billing_email"?: string | null,"cancelled_at"?: string | null,"cancelled_reason"?: string | null,"contact_person"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id": string,"customer_name": string,"customer_reference"?: string | null,"customer_registration_number"?: string | null,"customer_vat_number"?: string | null,"description"?: string | null,"due_date"?: string | null,"hire_period_end"?: string | null,"hire_period_start"?: string | null,"id"?: string,"internal_notes"?: string | null,"invoice_date"?: string,"invoice_number"?: string | null,"job_id": string,"notes"?: string | null,"paid_at"?: string | null,"purchase_order_number"?: string | null,"sent_at"?: string | null,"sent_by"?: string | null,"site_address"?: string | null,"site_name"?: string | null,"status"?: Database["public"]['Enums']["invoice_status"],"submitted_for_approval_at"?: string | null,"subtotal"?: number,"total"?: number,"updated_at"?: string,"vat_amount"?: number,"vat_rate"?: number
                  }
                  Update: {
                    "accounting_exported_at"?: string | null,"accounting_reference"?: string | null,"amount_paid"?: number,"approved_at"?: string | null,"approved_by"?: string | null,"billing_address"?: string | null,"billing_email"?: string | null,"cancelled_at"?: string | null,"cancelled_reason"?: string | null,"contact_person"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string,"customer_name"?: string,"customer_reference"?: string | null,"customer_registration_number"?: string | null,"customer_vat_number"?: string | null,"description"?: string | null,"due_date"?: string | null,"hire_period_end"?: string | null,"hire_period_start"?: string | null,"id"?: string,"internal_notes"?: string | null,"invoice_date"?: string,"invoice_number"?: string | null,"job_id"?: string,"notes"?: string | null,"paid_at"?: string | null,"purchase_order_number"?: string | null,"sent_at"?: string | null,"sent_by"?: string | null,"site_address"?: string | null,"site_name"?: string | null,"status"?: Database["public"]['Enums']["invoice_status"],"submitted_for_approval_at"?: string | null,"subtotal"?: number,"total"?: number,"updated_at"?: string,"vat_amount"?: number,"vat_rate"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customer_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs_awaiting_invoice"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "operator_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_sent_by_fkey"
      columns: ["sent_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"job_card_entries": {
                  Row: {
                    "created_at": string,"description": string | null,"entry_type": Database["public"]['Enums']["card_entry_type"],"equipment_id": string | null,"hours": number | null,"id": string,"job_card_id": string,"job_equipment_id": string | null,"loads": number | null,"meter_finish": number | null,"meter_start": number | null,"quantity": number | null,"sort_order": number,"unit": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"entry_type": Database["public"]['Enums']["card_entry_type"],"equipment_id"?: string | null,"hours"?: number | null,"id"?: string,"job_card_id": string,"job_equipment_id"?: string | null,"loads"?: number | null,"meter_finish"?: number | null,"meter_start"?: number | null,"quantity"?: number | null,"sort_order"?: number,"unit"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"entry_type"?: Database["public"]['Enums']["card_entry_type"],"equipment_id"?: string | null,"hours"?: number | null,"id"?: string,"job_card_id"?: string,"job_equipment_id"?: string | null,"loads"?: number | null,"meter_finish"?: number | null,"meter_start"?: number | null,"quantity"?: number | null,"sort_order"?: number,"unit"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_card_entries_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_card_entries_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_card_entries_job_card_id_fkey"
      columns: ["job_card_id"]
isOneToOne: false
      referencedRelation: "job_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_card_entries_job_equipment_id_fkey"
      columns: ["job_equipment_id"]
isOneToOne: false
      referencedRelation: "job_equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_card_entries_job_equipment_id_fkey"
      columns: ["job_equipment_id"]
isOneToOne: false
      referencedRelation: "operator_job_equipment"
      referencedColumns: ["id"]
    }
                  ]
                },"job_card_photos": {
                  Row: {
                    "caption": string | null,"category": string,"created_at": string,"file_name": string | null,"id": string,"job_card_id": string,"mime_type": string | null,"storage_path": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "caption"?: string | null,"category"?: string,"created_at"?: string,"file_name"?: string | null,"id"?: string,"job_card_id": string,"mime_type"?: string | null,"storage_path": string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "caption"?: string | null,"category"?: string,"created_at"?: string,"file_name"?: string | null,"id"?: string,"job_card_id"?: string,"mime_type"?: string | null,"storage_path"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_card_photos_job_card_id_fkey"
      columns: ["job_card_id"]
isOneToOne: false
      referencedRelation: "job_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_card_photos_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"job_card_signatures": {
                  Row: {
                    "canvas_height": number,"canvas_width": number,"captured_by": string | null,"comment": string | null,"id": string,"job_card_id": string,"signed_at": string,"signer_name": string,"signer_type": string,"strokes": string
                  }
                  ComputedFields: never
                  Insert: {
                    "canvas_height"?: number,"canvas_width"?: number,"captured_by"?: string | null,"comment"?: string | null,"id"?: string,"job_card_id": string,"signed_at"?: string,"signer_name": string,"signer_type": string,"strokes": string
                  }
                  Update: {
                    "canvas_height"?: number,"canvas_width"?: number,"captured_by"?: string | null,"comment"?: string | null,"id"?: string,"job_card_id"?: string,"signed_at"?: string,"signer_name"?: string,"signer_type"?: string,"strokes"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_card_signatures_captured_by_fkey"
      columns: ["captured_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_card_signatures_job_card_id_fkey"
      columns: ["job_card_id"]
isOneToOne: false
      referencedRelation: "job_cards"
      referencedColumns: ["id"]
    }
                  ]
                },"job_cards": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"arrival_time": string | null,"break_minutes": number,"card_number": string | null,"created_at": string,"created_by": string | null,"customer_comments": string | null,"finish_time": string | null,"fuel_litres": number | null,"fuel_notes": string | null,"id": string,"import_file_path": string | null,"is_final_day": boolean,"job_id": string,"locked": boolean,"operator_comments": string | null,"operator_id": string | null,"override_reason": string | null,"returned_reason": string | null,"site_notes": string | null,"source": string,"start_time": string | null,"status": Database["public"]['Enums']["job_card_status"],"submitted_at": string | null,"submitted_by": string | null,"total_hours": number | null,"travel_minutes": number,"updated_at": string,"work_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"arrival_time"?: string | null,"break_minutes"?: number,"card_number"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_comments"?: string | null,"finish_time"?: string | null,"fuel_litres"?: number | null,"fuel_notes"?: string | null,"id"?: string,"import_file_path"?: string | null,"is_final_day"?: boolean,"job_id": string,"locked"?: boolean,"operator_comments"?: string | null,"operator_id"?: string | null,"override_reason"?: string | null,"returned_reason"?: string | null,"site_notes"?: string | null,"source"?: string,"start_time"?: string | null,"status"?: Database["public"]['Enums']["job_card_status"],"submitted_at"?: string | null,"submitted_by"?: string | null,"total_hours"?: number | null,"travel_minutes"?: number,"updated_at"?: string,"work_date"?: string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"arrival_time"?: string | null,"break_minutes"?: number,"card_number"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_comments"?: string | null,"finish_time"?: string | null,"fuel_litres"?: number | null,"fuel_notes"?: string | null,"id"?: string,"import_file_path"?: string | null,"is_final_day"?: boolean,"job_id"?: string,"locked"?: boolean,"operator_comments"?: string | null,"operator_id"?: string | null,"override_reason"?: string | null,"returned_reason"?: string | null,"site_notes"?: string | null,"source"?: string,"start_time"?: string | null,"status"?: Database["public"]['Enums']["job_card_status"],"submitted_at"?: string | null,"submitted_by"?: string | null,"total_hours"?: number | null,"travel_minutes"?: number,"updated_at"?: string,"work_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_cards_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_cards_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_cards_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_cards_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs_awaiting_invoice"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_cards_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "operator_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_cards_operator_id_fkey"
      columns: ["operator_id"]
isOneToOne: false
      referencedRelation: "operators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_cards_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"job_equipment": {
                  Row: {
                    "created_at": string,"equipment_id": string,"id": string,"job_id": string,"minimum_hours": number,"notes": string | null,"operator_id": string | null,"rate": number,"rate_type": Database["public"]['Enums']["rate_type"],"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"equipment_id": string,"id"?: string,"job_id": string,"minimum_hours"?: number,"notes"?: string | null,"operator_id"?: string | null,"rate"?: number,"rate_type"?: Database["public"]['Enums']["rate_type"],"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"equipment_id"?: string,"id"?: string,"job_id"?: string,"minimum_hours"?: number,"notes"?: string | null,"operator_id"?: string | null,"rate"?: number,"rate_type"?: Database["public"]['Enums']["rate_type"],"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_equipment_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_equipment_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_equipment_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_equipment_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs_awaiting_invoice"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_equipment_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "operator_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_equipment_operator_id_fkey"
      columns: ["operator_id"]
isOneToOne: false
      referencedRelation: "operators"
      referencedColumns: ["id"]
    }
                  ]
                },"jobs": {
                  Row: {
                    "actual_completion_date": string | null,"approved_at": string | null,"approved_by": string | null,"cancelled_reason": string | null,"completed_at": string | null,"contact_person": string | null,"contact_phone": string | null,"created_at": string,"created_by": string | null,"customer_id": string,"customer_notes": string | null,"customer_reference": string | null,"description": string | null,"expected_end_date": string | null,"hire_type": string,"id": string,"internal_notes": string | null,"job_number": string | null,"labour_charge": number,"labour_description": string | null,"operator_id": string | null,"other_charges": number,"other_charges_description": string | null,"purchase_order_number": string | null,"site_address": string | null,"site_id": string | null,"site_name": string | null,"start_date": string | null,"start_time": string | null,"status": Database["public"]['Enums']["job_status"],"transport_charge": number,"transport_description": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actual_completion_date"?: string | null,"approved_at"?: string | null,"approved_by"?: string | null,"cancelled_reason"?: string | null,"completed_at"?: string | null,"contact_person"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id": string,"customer_notes"?: string | null,"customer_reference"?: string | null,"description"?: string | null,"expected_end_date"?: string | null,"hire_type"?: string,"id"?: string,"internal_notes"?: string | null,"job_number"?: string | null,"labour_charge"?: number,"labour_description"?: string | null,"operator_id"?: string | null,"other_charges"?: number,"other_charges_description"?: string | null,"purchase_order_number"?: string | null,"site_address"?: string | null,"site_id"?: string | null,"site_name"?: string | null,"start_date"?: string | null,"start_time"?: string | null,"status"?: Database["public"]['Enums']["job_status"],"transport_charge"?: number,"transport_description"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "actual_completion_date"?: string | null,"approved_at"?: string | null,"approved_by"?: string | null,"cancelled_reason"?: string | null,"completed_at"?: string | null,"contact_person"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string,"customer_notes"?: string | null,"customer_reference"?: string | null,"description"?: string | null,"expected_end_date"?: string | null,"hire_type"?: string,"id"?: string,"internal_notes"?: string | null,"job_number"?: string | null,"labour_charge"?: number,"labour_description"?: string | null,"operator_id"?: string | null,"other_charges"?: number,"other_charges_description"?: string | null,"purchase_order_number"?: string | null,"site_address"?: string | null,"site_id"?: string | null,"site_name"?: string | null,"start_date"?: string | null,"start_time"?: string | null,"status"?: Database["public"]['Enums']["job_status"],"transport_charge"?: number,"transport_description"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "jobs_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jobs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jobs_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customer_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jobs_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jobs_operator_id_fkey"
      columns: ["operator_id"]
isOneToOne: false
      referencedRelation: "operators"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jobs_site_id_fkey"
      columns: ["site_id"]
isOneToOne: false
      referencedRelation: "customer_sites"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jobs_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"dedupe_key": string | null,"entity_id": string | null,"entity_type": string | null,"id": string,"link": string | null,"read_at": string | null,"recipient_id": string,"title": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: string,"link"?: string | null,"read_at"?: string | null,"recipient_id": string,"title": string,"type": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: string,"link"?: string | null,"read_at"?: string | null,"recipient_id"?: string,"title"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"operators": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string,"id": string,"is_active": boolean,"licence_expiry": string | null,"licence_number": string | null,"notes": string | null,"operator_type": string,"phone": string | null,"profile_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name": string,"id"?: string,"is_active"?: boolean,"licence_expiry"?: string | null,"licence_number"?: string | null,"notes"?: string | null,"operator_type"?: string,"phone"?: string | null,"profile_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string,"id"?: string,"is_active"?: boolean,"licence_expiry"?: string | null,"licence_number"?: string | null,"notes"?: string | null,"operator_type"?: string,"phone"?: string | null,"profile_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "operators_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string,"id": string,"is_active": boolean,"last_seen_at": string | null,"phone": string | null,"role": Database["public"]['Enums']["app_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"full_name": string,"id": string,"is_active"?: boolean,"last_seen_at"?: string | null,"phone"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"is_active"?: boolean,"last_seen_at"?: string | null,"phone"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_role_fkey"
      columns: ["role"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["key"]
    }
                  ]
                },"roles": {
                  Row: {
                    "description": string,"key": Database["public"]['Enums']["app_role"],"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "description": string,"key": Database["public"]['Enums']["app_role"],"name": string,"sort_order"?: number
                  }
                  Update: {
                    "description"?: string,"key"?: Database["public"]['Enums']["app_role"],"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"system_runs": {
                  Row: {
                    "last_run_on": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "last_run_on": string,"name": string
                  }
                  Update: {
                    "last_run_on"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "customer_summary": {
                  Row: {
                    "active_jobs": number | null,"id": string,"last_job_date": string | null,"outstanding": number | null,"total_invoiced": number | null,"total_jobs": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"equipment_summary": {
                  Row: {
                    "id": string,"revenue": number | null,"total_hours": number | null,"total_jobs": number | null
                  }
                  ComputedFields: never
                  Insert: {
                           "id"?: string | null,"revenue"?: never,"total_hours"?: never,"total_jobs"?: never
                         }
                        Update: {
                           "id"?: string | null,"revenue"?: never,"total_hours"?: never,"total_jobs"?: never
                         }
                        Relationships: [
                    
                  ]
                },"invoice_drafts": {
                  Row: {
                    "accounting_exported_at": string | null,"accounting_reference": string | null,"amount_paid": number,"approved_at": string | null,"approved_by": string | null,"billing_address": string | null,"billing_email": string | null,"cancelled_at": string | null,"cancelled_reason": string | null,"contact_person": string | null,"created_at": string,"created_by": string | null,"customer_id": string,"customer_name": string,"customer_reference": string | null,"customer_registration_number": string | null,"customer_vat_number": string | null,"description": string | null,"due_date": string | null,"hire_period_end": string | null,"hire_period_start": string | null,"id": string,"internal_notes": string | null,"invoice_date": string,"invoice_number": string | null,"job_id": string,"notes": string | null,"paid_at": string | null,"purchase_order_number": string | null,"sent_at": string | null,"sent_by": string | null,"site_address": string | null,"site_name": string | null,"status": Database["public"]['Enums']["invoice_status"],"submitted_for_approval_at": string | null,"subtotal": number,"total": number,"updated_at": string,"vat_amount": number,"vat_rate": number
                  }
                  ComputedFields: never
                  Insert: {
                           "accounting_exported_at"?: string | null,"accounting_reference"?: string | null,"amount_paid"?: number | null,"approved_at"?: string | null,"approved_by"?: string | null,"billing_address"?: string | null,"billing_email"?: string | null,"cancelled_at"?: string | null,"cancelled_reason"?: string | null,"contact_person"?: string | null,"created_at"?: string | null,"created_by"?: string | null,"customer_id"?: string | null,"customer_name"?: string | null,"customer_reference"?: string | null,"customer_registration_number"?: string | null,"customer_vat_number"?: string | null,"description"?: string | null,"due_date"?: string | null,"hire_period_end"?: string | null,"hire_period_start"?: string | null,"id"?: string | null,"internal_notes"?: string | null,"invoice_date"?: string | null,"invoice_number"?: string | null,"job_id"?: string | null,"notes"?: string | null,"paid_at"?: string | null,"purchase_order_number"?: string | null,"sent_at"?: string | null,"sent_by"?: string | null,"site_address"?: string | null,"site_name"?: string | null,"status"?: Database["public"]['Enums']["invoice_status"] | null,"submitted_for_approval_at"?: string | null,"subtotal"?: number | null,"total"?: number | null,"updated_at"?: string | null,"vat_amount"?: number | null,"vat_rate"?: number | null
                         }
                        Update: {
                           "accounting_exported_at"?: string | null,"accounting_reference"?: string | null,"amount_paid"?: number | null,"approved_at"?: string | null,"approved_by"?: string | null,"billing_address"?: string | null,"billing_email"?: string | null,"cancelled_at"?: string | null,"cancelled_reason"?: string | null,"contact_person"?: string | null,"created_at"?: string | null,"created_by"?: string | null,"customer_id"?: string | null,"customer_name"?: string | null,"customer_reference"?: string | null,"customer_registration_number"?: string | null,"customer_vat_number"?: string | null,"description"?: string | null,"due_date"?: string | null,"hire_period_end"?: string | null,"hire_period_start"?: string | null,"id"?: string | null,"internal_notes"?: string | null,"invoice_date"?: string | null,"invoice_number"?: string | null,"job_id"?: string | null,"notes"?: string | null,"paid_at"?: string | null,"purchase_order_number"?: string | null,"sent_at"?: string | null,"sent_by"?: string | null,"site_address"?: string | null,"site_name"?: string | null,"status"?: Database["public"]['Enums']["invoice_status"] | null,"submitted_for_approval_at"?: string | null,"subtotal"?: number | null,"total"?: number | null,"updated_at"?: string | null,"vat_amount"?: number | null,"vat_rate"?: number | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "invoices_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customer_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs_awaiting_invoice"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "operator_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invoices_sent_by_fkey"
      columns: ["sent_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"jobs_awaiting_invoice": {
                  Row: {
                    "actual_completion_date": string | null,"cards_to_approve": number | null,"completed_at": string | null,"customer_id": string,"customer_name": string,"equipment_names": string | null,"id": string,"job_number": string | null,"site_name": string | null,"status": Database["public"]['Enums']["job_status"],"total_hours": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "jobs_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customer_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jobs_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    }
                  ]
                },"operator_job_equipment": {
                  Row: {
                    "asset_number": string,"equipment_id": string,"equipment_name": string,"equipment_type": string,"id": string,"job_id": string,"make": string | null,"meter_reading": number | null,"minimum_hours": number,"model": string | null,"operator_id": string | null,"rate_type": Database["public"]['Enums']["rate_type"],"registration_number": string | null,"sort_order": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "job_equipment_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_equipment_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_equipment_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_equipment_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs_awaiting_invoice"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_equipment_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "operator_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_equipment_operator_id_fkey"
      columns: ["operator_id"]
isOneToOne: false
      referencedRelation: "operators"
      referencedColumns: ["id"]
    }
                  ]
                },"operator_jobs": {
                  Row: {
                    "actual_completion_date": string | null,"contact_person": string | null,"contact_phone": string | null,"customer_name": string,"customer_notes": string | null,"description": string | null,"expected_end_date": string | null,"hire_type": string,"id": string,"job_number": string | null,"operator_id": string | null,"operator_name": string | null,"purchase_order_number": string | null,"site_address": string | null,"site_name": string | null,"start_date": string | null,"start_time": string | null,"status": Database["public"]['Enums']["job_status"]
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "jobs_operator_id_fkey"
      columns: ["operator_id"]
isOneToOne: false
      referencedRelation: "operators"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "approve_invoice":
{ Args: { "p_invoice_id": string }; Returns: string
                           },
"approve_job_card":
{ Args: { "p_card_id": string }; Returns: undefined
                           },
"can_access_job":
{ Args: { "p_job_id": string }; Returns: boolean
                           },
"can_access_job_card":
{ Args: { "p_card_id": string }; Returns: boolean
                           },
"cancel_invoice":
{ Args: { "p_invoice_id": string,"p_reason": string }; Returns: undefined
                           },
"clear_customer_signature":
{ Args: { "p_card_id": string }; Returns: undefined
                           },
"complete_job":
{ Args: { "p_job_id": string }; Returns: undefined
                           },
"create_invoice_from_job":
{ Args: { "p_invoice": Json,"p_items": Json,"p_job_id": string }; Returns: string
                           },
"current_app_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["app_role"]
                           },
"current_operator_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"get_branding":
{ Args: Record<PropertyKey, never>; Returns: {
              "company_name": string,"logo_path": string,"phone": string,"tagline": string
            }[]
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"log_activity":
{ Args: { "p_action": string,"p_entity_id": string,"p_entity_label": string,"p_entity_type": string,"p_metadata"?: Json,"p_sensitive"?: boolean,"p_summary": string }; Returns: undefined
                           },
"mark_invoice_sent":
{ Args: { "p_invoice_id": string }; Returns: undefined
                           },
"mark_invoices_exported":
{ Args: { "p_invoice_ids": (string)[],"p_reference": string }; Returns: undefined
                           },
"next_document_number":
{ Args: { "p_kind": string,"p_prefix": string }; Returns: string
                           },
"notify_operator":
{ Args: { "p_body": string,"p_dedupe": string,"p_entity_id": string,"p_entity_type": string,"p_link": string,"p_operator_id": string,"p_title": string,"p_type": string }; Returns: undefined
                           },
"notify_roles":
{ Args: { "p_body": string,"p_dedupe": string,"p_entity_id": string,"p_entity_type": string,"p_link": string,"p_roles": (Database["public"]['Enums']["app_role"])[],"p_title": string,"p_type": string }; Returns: undefined
                           },
"open_job_card":
{ Args: { "p_job_id": string,"p_work_date"?: string }; Returns: string
                           },
"override_job_card":
{ Args: { "p_card_id": string,"p_reason": string }; Returns: undefined
                           },
"record_invoice_payment":
{ Args: { "p_amount_paid": number,"p_invoice_id": string,"p_paid_at": string }; Returns: undefined
                           },
"refresh_overdue_invoices":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"relock_job_card":
{ Args: { "p_card_id": string }; Returns: undefined
                           },
"return_job_card":
{ Args: { "p_card_id": string,"p_reason": string }; Returns: undefined
                           },
"run_daily_housekeeping":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"set_equipment_status":
{ Args: { "p_equipment_id": string,"p_reason": string,"p_status": Database["public"]['Enums']["equipment_status"] }; Returns: undefined
                           },
"submit_invoice_for_approval":
{ Args: { "p_invoice_id": string }; Returns: undefined
                           },
"submit_job_card":
{ Args: { "p_card_id": string,"p_is_final": boolean }; Returns: undefined
                           },
"try_uuid":
{ Args: { "p": string }; Returns: string
                           }
          }
          Enums: {
            "app_role": "admin"|"office"|"operator","card_entry_type": "equipment"|"transport"|"labour"|"additional","equipment_status": "available"|"reserved"|"hired_out"|"maintenance"|"out_of_service","invoice_line_type": "equipment"|"labour"|"transport"|"additional"|"other","invoice_status": "draft"|"awaiting_approval"|"approved"|"sent"|"paid"|"partially_paid"|"overdue"|"cancelled","job_card_status": "open"|"submitted"|"approved","job_status": "draft"|"scheduled"|"active"|"completed"|"awaiting_approval"|"ready_to_invoice"|"invoiced"|"cancelled","rate_type": "hourly"|"daily"|"weekly"|"fixed"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "app_role": ["admin", "office", "operator"],"card_entry_type": ["equipment", "transport", "labour", "additional"],"equipment_status": ["available", "reserved", "hired_out", "maintenance", "out_of_service"],"invoice_line_type": ["equipment", "labour", "transport", "additional", "other"],"invoice_status": ["draft", "awaiting_approval", "approved", "sent", "paid", "partially_paid", "overdue", "cancelled"],"job_card_status": ["open", "submitted", "approved"],"job_status": ["draft", "scheduled", "active", "completed", "awaiting_approval", "ready_to_invoice", "invoiced", "cancelled"],"rate_type": ["hourly", "daily", "weekly", "fixed"]
          }
        }
} as const
