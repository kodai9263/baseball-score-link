"use client";

import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { describeAuthFailure } from "@/lib/auth-error";
import { confirmEmailCode, requestEmailCode } from "@/lib/email-code-auth";
import { PasswordLogin } from './PasswordLogin';

export function NativeAuthPanel({ onUseLocal }: { onUseLocal: () => void }) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lastSent, setLastSent] = useState(0);
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !supabase) return;
    if (Date.now() - lastSent < 60000) { setError("再送する場合は、前の送信から60秒ほど待ってください。"); return; }
    setBusy(true); setError("");
    try {
      const address = await requestEmailCode(supabase.auth, email);
      setSentTo(address); setToken(""); setLastSent(Date.now());
    } catch (caught) { setError(describeAuthFailure(caught)); }
    finally { setBusy(false); }
  };
  const verify = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !supabase || !sentTo) return;
    setBusy(true); setError("");
    try { await confirmEmailCode(supabase.auth, sentTo, token); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "ログインできませんでした。通信状況を確認してください。"); }
    finally { setBusy(false); }
  };
  const input = "mt-1 min-h-12 w-full rounded-control border border-line px-3 text-base";
  return <div className="space-y-5">
    <h1 className="text-2xl font-bold">野球のスコアを記録</h1>
    <p className="text-sm text-muted">登録なしで、試合の記録と選手の成績を使えます。</p>
    <button type="button" onClick={onUseLocal} disabled={busy} className="min-h-12 w-full rounded-control bg-primary px-4 font-bold text-white">登録せずに始める</button>
    <p className="text-xs text-muted">記録はこのiPhoneのアプリ内に保存します。チームで共有するときにログインできます。</p>
    <div className="border-t border-line pt-4"><h2 className="font-bold">チームで共有・招待に参加</h2><p className="mt-2 text-sm text-muted">メールに届くコードでログインします。Web版と同じメールアドレスを使ってください。</p></div>
    <form onSubmit={send} className="space-y-3">
      <label className="block">メールアドレス<input type="email" required autoComplete="email" autoCapitalize="none" maxLength={254} value={email} disabled={busy || !!sentTo} onChange={event => setEmail(event.target.value)} className={input} /></label>
      <button disabled={busy} className="min-h-12 rounded-control border border-primary px-4 font-bold text-primary disabled:opacity-50">{busy ? "処理中…" : sentTo ? "コードを再送する" : "ログインコードを送る"}</button>
    </form>
    {sentTo ? <form onSubmit={verify} className="space-y-3">
      <p role="status" className="break-all text-sm">{sentTo} にメールを送りました。</p>
      <label className="block">確認コード<input type="text" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9 ]{6,12}" maxLength={12} value={token} disabled={busy} onChange={event => setToken(event.target.value)} className={input} /></label>
      <button disabled={busy} className="min-h-12 w-full rounded-control bg-primary px-4 font-bold text-white disabled:opacity-50">{busy ? "確認中…" : "ログインする"}</button>
      <button type="button" disabled={busy} className="min-h-11 underline" onClick={() => { setSentTo(""); setToken(""); setError(""); }}>メールアドレスを変更</button>
    </form> : null}
    {error ? <p role="alert" className="text-sm text-action">{error}</p> : null}
    <PasswordLogin disabled={busy} onBusyChange={setBusy}/>
  </div>;
}
