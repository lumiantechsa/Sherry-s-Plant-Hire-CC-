-- =====================================================================
-- Sherry's Plant Hire CC — DEMO DATA
-- Runs the real workflow functions (open card → sign → submit →
-- approve → invoice) as the demo users so that audit trail,
-- notifications and equipment status are all genuine.
--
-- Demo logins (password for all: SherryDemo2026!)
--   ahmed@demo.sherrysplanthire.co.za   Management / Admin
--   nadia@demo.sherrysplanthire.co.za   Operations / Office
--   sipho@demo.sherrysplanthire.co.za   Operator (TLB)
--   thabo@demo.sherrysplanthire.co.za   Operator (Excavator)
--   johan@demo.sherrysplanthire.co.za   Driver (Tipper)
-- =====================================================================

-- ---------------------------------------------------------------------
-- Helpers (session-only)
-- ---------------------------------------------------------------------
set timezone to 'Africa/Johannesburg';
-- ---------------------------------------------------------------------
create or replace function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, false);
$$;

create or replace function pg_temp.backdate(p_since timestamptz, p_at timestamptz) returns void language plpgsql as $$
begin
  update public.audit_logs set occurred_at = p_at + (occurred_at - p_since) where occurred_at >= p_since and occurred_at < p_since + interval '1 hour';
  update public.notifications set created_at = p_at + (created_at - p_since) where created_at >= p_since and created_at < p_since + interval '1 hour';
end;
$$;

create or replace function pg_temp.sig(p_seed int) returns text language sql as $$
  select case p_seed % 4
    when 0 then 'M30 140 C 60 40 95 40 105 120 C 112 170 140 60 175 95 C 200 120 215 140 240 90 L 260 70 M 270 120 C 300 80 330 150 360 100 C 380 70 410 90 440 120 L 520 110'
    when 1 then 'M40 120 L 70 60 L 90 150 C 110 110 130 70 160 110 C 180 140 200 130 230 80 M 250 130 C 270 60 320 60 330 120 C 340 160 380 90 420 100 L 500 95'
    when 2 then 'M25 100 C 50 30 120 30 110 110 C 100 170 160 150 190 90 C 205 60 230 60 245 110 L 270 140 C 300 100 330 70 365 110 C 390 135 430 115 470 85 L 540 90'
    else 'M35 130 C 70 50 100 160 130 80 C 150 40 175 160 205 100 C 230 50 260 140 290 90 M 300 110 L 330 70 L 360 140 C 390 90 420 80 460 110 L 530 105'
  end;
$$;

create or replace function pg_temp.create_user(p_id uuid, p_email text, p_name text, p_role text, p_phone text) returns void language plpgsql as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt('SherryDemo2026!', extensions.gen_salt('bf')), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'role', p_role),
    jsonb_build_object('full_name', p_name, 'phone', p_phone),
    now() - interval '120 days', now(), '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), p_id, p_id::text, jsonb_build_object('sub', p_id::text, 'email', p_email, 'email_verified', true), 'email', now(), now(), now());
end;
$$;

-- ---------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------
select pg_temp.create_user('a0000000-0000-4000-8000-000000000001', 'ahmed@demo.sherrysplanthire.co.za', 'Ahmed', 'admin', '+27 82 555 0101');
select pg_temp.create_user('a0000000-0000-4000-8000-000000000002', 'nadia@demo.sherrysplanthire.co.za', 'Nadia Pillay', 'office', '+27 82 555 0102');
select pg_temp.create_user('a0000000-0000-4000-8000-000000000003', 'sipho@demo.sherrysplanthire.co.za', 'Sipho Ndlovu', 'operator', '+27 72 555 0201');
select pg_temp.create_user('a0000000-0000-4000-8000-000000000004', 'thabo@demo.sherrysplanthire.co.za', 'Thabo Mokoena', 'operator', '+27 73 555 0202');
select pg_temp.create_user('a0000000-0000-4000-8000-000000000005', 'johan@demo.sherrysplanthire.co.za', 'Johan Botha', 'operator', '+27 83 555 0203');
-- Quick-access login: username "Test", password "Test" (full management access)
select pg_temp.create_user('a0000000-0000-4000-8000-000000000009', 'test', 'Test', 'admin', null);

select pg_temp.act_as('a0000000-0000-4000-8000-000000000001');

-- ---------------------------------------------------------------------
-- Company settings (demo values — update in Settings)
-- ---------------------------------------------------------------------
update public.company_settings set
  address = E'Unit 7, Steelpark Industrial Estate\nBoksburg, Gauteng, 1459',
  phone = '+27 11 555 0100',
  email = 'accounts@demo.sherrysplanthire.co.za',
  vat_number = '4710293845',
  registration_number = 'CK 2009/087654/23',
  depot_location = 'Boksburg Yard',
  vat_rate = 15,
  default_hourly_rate = 650,
  default_daily_rate = 4800,
  default_transport_rate = 1850,
  default_labour_rate = 185,
  default_minimum_hours = 4,
  invoice_prefix = 'INV',
  invoice_next_number = 1041,
  invoice_number_padding = 5,
  payment_terms_days = 30,
  bank_name = 'First National Bank',
  bank_account_name = 'Sherry''s Plant Hire CC',
  bank_account_number = '62000000000',
  bank_branch_code = '250655',
  bank_account_type = 'Business Cheque',
  invoice_footer = 'Thank you for your business. Plant Hire with the Power to Inspire.',
  invoice_terms = 'Payment due within the agreed terms. Please use the invoice number as your payment reference. Hire is subject to Sherry''s Plant Hire standard terms and conditions.',
  email_reply_to = 'accounts@demo.sherrysplanthire.co.za'
where id = 1;

-- ---------------------------------------------------------------------
-- Operators
-- ---------------------------------------------------------------------
insert into public.operators (id, profile_id, full_name, phone, email, operator_type, licence_number, licence_expiry) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', 'Sipho Ndlovu', '+27 72 555 0201', 'sipho@demo.sherrysplanthire.co.za', 'operator', 'TLB-OP-44821', current_date + 400),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000004', 'Thabo Mokoena', '+27 73 555 0202', 'thabo@demo.sherrysplanthire.co.za', 'operator', 'EXC-OP-30917', current_date + 210),
  ('b0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000005', 'Johan Botha', '+27 83 555 0203', 'johan@demo.sherrysplanthire.co.za', 'driver', 'EC-PrDP 8830211', current_date + 95),
  ('b0000000-0000-4000-8000-000000000004', null, 'Lerato Dlamini', '+27 71 555 0204', null, 'operator_driver', 'FEL-OP-51290', current_date + 640);

-- ---------------------------------------------------------------------
-- Customers & sites
-- ---------------------------------------------------------------------
insert into public.customers (id, name, contact_person, phone, email, billing_email, vat_number, registration_number, address, billing_address, payment_terms_days, notes, created_at) values
  ('c0000000-0000-4000-8000-000000000001', 'Mthembu Civils (Pty) Ltd', 'Bongani Mthembu', '+27 11 555 2301', 'bongani@mthembucivils.example', 'accounts@mthembucivils.example', '4820117733', '2014/221045/07',
   E'42 Commissioner Street\nBenoni, 1501', E'PO Box 1182\nBenoni, 1500', 30, 'Civil contractor — municipal stormwater and pipeline work. Negotiated TLB rate on SPH-TLB-01.', now() - interval '300 days'),
  ('c0000000-0000-4000-8000-000000000002', 'Highveld Build & Construct', 'Karen Steyn', '+27 11 555 4410', 'karen@highveldbuild.example', 'creditors@highveldbuild.example', '4390028811', '2008/114522/07',
   E'18 Modderfontein Road\nEdenvale, 1609', null, 30, 'Main contractor. PO number required on every invoice.', now() - interval '240 days'),
  ('c0000000-0000-4000-8000-000000000003', 'Riverstone Property Developments', 'Imraan Patel', '+27 12 555 7720', 'imraan@riverstonedev.example', 'payables@riverstonedev.example', '4550193026', '2017/380014/07',
   E'Riverstone Office Park, Block C\nCenturion, 0157', null, 45, 'Developer — 45-day terms agreed by Ahmed.', now() - interval '180 days'),
  ('c0000000-0000-4000-8000-000000000004', 'Kgosi Landscaping & Paving', 'Neo Kgosi', '+27 76 555 3388', 'neo@kgosipaving.example', null, null, '2019/551200/07',
   E'9 Andrew Mapheto Drive\nTembisa, 1632', null, 14, 'Smaller account — 14-day terms.', now() - interval '90 days'),
  ('c0000000-0000-4000-8000-000000000005', 'Van der Merwe Boerdery', 'Hennie van der Merwe', '+27 82 555 9014', 'hennie@vdmboerdery.example', null, '4100982231', null,
   E'Plaas Rietvlei, R25\nBronkhorstspruit, 1020', null, 30, 'Farm client — dam and farm road work.', now() - interval '150 days');

insert into public.customer_sites (id, customer_id, name, address, contact_person, contact_phone) values
  ('d0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'N12 Stormwater Upgrade', 'N12 / Pretoria Road interchange, Benoni', 'Lucky Zulu (Site Foreman)', '+27 79 555 1201'),
  ('d0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'Daveyton Pipeline Section 3', 'Eiselen Street, Daveyton', 'Lucky Zulu (Site Foreman)', '+27 79 555 1201'),
  ('d0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', 'Daveyton Pipeline Section 4', 'Mabuya Street, Daveyton', 'Lucky Zulu (Site Foreman)', '+27 79 555 1201'),
  ('d0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000002', 'Greenstone Retail Phase 2', 'Modderfontein Road, Greenstone Hill', 'Pieter Smit (Site Agent)', '+27 82 555 4471'),
  ('d0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000002', 'Edenvale Clinic Extension', '3rd Avenue, Edenvale', 'Pieter Smit (Site Agent)', '+27 82 555 4471'),
  ('d0000000-0000-4000-8000-000000000006', 'c0000000-0000-4000-8000-000000000003', 'Riverstone Estate — Erf 1204', 'Riverstone Estate, Olifantsfontein Road, Centurion', 'Imraan Patel', '+27 12 555 7720'),
  ('d0000000-0000-4000-8000-000000000007', 'c0000000-0000-4000-8000-000000000003', 'Riverstone Estate — Bulk Earthworks Phase 2', 'Riverstone Estate, Olifantsfontein Road, Centurion', 'Ruan Venter (Engineer)', '+27 72 555 7731'),
  ('d0000000-0000-4000-8000-000000000008', 'c0000000-0000-4000-8000-000000000004', 'Kgosi Paving Yard', '9 Andrew Mapheto Drive, Tembisa', 'Neo Kgosi', '+27 76 555 3388'),
  ('d0000000-0000-4000-8000-000000000009', 'c0000000-0000-4000-8000-000000000005', 'Rietvlei Farm Dam', 'Plaas Rietvlei, R25, Bronkhorstspruit', 'Hennie van der Merwe', '+27 82 555 9014');

-- ---------------------------------------------------------------------
-- Equipment register
-- ---------------------------------------------------------------------
insert into public.equipment (id, asset_number, name, equipment_type, make, model, year, registration_number, serial_number, hourly_rate, daily_rate, weekly_rate, transport_rate, current_location, meter_reading, default_operator_id, notes) values
  ('e0000000-0000-4000-8000-000000000001', 'SPH-TLB-01', 'CAT 428F TLB', 'TLB', 'Caterpillar', '428F', 2019, 'FX 21 KL GP', 'CAT0428FKLXN01223', 650, 4800, 21000, 1850, 'Boksburg Yard', 6120.4, 'b0000000-0000-4000-8000-000000000001', '4x4, extendahoe, 4-in-1 bucket. GPS tracker fitted.'),
  ('e0000000-0000-4000-8000-000000000002', 'SPH-TLB-02', 'JCB 3CX TLB', 'TLB', 'JCB', '3CX Eco', 2017, 'DV 48 TR GP', 'JCB3CX4TCH2338910', 620, 4600, 20000, 1850, 'Boksburg Yard', 8841.0, 'b0000000-0000-4000-8000-000000000001', 'Breaker attachment available on request.'),
  ('e0000000-0000-4000-8000-000000000003', 'SPH-EXC-01', 'Komatsu PC200-8 Excavator (20t)', 'Excavator', 'Komatsu', 'PC200-8', 2018, null, 'KMTPC200K01K98761', 1150, 8800, 39000, 4500, 'Boksburg Yard', 10422.7, 'b0000000-0000-4000-8000-000000000002', '20-ton tracked. Requires lowbed transport.'),
  ('e0000000-0000-4000-8000-000000000004', 'SPH-EXC-02', 'Hitachi ZX135US Excavator (13t)', 'Excavator', 'Hitachi', 'ZX135US-5', 2020, null, 'HCMDFJ50H00123456', 950, 7200, 32000, 4200, 'Boksburg Yard', 4410.2, 'b0000000-0000-4000-8000-000000000002', 'Short tail swing — ideal for tight sites.'),
  ('e0000000-0000-4000-8000-000000000005', 'SPH-TIP-01', 'Isuzu FVZ 1400 Tipper (10m³)', 'Tipper Truck', 'Isuzu', 'FVZ 1400', 2016, 'JR 77 BW GP', 'JALFVZ34NG7000411', 850, 6200, 27500, 0, 'Boksburg Yard', 3021.5, 'b0000000-0000-4000-8000-000000000003', 'Road-registered. Driver required (Code EC).'),
  ('e0000000-0000-4000-8000-000000000006', 'SPH-TIP-02', 'Mercedes-Benz Actros 3340 Tipper (18m³)', 'Tipper Truck', 'Mercedes-Benz', 'Actros 3340', 2015, 'HK 03 PL GP', 'WDB9302031L998812', 900, 6800, 30000, 0, 'Boksburg Yard', 5210.0, 'b0000000-0000-4000-8000-000000000003', 'Road-registered. Driver required (Code EC).'),
  ('e0000000-0000-4000-8000-000000000007', 'SPH-FEL-01', 'Volvo L90H Front End Loader', 'Front End Loader', 'Volvo', 'L90H', 2018, null, 'VCEL90H0K00031122', 1050, 7900, 35000, 4200, 'Boksburg Yard', 7330.9, 'b0000000-0000-4000-8000-000000000004', '3m³ bucket. Fork attachment available.'),
  ('e0000000-0000-4000-8000-000000000008', 'SPH-BOB-01', 'Bobcat S650 Skid Steer', 'Skid Steer', 'Bobcat', 'S650', 2021, null, 'B3BH11542', 520, 3600, 14500, 950, 'Boksburg Yard', 2110.3, null, 'Dry hire available. Pallet forks + broom.'),
  ('e0000000-0000-4000-8000-000000000009', 'SPH-RLR-01', 'Bomag BW213 Smooth Drum Roller', 'Roller', 'Bomag', 'BW213 D-5', 2014, null, '101583421123', 780, 5800, 25500, 3800, 'Boksburg Yard', 9620.0, 'b0000000-0000-4000-8000-000000000004', '12-ton single drum.');

-- Negotiated rate: Mthembu Civils gets R620/hr on the CAT TLB
insert into public.equipment_rates (equipment_id, customer_id, hourly_rate, daily_rate, notes) values
  ('e0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 620, 4600, 'Annual rate agreement 2026');

select pg_temp.backdate(clock_timestamp() - interval '30 minutes', now() - interval '60 days');

-- ---------------------------------------------------------------------
-- Workflow helper: one job-card day
-- ---------------------------------------------------------------------
create or replace function pg_temp.card_day(
  p_job uuid, p_date date, p_operator_user uuid,
  p_arrival time, p_start time, p_finish time, p_break int, p_travel int,
  p_hours jsonb,           -- {"<equipment_id>": hours, ...}  (meter delta, also used as hours)
  p_loads jsonb,           -- {"<equipment_id>": loads, ...}
  p_customer_signer text,  -- null = no customer signature
  p_operator_name text,
  p_submit boolean, p_final boolean,
  p_site_notes text, p_operator_comments text, p_fuel numeric
) returns uuid language plpgsql as $$
declare
  v_card uuid;
  r record;
begin
  perform pg_temp.act_as(p_operator_user);
  v_card := public.open_job_card(p_job, p_date);
  update public.job_cards set arrival_time = p_arrival, start_time = p_start, finish_time = p_finish,
    break_minutes = p_break, travel_minutes = p_travel, site_notes = p_site_notes, operator_comments = p_operator_comments,
    fuel_litres = p_fuel, fuel_notes = case when p_fuel is not null then 'Diesel top-up on site' end
  where id = v_card;
  for r in select * from public.job_card_entries where job_card_id = v_card and entry_type = 'equipment' loop
    if p_hours ? r.equipment_id::text then
      update public.job_card_entries
      set meter_finish = round(coalesce(meter_start, 0) + (p_hours ->> r.equipment_id::text)::numeric, 1),
          hours = (p_hours ->> r.equipment_id::text)::numeric,
          loads = nullif((p_loads ->> r.equipment_id::text), '')::int
      where id = r.id;
    end if;
  end loop;
  if p_customer_signer is not null then
    insert into public.job_card_signatures (job_card_id, signer_type, signer_name, strokes, comment)
    values (v_card, 'customer', p_customer_signer, pg_temp.sig(length(p_customer_signer)), null);
  end if;
  if p_submit then
    insert into public.job_card_signatures (job_card_id, signer_type, signer_name, strokes)
    values (v_card, 'operator', p_operator_name, pg_temp.sig(length(p_operator_name) + 1));
    perform public.submit_job_card(v_card, p_final);
    perform set_config('sph.bypass_card_guard', 'on', false);
    update public.job_cards set submitted_at = p_date + p_finish + interval '10 minutes' where id = v_card;
    update public.job_card_signatures set signed_at = p_date + p_finish + interval '5 minutes' where job_card_id = v_card;
    perform set_config('sph.bypass_card_guard', 'off', false);
  end if;
  return v_card;
end;
$$;

create or replace function pg_temp.approve(p_card uuid, p_by uuid) returns void language plpgsql as $$
begin
  perform pg_temp.act_as(p_by);
  perform public.approve_job_card(p_card);
  perform set_config('sph.bypass_card_guard', 'on', false);
  update public.job_cards set approved_at = submitted_at + interval '18 hours' where id = p_card;
  perform set_config('sph.bypass_card_guard', 'off', false);
end;
$$;

-- ---------------------------------------------------------------------
-- Jobs
-- ---------------------------------------------------------------------
do $$
declare
  ahmed uuid := 'a0000000-0000-4000-8000-000000000001';
  nadia uuid := 'a0000000-0000-4000-8000-000000000002';
  sipho uuid := 'a0000000-0000-4000-8000-000000000003';
  thabo uuid := 'a0000000-0000-4000-8000-000000000004';
  johan uuid := 'a0000000-0000-4000-8000-000000000005';
  op_sipho uuid := 'b0000000-0000-4000-8000-000000000001';
  op_thabo uuid := 'b0000000-0000-4000-8000-000000000002';
  op_johan uuid := 'b0000000-0000-4000-8000-000000000003';
  op_lerato uuid := 'b0000000-0000-4000-8000-000000000004';
  tlb1 uuid := 'e0000000-0000-4000-8000-000000000001';
  tlb2 uuid := 'e0000000-0000-4000-8000-000000000002';
  exc1 uuid := 'e0000000-0000-4000-8000-000000000003';
  exc2 uuid := 'e0000000-0000-4000-8000-000000000004';
  tip1 uuid := 'e0000000-0000-4000-8000-000000000005';
  tip2 uuid := 'e0000000-0000-4000-8000-000000000006';
  fel1 uuid := 'e0000000-0000-4000-8000-000000000007';
  bob1 uuid := 'e0000000-0000-4000-8000-000000000008';
  rlr1 uuid := 'e0000000-0000-4000-8000-000000000009';
  j uuid; c uuid; inv uuid; mark timestamptz;
  d date := current_date;
begin
  -- ===== Job F: Mthembu — Daveyton Pipeline S3 (invoiced & PAID) =====
  mark := clock_timestamp();
  perform pg_temp.act_as(nadia);
  insert into public.jobs (customer_id, site_id, site_name, site_address, contact_person, contact_phone, operator_id, hire_type, description,
    start_date, start_time, expected_end_date, transport_charge, transport_description, purchase_order_number, status, created_at)
  values ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', 'Daveyton Pipeline Section 3', 'Eiselen Street, Daveyton',
    'Lucky Zulu', '+27 79 555 1201', op_sipho, 'wet', 'Trenching and backfill for 250mm uPVC sewer line',
    d - 26, '07:00', d - 23, 1850, 'Mobilisation & demobilisation (TLB on own wheels)', 'MC-PO-55102', 'scheduled', d - 30)
  returning id into j;
  insert into public.job_equipment (job_id, equipment_id, operator_id, rate_type, rate, minimum_hours) values (j, tlb2, op_sipho, 'hourly', 620, 4);
  perform pg_temp.card_day(j, d - 26, sipho, '06:40', '07:00', '16:00', 30, 35, jsonb_build_object(tlb2, 8.5), '{}', 'Lucky Zulu', 'Sipho Ndlovu', true, false, 'Trench 1.2m deep, 60m completed', null, 55);
  perform pg_temp.card_day(j, d - 25, sipho, '06:45', '07:00', '16:30', 30, 35, jsonb_build_object(tlb2, 9.0), '{}', 'Lucky Zulu', 'Sipho Ndlovu', true, false, 'Rock encountered at chainage 0+085', null, null);
  perform pg_temp.card_day(j, d - 24, sipho, '06:40', '07:00', '15:30', 30, 35, jsonb_build_object(tlb2, 8.0), '{}', 'Lucky Zulu', 'Sipho Ndlovu', true, false, 'Backfill and compaction', null, 50);
  perform pg_temp.card_day(j, d - 23, sipho, '06:45', '07:00', '15:00', 30, 35, jsonb_build_object(tlb2, 7.5), '{}', 'Lucky Zulu', 'Sipho Ndlovu', true, true, 'Section 3 complete, site cleaned', 'Machine returned to yard 16:10', null);
  perform pg_temp.act_as(nadia);
  inv := public.create_invoice_from_job(j,
    jsonb_build_object('description', 'Hire of JCB 3CX TLB with operator at Daveyton Pipeline Section 3 for 33.0 operating hours (4 days), including mobilisation and demobilisation.'),
    jsonb_build_array(
      jsonb_build_object('line_type', 'equipment', 'description', 'JCB 3CX TLB (SPH-TLB-02) with operator — 4 days, 33.0 operating hours @ R620.00/hr', 'quantity', 33.0, 'unit', 'hours', 'unit_price', 620, 'equipment_id', tlb2),
      jsonb_build_object('line_type', 'transport', 'description', 'Mobilisation & demobilisation (TLB on own wheels)', 'quantity', 1, 'unit', 'item', 'unit_price', 1850)
    ));
  perform pg_temp.act_as(ahmed);
  perform public.approve_invoice(inv);
  perform public.mark_invoice_sent(inv);
  perform public.record_invoice_payment(inv, (select total from public.invoices where id = inv), d - 4);
  perform set_config('sph.bypass_invoice_guard', 'on', false);
  update public.invoices set invoice_date = d - 22, due_date = d + 8, created_at = d - 22 + time '09:10', approved_at = d - 22 + time '11:30', sent_at = d - 22 + time '11:45' where id = inv;
  perform set_config('sph.bypass_invoice_guard', 'off', false);
  update public.jobs set completed_at = (d - 23) + time '15:10' where id = j;
  perform pg_temp.backdate(mark, (d - 26) + time '06:30');
  -- After the job: TLB-02 goes for its service
  mark := clock_timestamp();
  perform pg_temp.act_as(nadia);
  perform public.set_equipment_status(tlb2, 'maintenance', '250-hour service and hydraulic hose replacement on extendahoe');
  perform pg_temp.backdate(mark, (d - 2) + time '08:15');

  -- ===== Job G: Van der Merwe — farm dam (invoiced & SENT, unpaid) =====
  mark := clock_timestamp();
  perform pg_temp.act_as(nadia);
  insert into public.jobs (customer_id, site_id, site_name, site_address, contact_person, contact_phone, operator_id, hire_type, description,
    start_date, start_time, expected_end_date, transport_charge, transport_description, customer_reference, status, created_at)
  values ('c0000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000009', 'Rietvlei Farm Dam', 'Plaas Rietvlei, R25, Bronkhorstspruit',
    'Hennie van der Merwe', '+27 82 555 9014', op_thabo, 'wet', 'Desilting of farm dam and reshaping of spillway',
    d - 19, '07:00', d - 17, 4200, 'Lowbed delivery and collection', 'Dam desilting 2026', 'scheduled', d - 24)
  returning id into j;
  insert into public.job_equipment (job_id, equipment_id, operator_id, rate_type, rate) values (j, exc2, op_thabo, 'daily', 7200);
  perform pg_temp.card_day(j, d - 19, thabo, '06:30', '07:00', '17:00', 45, 70, jsonb_build_object(exc2, 9.1), '{}', 'Hennie van der Merwe', 'Thabo Mokoena', true, false, 'Silt loaded to stockpile east of dam wall', null, 80);
  perform pg_temp.card_day(j, d - 18, thabo, '06:30', '07:00', '17:00', 45, 70, jsonb_build_object(exc2, 9.3), '{}', 'Hennie van der Merwe', 'Thabo Mokoena', true, false, null, null, null);
  perform pg_temp.card_day(j, d - 17, thabo, '06:30', '07:00', '14:30', 30, 70, jsonb_build_object(exc2, 7.0), '{}', 'Hennie van der Merwe', 'Thabo Mokoena', true, true, 'Spillway reshaped, client satisfied', null, null);
  perform pg_temp.act_as(nadia);
  inv := public.create_invoice_from_job(j,
    jsonb_build_object('description', 'Hire of Hitachi ZX135US excavator with operator at Rietvlei Farm Dam for 3 days, including lowbed delivery and collection.'),
    jsonb_build_array(
      jsonb_build_object('line_type', 'equipment', 'description', 'Hitachi ZX135US Excavator (13t) (SPH-EXC-02) with operator — 3 days @ R7,200.00/day', 'quantity', 3, 'unit', 'days', 'unit_price', 7200, 'equipment_id', exc2),
      jsonb_build_object('line_type', 'transport', 'description', 'Lowbed delivery and collection', 'quantity', 1, 'unit', 'item', 'unit_price', 4200)
    ));
  perform pg_temp.act_as(ahmed);
  perform public.approve_invoice(inv);
  perform public.mark_invoice_sent(inv);
  perform set_config('sph.bypass_invoice_guard', 'on', false);
  update public.invoices set invoice_date = d - 16, due_date = d + 14, created_at = d - 16 + time '08:40', approved_at = d - 16 + time '10:05', sent_at = d - 16 + time '10:20' where id = inv;
  perform set_config('sph.bypass_invoice_guard', 'off', false);
  update public.jobs set completed_at = (d - 17) + time '14:45' where id = j;
  perform pg_temp.backdate(mark, (d - 19) + time '06:20');

  -- ===== Job H: Riverstone — Erf 1204 (invoice draft AWAITING APPROVAL) =====
  mark := clock_timestamp();
  perform pg_temp.act_as(nadia);
  insert into public.jobs (customer_id, site_id, site_name, site_address, contact_person, contact_phone, operator_id, hire_type, description,
    start_date, start_time, expected_end_date, transport_charge, transport_description, purchase_order_number, status, created_at)
  values ('c0000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000006', 'Riverstone Estate — Erf 1204', 'Riverstone Estate, Olifantsfontein Road, Centurion',
    'Imraan Patel', '+27 12 555 7720', op_johan, 'wet', 'Platform compaction and import of G5 material',
    d - 13, '07:00', d - 12, 3800, 'Lowbed delivery & collection of roller', 'RPD-10442', 'scheduled', d - 15)
  returning id into j;
  insert into public.job_equipment (job_id, equipment_id, operator_id, rate_type, rate, sort_order) values
    (j, rlr1, op_lerato, 'hourly', 780, 0), (j, tip2, op_johan, 'hourly', 900, 1);
  perform pg_temp.card_day(j, d - 13, johan, '06:50', '07:00', '15:30', 30, 50, jsonb_build_object(rlr1, 8.0, tip2, 8.0), jsonb_build_object(tip2, 7), 'Imraan Patel', 'Johan Botha', true, false, 'G5 imported from Olifantsfontein quarry', null, 120);
  perform pg_temp.card_day(j, d - 12, johan, '06:50', '07:00', '15:00', 30, 50, jsonb_build_object(rlr1, 7.5, tip2, 8.0), jsonb_build_object(tip2, 6), 'Imraan Patel', 'Johan Botha', true, true, 'Platform compacted — awaiting density tests', null, null);
  perform pg_temp.act_as(nadia);
  inv := public.create_invoice_from_job(j,
    jsonb_build_object('description', 'Hire of Bomag BW213 roller and Mercedes-Benz Actros tipper with operators at Riverstone Estate — Erf 1204, including lowbed transport.'),
    jsonb_build_array(
      jsonb_build_object('line_type', 'equipment', 'description', 'Bomag BW213 Smooth Drum Roller (SPH-RLR-01) with operator — 2 days, 15.5 operating hours @ R780.00/hr', 'quantity', 15.5, 'unit', 'hours', 'unit_price', 780, 'equipment_id', rlr1),
      jsonb_build_object('line_type', 'equipment', 'description', 'Mercedes-Benz Actros 3340 Tipper (18m³) (SPH-TIP-02) with driver — 2 days, 16.0 hours, 13 loads @ R900.00/hr', 'quantity', 16.0, 'unit', 'hours', 'unit_price', 900, 'equipment_id', tip2),
      jsonb_build_object('line_type', 'transport', 'description', 'Lowbed delivery & collection of roller', 'quantity', 1, 'unit', 'item', 'unit_price', 3800)
    ));
  perform public.submit_invoice_for_approval(inv);
  perform set_config('sph.bypass_invoice_guard', 'on', false);
  update public.invoices set invoice_date = d - 1, due_date = d + 44, created_at = (d - 1) + time '14:20', submitted_for_approval_at = (d - 1) + time '14:35' where id = inv;
  perform set_config('sph.bypass_invoice_guard', 'off', false);
  update public.jobs set completed_at = (d - 12) + time '15:20' where id = j;
  perform pg_temp.backdate(mark, (d - 13) + time '06:40');
  mark := clock_timestamp();
  perform pg_temp.act_as(ahmed);
  perform public.set_equipment_status(rlr1, 'out_of_service', 'Drum vibration motor failure — awaiting parts from Bomag');
  perform pg_temp.backdate(mark, (d - 11) + time '09:00');

  -- ===== Job D: Highveld — Edenvale Clinic (COMPLETED, awaiting approval) =====
  mark := clock_timestamp();
  perform pg_temp.act_as(nadia);
  insert into public.jobs (customer_id, site_id, site_name, site_address, contact_person, contact_phone, operator_id, hire_type, description,
    start_date, start_time, expected_end_date, transport_charge, transport_description, purchase_order_number, status, created_at)
  values ('c0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000005', 'Edenvale Clinic Extension', '3rd Avenue, Edenvale',
    'Pieter Smit', '+27 82 555 4471', op_sipho, 'wet', 'Foundation excavation and spoil removal for clinic extension',
    d - 9, '07:00', d - 8, 1850, 'Mobilisation & demobilisation', 'HBC-PO-8812', 'scheduled', d - 12)
  returning id into j;
  insert into public.job_equipment (job_id, equipment_id, operator_id, rate_type, rate, minimum_hours) values (j, tlb1, op_sipho, 'hourly', 650, 4);
  perform pg_temp.card_day(j, d - 9, sipho, '06:45', '07:00', '16:00', 30, 30, jsonb_build_object(tlb1, 8.6), '{}', 'Pieter Smit', 'Sipho Ndlovu', true, false, 'Foundations excavated grid lines A–D', null, 60);
  perform pg_temp.card_day(j, d - 8, sipho, '06:45', '07:00', '10:30', 0, 30, jsonb_build_object(tlb1, 3.4), '{}', 'Pieter Smit', 'Sipho Ndlovu', true, true, 'Grid E complete. Half day only — client minimum applies.', 'Minimum 4 hours agreed with site agent', null);
  update public.jobs set completed_at = (d - 8) + time '10:40' where id = j;
  perform pg_temp.backdate(mark, (d - 9) + time '06:30');

  -- ===== Job E: Kgosi — paving yard (COMPLETED, ready to invoice) =====
  mark := clock_timestamp();
  perform pg_temp.act_as(nadia);
  insert into public.jobs (customer_id, site_id, site_name, site_address, contact_person, contact_phone, operator_id, hire_type, description,
    start_date, start_time, expected_end_date, status, created_at)
  values ('c0000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000008', 'Kgosi Paving Yard', '9 Andrew Mapheto Drive, Tembisa',
    'Neo Kgosi', '+27 76 555 3388', op_johan, 'wet', 'Removal of rubble and old paving to licensed dump site',
    d - 6, '07:30', d - 6, 'scheduled', d - 8)
  returning id into j;
  insert into public.job_equipment (job_id, equipment_id, operator_id, rate_type, rate) values (j, tip2, op_johan, 'hourly', 900);
  c := pg_temp.card_day(j, d - 6, johan, '07:15', '07:30', '15:30', 30, 40, jsonb_build_object(tip2, 7.5), jsonb_build_object(tip2, 6), null, 'Johan Botha', false, false, '6 loads of rubble to Tembisa licensed dump', null, 90);
  -- Extra charges captured on site (rates are applied by the office at review)
  insert into public.job_card_entries (job_card_id, entry_type, description, quantity, unit, sort_order) values
    (c, 'additional', 'Dump site fees (per load)', 6, 'loads', 10),
    (c, 'labour', 'General labourer — loading assistance', 7.5, 'hours', 11);
  insert into public.job_card_signatures (job_card_id, signer_type, signer_name, strokes, comment) values (c, 'customer', 'Neo Kgosi', pg_temp.sig(7), 'Good service, thanks');
  insert into public.job_card_signatures (job_card_id, signer_type, signer_name, strokes) values (c, 'operator', 'Johan Botha', pg_temp.sig(2));
  perform public.submit_job_card(c, true);
  perform set_config('sph.bypass_card_guard', 'on', false);
  update public.job_cards set submitted_at = (d - 6) + time '15:40' where id = c;
  perform set_config('sph.bypass_card_guard', 'off', false);
  update public.job_card_signatures set signed_at = (d - 6) + time '15:35' where job_card_id = c;
  perform pg_temp.approve(c, nadia);
  update public.jobs set completed_at = (d - 6) + time '15:40' where id = j;
  perform pg_temp.backdate(mark, (d - 6) + time '07:00');

  -- ===== Job A: Mthembu — N12 Stormwater (ACTIVE, card open today) =====
  mark := clock_timestamp();
  perform pg_temp.act_as(nadia);
  insert into public.jobs (customer_id, site_id, site_name, site_address, contact_person, contact_phone, operator_id, hire_type, description,
    start_date, start_time, expected_end_date, transport_charge, transport_description, purchase_order_number, customer_reference, status, created_at)
  values ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'N12 Stormwater Upgrade', 'N12 / Pretoria Road interchange, Benoni',
    'Lucky Zulu', '+27 79 555 1201', op_sipho, 'wet', 'Excavation for stormwater culverts and headwalls',
    d - 2, '07:00', d + 5, 1850, 'Mobilisation & demobilisation', 'MC-PO-55821', 'N12-SW-CULV', 'scheduled', d - 5)
  returning id into j;
  insert into public.job_equipment (job_id, equipment_id, operator_id, rate_type, rate, minimum_hours) values (j, tlb1, op_sipho, 'hourly', 620, 4);
  c := pg_temp.card_day(j, d - 2, sipho, '06:40', '07:00', '16:30', 30, 30, jsonb_build_object(tlb1, 9.0), '{}', 'Lucky Zulu', 'Sipho Ndlovu', true, false, 'Culvert 1 excavated, bedding prepared', null, 65);
  perform pg_temp.approve(c, nadia);
  perform pg_temp.card_day(j, d - 1, sipho, '06:40', '07:00', '16:00', 30, 30, jsonb_build_object(tlb1, 8.4), '{}', 'Lucky Zulu', 'Sipho Ndlovu', true, false, 'Culvert 2 excavation, 2 headwalls', null, null);
  perform pg_temp.act_as(sipho);
  c := public.open_job_card(j, d);
  update public.job_cards set arrival_time = '06:45', start_time = '07:00', site_notes = 'Working on culvert 3 — wet conditions' where id = c;
  perform pg_temp.backdate(mark, (d - 2) + time '06:30');

  -- ===== Job B: Riverstone — Bulk Earthworks Phase 2 (ACTIVE, 2 machines) =====
  mark := clock_timestamp();
  perform pg_temp.act_as(nadia);
  insert into public.jobs (customer_id, site_id, site_name, site_address, contact_person, contact_phone, operator_id, hire_type, description,
    start_date, start_time, expected_end_date, transport_charge, transport_description, purchase_order_number, status, created_at)
  values ('c0000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000007', 'Riverstone Estate — Bulk Earthworks Phase 2', 'Riverstone Estate, Olifantsfontein Road, Centurion',
    'Ruan Venter', '+27 72 555 7731', op_thabo, 'wet', 'Bulk cut-to-fill and spoil removal for Phase 2 roads',
    d - 1, '07:00', d + 12, 4500, 'Lowbed delivery & collection of excavator', 'RPD-10518', 'scheduled', d - 4)
  returning id into j;
  insert into public.job_equipment (job_id, equipment_id, operator_id, rate_type, rate, sort_order) values
    (j, exc1, op_thabo, 'daily', 8800, 0), (j, tip1, op_johan, 'hourly', 850, 1);
  perform pg_temp.card_day(j, d - 1, thabo, '06:30', '07:00', '17:00', 45, 55, jsonb_build_object(exc1, 9.2, tip1, 9.0), jsonb_build_object(tip1, 9), 'Ruan Venter', 'Thabo Mokoena', true, false, 'Cut section Road 4, 9 loads to spoil area', null, 140);
  perform pg_temp.backdate(mark, (d - 1) + time '06:20');

  -- ===== Job C: Highveld — Greenstone (ACTIVE, dry hire) =====
  mark := clock_timestamp();
  perform pg_temp.act_as(nadia);
  insert into public.jobs (customer_id, site_id, site_name, site_address, contact_person, contact_phone, hire_type, description,
    start_date, start_time, expected_end_date, transport_charge, transport_description, purchase_order_number, status, created_at)
  values ('c0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000004', 'Greenstone Retail Phase 2', 'Modderfontein Road, Greenstone Hill',
    'Pieter Smit', '+27 82 555 4471', 'dry', 'Dry hire of skid steer for site clean-up and paving prep',
    d - 5, '08:00', d + 9, 950, 'Delivery & collection (trailer)', 'HBC-PO-8840', 'scheduled', d - 7)
  returning id into j;
  insert into public.job_equipment (job_id, equipment_id, rate_type, rate) values (j, bob1, 'weekly', 14500);
  update public.jobs set status = 'active' where id = j;
  perform pg_temp.backdate(mark, (d - 5) + time '07:40');

  -- ===== Job I: Mthembu — Daveyton S4 (SCHEDULED) =====
  mark := clock_timestamp();
  perform pg_temp.act_as(nadia);
  insert into public.jobs (customer_id, site_id, site_name, site_address, contact_person, contact_phone, operator_id, hire_type, description,
    start_date, start_time, expected_end_date, transport_charge, transport_description, purchase_order_number, status)
  values ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000003', 'Daveyton Pipeline Section 4', 'Mabuya Street, Daveyton',
    'Lucky Zulu', '+27 79 555 1201', op_lerato, 'wet', 'Bedding sand loading and stockpile management',
    d + 2, '07:00', d + 6, 4200, 'Lowbed delivery & collection', 'MC-PO-55907', 'draft')
  returning id into j;
  insert into public.job_equipment (job_id, equipment_id, operator_id, rate_type, rate, minimum_hours) values (j, fel1, op_lerato, 'hourly', 1050, 6);
  update public.jobs set status = 'scheduled' where id = j;
  perform pg_temp.backdate(mark, (d - 1) + time '10:15');

  -- ===== Job J: Van der Merwe — farm road (DRAFT) =====
  mark := clock_timestamp();
  perform pg_temp.act_as(nadia);
  insert into public.jobs (customer_id, site_id, site_name, site_address, contact_person, contact_phone, hire_type, description,
    start_date, start_time, expected_end_date, internal_notes, status)
  values ('c0000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000009', 'Rietvlei Farm Dam', 'Plaas Rietvlei, R25, Bronkhorstspruit',
    'Hennie van der Merwe', '+27 82 555 9014', 'wet', 'Farm road regravelling — 1.8km (quote stage)',
    d + 7, '07:00', d + 10, 'Waiting for client to confirm dates. Likely TLB + tipper.', 'draft');
  perform pg_temp.backdate(mark, d + time '08:05');
end $$;

-- Mark everything older than today as read for operators so the demo shows only fresh items
update public.notifications set read_at = created_at + interval '2 hours'
where created_at < current_date - 3;

select set_config('request.jwt.claims', '', false);
