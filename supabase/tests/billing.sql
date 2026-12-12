\set ON_ERROR_STOP on
begin;
-- 本番と同じく暗黙のPUBLIC権限に依存しない状態で、サーバー用の修正を検証する。
revoke usage on schema public from public,service_role;
grant usage on schema public to authenticated,anon;
\ir ../billing-schema-access.sql
create function public.billing_assert(ok boolean,label text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAILED: %',label; end if; end $$;
create function public.billing_denied(command text,expected text) returns void language plpgsql as $$ begin
 begin execute command; exception when others then if position(expected in sqlerrm)>0 then return; else raise; end if; end;
 raise exception 'FAILED: allowed: %',command;
end $$;
insert into auth.users values
 ('00000000-0000-0000-0000-000000000001','owner@example.test',now()),
 ('00000000-0000-0000-0000-000000000002','editor@example.test',now()),
 ('00000000-0000-0000-0000-000000000003','outside@example.test',now());
insert into auth.sessions(id,user_id) select id,id from auth.users on conflict do nothing;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims',jsonb_build_object('session_id',auth.uid())::text,false);
select public.score_create_team('課金確認','管理者') as a \gset
select public.score_create_invite(:'a','editor@example.test','editor') as invite \gset
select public.score_prepare_purchase(:'a') as token \gset
select public.billing_assert(public.score_prepare_purchase(:'a')=:'token','purchase token stable');
select public.billing_denied('select * from score_private.apple_subscriptions','permission denied');
select public.billing_denied('select public.score_apply_apple_subscription(''{}''::jsonb)','permission denied');
select public.billing_assert((public.score_team_plan(:'a')->>'enforced')::boolean=false,'rollout starts disabled');
select public.score_save_book(:'a',0,'{"version":2,"members":[],"matches":[{"id":"m"}],"activeId":"m"}',gen_random_uuid());
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claims',jsonb_build_object('session_id',auth.uid())::text,false);
select public.score_accept_invite(:'invite','記録者');
select public.billing_denied(format('select public.score_prepare_purchase(%L)',:'a'),'FORBIDDEN');
reset role;
insert into score_private.billing_test_teams values(:'a');
set role authenticated;
select public.billing_assert((public.score_team_plan(:'a')->>'enforced')::boolean,'test team enforces billing without global switch');
select public.billing_denied(format('select public.score_save_book(%L,1,%L::jsonb,gen_random_uuid())',:'a','{"version":2,"members":[],"matches":[{"id":"m"}],"activeId":"m"}'),'SUBSCRIPTION_REQUIRED');
reset role;
delete from score_private.billing_test_teams where team_id=:'a';
set role authenticated;
select public.billing_assert((public.score_team_plan(:'a')->>'enforced')::boolean=false,'non-test team keeps previous access');
reset role;
update score_private.billing_settings set enforced=true;
set role authenticated;
select public.billing_denied(format('select public.score_save_book(%L,1,%L::jsonb,gen_random_uuid())',:'a','{"version":2,"members":[],"matches":[{"id":"m"}],"activeId":"m"}'),'SUBSCRIPTION_REQUIRED');
select public.billing_assert((select revision=1 from public.score_books where team_id=:'a'),'expired plan retains reads');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
select set_config('request.jwt.claims',jsonb_build_object('session_id',auth.uid())::text,false);
select public.score_create_team('別チーム','別管理者') as b \gset
select public.score_prepare_purchase(:'b') as other_token \gset
select public.billing_denied(format('select public.score_team_plan(%L)',:'a'),'FORBIDDEN');
select public.billing_assert((select count(*)=0 from public.score_books where team_id=:'a'),'outsider cannot read');
reset role;
select jsonb_build_object('environment','Production','originalTransactionId','100','transactionId','101','productId','com.kodai.baseballscorelink.team.monthly','appAccountToken',:'token','status','active','expiresAt',now()+interval '1 hour','signedAt',now()-interval '10 seconds','isUpgraded',false) as purchase \gset
set role service_role;
select public.score_apply_apple_subscription(:'purchase'::jsonb,'00000000-0000-0000-0000-000000000001',:'a');
select public.billing_denied(format('select public.score_apply_apple_subscription(%L::jsonb,%L,%L)',:'purchase','00000000-0000-0000-0000-000000000003',:'b'),'ACCOUNT_MISMATCH');
select public.billing_denied(format('select public.score_apply_apple_subscription(%L::jsonb)',(:'purchase'::jsonb||jsonb_build_object('appAccountToken',:'other_token'))::text),'ACCOUNT_MISMATCH');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claims',jsonb_build_object('session_id',auth.uid())::text,false);
select public.billing_assert((public.score_team_plan(:'a')->>'active')::boolean,'editor shares paid entitlement');
select public.score_save_book(:'a',1,'{"version":2,"members":[],"matches":[{"id":"m"}],"activeId":"m"}',gen_random_uuid());
reset role;
set role service_role;
select public.score_apply_apple_subscription(:'purchase'::jsonb||jsonb_build_object('status','revoked','revokedAt',now(),'signedAt',now()));
-- 古い有効な情報は返金後の状態を巻き戻せない。
select public.score_apply_apple_subscription(:'purchase'::jsonb);
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims',jsonb_build_object('session_id',auth.uid())::text,false);
select public.billing_assert((public.score_team_plan(:'a')->>'active')::boolean=false,'refund survives old replay');
select public.billing_denied(format('select public.score_create_invite(%L,%L,%L)',:'a','other@example.test','viewer'),'SUBSCRIPTION_REQUIRED');
select public.billing_assert((select revision=2 from public.score_books where team_id=:'a'),'refund retains existing data');
reset role;
-- 実時間の期限が過ぎれば通知が届かなくても書き込み不可。
update score_private.apple_subscriptions set status='active',revoked_at=null,expires_at=now()-interval '1 second';
set role authenticated;
select public.billing_assert((public.score_team_plan(:'a')->>'active')::boolean=false,'expiry enforced by database time');
reset role;
update score_private.apple_subscriptions set status='grace_period',grace_until=now()+interval '1 hour';
set role authenticated;
select public.billing_assert((public.score_team_plan(:'a')->>'active')::boolean,'valid grace period allows access');
reset role;
update score_private.apple_subscriptions set grace_until=now()-interval '1 second';
set role authenticated;
select public.billing_assert((public.score_team_plan(:'a')->>'active')::boolean=false,'expired grace period stops edits');
reset role;
set role anon;
select public.billing_denied(format('select public.score_team_plan(%L)',:'a'),'permission denied');
select public.billing_denied(format('select public.score_prepare_purchase(%L)',:'a'),'permission denied');
reset role;
rollback;
\echo 'Billing ownership, read-only expiry, replay and RLS tests passed'
