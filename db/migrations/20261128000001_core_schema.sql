-- =====================================================================
-- Sherry's Plant Hire CC — core schema
-- Customer → Job → Job Card → Approval → Invoice
-- =====================================================================

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.app_role as enum ('admin', 'office', 'operator');

create type public.equipment_status as enum (
  'available', 'reserved', 'hired_out', 'maintenance', 'out_of_service'
);

create type public.job_status as enum (
  'draft', 'scheduled', 'active', 'completed',
  'awaiting_approval', 'ready_to_invoice', 'invoiced', 'cancelled'
);

create type public.job_card_status as enum ('open', 'submitted', 'approved');

create type public.rate_type as enum ('hourly', 'daily', 'weekly', 'fixed');

create type public.card_entry_type as enum ('equipment', 'transport', 'labour', 'additional');

create type public.invoice_status as enum (
  'draft', 'awaiting_approval', 'approved', 'sent',
  'paid', 'partially_paid', 'overdue', 'cancelled'
);

create type public.invoice_line_type as enum ('equipment', 'labour', 'transport', 'additional', 'other');

-- ---------------------------------------------------------------------
-- Generic helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.try_uuid(p text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p::uuid;
exception when others then
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- Roles & profiles
-- ---------------------------------------------------------------------
create table public.roles (
  key public.app_role primary key,
  name text not null,
  description text not null,
  sort_order int not null default 0
);

insert into public.roles (key, name, description, sort_order) values
  ('admin', 'Management / Admin', 'Full access: dashboard, finance, invoices, reports, users, settings, rates and audit log.', 1),
  ('office', 'Operations / Office', 'Customers, jobs, equipment, job cards, invoice preparation and operational reports.', 2),
  ('operator', 'Operator / Driver', 'Mobile access to assigned jobs and job cards only.', 3);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  phone text,
  role public.app_role not null default 'operator' references public.roles (key),
  is_active boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role) where is_active;

-- ---------------------------------------------------------------------
-- Company settings (single row)
-- ---------------------------------------------------------------------
create table public.company_settings (
  id smallint primary key default 1 check (id = 1),
  company_name text not null default 'Sherry''s Plant Hire CC',
  tagline text not null default 'Plant Hire with the Power to Inspire',
  logo_path text,
  address text,
  phone text,
  email text,
  website text,
  vat_number text,
  registration_number text,
  depot_location text not null default 'Main Yard',
  -- Rates
  vat_rate numeric(5,2) not null default 15.00 check (vat_rate >= 0 and vat_rate <= 100),
  default_hourly_rate numeric(12,2) not null default 0 check (default_hourly_rate >= 0),
  default_daily_rate numeric(12,2) not null default 0 check (default_daily_rate >= 0),
  default_transport_rate numeric(12,2) not null default 0 check (default_transport_rate >= 0),
  default_labour_rate numeric(12,2) not null default 0 check (default_labour_rate >= 0),
  default_minimum_hours numeric(5,2) not null default 0 check (default_minimum_hours >= 0),
  -- Numbering
  job_prefix text not null default 'SPH',
  job_card_prefix text not null default 'JC',
  invoice_prefix text not null default 'INV',
  invoice_next_number int not null default 1 check (invoice_next_number > 0),
  invoice_number_padding int not null default 5 check (invoice_number_padding between 1 and 10),
  -- Invoice
  payment_terms_days int not null default 30 check (payment_terms_days >= 0),
  bank_name text,
  bank_account_name text,
  bank_account_number text,
  bank_branch_code text,
  bank_account_type text,
  invoice_footer text,
  invoice_terms text,
  -- Email & automation
  email_from_name text not null default 'Sherry''s Plant Hire',
  email_reply_to text,
  allow_financial_emails boolean not null default false,
  auto_send_invoice_on_approval boolean not null default false,
  -- AI
  ai_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

insert into public.company_settings (id) values (1);

create table public.document_counters (
  kind text not null,
  year int not null,
  last_value int not null default 0,
  primary key (kind, year)
);

-- ---------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  contact_person text,
  phone text,
  email text,
  billing_email text,
  vat_number text,
  registration_number text,
  address text,
  billing_address text,
  payment_terms_days int check (payment_terms_days >= 0),
  default_transport_rate numeric(12,2) check (default_transport_rate >= 0),
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);
create index customers_name_idx on public.customers (lower(name));

create table public.customer_sites (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  address text,
  contact_person text,
  contact_phone text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customer_sites_customer_idx on public.customer_sites (customer_id);

-- ---------------------------------------------------------------------
-- Operators / drivers
-- ---------------------------------------------------------------------
create table public.operators (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  full_name text not null check (length(trim(full_name)) > 0),
  phone text,
  email text,
  operator_type text not null default 'operator' check (operator_type in ('operator', 'driver', 'operator_driver')),
  licence_number text,
  licence_expiry date,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Equipment / plant register
-- ---------------------------------------------------------------------
create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  asset_number text not null unique check (length(trim(asset_number)) > 0),
  name text not null check (length(trim(name)) > 0),
  equipment_type text not null,
  make text,
  model text,
  year int check (year between 1950 and 2100),
  registration_number text,
  serial_number text,
  hourly_rate numeric(12,2) not null default 0 check (hourly_rate >= 0),
  daily_rate numeric(12,2) not null default 0 check (daily_rate >= 0),
  weekly_rate numeric(12,2) not null default 0 check (weekly_rate >= 0),
  transport_rate numeric(12,2) not null default 0 check (transport_rate >= 0),
  status public.equipment_status not null default 'available',
  current_location text,
  current_job_id uuid,
  default_operator_id uuid references public.operators (id) on delete set null,
  meter_reading numeric(10,1) check (meter_reading >= 0),
  photo_path text,
  notes text,
  maintenance_notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);
create index equipment_status_idx on public.equipment (status) where is_active;
create index equipment_registration_idx on public.equipment (lower(registration_number));

-- Customer-specific negotiated rates (override equipment defaults)
create table public.equipment_rates (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  hourly_rate numeric(12,2) check (hourly_rate >= 0),
  daily_rate numeric(12,2) check (daily_rate >= 0),
  weekly_rate numeric(12,2) check (weekly_rate >= 0),
  transport_rate numeric(12,2) check (transport_rate >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (equipment_id, customer_id)
);

create table public.equipment_status_history (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment (id) on delete cascade,
  from_status public.equipment_status,
  to_status public.equipment_status not null,
  job_id uuid,
  reason text,
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz not null default now()
);
create index equipment_status_history_equipment_idx on public.equipment_status_history (equipment_id, changed_at desc);

-- ---------------------------------------------------------------------
-- Jobs / hire bookings
-- ---------------------------------------------------------------------
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  job_number text unique,
  customer_id uuid not null references public.customers (id) on delete restrict,
  site_id uuid references public.customer_sites (id) on delete set null,
  site_name text,
  site_address text,
  contact_person text,
  contact_phone text,
  operator_id uuid references public.operators (id) on delete set null,
  hire_type text not null default 'wet' check (hire_type in ('wet', 'dry', 'transport')),
  description text,
  start_date date,
  start_time time,
  expected_end_date date,
  actual_completion_date date,
  completed_at timestamptz,
  transport_charge numeric(12,2) not null default 0 check (transport_charge >= 0),
  transport_description text,
  labour_charge numeric(12,2) not null default 0 check (labour_charge >= 0),
  labour_description text,
  other_charges numeric(12,2) not null default 0 check (other_charges >= 0),
  other_charges_description text,
  purchase_order_number text,
  customer_reference text,
  internal_notes text,
  customer_notes text,
  status public.job_status not null default 'draft',
  cancelled_reason text,
  approved_at timestamptz,
  approved_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  constraint jobs_dates_chk check (expected_end_date is null or start_date is null or expected_end_date >= start_date)
);
create index jobs_status_idx on public.jobs (status);
create index jobs_customer_idx on public.jobs (customer_id);
create index jobs_operator_idx on public.jobs (operator_id);
create index jobs_start_date_idx on public.jobs (start_date);
create index jobs_po_idx on public.jobs (lower(purchase_order_number));

alter table public.equipment
  add constraint equipment_current_job_fk foreign key (current_job_id) references public.jobs (id) on delete set null;
alter table public.equipment_status_history
  add constraint equipment_status_history_job_fk foreign key (job_id) references public.jobs (id) on delete set null;

create table public.job_equipment (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  equipment_id uuid not null references public.equipment (id) on delete restrict,
  operator_id uuid references public.operators (id) on delete set null,
  rate_type public.rate_type not null default 'hourly',
  rate numeric(12,2) not null default 0 check (rate >= 0),
  minimum_hours numeric(5,2) not null default 0 check (minimum_hours >= 0),
  notes text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (job_id, equipment_id)
);
create index job_equipment_equipment_idx on public.job_equipment (equipment_id);
create index job_equipment_operator_idx on public.job_equipment (operator_id);

-- ---------------------------------------------------------------------
-- Digital job cards
-- ---------------------------------------------------------------------
create table public.job_cards (
  id uuid primary key default gen_random_uuid(),
  card_number text unique,
  job_id uuid not null references public.jobs (id) on delete cascade,
  operator_id uuid references public.operators (id) on delete set null,
  work_date date not null default current_date,
  status public.job_card_status not null default 'open',
  arrival_time time,
  start_time time,
  finish_time time,
  break_minutes int not null default 0 check (break_minutes between 0 and 720),
  travel_minutes int not null default 0 check (travel_minutes between 0 and 1440),
  total_hours numeric(6,2),
  fuel_litres numeric(8,1) check (fuel_litres >= 0),
  fuel_notes text,
  site_notes text,
  customer_comments text,
  operator_comments text,
  is_final_day boolean not null default false,
  locked boolean not null default false,
  source text not null default 'digital' check (source in ('digital', 'imported')),
  import_file_path text,
  submitted_at timestamptz,
  submitted_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  approved_by uuid references public.profiles (id) on delete set null,
  returned_reason text,
  override_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  unique (job_id, work_date)
);
create index job_cards_status_idx on public.job_cards (status);
create index job_cards_operator_idx on public.job_cards (operator_id);
create index job_cards_job_idx on public.job_cards (job_id);

create table public.job_card_entries (
  id uuid primary key default gen_random_uuid(),
  job_card_id uuid not null references public.job_cards (id) on delete cascade,
  entry_type public.card_entry_type not null,
  job_equipment_id uuid references public.job_equipment (id) on delete set null,
  equipment_id uuid references public.equipment (id) on delete set null,
  description text,
  meter_start numeric(10,1) check (meter_start >= 0),
  meter_finish numeric(10,1) check (meter_finish >= 0),
  hours numeric(6,2) check (hours >= 0),
  quantity numeric(10,2) check (quantity >= 0),
  loads int check (loads >= 0),
  unit text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index job_card_entries_card_idx on public.job_card_entries (job_card_id);

create table public.job_card_photos (
  id uuid primary key default gen_random_uuid(),
  job_card_id uuid not null references public.job_cards (id) on delete cascade,
  category text not null default 'site' check (category in ('delivery', 'equipment', 'site', 'document', 'other')),
  storage_path text not null,
  file_name text,
  mime_type text,
  caption text,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index job_card_photos_card_idx on public.job_card_photos (job_card_id);

create table public.job_card_signatures (
  id uuid primary key default gen_random_uuid(),
  job_card_id uuid not null references public.job_cards (id) on delete cascade,
  signer_type text not null check (signer_type in ('customer', 'operator')),
  signer_name text not null check (length(trim(signer_name)) > 0),
  -- Signature captured on the device as SVG path data (vector, prints crisply on PDFs)
  strokes text not null check (length(strokes) between 10 and 200000 and strokes ~ '^[MLQCZmlqcz0-9 ,.-]+$'),
  canvas_width int not null default 600 check (canvas_width between 50 and 4000),
  canvas_height int not null default 200 check (canvas_height between 50 and 4000),
  comment text,
  signed_at timestamptz not null default now(),
  captured_by uuid references public.profiles (id) on delete set null,
  unique (job_card_id, signer_type)
);

-- ---------------------------------------------------------------------
-- Invoices
-- ---------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique,
  job_id uuid not null references public.jobs (id) on delete restrict,
  customer_id uuid not null references public.customers (id) on delete restrict,
  status public.invoice_status not null default 'draft',
  invoice_date date not null default current_date,
  due_date date,
  customer_name text not null,
  customer_vat_number text,
  customer_registration_number text,
  billing_address text,
  billing_email text,
  contact_person text,
  purchase_order_number text,
  customer_reference text,
  site_name text,
  site_address text,
  hire_period_start date,
  hire_period_end date,
  description text,
  notes text,
  internal_notes text,
  subtotal numeric(12,2) not null default 0,
  vat_rate numeric(5,2) not null default 15 check (vat_rate >= 0 and vat_rate <= 100),
  vat_amount numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0),
  paid_at date,
  submitted_for_approval_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references public.profiles (id) on delete set null,
  sent_at timestamptz,
  sent_by uuid references public.profiles (id) on delete set null,
  cancelled_at timestamptz,
  cancelled_reason text,
  accounting_exported_at timestamptz,
  accounting_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);
create index invoices_status_idx on public.invoices (status);
create index invoices_customer_idx on public.invoices (customer_id);
create index invoices_date_idx on public.invoices (invoice_date);
-- One live invoice per job (cancelled invoices free the job up again)
create unique index invoices_one_active_per_job on public.invoices (job_id) where status <> 'cancelled';

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  line_type public.invoice_line_type not null default 'other',
  description text not null check (length(trim(description)) > 0),
  quantity numeric(12,2) not null default 1 check (quantity >= 0),
  unit text,
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  amount numeric(12,2) generated always as (round(quantity * unit_price, 2)) stored,
  equipment_id uuid references public.equipment (id) on delete set null,
  job_card_id uuid references public.job_cards (id) on delete set null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index invoice_items_invoice_idx on public.invoice_items (invoice_id);
create index invoice_items_equipment_idx on public.invoice_items (equipment_id);

-- "invoice_drafts": drafts are invoices that have not yet been approved.
create view public.invoice_drafts with (security_invoker = true) as
  select * from public.invoices where status in ('draft', 'awaiting_approval');

-- ---------------------------------------------------------------------
-- Communication, notifications, audit
-- ---------------------------------------------------------------------
create table public.email_logs (
  id uuid primary key default gen_random_uuid(),
  email_type text not null check (email_type in ('job_confirmation', 'job_card_copy', 'invoice', 'invoice_reminder', 'user_invite')),
  recipient text not null,
  subject text not null,
  entity_type text,
  entity_id uuid,
  status text not null check (status in ('sent', 'failed', 'simulated')),
  provider text,
  provider_message_id text,
  error text,
  sent_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index email_logs_entity_idx on public.email_logs (entity_type, entity_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  entity_type text,
  entity_id uuid,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique (recipient_id, dedupe_key)
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);
create index notifications_unread_idx on public.notifications (recipient_id) where read_at is null;

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default clock_timestamp(),
  actor_id uuid references public.profiles (id) on delete set null,
  actor_name text,
  entity_type text not null,
  entity_id uuid,
  entity_label text,
  action text not null,
  summary text not null,
  changes jsonb,
  metadata jsonb,
  is_sensitive boolean not null default false
);
create index audit_logs_occurred_idx on public.audit_logs (occurred_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_actor_idx on public.audit_logs (actor_id);

-- updated_at triggers
create trigger trg_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger trg_settings_updated before update on public.company_settings for each row execute function public.set_updated_at();
create trigger trg_customers_updated before update on public.customers for each row execute function public.set_updated_at();
create trigger trg_sites_updated before update on public.customer_sites for each row execute function public.set_updated_at();
create trigger trg_operators_updated before update on public.operators for each row execute function public.set_updated_at();
create trigger trg_equipment_updated before update on public.equipment for each row execute function public.set_updated_at();
create trigger trg_equipment_rates_updated before update on public.equipment_rates for each row execute function public.set_updated_at();
create trigger trg_jobs_updated before update on public.jobs for each row execute function public.set_updated_at();
create trigger trg_job_cards_updated before update on public.job_cards for each row execute function public.set_updated_at();
create trigger trg_job_card_entries_updated before update on public.job_card_entries for each row execute function public.set_updated_at();
create trigger trg_invoices_updated before update on public.invoices for each row execute function public.set_updated_at();

-- Operate on South African time so "today" matches the yard's working day.
-- Timezone is set per session by the application (Africa/Johannesburg).
