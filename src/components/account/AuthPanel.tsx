"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  describeAuthFailure,
  describeAuthRedirectFailure,
  getAuthFailureLog,
} from "@/lib/auth-error";
import { supabase } from "@/lib/supabase";

export function AuthPanel({ onUseLocal }: { onUseLocal: () => void }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState<"google" | "email" | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const message = describeAuthRedirectFailure(window.location.href);
    if (!message) return;
    setError(message);
    // 認証エラーの生メッセージを画面やURLに残さない。
    const url = new URL(window.location.href);
    ["error", "error_code", "error_description"].forEach(key => url.searchParams.delete(key));
    url.hash = "";
    window.history.replaceState(null, "", url.pathname + url.search);
  }, []);

  const signInWithGoogle = async () => {
    if (busy || !supabase) return;
    setBusy("google");
    setError("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin + "/" },
      });
      if (error) throw error;
    } catch (caught) {
      setError(describeAuthFailure(caught, "google"));
      setBusy(null);
    }
  };

  const sendEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !supabase) return;
    setBusy("email");
    setError("");
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          shouldCreateUser: true,
          emailRedirectTo: window.location.origin + "/",
        },
      });
      if (error) throw error;
      setSent(true);
    } catch (caught) {
      console.error("ログインメールの送信に失敗しました", getAuthFailureLog(caught));
      setError(describeAuthFailure(caught));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">野球のスコアを記録</h1>
      <p className="text-sm text-muted">
        登録なしで始められます。まずは試合を記録してみましょう。
      </p>
      <button
        type="button"
        onClick={onUseLocal}
        className="min-h-12 w-full rounded-control bg-primary px-4 font-bold text-white"
      >
        登録せずに始める
      </button>
      <p className="text-xs text-muted">記録はこの端末・ブラウザに保存します。チームで共有するときにログインできます。</p>
      <div className="border-t border-line pt-4">
        <h2 className="font-bold">チームで共有・招待に参加</h2>
        <p className="mt-1 text-xs text-muted">一度ログインすれば、このブラウザでは次回からそのまま使えます。</p>
      </div>
      <button
        type="button"
        disabled={busy !== null}
        onClick={() => void signInWithGoogle()}
        className="flex min-h-12 w-full items-center justify-center gap-3 rounded-control border border-line bg-white px-4 font-bold text-gray-800 disabled:opacity-50"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0">
          <path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2.2H12v4.2h5.5c-.2 1.2-1 2.2-2.1 2.9v2.4h3.4c2-1.8 3-4.3 3-7.3Z"/>
          <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.8-2.5l-3.4-2.4c-.9.6-2 .9-3.4.9-2.6 0-4.8-1.8-5.6-4.2H2.9v2.5A10 10 0 0 0 12 22Z"/>
          <path fill="#FBBC05" d="M6.4 13.8a6 6 0 0 1 0-3.6V7.7H2.9a10 10 0 0 0 0 8.6l3.5-2.5Z"/>
          <path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.9 1.5l2.9-2.9A9.6 9.6 0 0 0 12 2a10 10 0 0 0-9.1 5.7l3.5 2.5C7.2 7.8 9.4 6 12 6Z"/>
        </svg>
        {busy === "google" ? "Googleへ移動しています…" : "Googleで続ける"}
      </button>
      <p className="text-xs text-muted">招待に参加する場合は、招待されたメールアドレスのGoogleアカウントを選んでください。</p>
      <details className="rounded-control border border-line p-3">
        <summary className="min-h-11 cursor-pointer content-center font-medium">メールでログインする</summary>
        <form className="mt-3 space-y-4" onSubmit={sendEmail}>
          <label className="block">
            メールアドレス
            <input
              type="email"
              required
              autoComplete="email"
              maxLength={254}
              value={email}
              disabled={busy !== null}
              onChange={(event) => {
                setEmail(event.target.value);
                setSent(false);
                setError("");
              }}
              className="mt-1 min-h-11 w-full rounded-control border border-line px-3"
            />
          </label>
          <button
            disabled={busy !== null}
            className="min-h-11 rounded-control bg-primary px-4 font-bold text-white disabled:opacity-50"
          >
            {busy === "email" ? "送信中…" : sent ? "ログインメールを再送" : "ログインメールを送る"}
          </button>
          {sent ? (
            <p role="status" className="text-sm">
              メールを送りました。届いたリンクを、普段このアプリを使うブラウザで開いてください。
            </p>
          ) : null}
        </form>
      </details>
      <p className="text-xs text-muted">共有端末で使う場合は、使い終わったらログアウトしてください。</p>
      {error ? (
        <p role="alert" className="text-action">
          {error}
        </p>
      ) : null}
    </div>
  );
}
