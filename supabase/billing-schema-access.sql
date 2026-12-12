-- 購入反映RPCのEXECUTEだけでは、publicのUSAGEを制限した環境で呼び出せない。
-- サーバー専用ロールに名前解決を許可する。一般ユーザーのRPC実行権限・テーブル権限は変更しない。
grant usage on schema public to service_role;
