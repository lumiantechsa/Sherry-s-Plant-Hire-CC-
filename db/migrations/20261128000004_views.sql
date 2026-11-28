-- =====================================================================
-- Read models used by lists, profiles and reports (RLS applies: invoker)
-- =====================================================================

create view public.customer_summary with (security_invoker = true) as
select
  c.id,
  count(distinct j.id) filter (where j.status in ('scheduled', 'active')) as active_jobs,
  count(distinct j.id) filter (where j.status <> 'cancelled') as total_jobs,
  coalesce(sum(i.total) filter (where i.status not in ('draft', 'awaiting_approval', 'cancelled')), 0) as total_invoiced,
  coalesce(sum(i.total - i.amount_paid) filter (where i.status in ('approved', 'sent', 'partially_paid', 'overdue')), 0) as outstanding,
  max(j.start_date) as last_job_date
from public.customers c
left join public.jobs j on j.customer_id = c.id
left join public.invoices i on i.job_id = j.id
group by c.id;

create view public.equipment_summary with (security_invoker = true) as
select
  e.id,
  coalesce((
    select sum(coalesce(en.hours, en.meter_finish - en.meter_start, jc.total_hours, 0))
    from public.job_card_entries en
    join public.job_cards jc on jc.id = en.job_card_id
    where en.equipment_id = e.id and en.entry_type = 'equipment' and jc.status in ('submitted', 'approved')
  ), 0) as total_hours,
  (select count(distinct je.job_id) from public.job_equipment je join public.jobs j on j.id = je.job_id
    where je.equipment_id = e.id and j.status <> 'cancelled') as total_jobs,
  coalesce((
    select sum(ii.amount) from public.invoice_items ii join public.invoices i on i.id = ii.invoice_id
    where ii.equipment_id = e.id and i.status not in ('draft', 'awaiting_approval', 'cancelled')
  ), 0) as revenue
from public.equipment e;

-- Jobs completed but without a live invoice — the "Awaiting Invoice" queue.
create view public.jobs_awaiting_invoice with (security_invoker = true) as
select
  j.id, j.job_number, j.status, j.customer_id, c.name as customer_name, j.site_name,
  j.completed_at, j.actual_completion_date,
  (select coalesce(sum(jc.total_hours), 0) from public.job_cards jc where jc.job_id = j.id and jc.status <> 'open') as total_hours,
  (select count(*) from public.job_cards jc where jc.job_id = j.id and jc.status = 'submitted') as cards_to_approve,
  (select string_agg(e.name, ', ' order by je.sort_order) from public.job_equipment je join public.equipment e on e.id = je.equipment_id where je.job_id = j.id) as equipment_names
from public.jobs j
join public.customers c on c.id = j.customer_id
where j.status in ('completed', 'awaiting_approval', 'ready_to_invoice')
  and not exists (select 1 from public.invoices i where i.job_id = j.id and i.status <> 'cancelled');
