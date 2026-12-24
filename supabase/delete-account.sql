-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- Lets a signed-in person delete their own account. Their entries go with it, because
-- bullets.user_id is set to "on delete cascade". It takes no input, so it can't be
-- pointed at anyone else's account.
create or replace function public.delete_my_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
