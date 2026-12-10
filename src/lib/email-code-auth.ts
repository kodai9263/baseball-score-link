import type { SupabaseClient } from "@supabase/supabase-js";

type EmailAuth = Pick<SupabaseClient["auth"], "signInWithOtp" | "verifyOtp">;

export async function requestEmailCode(auth: EmailAuth, email: string) {
  const address = email.trim();
  const { error } = await auth.signInWithOtp({ email: address, options: {
    shouldCreateUser: true,
    // 共用のメールテンプレートにはWeb用リンクも残す。アプリではコードを入力する。
    emailRedirectTo: "https://baseball-score-link.vercel.app/",
  } });
  if (error) throw error;
  return address;
}

export async function confirmEmailCode(auth: EmailAuth, email: string, value: string) {
  const token = value.replace(/\s/g, "");
  if (!/^\d{6,10}$/.test(token)) throw new Error("メールに届いた数字のコードを入力してください。");
  const { data, error } = await auth.verifyOtp({ email, token, type: "email" });
  if (error || !data.session) throw new Error("コードが正しくないか、有効期限が切れています。メールを確認するか再送してください。");
}
