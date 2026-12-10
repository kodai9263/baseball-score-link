-- 退会した課金担当者の契約が終了した後は、新しい担当者が契約できる。
-- 旧購入の識別子は再利用せず、遅れて来た旧契約の通知と新担当者を混同しない。
create or replace function public.score_prepare_purchase(p_team uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_token uuid;
begin
  perform 1 from public.score_teams where id=p_team for update;
  if auth.uid() is null or public.score_role(p_team) is distinct from 'admin' then raise exception 'FORBIDDEN'; end if;
  if not score_private.team_paid(p_team) then
    update score_private.billing_accounts set team_id=null where team_id=p_team and user_id is null;
  end if;
  insert into score_private.billing_accounts(team_id,user_id) values(p_team,auth.uid()) on conflict(team_id) do nothing;
  select token into v_token from score_private.billing_accounts where team_id=p_team and user_id=auth.uid();
  if v_token is null then raise exception 'BILLING_OWNER_MISMATCH'; end if;
  return v_token;
end $$;
