"use client";
import {useState,type FormEvent} from 'react';
import {supabase} from '@/lib/supabase';
import {signInWithPassword} from '@/lib/password-auth';

export function PasswordLogin({disabled,onBusyChange}:{disabled:boolean;onBusyChange:(busy:boolean)=>void}) {
  const [email,setEmail]=useState('');const [password,setPassword]=useState('');
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const submit=async(event:FormEvent)=>{
    event.preventDefault();if(disabled||busy||!supabase)return;
    setBusy(true);onBusyChange(true);setError('');
    try{await signInWithPassword(supabase.auth,email,password);}
    catch(caught){setError(caught instanceof Error?caught.message:'ログインできませんでした。');}
    finally{setPassword('');setBusy(false);onBusyChange(false);}
  };
  const input='mt-1 min-h-12 w-full rounded-control border border-line px-3 text-base';
  return <details className="rounded-control border border-line p-3">
    <summary className="min-h-11 cursor-pointer content-center font-medium">パスワードでログイン</summary>
    <p className="mt-2 text-xs text-muted">パスワードを設定済みの方はこちらからログインできます。</p>
    <form onSubmit={submit} className="mt-3 space-y-3">
      <label className="block">メールアドレス<input type="email" required autoComplete="username" autoCapitalize="none" maxLength={254} disabled={disabled||busy} value={email} onChange={event=>setEmail(event.target.value)} className={input}/></label>
      <label className="block">パスワード<input type="password" required autoComplete="current-password" maxLength={1024} disabled={disabled||busy} value={password} onChange={event=>setPassword(event.target.value)} className={input}/></label>
      <button disabled={disabled||busy} className="min-h-12 w-full rounded-control bg-primary px-4 font-bold text-white disabled:opacity-50">{busy?'確認中…':'パスワードでログインする'}</button>
      {error?<p role="alert" className="text-sm text-action">{error}</p>:null}
    </form>
  </details>;
}
