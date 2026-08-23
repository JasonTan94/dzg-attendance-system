-- v2.1: food ordering redesigned to the real 膳食組 workflow + fields from old system.
--
-- Flow: family books meal count by WEDNESDAY of class week → 膳食組 prepares
-- totals → Saturday: family collects at counter (膳食組 records distributed qty,
-- food goes out in containers) → containers returned NEXT week at the counter
-- (膳食組 keys in returned count) → report tracks outstanding/missing containers.

-- ── Fields carried over from the old PHP system ───────────
alter table public.families
  add column if not exists car_plate text,
  add column if not exists introducer text,
  add column if not exists introducer_contact text;

alter table public.profiles
  add column if not exists remark text,
  add column if not exists shirt_size text,   -- 衣服號碼
  add column if not exists school text,       -- 學校 (kids)
  add column if not exists grade text;        -- 年級 (kids)

-- ── Meal bookings become family-level ─────────────────────
drop table if exists public.meal_bookings cascade;

create table public.meal_bookings (
  session_id     int not null references public.class_sessions (id) on delete cascade,
  family_id      int not null references public.families (family_id) on delete cascade,
  qty            int not null check (qty >= 0),
  booked_by      uuid references public.profiles (id),
  updated_at     timestamptz not null default now(),
  -- Saturday counter: distribution
  distributed_qty int,                        -- containers handed out
  distributed_by  uuid references public.profiles (id),
  distributed_at  timestamptz,
  primary key (session_id, family_id)
);

create table public.container_returns (
  session_id   int not null references public.class_sessions (id) on delete cascade,
  family_id    int not null references public.families (family_id) on delete cascade,
  returned_qty int not null check (returned_qty >= 0),
  recorded_by  uuid references public.profiles (id),
  recorded_at  timestamptz not null default now(),
  primary key (session_id, family_id)
);

-- Outstanding containers per family (distributed - returned)
create or replace view public.container_balances as
select
  f.family_id,
  coalesce(d.total_out, 0)  as distributed,
  coalesce(r.total_back, 0) as returned,
  coalesce(d.total_out, 0) - coalesce(r.total_back, 0) as outstanding
from public.families f
left join (select family_id, sum(distributed_qty) total_out
           from public.meal_bookings where distributed_qty is not null
           group by family_id) d using (family_id)
left join (select family_id, sum(returned_qty) total_back
           from public.container_returns group by family_id) r using (family_id)
where coalesce(d.total_out, 0) - coalesce(r.total_back, 0) <> 0;

-- ── Wednesday cutoff in the Saturday generator ────────────
create or replace function public.generate_saturdays(p_year int) returns int
language plpgsql security definer set search_path = public as $$
declare d date; n int := 0;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  d := make_date(p_year, 1, 1);
  d := d + ((6 - extract(dow from d)::int + 7) % 7);   -- first Saturday
  while extract(year from d)::int = p_year loop
    insert into class_sessions (session_date, meal_cutoff)
      values (d, ((d - 3)::timestamp + interval '23 hours 59 minutes'))  -- Wednesday 23:59
      on conflict (session_date) do nothing;
    n := n + 1;
    d := d + 7;
  end loop;
  return n;
end $$;

-- ── RLS ───────────────────────────────────────────────────
alter table public.meal_bookings     enable row level security;
alter table public.container_returns enable row level security;

-- bookings: own family read/write until cutoff; 膳食組/admin everything
create policy "read meal bookings" on public.meal_bookings for select
  using (family_id = public.current_family_id() or public.is_meal_team() or public.is_admin());

create policy "family upsert booking" on public.meal_bookings for insert
  with check (
    family_id = public.current_family_id()
    and now() <= (select meal_cutoff from public.class_sessions cs where cs.id = session_id)
  );
create policy "family update booking" on public.meal_bookings for update
  using (family_id = public.current_family_id())
  with check (
    now() <= (select meal_cutoff from public.class_sessions cs where cs.id = session_id)
  );

-- 膳食組/admin: record distribution + late fixes
create policy "meal team manage bookings" on public.meal_bookings for all
  using (public.is_meal_team() or public.is_admin())
  with check (public.is_meal_team() or public.is_admin());

-- returns: keyed in by 膳食組/admin only; families can read their own
create policy "read own returns" on public.container_returns for select
  using (family_id = public.current_family_id() or public.is_meal_team() or public.is_admin());
create policy "meal team record returns" on public.container_returns for all
  using (public.is_meal_team() or public.is_admin())
  with check (public.is_meal_team() or public.is_admin());

-- default password for admin-created accounts (change anytime)
insert into public.app_settings (key, value) values ('default_password', '"0000"')
  on conflict (key) do nothing;
