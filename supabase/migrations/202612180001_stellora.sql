create schema if not exists private;
revoke all on schema private from public;
create table public.profiles (
 id uuid primary key references auth.users on delete cascade,
 name text not null check(length(trim(name)) between 1 and 80),
 email text not null unique,
 role text not null default 'user' check(role in ('admin','user')),
 status text not null default 'active' check(status in ('active','blocked')),
 must_change_password boolean not null default true,
 blocked_at timestamptz, blocked_by uuid, block_reason text,
 created_at timestamptz not null default now()
);
create table public.families (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 80),
 owner_id uuid not null references public.profiles on delete restrict,
 created_at timestamptz not null default now()
);
create table public.family_members (
 family_id uuid not null references public.families on delete cascade,
 user_id uuid not null references public.profiles on delete cascade,
 share_location boolean not null default false, share_history boolean not null default false,
 joined_at timestamptz not null default now(), primary key(family_id,user_id),
 check(not share_history or share_location)
);
create table public.invitations (
 id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families on delete cascade,
 user_id uuid not null references public.profiles on delete cascade,
 invited_by uuid not null references public.profiles on delete cascade,
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '7 days',
 unique(family_id,user_id)
);
create table public.devices (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles on delete cascade,
 name text not null check(length(trim(name)) between 1 and 80),
 sharing boolean not null default false, revoked_at timestamptz,
 last_seen_at timestamptz, battery_level smallint check(battery_level between 0 and 100),
 created_at timestamptz not null default now()
);
create table public.location_history (
 id uuid primary key, device_id uuid not null references public.devices on delete cascade,
 latitude double precision not null check(latitude between -90 and 90),
 longitude double precision not null check(longitude between -180 and 180),
 accuracy real not null check(accuracy between 0 and 10000), address text check(length(address)<=500), altitude real, speed real check(speed >= 0),
 battery_level smallint check(battery_level between 0 and 100),
 recorded_at timestamptz not null check(recorded_at <= now()+interval '5 minutes'),
 received_at timestamptz not null default now()
);
create index on public.location_history(device_id,recorded_at desc);
create index on public.family_members(user_id,family_id);
create index on public.devices(user_id);
create table public.latest_locations (
 device_id uuid primary key references public.devices on delete cascade,
 latitude double precision not null, longitude double precision not null, accuracy real not null,
 battery_level smallint, recorded_at timestamptz not null, address text
);
create table public.admin_audit_logs (
 id bigint generated always as identity primary key, actor_id uuid,
 target_user_id uuid, action text not null, metadata jsonb not null default '{}', created_at timestamptz not null default now()
);
create table private.admin_rate_limits(actor_id uuid primary key, window_at timestamptz not null, count int not null);

create function private.active(who uuid default auth.uid()) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=who and status='active' and not must_change_password)
$$;
create function private.member_of(fid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.active() and exists(select 1 from public.family_members where family_id=fid and user_id=auth.uid())
$$;
create function private.can_view(owner uuid, history boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select private.active() and private.active(owner) and (owner=auth.uid() or exists(
 select 1 from public.family_members mine join public.family_members theirs using(family_id)
 where mine.user_id=auth.uid() and theirs.user_id=owner and theirs.share_location and (not history or theirs.share_history)))
$$;
create function private.can_device(did uuid, history boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.devices where id=did and revoked_at is null and (user_id=auth.uid() or sharing) and private.can_view(user_id,history))
$$;
create function private.on_user() returns trigger language plpgsql security definer set search_path='' as $$
 begin insert into public.profiles(id,email,name) values(new.id,new.email,coalesce(nullif(left(new.raw_user_meta_data->>'name',80),''),split_part(new.email,'@',1))); return new; end
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.on_user();

create function private.account_guard() returns trigger language plpgsql security definer set search_path='' as $$
 begin
 perform pg_advisory_xact_lock(471001);
 if old.role='admin' and old.status='active' and (TG_OP='DELETE' or new.role<>'admin' or new.status<>'active') and
 not exists(select 1 from public.profiles where id<>old.id and role='admin' and status='active') then
 raise exception 'Không thể xóa, hạ quyền hoặc khóa quản trị viên cuối cùng.'; end if;
 if TG_OP='DELETE' then
 if exists(select 1 from public.families where owner_id=old.id) then raise exception 'Hãy chuyển quyền hoặc xóa nhóm gia đình trước.'; end if;
 return old;
 end if;
 if new.status='blocked' and old.status<>'blocked' then
 update public.devices set sharing=false where user_id=old.id;
 update public.family_members set share_location=false,share_history=false where user_id=old.id;
 delete from auth.sessions where user_id=old.id;
 end if;
 return new;
 end
$$;
create trigger protect_accounts before update or delete on public.profiles for each row execute function private.account_guard();

alter table public.profiles enable row level security;
alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.invitations enable row level security;
alter table public.devices enable row level security;
alter table public.location_history enable row level security;
alter table public.latest_locations enable row level security;
alter table public.admin_audit_logs enable row level security;
revoke all on all tables in schema public from anon,authenticated;
grant select on public.profiles,public.families,public.family_members,public.invitations,public.devices,public.location_history,public.latest_locations to authenticated;
grant insert on public.location_history to authenticated;
-- Profile visibility supports family UI but never authorizes location access.
create policy profiles_read on public.profiles for select to authenticated using(id=auth.uid() or (private.active() and exists(select 1 from public.family_members m join public.family_members t using(family_id) where m.user_id=auth.uid() and t.user_id=profiles.id)));
create policy families_read on public.families for select to authenticated using(private.member_of(id));
create policy members_read on public.family_members for select to authenticated using(private.member_of(family_id));
create policy invites_read on public.invitations for select to authenticated using(private.active() and (user_id=auth.uid() or exists(select 1 from public.families where id=family_id and owner_id=auth.uid())));
create policy devices_read on public.devices for select to authenticated using(private.active() and (user_id=auth.uid() or (sharing and revoked_at is null and private.can_view(user_id))));
create policy history_read on public.location_history for select to authenticated using(private.can_device(device_id,true) and recorded_at>=now()-interval '90 days');
create policy locations_insert on public.location_history for insert to authenticated with check(private.active() and recorded_at>=now()-interval '90 days' and exists(select 1 from public.devices where id=device_id and user_id=auth.uid() and sharing and revoked_at is null));
create policy latest_read on public.latest_locations for select to authenticated using(private.can_device(device_id) and recorded_at>=now()-interval '90 days');

create function private.latest_point() returns trigger language plpgsql security definer set search_path='' as $$
 begin
 insert into public.latest_locations values(new.device_id,new.latitude,new.longitude,new.accuracy,new.battery_level,new.recorded_at,new.address)
 on conflict(device_id) do update set latitude=excluded.latitude,longitude=excluded.longitude,accuracy=excluded.accuracy,battery_level=excluded.battery_level,recorded_at=excluded.recorded_at,address=excluded.address
 where public.latest_locations.recorded_at<excluded.recorded_at;
 update public.devices set last_seen_at=now(),battery_level=new.battery_level where id=new.device_id;
 return new;
 end
$$;
create trigger update_latest after insert on public.location_history for each row execute function private.latest_point();

create function public.family_action(operation text, fid uuid default null, target uuid default null, label text default null, location boolean default false, history boolean default false) returns uuid
 language plpgsql security definer set search_path='' as $$
 declare result uuid; inv public.invitations;
 begin
 if not private.active() then raise exception 'Tài khoản không có quyền truy cập.'; end if;
 if operation='create' then
 insert into public.families(name,owner_id) values(trim(label),auth.uid()) returning id into result;
 insert into public.family_members(family_id,user_id) values(result,auth.uid()); return result;
 elsif operation in ('accept','decline') then
 select * into inv from public.invitations where id=target and user_id=auth.uid() and expires_at>now() for update;
 if not found then raise exception 'Lời mời không hợp lệ hoặc đã hết hạn.'; end if;
 if operation='accept' then insert into public.family_members(family_id,user_id) values(inv.family_id,auth.uid()) on conflict do nothing; end if;
 delete from public.invitations where id=target; return inv.family_id;
 elsif operation='sharing' then
 update public.family_members set share_location=location,share_history=location and history where family_id=fid and user_id=auth.uid();
 if not found then raise exception 'Bạn chưa tham gia nhóm.'; end if;
 return fid;
 end if;
 if not exists(select 1 from public.families where id=fid and owner_id=auth.uid()) then raise exception 'Chỉ chủ nhóm có quyền thực hiện.'; end if;
 if operation='invite' then
 select id into result from public.profiles where lower(email)=lower(trim(label)) and status='active';
 if result is null then raise exception 'Không tìm thấy tài khoản đang hoạt động.'; end if;
 if exists(select 1 from public.family_members where family_id=fid and user_id=result) then raise exception 'Tài khoản đã tham gia nhóm.'; end if;
 insert into public.invitations(family_id,user_id,invited_by) values(fid,result,auth.uid()) on conflict(family_id,user_id) do update set expires_at=now()+interval '7 days';
 elsif operation='rename' then update public.families set name=trim(label) where id=fid;
 elsif operation='remove' then
 if target=auth.uid() then raise exception 'Không thể xóa chủ nhóm.'; end if;
 delete from public.family_members where family_id=fid and user_id=target;
 elsif operation='transfer' then
 if not exists(select 1 from public.family_members where family_id=fid and user_id=target and private.active(target)) then raise exception 'Thành viên không hợp lệ.'; end if;
 update public.families set owner_id=target where id=fid;
 elsif operation='delete' then delete from public.families where id=fid;
 elsif operation='cancel' then delete from public.invitations where family_id=fid and id=target;
 else raise exception 'Thao tác không hợp lệ.';
 end if; return fid;
 end
$$;

create function public.device_action(operation text, did uuid default null, label text default null, enabled boolean default false, battery int default null) returns uuid
 language plpgsql security definer set search_path='' as $$
 declare result uuid;
 begin
 if not private.active() then raise exception 'Tài khoản không có quyền truy cập.'; end if;
 if operation='register' then
 insert into public.devices(id,user_id,name) values(coalesce(did,gen_random_uuid()),auth.uid(),trim(label)) returning id into result; return result;
 end if;
 perform 1 from public.devices where id=did and user_id=auth.uid() and revoked_at is null for update;
 if not found then raise exception 'Thiết bị đã bị thu hồi hoặc không thuộc tài khoản.'; end if;
 if operation='sharing' then update public.devices set sharing=enabled where id=did;
 elsif operation='heartbeat' then update public.devices set last_seen_at=now(),battery_level=battery where id=did;
 elsif operation='revoke' then update public.devices set sharing=false,revoked_at=now() where id=did;
 elsif operation='rename' then update public.devices set name=trim(label) where id=did;
 elsif operation='clear' then delete from public.location_history where device_id=did; delete from public.latest_locations where device_id=did;
 else raise exception 'Thao tác không hợp lệ.'; end if;
 return did;
 end
$$;
create function public.upload_locations(points jsonb) returns int language plpgsql security definer set search_path='' as $$
 declare n int; r record;
 begin
 if not private.active() then raise exception 'Tài khoản không có quyền truy cập.'; end if;
 if jsonb_typeof(points)<>'array' or jsonb_array_length(points) not between 1 and 250 then raise exception 'Lô vị trí không hợp lệ.'; end if;
 for r in select distinct device_id from jsonb_to_recordset(points) as x(device_id uuid) loop
 perform 1 from public.devices where id=r.device_id and user_id=auth.uid() and sharing and revoked_at is null for update;
 if not found then raise exception 'Thiết bị đã dừng chia sẻ hoặc bị thu hồi.'; end if;
 end loop;
 if exists(select 1 from jsonb_to_recordset(points) as x(recorded_at timestamptz) where recorded_at<now()-interval '90 days') then raise exception 'Vị trí đã hết hạn lưu trữ.'; end if;
 insert into public.location_history(id,device_id,latitude,longitude,accuracy,altitude,speed,battery_level,recorded_at,address)
 select id,device_id,latitude,longitude,accuracy,altitude,speed,battery_level,recorded_at,address from jsonb_to_recordset(points) as x(id uuid,device_id uuid,latitude double precision,longitude double precision,accuracy real,altitude real,speed real,battery_level smallint,recorded_at timestamptz,address text)
 on conflict(id) do nothing;
 get diagnostics n=row_count; return n;
 end
$$;
-- The Auth password timestamp proves a change actually happened; clients cannot just clear the flag.
create function public.complete_password_change() returns void language plpgsql security definer set search_path='' as $$
 begin
 if not exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id=auth.uid() and p.status='active' and u.updated_at>coalesce((u.raw_app_meta_data->>'password_required_at')::timestamptz,p.created_at)) then raise exception 'Vui lòng đổi mật khẩu trước.'; end if;
 update public.profiles set must_change_password=false where id=auth.uid();
 end
$$;
create function public.admin_rate_limit(actor uuid) returns boolean language plpgsql security definer set search_path='' as $$
 declare n int;
 begin
 if not exists(select 1 from public.profiles where id=actor and role='admin' and status='active' and not must_change_password) then return false; end if;
 insert into private.admin_rate_limits values(actor,now(),1) on conflict(actor_id) do update set count=case when private.admin_rate_limits.window_at<now()-interval '1 minute' then 1 else private.admin_rate_limits.count+1 end,window_at=case when private.admin_rate_limits.window_at<now()-interval '1 minute' then now() else private.admin_rate_limits.window_at end returning count into n;
 return n<=40;
 end
$$;
create function public.expire_locations() returns void language sql security definer set search_path='' as $$
 delete from public.location_history where recorded_at<now()-interval '90 days';
 delete from public.latest_locations where recorded_at<now()-interval '90 days';
$$;
revoke all on all functions in schema public from public,anon,authenticated;
grant execute on function public.family_action,public.device_action,public.upload_locations,public.complete_password_change to authenticated;
grant execute on function public.admin_rate_limit,public.expire_locations to service_role;
grant usage on schema private to authenticated;
grant execute on function private.active,private.member_of,private.can_view,private.can_device to authenticated;
-- Realtime publishes only latest points/devices. RLS is re-evaluated for subscriptions.
alter publication supabase_realtime add table public.latest_locations,public.devices;
create function private.password_changed() returns trigger language plpgsql security definer set search_path='' as $$
 begin
 if new.encrypted_password is distinct from old.encrypted_password then update public.profiles set must_change_password=false where id=new.id; end if;
 return new;
 end
$$;
create trigger password_changed after update of encrypted_password on auth.users for each row execute function private.password_changed();
create or replace function public.complete_password_change() returns void language plpgsql security definer set search_path='' as $$
 begin
 if not exists(select 1 from public.profiles where id=auth.uid() and status='active' and not must_change_password) then raise exception 'Vui lòng đổi mật khẩu trước.'; end if;
 end
$$;
create function public.revoke_account_sessions(target uuid) returns void language sql security definer set search_path='' as $$ delete from auth.sessions where user_id=target $$;
revoke all on function public.revoke_account_sessions from public,anon,authenticated;
grant execute on function public.revoke_account_sessions to service_role;
-- Revoking refresh sessions also denies existing JWTs at the data boundary.
create or replace function private.active(who uuid default auth.uid()) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=who and status='active' and not must_change_password)
 and exists(select 1 from auth.sessions where id=(auth.jwt()->>'session_id')::uuid and user_id=auth.uid())
$$;
create function public.live_session(who uuid, sid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.sessions where id=sid and user_id=who)
$$;
revoke all on function public.live_session from public,anon,authenticated;
grant execute on function public.live_session to service_role;
revoke all on all functions in schema private from public;
grant execute on function private.active,private.member_of,private.can_view,private.can_device to authenticated;
