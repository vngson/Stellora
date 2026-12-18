-- Safe to apply if the first migration was run before session hardening was added.
create or replace function private.active(who uuid default auth.uid()) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=who and status='active' and not must_change_password)
 and exists(select 1 from auth.sessions where id=(auth.jwt()->>'session_id')::uuid and user_id=auth.uid())
$$;
create or replace function public.live_session(who uuid, sid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.sessions where id=sid and user_id=who)
$$;
create or replace function public.revoke_account_sessions(target uuid) returns void language sql security definer set search_path='' as $$
 delete from auth.sessions where user_id=target
$$;
create or replace function private.password_changed() returns trigger language plpgsql security definer set search_path='' as $$
 begin
 if new.encrypted_password is distinct from old.encrypted_password then update public.profiles set must_change_password=false where id=new.id; end if;
 return new;
 end
$$;
drop trigger if exists password_changed on auth.users;
create trigger password_changed after update of encrypted_password on auth.users for each row execute function private.password_changed();
create or replace function public.complete_password_change() returns void language plpgsql security definer set search_path='' as $$
 begin
 if not exists(select 1 from public.profiles where id=auth.uid() and status='active' and not must_change_password) then raise exception 'Vui lòng đổi mật khẩu trước.'; end if;
 end
$$;
revoke all on function public.live_session,public.revoke_account_sessions from public,anon,authenticated;
grant execute on function public.live_session,public.revoke_account_sessions to service_role;
revoke all on function public.complete_password_change from public,anon;
grant execute on function public.complete_password_change to authenticated;
revoke all on all functions in schema private from public;
grant execute on function private.active,private.member_of,private.can_view,private.can_device to authenticated;
notify pgrst,'reload schema';
