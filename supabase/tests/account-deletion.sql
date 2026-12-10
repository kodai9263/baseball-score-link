\set ON_ERROR_STOP on
begin;
create function public.deletion_assert(ok boolean,label text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAILED: %',label; end if; end $$;
create function public.deletion_denied(command text,expected text) returns void language plpgsql as $$ begin
 begin execute command; exception when others then if position(expected in sqlerrm)>0 then return; else raise; end if; end;
 raise exception 'FAILED: allowed: %',command;
end $$;
insert into auth.users values
 ('10000000-0000-0000-0000-000000000001','solo@example.test',now()),
 ('10000000-0000-0000-0000-000000000002','shared@example.test',now()),
 ('10000000-0000-0000-0000-000000000003','other@example.test',now());
insert into auth.sessions(id,user_id) select id,id from auth.users where email in ('solo@example.test','shared@example.test','other@example.test');
insert into public."Admin"("supabaseUid") values('10000000-0000-0000-0000-000000000002');
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"10000000-0000-0000-0000-000000000001"}',true);
select public.score_create_team('一人のチーム','本人') as solo \gset
select public.score_deletion_preview() as plan \gset
select public.deletion_assert((:'plan'::jsonb->>'sharedIdentity')::boolean=false,'score-only identity');
select public.deletion_denied(format('select public.score_delete_account(%L,%L)', 'wrong',:'plan'),'CONFIRMATION_REQUIRED');
select public.deletion_denied('select public.score_delete_account(''スコアのアカウントを削除'',''{}'')','DELETION_PLAN_CHANGED');
select public.score_delete_account('スコアのアカウントを削除',:'plan');
select public.deletion_denied('select public.score_create_team(''復活'',''旧JWT'')','AUTH_REQUIRED');
select public.deletion_denied('select public.score_deletion_preview()','AUTH_REQUIRED');
reset role;
select public.deletion_assert(not exists(select 1 from auth.users where id='10000000-0000-0000-0000-000000000001'),'unused auth deleted');
select public.deletion_assert(not exists(select 1 from public.score_teams where id=:'solo'),'solo team deleted');
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
select set_config('request.jwt.claims','{"session_id":"10000000-0000-0000-0000-000000000002"}',true);
select public.score_create_team('共有チーム','退会する管理者') as shared \gset
reset role;
insert into public.score_memberships values(:'shared','10000000-0000-0000-0000-000000000003','editor','残る参加者');
insert into public.score_invites(team_id,email,role,token_hash) values(:'shared','shared@example.test','viewer','deletion-test-invite');
set role authenticated;
select public.score_prepare_purchase(:'shared') as token \gset
select public.score_deletion_preview() as plan \gset
select public.deletion_assert((:'plan'::jsonb->>'sharedIdentity')::boolean,'shared identity retained');
select public.deletion_denied(format('select public.score_delete_account(%L,%L)','スコアのアカウントを削除',:'plan'),'TRANSFER_REQUIRED');
select public.score_set_role(:'shared','10000000-0000-0000-0000-000000000003','admin');
select public.deletion_denied(format('select public.score_delete_account(%L,%L)','スコアのアカウントを削除',:'plan'),'DELETION_PLAN_CHANGED');
select public.score_deletion_preview() as plan \gset
select public.score_delete_account('スコアのアカウントを削除',:'plan');
select public.deletion_denied('select public.score_create_team(''復活'',''旧JWT'')','AUTH_REQUIRED');
select public.deletion_assert(not exists(select 1 from public.score_books where team_id=:'shared'),'departed user cannot read');
reset role;
select public.deletion_assert(exists(select 1 from auth.users where id='10000000-0000-0000-0000-000000000002'),'carpool auth retained');
select public.deletion_assert(exists(select 1 from public."Admin" where "supabaseUid"='10000000-0000-0000-0000-000000000002'),'carpool data retained');
select public.deletion_assert(exists(select 1 from public.score_teams where id=:'shared'),'shared team retained');
select public.deletion_assert(not exists(select 1 from public.score_memberships where user_id='10000000-0000-0000-0000-000000000002'),'membership removed');
select public.deletion_assert(not exists(select 1 from public.score_invites where email='shared@example.test'),'invite email removed');
select public.deletion_assert((select user_id is null from score_private.billing_accounts where token=:'token'),'billing identity detached');
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
-- 他人の有効セッションIDを渡しても本人のセッションとは扱わない。
select public.deletion_denied('select public.score_deletion_preview()','AUTH_REQUIRED');
select set_config('request.jwt.claims','{"session_id":"10000000-0000-0000-0000-000000000003"}',true);
select public.deletion_assert(exists(select 1 from public.score_books where team_id=:'shared'),'remaining member reads shared record');
select public.deletion_assert(public.score_prepare_purchase(:'shared')<>:'token'::uuid,'new billing owner gets a fresh token after former owner deletion');
reset role;
set role anon;
select public.deletion_denied('select public.score_deletion_preview()','permission denied');
select public.deletion_denied('select public.score_delete_account(''スコアのアカウントを削除'',''{}'')','permission denied');
reset role;
rollback;
\echo 'Account deletion, shared identity isolation, stale JWT and atomic confirmation tests passed'
