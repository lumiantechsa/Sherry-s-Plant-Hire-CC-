-- =====================================================================
-- Business logic: role helpers, numbering, job-card locking,
-- workflow RPCs, invoice rules, notifications and audit trail.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Role helpers (security definer so they can be used inside RLS)
-- ---------------------------------------------------------------------
create or replace function public.current_app_role()
returns public.app_role
language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.is_active
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.current_app_role() = 'admin', false)
$$;

create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.current_app_role() in ('admin', 'office'), false)
$$;

create or replace function public.current_operator_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select o.id
  from public.operators o
  join public.profiles p on p.id = o.profile_id
  where o.profile_id = auth.uid() and o.is_active and p.is_active
  limit 1
$$;

create or replace function public.can_access_job(p_job_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_staff() or (
    public.current_operator_id() is not null and exists (
      select 1 from public.jobs j
      where j.id = p_job_id
        and (
          j.operator_id = public.current_operator_id()
          or exists (
            select 1 from public.job_equipment je
            where je.job_id = j.id and je.operator_id = public.current_operator_id()
          )
        )
    )
  )
$$;

create or replace function public.can_access_job_card(p_card_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_staff() or exists (
    select 1 from public.job_cards c
    where c.id = p_card_id
      and (c.operator_id = public.current_operator_id() or public.can_access_job(c.job_id))
  )
$$;

-- Branding is needed by every signed-in user (incl. operators) without
-- exposing banking/rate settings.
create or replace function public.get_branding()
returns table (company_name text, tagline text, logo_path text, phone text)
language sql stable security definer set search_path = ''
as $$
  select s.company_name, s.tagline, s.logo_path, s.phone from public.company_settings s where s.id = 1
$$;

-- ---------------------------------------------------------------------
-- Document numbering
-- ---------------------------------------------------------------------
create or replace function public.next_document_number(p_kind text, p_prefix text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_year int := extract(year from current_date)::int;
  v_value int;
begin
  insert into public.document_counters (kind, year, last_value)
  values (p_kind, v_year, 1)
  on conflict (kind, year) do update set last_value = public.document_counters.last_value + 1
  returning last_value into v_value;
  return p_prefix || '-' || v_year || '-' || lpad(v_value::text, 4, '0');
end;
$$;

-- ---------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------
create or replace function public.notify_roles(
  p_roles public.app_role[], p_type text, p_title text, p_body text, p_link text,
  p_entity_type text, p_entity_id uuid, p_dedupe text
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.notifications (recipient_id, type, title, body, link, entity_type, entity_id, dedupe_key)
  select p.id, p_type, p_title, p_body, p_link, p_entity_type, p_entity_id, p_dedupe
  from public.profiles p
  where p.is_active and p.role = any (p_roles) and p.id is distinct from auth.uid()
  on conflict (recipient_id, dedupe_key) do nothing;
end;
$$;

create or replace function public.notify_operator(
  p_operator_id uuid, p_type text, p_title text, p_body text, p_link text,
  p_entity_type text, p_entity_id uuid, p_dedupe text
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.notifications (recipient_id, type, title, body, link, entity_type, entity_id, dedupe_key)
  select o.profile_id, p_type, p_title, p_body, p_link, p_entity_type, p_entity_id, p_dedupe
  from public.operators o
  join public.profiles p on p.id = o.profile_id and p.is_active
  where o.id = p_operator_id and o.profile_id is distinct from auth.uid()
  on conflict (recipient_id, dedupe_key) do nothing;
end;
$$;

-- ---------------------------------------------------------------------
-- Audit trail
-- ---------------------------------------------------------------------
create or replace function public.log_activity(
  p_entity_type text, p_entity_id uuid, p_entity_label text, p_action text,
  p_summary text, p_metadata jsonb default null, p_sensitive boolean default false
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and public.current_app_role() is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.audit_logs (actor_id, actor_name, entity_type, entity_id, entity_label, action, summary, metadata, is_sensitive)
  values (
    auth.uid(),
    (select full_name from public.profiles where id = auth.uid()),
    left(p_entity_type, 60), p_entity_id, left(p_entity_label, 200), left(p_action, 60),
    left(p_summary, 500), p_metadata, p_sensitive
  );
end;
$$;

-- Generic row-change audit. Arguments:
--   0: entity type, 1: comma separated label columns (first non-null wins),
--   2: is_sensitive ('true'/'false'), 3: optional parent id column
create or replace function public.audit_row_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_entity text := tg_argv[0];
  v_label_cols text[] := string_to_array(coalesce(tg_argv[1], ''), ',');
  v_sensitive boolean := coalesce(nullif(tg_argv[2], '')::boolean, false);
  v_parent_col text := nullif(coalesce(tg_argv[3], ''), '');
  v_new jsonb;
  v_old jsonb;
  v_row jsonb;
  v_changes jsonb := '{}'::jsonb;
  v_key text;
  v_action text;
  v_label text;
  v_col text;
  v_summary text;
  v_entity_name text := initcap(replace(tg_argv[0], '_', ' '));
  v_keys text[];
begin
  if tg_op in ('INSERT', 'UPDATE') then v_new := to_jsonb(new); end if;
  if tg_op in ('UPDATE', 'DELETE') then v_old := to_jsonb(old); end if;
  v_row := coalesce(v_new, v_old);

  foreach v_col in array v_label_cols loop
    if v_label is null and v_row ? v_col then v_label := v_row ->> v_col; end if;
  end loop;

  if tg_op = 'UPDATE' then
    for v_key in select jsonb_object_keys(v_new) loop
      if v_key not in ('updated_at', 'created_at', 'updated_by', 'last_seen_at', 'subtotal', 'vat_amount', 'total', 'total_hours')
         and (v_new -> v_key) is distinct from (v_old -> v_key) then
        v_changes := v_changes || jsonb_build_object(v_key, jsonb_build_object('from', v_old -> v_key, 'to', v_new -> v_key));
      end if;
    end loop;
    if v_changes = '{}'::jsonb then return new; end if;
    select array_agg(k) into v_keys from jsonb_object_keys(v_changes) k;

    if v_changes ? 'status' then
      v_action := 'status_changed';
      v_summary := v_entity_name || ' ' || coalesce(v_label, '') || ' status changed: '
        || replace(v_changes -> 'status' ->> 'from', '_', ' ') || ' → ' || replace(v_changes -> 'status' ->> 'to', '_', ' ');
    elsif exists (select 1 from unnest(v_keys) k where k like '%rate%' or k like '%charge%' or k in ('unit_price', 'minimum_hours')) then
      v_action := 'rate_changed';
      v_summary := v_entity_name || ' ' || coalesce(v_label, '') || ' rates changed (' || array_to_string(v_keys, ', ') || ')';
    elsif exists (select 1 from unnest(v_keys) k where k in ('hours', 'meter_start', 'meter_finish', 'start_time', 'finish_time', 'arrival_time', 'break_minutes', 'travel_minutes', 'total_hours', 'quantity', 'loads')) then
      v_action := 'hours_changed';
      v_summary := v_entity_name || ' ' || coalesce(v_label, '') || ' hours/quantities changed (' || array_to_string(v_keys, ', ') || ')';
    else
      v_action := 'updated';
      v_summary := v_entity_name || ' ' || coalesce(v_label, '') || ' updated (' || array_to_string(v_keys, ', ') || ')';
    end if;
  elsif tg_op = 'INSERT' then
    v_action := 'created';
    v_changes := null;
    v_summary := v_entity_name || ' ' || coalesce(v_label, '') || ' created';
  else
    v_action := 'deleted';
    v_changes := v_old;
    v_summary := v_entity_name || ' ' || coalesce(v_label, '') || ' deleted';
  end if;

  insert into public.audit_logs (actor_id, actor_name, entity_type, entity_id, entity_label, action, summary, changes, metadata, is_sensitive)
  values (
    auth.uid(),
    (select full_name from public.profiles where id = auth.uid()),
    v_entity,
    public.try_uuid(v_row ->> 'id'),
    v_label,
    v_action,
    regexp_replace(v_summary, '\s+', ' ', 'g'),
    v_changes,
    case when v_parent_col is not null then jsonb_build_object('parent_id', v_row ->> v_parent_col) end,
    v_sensitive
  );
  return coalesce(new, old);
end;
$$;

-- ---------------------------------------------------------------------
-- Profiles: auto-create on sign-up and protect role changes
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_role public.app_role := 'operator';
begin
  if new.raw_app_meta_data ->> 'role' in ('admin', 'office', 'operator') then
    v_role := (new.raw_app_meta_data ->> 'role')::public.app_role;
  end if;
  insert into public.profiles (id, full_name, email, phone, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    v_role
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.profiles_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin()
     and (new.role is distinct from old.role or new.is_active is distinct from old.is_active or new.email is distinct from old.email) then
    raise exception 'Only management can change roles or account status' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger trg_profiles_guard before update on public.profiles for each row execute function public.profiles_guard();

-- ---------------------------------------------------------------------
-- Jobs
-- ---------------------------------------------------------------------
create or replace function public.jobs_before_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.job_number is null then
      new.job_number := public.next_document_number('job', (select job_prefix from public.company_settings where id = 1));
    end if;
    new.created_by := coalesce(new.created_by, auth.uid());
  else
    new.updated_by := coalesce(auth.uid(), new.updated_by);
    if new.job_number is distinct from old.job_number then
      raise exception 'Job numbers cannot be changed';
    end if;
  end if;
  if new.status in ('completed', 'awaiting_approval', 'ready_to_invoice', 'invoiced') then
    new.completed_at := coalesce(new.completed_at, now());
    new.actual_completion_date := coalesce(new.actual_completion_date, current_date);
  end if;
  return new;
end;
$$;
create trigger trg_jobs_before_write before insert or update on public.jobs
  for each row execute function public.jobs_before_write();

create or replace function public.jobs_after_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_customer text;
  v_depot text;
begin
  select name into v_customer from public.customers where id = new.customer_id;

  -- Operator assignment notification
  if new.operator_id is not null and new.status not in ('draft', 'cancelled')
     and (tg_op = 'INSERT' or new.operator_id is distinct from old.operator_id or old.status = 'draft') then
    perform public.notify_operator(
      new.operator_id, 'job_assigned',
      'Job assigned: ' || new.job_number,
      coalesce(v_customer, '') || coalesce(' — ' || new.site_name, '') || coalesce(' · starts ' || to_char(new.start_date, 'DD Mon YYYY'), ''),
      '/my-jobs', 'job', new.id, 'job-assigned-' || new.id || '-' || new.operator_id
    );
  end if;

  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    -- Equipment status follows the job
    if new.status = 'scheduled' then
      update public.equipment e set status = 'reserved', current_job_id = new.id
      from public.job_equipment je
      where je.job_id = new.id and je.equipment_id = e.id and e.status = 'available';
    elsif new.status = 'active' then
      update public.equipment e
      set status = 'hired_out', current_job_id = new.id,
          current_location = coalesce(new.site_name, new.site_address, e.current_location)
      from public.job_equipment je
      where je.job_id = new.id and je.equipment_id = e.id and e.status in ('available', 'reserved');
    elsif new.status in ('completed', 'awaiting_approval', 'ready_to_invoice', 'invoiced', 'cancelled')
          and old.status in ('draft', 'scheduled', 'active') then
      select depot_location into v_depot from public.company_settings where id = 1;
      update public.equipment e
      set status = 'available', current_job_id = null, current_location = v_depot
      from public.job_equipment je
      where je.job_id = new.id and je.equipment_id = e.id
        and e.current_job_id = new.id and e.status in ('reserved', 'hired_out');
    end if;

    if new.status = 'awaiting_approval' then
      perform public.notify_roles(array['admin', 'office']::public.app_role[], 'job_completed',
        'Job completed: ' || new.job_number,
        coalesce(v_customer, '') || ' — job card submitted, ready for review and invoicing',
        '/jobs/' || new.id || '/review', 'job', new.id, 'job-completed-' || new.id);
    elsif new.status = 'ready_to_invoice'
          and not exists (select 1 from public.invoices i where i.job_id = new.id and i.status <> 'cancelled') then
      perform public.notify_roles(array['admin', 'office']::public.app_role[], 'job_ready_to_invoice',
        'Ready to invoice: ' || new.job_number,
        coalesce(v_customer, '') || ' — all job cards approved',
        '/jobs/' || new.id || '/review', 'job', new.id, 'job-ready-' || new.id || '-' || extract(epoch from now())::bigint);
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_jobs_after_write after insert or update on public.jobs
  for each row execute function public.jobs_after_write();

create or replace function public.job_equipment_after_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_job public.jobs;
  v_depot text;
begin
  if tg_op = 'INSERT' then
    select * into v_job from public.jobs where id = new.job_id;
    if v_job.status = 'scheduled' then
      update public.equipment set status = 'reserved', current_job_id = new.job_id
      where id = new.equipment_id and status = 'available';
    elsif v_job.status = 'active' then
      update public.equipment
      set status = 'hired_out', current_job_id = new.job_id,
          current_location = coalesce(v_job.site_name, v_job.site_address, current_location)
      where id = new.equipment_id and status in ('available', 'reserved');
    end if;
    return new;
  else
    select depot_location into v_depot from public.company_settings where id = 1;
    update public.equipment set status = 'available', current_job_id = null, current_location = v_depot
    where id = old.equipment_id and current_job_id = old.job_id and status in ('reserved', 'hired_out');
    return old;
  end if;
end;
$$;
create trigger trg_job_equipment_after_write after insert or delete on public.job_equipment
  for each row execute function public.job_equipment_after_write();

-- ---------------------------------------------------------------------
-- Equipment status history
-- ---------------------------------------------------------------------
create or replace function public.equipment_after_status_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.equipment_status_history (equipment_id, from_status, to_status, job_id, reason, changed_by)
    values (
      new.id,
      case when tg_op = 'UPDATE' then old.status end,
      new.status,
      new.current_job_id,
      nullif(current_setting('sph.status_reason', true), ''),
      auth.uid()
    );
    if tg_op = 'UPDATE' and new.status in ('maintenance', 'out_of_service') then
      perform public.notify_roles(array['admin', 'office']::public.app_role[], 'equipment_status',
        new.name || ' moved to ' || replace(new.status::text, '_', ' '),
        coalesce(nullif(current_setting('sph.status_reason', true), ''), 'Equipment status changed'),
        '/equipment/' || new.id, 'equipment', new.id, 'equip-' || new.id || '-' || extract(epoch from now())::bigint);
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_equipment_status after insert or update of status on public.equipment
  for each row execute function public.equipment_after_status_change();

create or replace function public.set_equipment_status(p_equipment_id uuid, p_status public.equipment_status, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_depot text;
begin
  if not public.is_staff() then raise exception 'Not allowed' using errcode = '42501'; end if;
  perform set_config('sph.status_reason', coalesce(left(p_reason, 300), ''), true);
  select depot_location into v_depot from public.company_settings where id = 1;
  update public.equipment
  set status = p_status,
      current_job_id = case when p_status in ('available', 'maintenance', 'out_of_service') then null else current_job_id end,
      current_location = case when p_status in ('available', 'maintenance') and current_job_id is not null then v_depot else current_location end,
      maintenance_notes = case
        when p_status in ('maintenance', 'out_of_service') and coalesce(p_reason, '') <> ''
          then concat_ws(E'\n', maintenance_notes, to_char(now(), 'YYYY-MM-DD') || ': ' || p_reason)
        else maintenance_notes end
  where id = p_equipment_id;
  perform set_config('sph.status_reason', '', true);
  if not found then raise exception 'Equipment not found'; end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Job cards: numbering, hours, locking
-- ---------------------------------------------------------------------
create or replace function public.job_cards_before_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_minutes numeric;
begin
  if tg_op = 'INSERT' then
    if new.card_number is null then
      new.card_number := public.next_document_number('job_card', (select job_card_prefix from public.company_settings where id = 1));
    end if;
    new.created_by := coalesce(new.created_by, auth.uid());
  end if;

  if new.start_time is not null and new.finish_time is not null then
    v_minutes := extract(epoch from (new.finish_time - new.start_time)) / 60;
    if v_minutes < 0 then v_minutes := v_minutes + 1440; end if; -- night shift past midnight
    new.total_hours := round(greatest(v_minutes - coalesce(new.break_minutes, 0), 0) / 60.0, 2);
  else
    new.total_hours := null;
  end if;
  return new;
end;
$$;
create trigger trg_job_cards_before_write before insert or update on public.job_cards
  for each row execute function public.job_cards_before_write();

create or replace function public.job_cards_guard()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_bypass boolean := coalesce(current_setting('sph.bypass_card_guard', true), '') = 'on';
begin
  if v_bypass or auth.uid() is null then return new; end if;

  if old.locked and not new.locked and not public.is_admin() then
    raise exception 'Only management can unlock a signed job card' using errcode = '42501';
  end if;

  if old.locked and new.locked and (
    new.arrival_time, new.start_time, new.finish_time, new.break_minutes, new.travel_minutes,
    new.work_date, new.job_id, new.operator_id
  ) is distinct from (
    old.arrival_time, old.start_time, old.finish_time, old.break_minutes, old.travel_minutes,
    old.work_date, old.job_id, old.operator_id
  ) then
    raise exception 'This job card is signed and locked. A manager override is required to change it.' using errcode = '42501';
  end if;

  if not public.is_staff() then
    if old.status <> 'open' then
      raise exception 'Submitted job cards cannot be edited' using errcode = '42501';
    end if;
    if new.status is distinct from old.status
       or new.locked is distinct from old.locked
       or new.job_id is distinct from old.job_id
       or new.operator_id is distinct from old.operator_id
       or new.approved_at is distinct from old.approved_at
       or new.approved_by is distinct from old.approved_by
       or new.submitted_at is distinct from old.submitted_at
       or new.override_reason is distinct from old.override_reason
       or new.returned_reason is distinct from old.returned_reason then
      raise exception 'Not allowed to change job card workflow fields' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger trg_job_cards_guard before update on public.job_cards
  for each row execute function public.job_cards_guard();

create or replace function public.job_card_entries_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_locked boolean;
  v_status public.job_card_status;
begin
  if coalesce(current_setting('sph.bypass_card_guard', true), '') = 'on' or auth.uid() is null then
    return coalesce(new, old);
  end if;
  select locked, status into v_locked, v_status
  from public.job_cards where id = coalesce(new.job_card_id, old.job_card_id);
  if v_locked then
    raise exception 'This job card is signed and locked. A manager override is required to change it.' using errcode = '42501';
  end if;
  if not public.is_staff() and v_status <> 'open' then
    raise exception 'Submitted job cards cannot be edited' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger trg_job_card_entries_guard before insert or update or delete on public.job_card_entries
  for each row execute function public.job_card_entries_guard();

-- Customer signature locks the card's key fields immediately.
create or replace function public.job_card_signatures_after_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.signer_type = 'customer' then
    perform set_config('sph.bypass_card_guard', 'on', true);
    update public.job_cards set locked = true where id = new.job_card_id;
    perform set_config('sph.bypass_card_guard', 'off', true);
  end if;
  return new;
end;
$$;
create trigger trg_job_card_signatures_after_insert after insert on public.job_card_signatures
  for each row execute function public.job_card_signatures_after_insert();

create or replace function public.job_card_signatures_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_status public.job_card_status;
begin
  if auth.uid() is null then return new; end if;
  select status into v_status from public.job_cards where id = new.job_card_id;
  if v_status <> 'open' then
    raise exception 'Signatures can only be captured on an open job card' using errcode = '42501';
  end if;
  new.captured_by := auth.uid();
  new.signed_at := now();
  return new;
end;
$$;
create trigger trg_job_card_signatures_guard before insert on public.job_card_signatures
  for each row execute function public.job_card_signatures_guard();

-- ---------------------------------------------------------------------
-- Job-card workflow RPCs
-- ---------------------------------------------------------------------
create or replace function public.open_job_card(p_job_id uuid, p_work_date date default current_date)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_job public.jobs;
  v_card uuid;
  v_operator uuid;
begin
  if not public.can_access_job(p_job_id) then
    raise exception 'You are not assigned to this job' using errcode = '42501';
  end if;
  select * into v_job from public.jobs where id = p_job_id for update;
  if v_job.status not in ('scheduled', 'active', 'completed') then
    raise exception 'Job cards can only be opened for scheduled or active jobs (job is %)', replace(v_job.status::text, '_', ' ');
  end if;
  if not exists (select 1 from public.job_equipment where job_id = p_job_id) then
    raise exception 'Assign equipment to the job before opening a job card';
  end if;

  select id into v_card from public.job_cards where job_id = p_job_id and work_date = p_work_date;
  if v_card is not null then return v_card; end if;

  v_operator := coalesce(public.current_operator_id(), v_job.operator_id);

  insert into public.job_cards (job_id, operator_id, work_date)
  values (p_job_id, v_operator, p_work_date)
  returning id into v_card;

  insert into public.job_card_entries (job_card_id, entry_type, job_equipment_id, equipment_id, description, meter_start, unit, sort_order)
  select v_card, 'equipment', je.id, je.equipment_id,
         e.name || ' (' || e.asset_number || ')',
         e.meter_reading,
         case je.rate_type when 'hourly' then 'hours' when 'daily' then 'days' when 'weekly' then 'weeks' else 'item' end,
         je.sort_order
  from public.job_equipment je
  join public.equipment e on e.id = je.equipment_id
  where je.job_id = p_job_id
  order by je.sort_order;

  if v_job.status = 'scheduled' then
    update public.jobs set status = 'active' where id = p_job_id;
  end if;
  return v_card;
end;
$$;

create or replace function public.submit_job_card(p_card_id uuid, p_is_final boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_card public.job_cards;
  v_job public.jobs;
  v_customer_signed boolean;
begin
  if not public.can_access_job_card(p_card_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into v_card from public.job_cards where id = p_card_id for update;
  if v_card.status <> 'open' then raise exception 'This job card has already been submitted'; end if;
  if v_card.start_time is null or v_card.finish_time is null then
    raise exception 'Start and finish times are required before submitting';
  end if;
  if not exists (select 1 from public.job_card_signatures where job_card_id = p_card_id and signer_type = 'operator') then
    raise exception 'Operator signature is required before submitting';
  end if;
  if exists (select 1 from public.job_card_entries where job_card_id = p_card_id and meter_finish < meter_start) then
    raise exception 'Meter finish reading cannot be lower than the start reading';
  end if;

  v_customer_signed := exists (select 1 from public.job_card_signatures where job_card_id = p_card_id and signer_type = 'customer');

  perform set_config('sph.bypass_card_guard', 'on', true);
  update public.job_cards
  set status = 'submitted', locked = true, is_final_day = p_is_final,
      submitted_at = now(), submitted_by = auth.uid(), returned_reason = null
  where id = p_card_id;

  update public.equipment e
  set meter_reading = x.meter_finish
  from (
    select equipment_id, max(meter_finish) as meter_finish
    from public.job_card_entries
    where job_card_id = p_card_id and meter_finish is not null and equipment_id is not null
    group by equipment_id
  ) x
  where e.id = x.equipment_id and (e.meter_reading is null or x.meter_finish > e.meter_reading);
  perform set_config('sph.bypass_card_guard', 'off', true);

  select * into v_job from public.jobs where id = v_card.job_id;

  if not v_customer_signed then
    perform public.notify_roles(array['admin', 'office']::public.app_role[], 'signature_missing',
      'Customer signature missing: ' || v_card.card_number,
      v_job.job_number || ' — submitted without customer sign-off',
      '/job-cards/' || p_card_id, 'job_card', p_card_id, 'jc-nosig-' || p_card_id);
  end if;

  if p_is_final then
    update public.jobs set status = 'awaiting_approval', actual_completion_date = coalesce(actual_completion_date, v_card.work_date)
    where id = v_card.job_id and status in ('scheduled', 'active', 'completed');
  else
    perform public.notify_roles(array['admin', 'office']::public.app_role[], 'job_card_submitted',
      'Job card submitted: ' || v_card.card_number,
      v_job.job_number || ' — ' || to_char(v_card.work_date, 'DD Mon YYYY') || coalesce(', ' || v_card.total_hours || ' hrs', ''),
      '/job-cards/' || p_card_id, 'job_card', p_card_id, 'jc-submitted-' || p_card_id || '-' || extract(epoch from now())::bigint);
    -- Job previously marked complete by the office: once nothing is open, it moves to approval.
    if v_job.status = 'completed' and not exists (select 1 from public.job_cards where job_id = v_job.id and status = 'open') then
      update public.jobs set status = 'awaiting_approval' where id = v_job.id;
    end if;
  end if;
end;
$$;

create or replace function public.approve_job_card(p_card_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_card public.job_cards;
  v_job public.jobs;
begin
  if not public.is_staff() then raise exception 'Only office staff or management can approve job cards' using errcode = '42501'; end if;
  select * into v_card from public.job_cards where id = p_card_id for update;
  if v_card.status <> 'submitted' then raise exception 'Only submitted job cards can be approved'; end if;

  perform set_config('sph.bypass_card_guard', 'on', true);
  update public.job_cards set status = 'approved', approved_at = now(), approved_by = auth.uid(), locked = true, override_reason = null
  where id = p_card_id;
  perform set_config('sph.bypass_card_guard', 'off', true);

  perform public.log_activity('job_card', p_card_id, v_card.card_number, 'approved', 'Job card ' || v_card.card_number || ' approved');

  select * into v_job from public.jobs where id = v_card.job_id for update;
  if v_job.status in ('awaiting_approval', 'completed')
     and not exists (select 1 from public.job_cards where job_id = v_job.id and status in ('open', 'submitted')) then
    update public.jobs set status = 'ready_to_invoice', approved_at = now(), approved_by = auth.uid() where id = v_job.id;
  end if;
end;
$$;

create or replace function public.return_job_card(p_card_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_card public.job_cards;
begin
  if not public.is_staff() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'A reason is required'; end if;
  select * into v_card from public.job_cards where id = p_card_id for update;
  if v_card.status <> 'submitted' then raise exception 'Only submitted job cards can be returned'; end if;
  if exists (select 1 from public.invoices i where i.job_id = v_card.job_id and i.status <> 'cancelled') then
    raise exception 'An invoice exists for this job. Cancel the invoice first.';
  end if;

  delete from public.job_card_signatures where job_card_id = p_card_id;
  perform set_config('sph.bypass_card_guard', 'on', true);
  update public.job_cards
  set status = 'open', locked = false, returned_reason = left(p_reason, 500), submitted_at = null, submitted_by = null
  where id = p_card_id;
  perform set_config('sph.bypass_card_guard', 'off', true);

  update public.jobs set status = 'active' where id = v_card.job_id and status in ('awaiting_approval', 'completed', 'ready_to_invoice');

  perform public.log_activity('job_card', p_card_id, v_card.card_number, 'returned',
    'Job card ' || v_card.card_number || ' returned to operator: ' || left(p_reason, 200));
  if v_card.operator_id is not null then
    perform public.notify_operator(v_card.operator_id, 'job_card_returned',
      'Job card returned: ' || v_card.card_number, left(p_reason, 300),
      '/job-cards/' || p_card_id, 'job_card', p_card_id, 'jc-returned-' || p_card_id || '-' || extract(epoch from now())::bigint);
  end if;
end;
$$;

create or replace function public.clear_customer_signature(p_card_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_card public.job_cards;
begin
  if not public.can_access_job_card(p_card_id) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into v_card from public.job_cards where id = p_card_id for update;
  if v_card.status <> 'open' then raise exception 'Only open job cards can be changed'; end if;
  delete from public.job_card_signatures where job_card_id = p_card_id and signer_type = 'customer';
  perform set_config('sph.bypass_card_guard', 'on', true);
  update public.job_cards set locked = false where id = p_card_id;
  perform set_config('sph.bypass_card_guard', 'off', true);
  perform public.log_activity('job_card', p_card_id, v_card.card_number, 'signature_cleared',
    'Customer signature cleared on ' || v_card.card_number || ' to allow edits');
end;
$$;

create or replace function public.override_job_card(p_card_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_card public.job_cards;
begin
  if not public.is_admin() then raise exception 'Only management can override a locked job card' using errcode = '42501'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'An override reason is required'; end if;
  select * into v_card from public.job_cards where id = p_card_id for update;
  if not v_card.locked then raise exception 'Job card is not locked'; end if;
  if exists (select 1 from public.invoices i where i.job_id = v_card.job_id and i.status not in ('cancelled', 'draft', 'awaiting_approval')) then
    raise exception 'The invoice for this job has been approved. Cancel it before changing the job card.';
  end if;
  perform set_config('sph.bypass_card_guard', 'on', true);
  update public.job_cards set locked = false, override_reason = left(p_reason, 500) where id = p_card_id;
  perform set_config('sph.bypass_card_guard', 'off', true);
  perform public.log_activity('job_card', p_card_id, v_card.card_number, 'override',
    'Manager override on ' || v_card.card_number || ': ' || left(p_reason, 200));
end;
$$;

create or replace function public.relock_job_card(p_card_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_card public.job_cards;
begin
  if not public.is_staff() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into v_card from public.job_cards where id = p_card_id for update;
  perform set_config('sph.bypass_card_guard', 'on', true);
  update public.job_cards set locked = true where id = p_card_id;
  perform set_config('sph.bypass_card_guard', 'off', true);
  perform public.log_activity('job_card', p_card_id, v_card.card_number, 'relocked', 'Job card ' || v_card.card_number || ' re-locked after override');
end;
$$;

-- Office marks a job complete (e.g. machine returned without a final card)
create or replace function public.complete_job(p_job_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_job public.jobs;
begin
  if not public.is_staff() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into v_job from public.jobs where id = p_job_id for update;
  if v_job.status not in ('scheduled', 'active') then raise exception 'Only scheduled or active jobs can be completed'; end if;
  if exists (select 1 from public.job_cards where job_id = p_job_id and status = 'open') then
    update public.jobs set status = 'completed' where id = p_job_id;
  elsif exists (select 1 from public.job_cards where job_id = p_job_id and status = 'submitted') then
    update public.jobs set status = 'awaiting_approval' where id = p_job_id;
  elsif exists (select 1 from public.job_cards where job_id = p_job_id and status = 'approved') then
    update public.jobs set status = 'ready_to_invoice', approved_at = now(), approved_by = auth.uid() where id = p_job_id;
  else
    update public.jobs set status = 'completed' where id = p_job_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Invoices
-- ---------------------------------------------------------------------
create or replace function public.invoices_before_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_bypass boolean := coalesce(current_setting('sph.bypass_invoice_guard', true), '') = 'on';
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
    if new.invoice_number is not null and not v_bypass and auth.uid() is not null then
      raise exception 'Invoice numbers are assigned on approval';
    end if;
  else
    if not v_bypass and auth.uid() is not null then
      if new.invoice_number is distinct from old.invoice_number then
        raise exception 'Invoice numbers are assigned on approval and cannot be changed';
      end if;
      if new.status is distinct from old.status then
        raise exception 'Use the invoice workflow actions to change status';
      end if;
      if old.status not in ('draft', 'awaiting_approval') and (
        new.subtotal, new.vat_rate, new.customer_name, new.billing_address, new.invoice_date, new.due_date,
        new.job_id, new.customer_id, new.description, new.purchase_order_number, new.customer_vat_number,
        new.hire_period_start, new.hire_period_end, new.site_name, new.site_address, new.notes
      ) is distinct from (
        old.subtotal, old.vat_rate, old.customer_name, old.billing_address, old.invoice_date, old.due_date,
        old.job_id, old.customer_id, old.description, old.purchase_order_number, old.customer_vat_number,
        old.hire_period_start, old.hire_period_end, old.site_name, old.site_address, old.notes
      ) then
        raise exception 'Approved invoices cannot be edited. Cancel and regenerate instead.' using errcode = '42501';
      end if;
    end if;
  end if;
  new.vat_amount := round(new.subtotal * new.vat_rate / 100, 2);
  new.total := new.subtotal + new.vat_amount;
  return new;
end;
$$;
create trigger trg_invoices_before_write before insert or update on public.invoices
  for each row execute function public.invoices_before_write();

create or replace function public.invoice_items_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_status public.invoice_status;
begin
  if coalesce(current_setting('sph.bypass_invoice_guard', true), '') = 'on' or auth.uid() is null then
    return coalesce(new, old);
  end if;
  select status into v_status from public.invoices where id = coalesce(new.invoice_id, old.invoice_id);
  if v_status not in ('draft', 'awaiting_approval') then
    raise exception 'Approved invoices cannot be edited' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger trg_invoice_items_guard before insert or update or delete on public.invoice_items
  for each row execute function public.invoice_items_guard();

create or replace function public.invoice_items_recalc()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_invoice uuid := coalesce(new.invoice_id, old.invoice_id);
begin
  perform set_config('sph.bypass_invoice_guard', 'on', true);
  update public.invoices
  set subtotal = coalesce((select sum(amount) from public.invoice_items where invoice_id = v_invoice), 0)
  where id = v_invoice;
  perform set_config('sph.bypass_invoice_guard', 'off', true);
  return null;
end;
$$;
create trigger trg_invoice_items_recalc after insert or update or delete on public.invoice_items
  for each row execute function public.invoice_items_recalc();

-- Atomically create an invoice draft from a completed job.
-- Lines are calculated by the application's billing engine from job-card data;
-- totals are always recalculated here from the lines.
create or replace function public.create_invoice_from_job(p_job_id uuid, p_invoice jsonb, p_items jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_job public.jobs;
  v_customer public.customers;
  v_settings public.company_settings;
  v_invoice uuid;
  v_start date;
  v_end date;
  v_terms int;
begin
  if not public.is_staff() then raise exception 'Only office staff or management can create invoices' using errcode = '42501'; end if;
  select * into v_job from public.jobs where id = p_job_id for update;
  if not found then raise exception 'Job not found'; end if;
  if v_job.status not in ('completed', 'awaiting_approval', 'ready_to_invoice') then
    raise exception 'Job must be completed before it can be invoiced (job is %)', replace(v_job.status::text, '_', ' ');
  end if;
  if exists (select 1 from public.invoices where job_id = p_job_id and status <> 'cancelled') then
    raise exception 'An invoice already exists for this job';
  end if;
  if exists (select 1 from public.job_cards where job_id = p_job_id and status = 'open') then
    raise exception 'All job cards must be submitted before invoicing';
  end if;
  if not exists (select 1 from public.job_cards where job_id = p_job_id and status in ('submitted', 'approved')) then
    raise exception 'No submitted job cards found for this job';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Invoice must contain at least one line';
  end if;

  -- Approve outstanding job cards as part of invoicing
  perform set_config('sph.bypass_card_guard', 'on', true);
  update public.job_cards set status = 'approved', approved_at = now(), approved_by = auth.uid(), locked = true
  where job_id = p_job_id and status = 'submitted';
  perform set_config('sph.bypass_card_guard', 'off', true);

  select * into v_settings from public.company_settings where id = 1;
  select * into v_customer from public.customers where id = v_job.customer_id;
  select min(work_date), max(work_date) into v_start, v_end from public.job_cards where job_id = p_job_id;
  v_terms := coalesce(v_customer.payment_terms_days, v_settings.payment_terms_days);

  insert into public.invoices (
    job_id, customer_id, status, invoice_date, due_date,
    customer_name, customer_vat_number, customer_registration_number, billing_address, billing_email, contact_person,
    purchase_order_number, customer_reference, site_name, site_address,
    hire_period_start, hire_period_end, description, notes, vat_rate
  ) values (
    p_job_id, v_customer.id, 'draft', current_date, current_date + v_terms,
    v_customer.name, v_customer.vat_number, v_customer.registration_number,
    coalesce(nullif(v_customer.billing_address, ''), v_customer.address),
    coalesce(nullif(v_customer.billing_email, ''), v_customer.email),
    coalesce(v_job.contact_person, v_customer.contact_person),
    v_job.purchase_order_number, v_job.customer_reference, v_job.site_name, v_job.site_address,
    v_start, v_end,
    left(nullif(trim(p_invoice ->> 'description'), ''), 2000),
    left(nullif(trim(p_invoice ->> 'notes'), ''), 2000),
    coalesce((p_invoice ->> 'vat_rate')::numeric, v_settings.vat_rate)
  ) returning id into v_invoice;

  insert into public.invoice_items (invoice_id, line_type, description, quantity, unit, unit_price, equipment_id, job_card_id, sort_order)
  select v_invoice,
         coalesce((x ->> 'line_type')::public.invoice_line_type, 'other'),
         left(x ->> 'description', 500),
         round((x ->> 'quantity')::numeric, 2),
         left(x ->> 'unit', 20),
         round((x ->> 'unit_price')::numeric, 2),
         public.try_uuid(x ->> 'equipment_id'),
         public.try_uuid(x ->> 'job_card_id'),
         t.ord::int
  from jsonb_array_elements(p_items) with ordinality as t(x, ord);

  update public.jobs set status = 'ready_to_invoice', approved_at = coalesce(approved_at, now()), approved_by = coalesce(approved_by, auth.uid())
  where id = p_job_id;

  perform public.log_activity('invoice', v_invoice, 'Draft for ' || v_job.job_number, 'generated',
    'Invoice draft generated from job ' || v_job.job_number || ' (' || v_customer.name || ')',
    jsonb_build_object('job_id', p_job_id));
  perform public.notify_roles(array['admin']::public.app_role[], 'invoice_awaiting_approval',
    'Invoice awaiting approval: ' || v_job.job_number,
    v_customer.name || ' — draft generated from job card',
    '/invoices/' || v_invoice, 'invoice', v_invoice, 'inv-draft-' || v_invoice);
  return v_invoice;
end;
$$;

create or replace function public.submit_invoice_for_approval(p_invoice_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_inv public.invoices;
begin
  if not public.is_staff() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if v_inv.status <> 'draft' then raise exception 'Only draft invoices can be submitted for approval'; end if;
  perform set_config('sph.bypass_invoice_guard', 'on', true);
  update public.invoices set status = 'awaiting_approval', submitted_for_approval_at = now() where id = p_invoice_id;
  perform set_config('sph.bypass_invoice_guard', 'off', true);
  perform public.notify_roles(array['admin']::public.app_role[], 'invoice_awaiting_approval',
    'Invoice awaiting approval', v_inv.customer_name || ' — R ' || to_char(v_inv.total, 'FM999G999G990D00'),
    '/invoices/' || p_invoice_id, 'invoice', p_invoice_id, 'inv-submit-' || p_invoice_id || '-' || extract(epoch from now())::bigint);
end;
$$;

create or replace function public.approve_invoice(p_invoice_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_inv public.invoices;
  v_settings public.company_settings;
  v_number text;
begin
  if not public.is_admin() then raise exception 'Only management can approve invoices' using errcode = '42501'; end if;
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if v_inv.status not in ('draft', 'awaiting_approval') then raise exception 'Invoice is not awaiting approval'; end if;
  if not exists (select 1 from public.invoice_items where invoice_id = p_invoice_id) then
    raise exception 'Invoice has no line items';
  end if;
  if v_inv.total <= 0 then raise exception 'Invoice total must be greater than zero'; end if;

  select * into v_settings from public.company_settings where id = 1 for update;
  v_number := v_settings.invoice_prefix || '-' || lpad(v_settings.invoice_next_number::text, v_settings.invoice_number_padding, '0');
  while exists (select 1 from public.invoices where invoice_number = v_number) loop
    v_settings.invoice_next_number := v_settings.invoice_next_number + 1;
    v_number := v_settings.invoice_prefix || '-' || lpad(v_settings.invoice_next_number::text, v_settings.invoice_number_padding, '0');
  end loop;
  update public.company_settings set invoice_next_number = v_settings.invoice_next_number + 1 where id = 1;

  perform set_config('sph.bypass_invoice_guard', 'on', true);
  update public.invoices
  set invoice_number = v_number, status = 'approved', approved_at = now(), approved_by = auth.uid(),
      invoice_date = current_date, due_date = current_date + greatest(coalesce(v_inv.due_date - v_inv.invoice_date, 0), 0)
  where id = p_invoice_id;
  perform set_config('sph.bypass_invoice_guard', 'off', true);

  update public.jobs set status = 'invoiced' where id = v_inv.job_id;
  perform public.log_activity('invoice', p_invoice_id, v_number, 'approved', 'Invoice ' || v_number || ' approved (' || v_inv.customer_name || ')');
  return v_number;
end;
$$;

create or replace function public.mark_invoice_sent(p_invoice_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_inv public.invoices;
begin
  if not public.is_admin() then raise exception 'Only management can mark invoices as sent' using errcode = '42501'; end if;
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if v_inv.status not in ('approved', 'sent', 'overdue', 'partially_paid') then raise exception 'Invoice must be approved first'; end if;
  perform set_config('sph.bypass_invoice_guard', 'on', true);
  update public.invoices
  set status = case when status = 'approved' then 'sent'::public.invoice_status else status end,
      sent_at = now(), sent_by = auth.uid()
  where id = p_invoice_id;
  perform set_config('sph.bypass_invoice_guard', 'off', true);
  -- The status change itself is captured by the audit trigger.
end;
$$;

create or replace function public.record_invoice_payment(p_invoice_id uuid, p_amount_paid numeric, p_paid_at date)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_inv public.invoices;
  v_status public.invoice_status;
begin
  if not public.is_admin() then raise exception 'Only management can record payments' using errcode = '42501'; end if;
  if p_amount_paid is null or p_amount_paid < 0 then raise exception 'Invalid amount'; end if;
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if v_inv.status not in ('approved', 'sent', 'overdue', 'partially_paid', 'paid') then
    raise exception 'Payments can only be recorded on approved invoices';
  end if;
  v_status := case
    when p_amount_paid >= v_inv.total then 'paid'
    when p_amount_paid > 0 then 'partially_paid'
    when v_inv.due_date < current_date then 'overdue'
    when v_inv.sent_at is not null then 'sent'
    else 'approved' end;
  perform set_config('sph.bypass_invoice_guard', 'on', true);
  update public.invoices
  set amount_paid = round(p_amount_paid, 2), status = v_status,
      paid_at = case when v_status = 'paid' then coalesce(p_paid_at, current_date) else null end
  where id = p_invoice_id;
  perform set_config('sph.bypass_invoice_guard', 'off', true);
  perform public.log_activity('invoice', p_invoice_id, v_inv.invoice_number, 'payment_recorded',
    'Payment recorded on ' || v_inv.invoice_number || ': R ' || to_char(p_amount_paid, 'FM999G999G990D00') || ' (' || v_status || ')', null, true);
end;
$$;

create or replace function public.cancel_invoice(p_invoice_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_inv public.invoices;
begin
  if not public.is_staff() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'A cancellation reason is required'; end if;
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if v_inv.status = 'cancelled' then raise exception 'Invoice already cancelled'; end if;
  if v_inv.status not in ('draft', 'awaiting_approval') and not public.is_admin() then
    raise exception 'Only management can cancel an approved invoice' using errcode = '42501';
  end if;
  if v_inv.amount_paid > 0 then raise exception 'Invoices with payments recorded cannot be cancelled'; end if;
  perform set_config('sph.bypass_invoice_guard', 'on', true);
  update public.invoices set status = 'cancelled', cancelled_at = now(), cancelled_reason = left(p_reason, 500) where id = p_invoice_id;
  perform set_config('sph.bypass_invoice_guard', 'off', true);
  update public.jobs set status = 'ready_to_invoice' where id = v_inv.job_id and status in ('invoiced', 'ready_to_invoice');
  perform public.log_activity('invoice', p_invoice_id, coalesce(v_inv.invoice_number, 'Draft'), 'cancelled',
    'Invoice ' || coalesce(v_inv.invoice_number, 'draft') || ' cancelled: ' || left(p_reason, 200));
end;
$$;

create or replace function public.mark_invoices_exported(p_invoice_ids uuid[], p_reference text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_staff() then raise exception 'Not allowed' using errcode = '42501'; end if;
  perform set_config('sph.bypass_invoice_guard', 'on', true);
  update public.invoices set accounting_exported_at = now(), accounting_reference = coalesce(left(p_reference, 120), accounting_reference)
  where id = any (p_invoice_ids) and status not in ('draft', 'awaiting_approval', 'cancelled');
  perform set_config('sph.bypass_invoice_guard', 'off', true);
end;
$$;

create or replace function public.refresh_overdue_invoices()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_count int;
begin
  perform set_config('sph.bypass_invoice_guard', 'on', true);
  update public.invoices set status = 'overdue'
  where status in ('approved', 'sent', 'partially_paid') and due_date < current_date and amount_paid < total;
  get diagnostics v_count = row_count;
  perform set_config('sph.bypass_invoice_guard', 'off', true);
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------
-- Daily housekeeping notifications (idempotent, once per day)
-- ---------------------------------------------------------------------
create table public.system_runs (
  name text primary key,
  last_run_on date not null
);

create or replace function public.run_daily_housekeeping()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
begin
  if public.current_app_role() is null then return; end if;
  if exists (select 1 from public.system_runs where name = 'daily' and last_run_on = current_date) then return; end if;
  insert into public.system_runs (name, last_run_on) values ('daily', current_date)
  on conflict (name) do update set last_run_on = excluded.last_run_on;

  for r in
    select j.id, j.job_number, j.operator_id, j.start_time, c.name as customer, j.site_name
    from public.jobs j join public.customers c on c.id = j.customer_id
    where j.start_date = current_date and j.status = 'scheduled'
  loop
    perform public.notify_roles(array['admin', 'office']::public.app_role[], 'job_starts_today',
      'Starts today: ' || r.job_number, r.customer || coalesce(' — ' || r.site_name, ''),
      '/jobs/' || r.id, 'job', r.id, 'job-today-' || r.id || '-' || current_date);
    if r.operator_id is not null then
      perform public.notify_operator(r.operator_id, 'job_starts_today',
        'Your job starts today: ' || r.job_number,
        r.customer || coalesce(' — ' || r.site_name, '') || coalesce(' at ' || to_char(r.start_time, 'HH24:MI'), ''),
        '/my-jobs', 'job', r.id, 'job-today-' || r.id || '-' || current_date);
    end if;
  end loop;

  for r in
    select c.id, c.card_number, c.operator_id, c.work_date, j.job_number
    from public.job_cards c join public.jobs j on j.id = c.job_id
    where c.status = 'open' and c.work_date < current_date
  loop
    perform public.notify_roles(array['admin', 'office']::public.app_role[], 'job_card_incomplete',
      'Job card incomplete: ' || r.card_number,
      r.job_number || ' — ' || to_char(r.work_date, 'DD Mon') || ' not yet submitted',
      '/job-cards/' || r.id, 'job_card', r.id, 'jc-incomplete-' || r.id);
    if r.operator_id is not null then
      perform public.notify_operator(r.operator_id, 'job_card_incomplete',
        'Please submit job card ' || r.card_number, r.job_number || ' — ' || to_char(r.work_date, 'DD Mon'),
        '/job-cards/' || r.id, 'job_card', r.id, 'jc-incomplete-' || r.id);
    end if;
  end loop;

  perform public.refresh_overdue_invoices();
end;
$$;

-- ---------------------------------------------------------------------
-- Audit triggers
-- ---------------------------------------------------------------------
create trigger audit_customers after insert or update or delete on public.customers
  for each row execute function public.audit_row_change('customer', 'name');
create trigger audit_customer_sites after insert or update or delete on public.customer_sites
  for each row execute function public.audit_row_change('customer_site', 'name', 'false', 'customer_id');
create trigger audit_equipment after insert or update or delete on public.equipment
  for each row execute function public.audit_row_change('equipment', 'name,asset_number');
create trigger audit_equipment_rates after insert or update or delete on public.equipment_rates
  for each row execute function public.audit_row_change('equipment_rate', 'notes', 'true', 'equipment_id');
create trigger audit_operators after insert or update or delete on public.operators
  for each row execute function public.audit_row_change('operator', 'full_name');
create trigger audit_jobs after insert or update or delete on public.jobs
  for each row execute function public.audit_row_change('job', 'job_number');
create trigger audit_job_equipment after insert or update or delete on public.job_equipment
  for each row execute function public.audit_row_change('job_equipment', 'notes', 'false', 'job_id');
create trigger audit_job_cards after insert or update or delete on public.job_cards
  for each row execute function public.audit_row_change('job_card', 'card_number');
create trigger audit_job_card_entries after insert or update or delete on public.job_card_entries
  for each row execute function public.audit_row_change('job_card_entry', 'description', 'false', 'job_card_id');
create trigger audit_job_card_signatures after insert or delete on public.job_card_signatures
  for each row execute function public.audit_row_change('job_card_signature', 'signer_name', 'false', 'job_card_id');
create trigger audit_invoices after insert or update or delete on public.invoices
  for each row execute function public.audit_row_change('invoice', 'invoice_number,customer_name');
create trigger audit_invoice_items after insert or update or delete on public.invoice_items
  for each row execute function public.audit_row_change('invoice_item', 'description', 'false', 'invoice_id');
create trigger audit_company_settings after update on public.company_settings
  for each row execute function public.audit_row_change('settings', 'company_name', 'true');
create trigger audit_profiles after update on public.profiles
  for each row execute function public.audit_row_change('user', 'full_name', 'true');

-- ---------------------------------------------------------------------
-- Function privileges: internal helpers are not callable from the API
-- ---------------------------------------------------------------------
revoke execute on function public.next_document_number(text, text) from public, anon, authenticated;
revoke execute on function public.notify_roles(public.app_role[], text, text, text, text, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.notify_operator(uuid, text, text, text, text, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.refresh_overdue_invoices() from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.audit_row_change() from public, anon, authenticated;

do $$
declare
  f text;
begin
  foreach f in array array[
    'open_job_card(uuid, date)', 'submit_job_card(uuid, boolean)', 'approve_job_card(uuid)',
    'return_job_card(uuid, text)', 'clear_customer_signature(uuid)', 'override_job_card(uuid, text)',
    'relock_job_card(uuid)', 'complete_job(uuid)', 'create_invoice_from_job(uuid, jsonb, jsonb)',
    'submit_invoice_for_approval(uuid)', 'approve_invoice(uuid)', 'mark_invoice_sent(uuid)',
    'record_invoice_payment(uuid, numeric, date)', 'cancel_invoice(uuid, text)',
    'mark_invoices_exported(uuid[], text)', 'run_daily_housekeeping()', 'set_equipment_status(uuid, public.equipment_status, text)',
    'log_activity(text, uuid, text, text, text, jsonb, boolean)', 'get_branding()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Company name / tagline / logo are shown on the sign-in page.
grant execute on function public.get_branding() to anon;
