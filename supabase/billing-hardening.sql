create or replace function public.score_apply_apple_subscription(p_value jsonb,p_user uuid default null,p_team uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_account score_private.billing_accounts; v_existing score_private.apple_subscriptions;
  v_environment text:=p_value->>'environment'; v_original text:=p_value->>'originalTransactionId';
  v_token uuid:=(p_value->>'appAccountToken')::uuid;
begin
  select * into v_account from score_private.billing_accounts where token=v_token;
  if v_account.token is null then raise exception 'UNKNOWN_BILLING_ACCOUNT'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_environment || ':' || v_original,0));
  perform 1 from public.score_teams where id=v_account.team_id for update;
  if p_user is not null and (v_account.user_id is distinct from p_user or v_account.team_id is distinct from p_team or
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
    where excluded.signed_at>score_private.apple_subscriptions.signed_at
      or (excluded.signed_at=score_private.apple_subscriptions.signed_at and excluded.revoked_at is not null and score_private.apple_subscriptions.revoked_at is null);
  return v_account.team_id;
end $$;

create or replace function score_private.require_team_plan(p_team uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if coalesce((select enforced from score_private.billing_settings where singleton),true) and not score_private.team_paid(p_team) then
    raise exception 'SUBSCRIPTION_REQUIRED';
  end if;
end $$;
