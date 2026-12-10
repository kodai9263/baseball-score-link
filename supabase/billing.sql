-- Appleで検証した契約だけでチームの編集権限を有効にする。
create schema if not exists score_private;
revoke all on schema score_private from public, anon, authenticated;
create table score_private.billing_settings (
  singleton boolean primary key default true check(singleton),
  enforced boolean not null default false
);
insert into score_private.billing_settings(singleton) values(true);
create table score_private.billing_accounts (
  token uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.score_teams(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique(team_id)
);
create table score_private.apple_subscriptions (
  environment text not null check(environment in ('Production','Sandbox')),
  original_id text not null,
  token uuid not null references score_private.billing_accounts(token),
  transaction_id text not null,
  product_id text not null check(product_id='com.kodai.baseballscorelink.team.monthly'),
  status text not null check(status in ('active','expired','billing_retry','grace_period','revoked')),
  expires_at timestamptz not null,
  grace_until timestamptz,
  revoked_at timestamptz,
  signed_at timestamptz not null,
  upgraded boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key(environment,original_id)
);
create index score_apple_subscription_token on score_private.apple_subscriptions(token);
alter table score_private.billing_settings enable row level security;
alter table score_private.billing_accounts enable row level security;
alter table score_private.apple_subscriptions enable row level security;

create function score_private.team_paid(p_team uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from score_private.apple_subscriptions s
    join score_private.billing_accounts a on a.token=s.token
    where a.team_id=p_team and s.revoked_at is null and not s.upgraded
      and ((s.status='active' and s.expires_at>now()) or (s.status='grace_period' and s.grace_until>now())));
$$;
revoke all on function score_private.team_paid(uuid) from public,anon,authenticated;
create function public.score_team_plan(p_team uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_sub record; v_enforced boolean;
begin
  if auth.uid() is null or public.score_role(p_team) is null then raise exception 'FORBIDDEN'; end if;
  select enforced into v_enforced from score_private.billing_settings where singleton;
  select s.* into v_sub from score_private.apple_subscriptions s
    join score_private.billing_accounts a on a.token=s.token where a.team_id=p_team
    order by (s.revoked_at is null and not s.upgraded and
      ((s.status='active' and s.expires_at>now()) or (s.status='grace_period' and s.grace_until>now()))) desc,
      s.signed_at desc limit 1;
  return jsonb_build_object('enforced',coalesce(v_enforced,true),'active',score_private.team_paid(p_team),
    'status',coalesce(v_sub.status,'none'),'expiresAt',v_sub.expires_at,'graceUntil',v_sub.grace_until);
end $$;
create function public.score_prepare_purchase(p_team uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_token uuid;
begin
  perform 1 from public.score_teams where id=p_team for update;
  if auth.uid() is null or public.score_role(p_team) is distinct from 'admin' then raise exception 'FORBIDDEN'; end if;
  insert into score_private.billing_accounts(team_id,user_id) values(p_team,auth.uid())
    on conflict(team_id) do nothing;
  select token into v_token from score_private.billing_accounts where team_id=p_team and user_id=auth.uid();
  if v_token is null then raise exception 'BILLING_OWNER_MISMATCH'; end if;
  return v_token;
end $$;
-- この関数はEdge Functionだけが呼ぶ。クライアントの申告値は渡さない。
create function public.score_apply_apple_subscription(p_value jsonb,p_user uuid default null,p_team uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_account score_private.billing_accounts; v_existing score_private.apple_subscriptions;
  v_environment text:=p_value->>'environment'; v_original text:=p_value->>'originalTransactionId';
  v_token uuid:=(p_value->>'appAccountToken')::uuid;
begin
  select * into v_account from score_private.billing_accounts where token=v_token;
  if v_account.token is null then raise exception 'UNKNOWN_BILLING_ACCOUNT'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_environment || ':' || v_original,0));
  perform 1 from public.score_teams where id=v_account.team_id for update;
  if p_user is not null and (v_account.user_id<>p_user or v_account.team_id is distinct from p_team or
      not exists(select 1 from public.score_memberships where team_id=p_team and user_id=p_user and role='admin')) then raise exception 'ACCOUNT_MISMATCH'; end if;
  select * into v_existing from score_private.apple_subscriptions where environment=v_environment and original_id=v_original for update;
  if v_existing.token is not null and v_existing.token<>v_token then raise exception 'ACCOUNT_MISMATCH'; end if;
  insert into score_private.apple_subscriptions(environment,original_id,token,transaction_id,product_id,status,expires_at,grace_until,revoked_at,signed_at,upgraded)
    values(v_environment,v_original,v_token,p_value->>'transactionId',p_value->>'productId',p_value->>'status',
      (p_value->>'expiresAt')::timestamptz,(p_value->>'gracePeriodExpiresAt')::timestamptz,
      (p_value->>'revokedAt')::timestamptz,(p_value->>'signedAt')::timestamptz,(p_value->>'isUpgraded')::boolean)
    on conflict(environment,original_id) do update set
      transaction_id=excluded.transaction_id,status=excluded.status,expires_at=excluded.expires_at,
      grace_until=excluded.grace_until,revoked_at=excluded.revoked_at,signed_at=excluded.signed_at,
      upgraded=excluded.upgraded,updated_at=now()
    where excluded.signed_at>score_private.apple_subscriptions.signed_at;
  return v_account.team_id;
end $$;
revoke all on function public.score_team_plan(uuid),public.score_prepare_purchase(uuid),public.score_apply_apple_subscription(jsonb,uuid,uuid) from public,anon,authenticated;
grant execute on function public.score_team_plan(uuid),public.score_prepare_purchase(uuid) to authenticated;
grant execute on function public.score_apply_apple_subscription(jsonb,uuid,uuid) to service_role;

create function score_private.require_team_plan(p_team uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if (select enforced from score_private.billing_settings where singleton) and not score_private.team_paid(p_team) then
    raise exception 'SUBSCRIPTION_REQUIRED';
  end if;
end $$;
revoke all on function score_private.require_team_plan(uuid) from public,anon,authenticated;

create or replace function public.score_save_book(p_team uuid,p_revision bigint,p_data jsonb,p_write_id uuid) returns bigint language plpgsql security definer set search_path='' as $$
declare v_book public.score_books;
begin
  -- 権限変更と保存を同じチーム行のロックで直列化する。
  perform 1 from public.score_teams where id=p_team for update;
  if coalesce(public.score_role(p_team),'') not in ('admin','editor') then raise exception 'FORBIDDEN'; end if;
  perform score_private.require_team_plan(p_team);
  if p_write_id is null or p_data is null or pg_column_size(p_data)>10485760 or
     p_data->>'version' is distinct from '2' or jsonb_typeof(p_data->'members') is distinct from 'array' or
     jsonb_typeof(p_data->'matches') is distinct from 'array' then raise exception 'INVALID_BOOK'; end if;
  if jsonb_array_length(p_data->'matches')=0 or not exists(select 1 from jsonb_array_elements(p_data->'matches') m where m->>'id'=p_data->>'activeId') then raise exception 'INVALID_BOOK'; end if;
  select * into v_book from public.score_books where team_id=p_team for update;
  if v_book.write_id=p_write_id and v_book.data=p_data then return v_book.revision; end if;
  if v_book.revision is distinct from p_revision then raise exception 'REVISION_CONFLICT'; end if;
  update public.score_books set data=p_data,revision=revision+1,write_id=p_write_id,updated_at=now() where team_id=p_team returning revision into p_revision;
  return p_revision;
end $$;

create or replace function public.score_create_invite(p_team uuid,p_email text,p_role text) returns text language plpgsql security definer set search_path='' as $$
declare v_token text;
begin
  perform 1 from public.score_teams where id=p_team for update;
  if public.score_role(p_team) is distinct from 'admin' then raise exception 'FORBIDDEN'; end if;
  perform score_private.require_team_plan(p_team);
  if p_role not in ('editor','viewer') or p_email is null or length(p_email)>254 or p_email not like '%_@_%._%' then raise exception 'INVALID_INVITE'; end if;
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','');
  insert into public.score_invites(team_id,email,role,token_hash) values(p_team,lower(btrim(p_email)),p_role,encode(sha256(convert_to(v_token,'UTF8')),'hex'));
  if v_token is null then raise exception 'BILLING_OWNER_MISMATCH'; end if;
  return v_token;
end $$;
