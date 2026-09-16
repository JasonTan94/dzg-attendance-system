-- 0009: uniform (衣服) sizes — fixed list, unisex, ordered annually.
--
-- Decision (Jason, Sept 2026): a fixed list, not free text; unisex adult sizes
-- plus child sizes. Ordered EVERY year, so the size belongs to the registration,
-- not to the person — a child's size changes between years and last year's order
-- must stay accurate for the record.
--
-- Stored as app_settings data rather than a Postgres enum so the secretariat can
-- add a size (e.g. XXL) without a migration or deploy.

begin;

insert into public.app_settings (key, value) values
  ('uniform_sizes', '[
     {"code":"K2","label":"童裝 2","group":"童裝"},
     {"code":"K4","label":"童裝 4","group":"童裝"},
     {"code":"K6","label":"童裝 6","group":"童裝"},
     {"code":"K8","label":"童裝 8","group":"童裝"},
     {"code":"K10","label":"童裝 10","group":"童裝"},
     {"code":"K12","label":"童裝 12","group":"童裝"},
     {"code":"S","label":"S","group":"成人"},
     {"code":"M","label":"M","group":"成人"},
     {"code":"L","label":"L","group":"成人"},
     {"code":"XL","label":"XL","group":"成人"}
   ]'::jsonb)
on conflict (key) do update set value = excluded.value;

alter table public.registrations
  add column if not exists uniform_size text;

-- Validate against the settings list rather than a hardcoded enum.
create or replace function public.uniform_size_is_valid(p_code text)
returns boolean language sql stable as $$
  select p_code is null or exists (
    select 1
      from public.app_settings s,
           jsonb_array_elements(s.value) e
     where s.key = 'uniform_sizes'
       and e ->> 'code' = p_code
  );
$$;

alter table public.registrations
  drop constraint if exists registrations_uniform_size_valid;
alter table public.registrations
  add constraint registrations_uniform_size_valid
  check (public.uniform_size_is_valid(uniform_size));

comment on column public.registrations.uniform_size is
  '衣服尺碼，每年隨報名重新選擇（童裝/成人，不分男女）。有效值見 app_settings.uniform_sizes。';

commit;
