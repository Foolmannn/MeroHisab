-- Align the profile currency default with the app's Nepalese rupee default.
alter table public.profiles
  alter column currency set default 'रू';
