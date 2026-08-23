-- Registration flow support:
-- new users sign up (auth) then insert their own pending profile row.

create policy "self insert pending profile" on public.profiles for insert
  with check (
    id = auth.uid()
    and status = 'pending'
    and rights = 0            -- cannot self-assign privileges
    and family_id is null     -- family assigned by admin during review
  );

-- Anonymous visitors must see the registration gate before signing up.
drop policy if exists "read settings" on public.app_settings;
create policy "read settings" on public.app_settings for select using (true);

-- Note: also disable email confirmation in Dashboard → Authentication → Providers
-- → Email (accounts use synthetic @dzg.internal addresses that can't receive mail),
-- and keep "Allow new users to sign up" ON while registration season is open.
