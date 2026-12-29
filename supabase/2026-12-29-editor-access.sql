-- Anyone can still read the dashboards. Only accounts listed in dashboard_editors can change data.
create table public.dashboard_editors (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.dashboard_editors enable row level security;
revoke all on public.dashboard_editors from anon, authenticated;
grant select on public.dashboard_editors to authenticated;
create policy "Read own editor row" on public.dashboard_editors
  for select to authenticated using (user_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['enrollment_funnel_ay','enrollment_funnel_term','enrollment_reconciliation','funnel_weekly_tracking'] loop
    execute format('drop policy if exists "Auth write" on public.%I', t);
    execute format('drop policy if exists "Auth write AY" on public.%I', t);
    execute format('drop policy if exists "Auth write term" on public.%I', t);
    execute format('create policy "Editors write" on public.%I for all to authenticated
      using (exists (select 1 from public.dashboard_editors e where e.user_id = (select auth.uid())))
      with check (exists (select 1 from public.dashboard_editors e where e.user_id = (select auth.uid())))', t);
  end loop;
  foreach t in array array['enrollment_funnel','enrollment_funnel_ay','enrollment_funnel_term','enrollment_reconciliation','funnel_weekly_tracking'] loop
    execute format('revoke insert, update, delete, truncate, references, trigger on public.%I from anon', t);
    execute format('revoke truncate, references, trigger on public.%I from authenticated', t);
  end loop;
end $$;

-- The Enter Actuals form already collects this date.
alter table public.enrollment_reconciliation add column if not exists census_date date;
