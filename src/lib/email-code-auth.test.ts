import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { confirmEmailCode, requestEmailCode } from "./email-code-auth";

function mockAuth() {
  const send = vi.fn().mockResolvedValue({ error: null });
  const verify = vi.fn().mockResolvedValue({ data: { session: { user: { id: "member" } } }, error: null });
  return { send, verify, auth: { signInWithOtp: send, verifyOtp: verify } as unknown as SupabaseClient["auth"] };
}

describe("iPhoneのメールコード認証", () => {
  it("送信した宛先を返し、アプリ内のURLをメールへ渡さない", async () => {
    const { auth, send } = mockAuth();
    expect(await requestEmailCode(auth, " member@example.com ")).toBe("member@example.com");
    expect(send).toHaveBeenCalledWith({ email: "member@example.com", options: {
      shouldCreateUser: true, emailRedirectTo: "https://baseball-score-link.vercel.app/",
    } });
  });
  it("送信に失敗したら宛先確認済みと扱わない", async () => {
    const { auth, send } = mockAuth();
    send.mockResolvedValue({ error: new Error("offline") });
    await expect(requestEmailCode(auth, "member@example.com")).rejects.toThrow("offline");
  });
  it("受信したコードと送信先を照合する", async () => {
    const { auth, verify } = mockAuth();
    await confirmEmailCode(auth, "member@example.com", "123 456");
    expect(verify).toHaveBeenCalledWith({ email: "member@example.com", token: "123456", type: "email" });
  });
  it("不正形式のコードは認証サービスへ送らない", async () => {
    const { auth, verify } = mockAuth();
    await expect(confirmEmailCode(auth, "member@example.com", "abc123")).rejects.toThrow("数字");
    expect(verify).not.toHaveBeenCalled();
  });
  it("期限切れ・セッションなしをログイン成功と扱わない", async () => {
    const { auth, verify } = mockAuth();
    verify.mockResolvedValue({ data: { session: null }, error: null });
    await expect(confirmEmailCode(auth, "member@example.com", "123456")).rejects.toThrow("有効期限");
    verify.mockResolvedValue({ data: { session: null }, error: new Error("expired") });
    await expect(confirmEmailCode(auth, "member@example.com", "123456")).rejects.toThrow("有効期限");
  });
});
