-- 指定した確認用チームだけ制限を有効にし、既存チームへ影響させず購入検証する。
create table score_private.billing_test_teams(team_id uuid primary key references public.score_teams(id) on delete cascade);
alter table score_private.billing_test_teams enable row level security;
revoke all on score_private.billing_test_teams from public,anon,authenticated;
create or replace function score_private.require_team_plan(p_team uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if (coalesce((select enforced from score_private.billing_settings where singleton),true) or exists(select 1 from score_private.billing_test_teams where team_id=p_team)) and not score_private.team_paid(p_team) then
    raise exception 'SUBSCRIPTION_REQUIRED';
  end if;
end $$;

create or replace function public.score_team_plan(p_team uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_sub record; v_enforced boolean;
begin
  if auth.uid() is null or public.score_role(p_team) is null then raise exception 'FORBIDDEN'; end if;
  select enforced into v_enforced from score_private.billing_settings where singleton;
  v_enforced:=coalesce(v_enforced,true) or exists(select 1 from score_private.billing_test_teams where team_id=p_team);
  select s.* into v_sub from score_private.apple_subscriptions s
    join score_private.billing_accounts a on a.token=s.token where a.team_id=p_team
    order by (s.revoked_at is null and not s.upgraded and
      ((s.status='active' and s.expires_at>now()) or (s.status='grace_period' and s.grace_until>now()))) desc,
      s.signed_at desc limit 1;
  return jsonb_build_object('enforced',coalesce(v_enforced,true),'active',score_private.team_paid(p_team),
    'status',coalesce(v_sub.status,'none'),'expiresAt',v_sub.expires_at,'graceUntil',v_sub.grace_until);
end $$;
