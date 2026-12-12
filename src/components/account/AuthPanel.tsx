"use client";

import Script from "next/script";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  describeAuthFailure,
  describeAuthRedirectFailure,
  getAuthFailureLog,
} from "@/lib/auth-error";
import { supabase } from "@/lib/supabase";
import { PasswordLogin } from './PasswordLogin';

export function AuthPanel({ onUseLocal }: { onUseLocal: () => void }) {
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const googleButton = useRef<HTMLDivElement>(null);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState<"google" | "email" | "password" | null>(null);
  const [error, setError] = useState("");
  const [googleReady, setGoogleReady] = useState(false);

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

  useEffect(() => {
    if (!googleReady || !googleClientId || !googleButton.current || !supabase) return;
    const authClient = supabase;
    let cancelled = false;

    const prepareGoogleButton = async () => {
      const nonceBytes = crypto.getRandomValues(new Uint8Array(32));
      const nonce = btoa(String.fromCharCode(...nonceBytes));
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce));
      const hashedNonce = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      if (cancelled || !googleButton.current) return;

      google.accounts.id.initialize({
        client_id: googleClientId,
        nonce: hashedNonce,
        use_fedcm_for_prompt: true,
        callback: async response => {
          if (cancelled) return;
          if (!response.credential) {
            setError("Googleでログインできませんでした。メールログインをお試しください。");
            return;
          }
          setBusy("google");
          setError("");
          try {
            const { error } = await authClient.auth.signInWithIdToken({
              provider: "google",
              token: response.credential,
              nonce,
            });
            if (error) throw error;
          } catch (caught) {
            if (!cancelled) setError(describeAuthFailure(caught, "google"));
          } finally {
            if (!cancelled) setBusy(null);
          }
        },
      });
      google.accounts.id.renderButton(googleButton.current, {
        type: "standard",
        shape: "rectangular",
        theme: "outline",
        text: "continue_with",
        size: "large",
        width: Math.min(400, googleButton.current.clientWidth),
        logo_alignment: "left",
      });
    };

    void prepareGoogleButton().catch(() => {
      if (!cancelled) setError("Googleログインを読み込めませんでした。再読み込みするか、メールでログインしてください。");
    });
    return () => {
      cancelled = true;
    };
  }, [googleClientId, googleReady]);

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
      {googleClientId ? (
        <>
          <Script
            src="https://accounts.google.com/gsi/client"
            strategy="afterInteractive"
            onReady={() => setGoogleReady(true)}
            onError={() => setError("Googleログインを読み込めませんでした。再読み込みするか、メールでログインしてください。")}
          />
          <div
            ref={googleButton}
            aria-label="Googleで続ける"
            className={busy !== null ? "pointer-events-none min-h-11 opacity-50" : "min-h-11"}
          />
          <p className="text-xs text-muted">招待に参加する場合は、招待されたメールアドレスのGoogleアカウントを選んでください。</p>
        </>
      ) : null}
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
      <PasswordLogin disabled={busy!==null} onBusyChange={value=>setBusy(value?'password':null)}/>
      <p className="text-xs text-muted">共有端末で使う場合は、使い終わったらログアウトしてください。</p>
      {error ? (
        <p role="alert" className="text-action">
          {error}
        </p>
      ) : null}
    </div>
  );
}
