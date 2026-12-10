-- 共用の認証アカウントやチームの削除を、課金履歴の外部キーで妨げない。
alter table score_private.billing_accounts alter column user_id drop not null, alter column team_id drop not null;
alter table score_private.billing_accounts drop constraint billing_accounts_user_id_fkey,
  add constraint billing_accounts_user_id_fkey foreign key(user_id) references auth.users(id) on delete set null;
alter table score_private.billing_accounts drop constraint billing_accounts_team_id_fkey,
  add constraint billing_accounts_team_id_fkey foreign key(team_id) references public.score_teams(id) on delete set null;
