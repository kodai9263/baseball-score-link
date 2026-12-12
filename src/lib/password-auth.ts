import type { SupabaseClient } from '@supabase/supabase-js';

export async function signInWithPassword(auth:Pick<SupabaseClient['auth'],'signInWithPassword'>,email:string,password:string) {
  const failure='メールアドレスまたはパスワードを確認してください。パスワードを設定していない場合はメールでログインできます。';
  if(!email.trim()||!password)throw new Error(failure);
  try{
    const {data,error}=await auth.signInWithPassword({email:email.trim(),password});
    if(error||!data.session)throw new Error(failure);
  }catch{
    // 認証情報やサーバー例外の本文を画面・ログへ出さない。
    throw new Error(failure);
  }
}
