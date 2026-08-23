-- Fixes + meal self check-in (簽到).

-- 1. generate_saturdays failed in the SQL Editor ("admin only") because the
--    editor runs as postgres with no auth.uid(). Allow that context.
create or replace function public.generate_saturdays(p_year int) returns int
language plpgsql security definer set search_path = public as $$
declare d date; n int := 0;
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'admin only';
  end if;
  d := make_date(p_year, 1, 1);
  d := d + ((6 - extract(dow from d)::int + 7) % 7);
  while extract(year from d)::int = p_year loop
    insert into class_sessions (session_date, meal_cutoff)
      values (d, ((d - 3)::timestamp + interval '23 hours 59 minutes'))
      on conflict (session_date) do nothing;
    n := n + 1;
    d := d + 7;
  end loop;
  return n;
end $$;

-- 2. 簽到: the requesting family clicks 簽到 at the counter when receiving
--    food. Self-service, only valid on the class day itself.
alter table public.meal_bookings
  add column if not exists checked_in_at timestamptz,
  add column if not exists checked_in_by uuid references public.profiles (id);

create or replace function public.meal_check_in(p_session int) returns void
language plpgsql security definer set search_path = public as $$
declare v_family int;
begin
  select family_id into v_family from profiles where id = auth.uid();
  if v_family is null then raise exception '無家庭資料'; end if;
  if not exists (select 1 from class_sessions
                 where id = p_session and session_date = current_date) then
    raise exception '只能在上課當天簽到';
  end if;
  update meal_bookings
     set checked_in_at = now(), checked_in_by = auth.uid()
   where session_id = p_session and family_id = v_family and qty > 0;
  if not found then raise exception '此場次沒有訂餐記錄'; end if;
end $$;

grant execute on function public.meal_check_in to authenticated;
