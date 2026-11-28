-- =====================================================================
-- Row Level Security, operator-safe views and storage
-- =====================================================================

alter table public.roles enable row level security;
alter table public.profiles enable row level security;
alter table public.company_settings enable row level security;
alter table public.document_counters enable row level security;
alter table public.system_runs enable row level security;
alter table public.customers enable row level security;
alter table public.customer_sites enable row level security;
alter table public.operators enable row level security;
alter table public.equipment enable row level security;
alter table public.equipment_rates enable row level security;
alter table public.equipment_status_history enable row level security;
alter table public.jobs enable row level security;
alter table public.job_equipment enable row level security;
alter table public.job_cards enable row level security;
alter table public.job_card_entries enable row level security;
alter table public.job_card_photos enable row level security;
alter table public.job_card_signatures enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.email_logs enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

-- Roles
create policy roles_read on public.roles for select to authenticated using (true);

-- Profiles
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- Company settings: staff read, admin write (operators use get_branding())
create policy settings_read on public.company_settings for select to authenticated using (public.is_staff());
create policy settings_update on public.company_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Customers & sites
create policy customers_read on public.customers for select to authenticated using (public.is_staff());
create policy customers_insert on public.customers for insert to authenticated with check (public.is_staff());
create policy customers_update on public.customers for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy customers_delete on public.customers for delete to authenticated using (public.is_admin());

create policy sites_read on public.customer_sites for select to authenticated using (public.is_staff());
create policy sites_insert on public.customer_sites for insert to authenticated with check (public.is_staff());
create policy sites_update on public.customer_sites for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy sites_delete on public.customer_sites for delete to authenticated using (public.is_staff());

-- Operators
create policy operators_read on public.operators for select to authenticated
  using (public.is_staff() or profile_id = auth.uid());
create policy operators_insert on public.operators for insert to authenticated with check (public.is_staff());
create policy operators_update on public.operators for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy operators_delete on public.operators for delete to authenticated using (public.is_admin());

-- Equipment
create policy equipment_read on public.equipment for select to authenticated using (public.is_staff());
create policy equipment_insert on public.equipment for insert to authenticated with check (public.is_staff());
create policy equipment_update on public.equipment for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy equipment_delete on public.equipment for delete to authenticated using (public.is_admin());

create policy equipment_rates_read on public.equipment_rates for select to authenticated using (public.is_staff());
create policy equipment_rates_write on public.equipment_rates for all to authenticated using (public.is_staff()) with check (public.is_staff());

create policy equipment_history_read on public.equipment_status_history for select to authenticated using (public.is_staff());

-- Jobs (operators read through operator views only — no rates exposed)
create policy jobs_read on public.jobs for select to authenticated using (public.is_staff());
create policy jobs_insert on public.jobs for insert to authenticated with check (public.is_staff());
create policy jobs_update on public.jobs for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy jobs_delete on public.jobs for delete to authenticated using (public.is_admin() and status in ('draft', 'cancelled'));

create policy job_equipment_read on public.job_equipment for select to authenticated using (public.is_staff());
create policy job_equipment_write on public.job_equipment for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- Job cards
create policy job_cards_read on public.job_cards for select to authenticated using (public.can_access_job_card(id));
create policy job_cards_insert on public.job_cards for insert to authenticated with check (public.is_staff());
create policy job_cards_update on public.job_cards for update to authenticated
  using (public.is_staff() or (public.can_access_job_card(id) and status = 'open'))
  with check (public.is_staff() or public.can_access_job_card(id));
create policy job_cards_delete on public.job_cards for delete to authenticated using (public.is_admin() and status = 'open');

create policy entries_read on public.job_card_entries for select to authenticated using (public.can_access_job_card(job_card_id));
create policy entries_insert on public.job_card_entries for insert to authenticated with check (public.can_access_job_card(job_card_id));
create policy entries_update on public.job_card_entries for update to authenticated
  using (public.can_access_job_card(job_card_id)) with check (public.can_access_job_card(job_card_id));
create policy entries_delete on public.job_card_entries for delete to authenticated using (public.can_access_job_card(job_card_id));

create policy photos_read on public.job_card_photos for select to authenticated using (public.can_access_job_card(job_card_id));
create policy photos_insert on public.job_card_photos for insert to authenticated
  with check (public.can_access_job_card(job_card_id) and uploaded_by = auth.uid());
create policy photos_delete on public.job_card_photos for delete to authenticated
  using (public.is_staff() or (uploaded_by = auth.uid() and exists (
    select 1 from public.job_cards c where c.id = job_card_id and c.status = 'open')));

create policy signatures_read on public.job_card_signatures for select to authenticated using (public.can_access_job_card(job_card_id));
create policy signatures_insert on public.job_card_signatures for insert to authenticated with check (public.can_access_job_card(job_card_id));
create policy signatures_delete on public.job_card_signatures for delete to authenticated using (public.is_staff());

-- Invoices: staff only, approval rules enforced in triggers/RPCs
create policy invoices_read on public.invoices for select to authenticated using (public.is_staff());
create policy invoices_update on public.invoices for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy invoices_delete on public.invoices for delete to authenticated using (public.is_admin() and status in ('draft', 'cancelled'));

create policy invoice_items_read on public.invoice_items for select to authenticated using (public.is_staff());
create policy invoice_items_write on public.invoice_items for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- Email logs
create policy email_logs_read on public.email_logs for select to authenticated using (public.is_staff());
create policy email_logs_insert on public.email_logs for insert to authenticated with check (public.is_staff() and sent_by = auth.uid());

-- Notifications: own only
create policy notifications_read on public.notifications for select to authenticated using (recipient_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
create policy notifications_delete on public.notifications for delete to authenticated using (recipient_id = auth.uid());

-- Audit: admin sees everything, office sees operational (non-sensitive) activity
create policy audit_read on public.audit_logs for select to authenticated
  using (public.is_admin() or (public.is_staff() and not is_sensitive));

-- ---------------------------------------------------------------------
-- Operator-safe views: assigned jobs without any financial columns.
-- These run with owner rights and filter on the caller explicitly.
-- ---------------------------------------------------------------------
create view public.operator_jobs with (security_barrier = true) as
select
  j.id, j.job_number, j.status, j.hire_type, j.description,
  j.start_date, j.start_time, j.expected_end_date, j.actual_completion_date,
  j.site_name, j.site_address, j.contact_person, j.contact_phone,
  j.customer_notes, j.purchase_order_number,
  c.name as customer_name,
  j.operator_id,
  o.full_name as operator_name
from public.jobs j
join public.customers c on c.id = j.customer_id
left join public.operators o on o.id = j.operator_id
where public.is_staff()
   or (
     public.current_operator_id() is not null
     and (
       j.operator_id = public.current_operator_id()
       or exists (select 1 from public.job_equipment je where je.job_id = j.id and je.operator_id = public.current_operator_id())
     )
   );

create view public.operator_job_equipment with (security_barrier = true) as
select
  je.id, je.job_id, je.equipment_id, je.rate_type, je.minimum_hours, je.sort_order, je.operator_id,
  e.name as equipment_name, e.asset_number, e.equipment_type, e.make, e.model,
  e.registration_number, e.meter_reading
from public.job_equipment je
join public.equipment e on e.id = je.equipment_id
where public.can_access_job(je.job_id);

revoke all on public.operator_jobs from anon;
revoke all on public.operator_job_equipment from anon;
grant select on public.operator_jobs to authenticated;
grant select on public.operator_job_equipment to authenticated;

-- ---------------------------------------------------------------------
-- Storage buckets (private unless noted) and policies
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('job-cards', 'job-cards', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']),
  ('equipment', 'equipment', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('imports', 'imports', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('branding', 'branding', true, 2097152, array['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'])
on conflict (id) do nothing;

-- job-cards/<job_card_id>/...
create policy job_card_files_read on storage.objects for select to authenticated
  using (bucket_id = 'job-cards' and public.can_access_job_card(public.try_uuid((storage.foldername(name))[1])));
create policy job_card_files_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'job-cards'
    and public.can_access_job_card(public.try_uuid((storage.foldername(name))[1]))
    and exists (
      select 1 from public.job_cards c
      where c.id = public.try_uuid((storage.foldername(name))[1]) and (c.status = 'open' or public.is_staff())
    )
  );
create policy job_card_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'job-cards' and (public.is_staff() or owner_id = auth.uid()::text));

create policy equipment_files_read on storage.objects for select to authenticated
  using (bucket_id = 'equipment' and public.is_staff());
create policy equipment_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'equipment' and public.is_staff());
create policy equipment_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'equipment' and public.is_staff());

create policy import_files_read on storage.objects for select to authenticated
  using (bucket_id = 'imports' and public.is_staff());
create policy import_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'imports' and public.is_staff());

create policy branding_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'branding' and public.is_admin());
create policy branding_files_update on storage.objects for update to authenticated
  using (bucket_id = 'branding' and public.is_admin());
create policy branding_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'branding' and public.is_admin());
