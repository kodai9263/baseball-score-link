import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { sessionOptions } from "./supabase";

function fixture() {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  // 外部へ送らない、署名のないテスト専用トークン。
  const token = encode({ alg: "HS256", typ: "JWT" }) + "." + encode({ exp, sub: "test-member" }) + ".test";
  const user = { id: "test-member", email: "member@example.test", aud: "authenticated", app_metadata: {}, user_metadata: {} };
  const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({
    access_token: token, refresh_token: "test-refresh-token", token_type: "bearer", expires_in: 3600, user,
  }), { status: 200, headers: { "Content-Type": "application/json" } }));
  const client = () => createClient("https://score.example.test", "test-public-key", {
    auth: { ...sessionOptions, storage },
    global: { fetch: fetchMock },
  });
  return { values, fetchMock, client };
}

describe("SDKによるログイン情報の保持", () => {
  it("別の起動でも保存済みログイン情報をネットワークなしで復元する", async () => {
    const f = fixture(); const first = f.client();
    const { error } = await first.auth.signInWithPassword({ email: "member@example.test", password: "test-only" });
    expect(error).toBeNull();
    await first.auth.stopAutoRefresh();
    f.fetchMock.mockClear();
    const next = f.client();
    try {
      const result = await next.auth.getSession();
      expect(result.error).toBeNull();
      expect(result.data.session?.user.id).toBe("test-member");
      expect(f.fetchMock).not.toHaveBeenCalled();
    } finally { await next.auth.stopAutoRefresh(); }
  });
  it("期限切れのアクセストークンをリフレッシュしてログインを維持する", async () => {
    const f = fixture(); const first = f.client();
    await first.auth.signInWithPassword({ email: "member@example.test", password: "test-only" });
    await first.auth.stopAutoRefresh();
    for (const [key, value] of f.values) {
      const saved = JSON.parse(value);
      saved.expires_at = Math.floor(Date.now() / 1000) - 60;
      f.values.set(key, JSON.stringify(saved));
    }
    f.fetchMock.mockClear();
    const next = f.client();
    try {
      const result = await next.auth.getSession();
      expect(result.error).toBeNull();
      expect(result.data.session?.user.id).toBe("test-member");
      expect(f.fetchMock).toHaveBeenCalled();
      expect(String(f.fetchMock.mock.calls[0]?.[0])).toContain("grant_type=refresh_token");
      expect(result.data.session?.expires_at).toBeGreaterThan(Math.floor(Date.now() / 1000));
    } finally { await next.auth.stopAutoRefresh(); }
  });
});
