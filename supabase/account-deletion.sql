-- 認証基盤を共用する配車のデータを削除せず、本人のスコア登録を削除する。
create function score_private.live_session() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from auth.sessions s where s.user_id=auth.uid()
    and s.id::text=(current_setting('request.jwt.claims',true)::jsonb->>'session_id'));
$$;
revoke all on function score_private.live_session() from public,anon,authenticated;

create function public.score_deletion_preview() returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_teams jsonb; v_shared boolean;
begin
  if auth.uid() is null or not score_private.live_session() then raise exception 'AUTH_REQUIRED'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'revision',b.revision,
    'deleteTeam',not exists(select 1 from public.score_memberships x where x.team_id=t.id and x.user_id<>auth.uid()),
    'needsTransfer',m.role='admin' and exists(select 1 from public.score_memberships x where x.team_id=t.id and x.user_id<>auth.uid())
      and not exists(select 1 from public.score_memberships x where x.team_id=t.id and x.user_id<>auth.uid() and x.role='admin')) order by t.id),'[]') into v_teams
    from public.score_memberships m join public.score_teams t on t.id=m.team_id
    join public.score_books b on b.team_id=t.id where m.user_id=auth.uid();
  select exists(select 1 from public."Admin" where "supabaseUid"=auth.uid()::text or "pendingTransferNewSupabaseUid"=auth.uid()::text)
    or exists(select 1 from storage.objects where owner_id=auth.uid()::text) into v_shared;
  return jsonb_build_object('teams',v_teams,'sharedIdentity',v_shared);
end $$;
revoke all on function public.score_deletion_preview() from public,anon;
grant execute on function public.score_deletion_preview() to authenticated;

create function public.score_delete_account(p_confirmation text,p_preview jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_email text; v_plan jsonb; v_team jsonb;
begin
  if v_user is null or not score_private.live_session() then raise exception 'AUTH_REQUIRED'; end if;
  if p_confirmation is distinct from 'スコアのアカウントを削除' then raise exception 'CONFIRMATION_REQUIRED'; end if;
  -- 配車の登録・引継ぎと認証削除の判定を同一トランザクションにする。
  lock table public."Admin" in share row exclusive mode;
  select lower(email) into v_email from auth.users where id=v_user for update;
  if not found then raise exception 'AUTH_REQUIRED'; end if;
  perform 1 from public.score_teams where id in(select team_id from public.score_memberships where user_id=v_user) order by id for update;
  v_plan:=public.score_deletion_preview();
  if v_plan is distinct from p_preview then raise exception 'DELETION_PLAN_CHANGED'; end if;
  if exists(select 1 from jsonb_array_elements(v_plan->'teams') t where (t->>'needsTransfer')::boolean) then raise exception 'TRANSFER_REQUIRED'; end if;
  for v_team in select * from jsonb_array_elements(v_plan->'teams') loop
    if (v_team->>'deleteTeam')::boolean then delete from public.score_teams where id=(v_team->>'id')::uuid; end if;
  end loop;
  delete from public.score_memberships where user_id=v_user;
  delete from public.score_invites where lower(email)=v_email;
  -- 購入履歴は返金・不正再利用対策のため保持し、退会者への紐付けを外す。
  update score_private.billing_accounts set user_id=null where user_id=v_user;
  if not (v_plan->>'sharedIdentity')::boolean then
    delete from auth.users where id=v_user;
  else
    -- この端末のログインを無効にし、他アプリのデータ・他端末のログインは保持する。
    delete from auth.sessions where id::text=(current_setting('request.jwt.claims',true)::jsonb->>'session_id') and user_id=v_user;
  end if;
  return jsonb_build_object('deleted',true,'sharedIdentity',(v_plan->>'sharedIdentity')::boolean);
end $$;
revoke all on function public.score_delete_account(text,jsonb) from public,anon;
grant execute on function public.score_delete_account(text,jsonb) to authenticated;

-- 失効したJWTを使って削除直後に登録を復活させない。
create or replace function public.score_create_team(p_name text,p_display_name text) returns uuid language plpgsql security definer set search_path='' as $$
declare v_team uuid;
begin
  if auth.uid() is null or not score_private.live_session() then raise exception 'AUTH_REQUIRED'; end if;
  perform 1 from auth.users where id=auth.uid() for update;
  if not found then raise exception 'AUTH_REQUIRED'; end if;
  insert into public.score_teams(name) values(btrim(p_name)) returning id into v_team;
  insert into public.score_memberships values(v_team,auth.uid(),'admin',btrim(p_display_name));
  insert into public.score_books(team_id) values(v_team);
  return v_team;
end $$;
create or replace function public.score_accept_invite(p_token text,p_display_name text) returns uuid language plpgsql security definer set search_path='' as $$
declare v_invite public.score_invites; v_email text; v_team uuid;
begin
  if auth.uid() is null or not score_private.live_session() then raise exception 'AUTH_REQUIRED'; end if;
  select lower(email) into v_email from auth.users where id=auth.uid() and email_confirmed_at is not null for update;
  select team_id into v_team from public.score_invites where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex');
  perform 1 from public.score_teams where id=v_team for update;
  select * into v_invite from public.score_invites where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') for update;
  if v_invite.id is null or v_invite.used_at is not null or v_invite.revoked_at is not null or v_invite.expires_at<=now() or v_email is distinct from v_invite.email then raise exception 'INVALID_INVITE'; end if;
  insert into public.score_memberships(team_id,user_id,role,display_name) values(v_invite.team_id,auth.uid(),v_invite.role,btrim(p_display_name)) on conflict do nothing;
  update public.score_invites set used_at=now() where id=v_invite.id;
  return v_invite.team_id;
end $$;
