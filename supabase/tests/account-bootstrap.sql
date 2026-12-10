-- ローカル専用：共用認証と配車の参照を最小限で再現する。本番には適用しない。
create table if not exists auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade);
create table if not exists public."Admin"(id uuid primary key default gen_random_uuid(),"supabaseUid" text,"pendingTransferNewSupabaseUid" text);
create schema if not exists storage;
create table if not exists storage.objects(id uuid primary key default gen_random_uuid(),owner_id text);
