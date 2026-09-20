import { describe, expect, it, vi } from "vitest";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { observeAuthSession } from "./auth-session";

function source() {
  type Source = Parameters<typeof observeAuthSession>[0];
  type Result = Awaited<ReturnType<Source["getSession"]>>;
  let resolve!: (value: Result) => void;
  let reject!: (error: Error) => void;
  const pending = new Promise<Result>((yes, no) => { resolve = yes; reject = no; });
  let callback!: (event: AuthChangeEvent, session: Session | null) => void;
  const unsubscribe = vi.fn();
  const auth = {
    getSession: () => pending,
    onAuthStateChange: (listener: typeof callback) => {
      callback = listener;
      return { data: { subscription: { unsubscribe } } };
    },
  } as unknown as Source;
  return { auth, resolve, reject, unsubscribe, emit: (event: AuthChangeEvent, session: Session | null) => callback(event, session) };
}
const session = { user: { id: "member-1" } } as Session;

describe("ログイン状態の復元", () => {
  it("保存済みセッションを復元する", async () => {
    const s = source(); const apply = vi.fn(); const failed = vi.fn();
    observeAuthSession(s.auth, apply, failed);
    s.resolve({ data: { session }, error: null });
    await Promise.resolve();
    expect(apply).toHaveBeenCalledWith(session);
    expect(failed).not.toHaveBeenCalled();
  });
  it("復元中のログインを古い未ログイン結果で戻さない", async () => {
    const s = source(); const apply = vi.fn();
    observeAuthSession(s.auth, apply, vi.fn());
    s.emit("SIGNED_IN", session);
    s.resolve({ data: { session: null }, error: null });
    await Promise.resolve();
    expect(apply.mock.calls).toEqual([[session, "SIGNED_IN"]]);
  });
  it("復元中のログアウトを古いセッションで戻さない", async () => {
    const s = source(); const apply = vi.fn();
    observeAuthSession(s.auth, apply, vi.fn());
    s.emit("SIGNED_OUT", null);
    s.resolve({ data: { session }, error: null });
    await Promise.resolve();
    expect(apply.mock.calls).toEqual([[null, "SIGNED_OUT"]]);
  });
  it("初期イベントが空でも通信失敗を未ログインとして扱わない", async () => {
    const s = source(); const apply = vi.fn(); const failed = vi.fn();
    observeAuthSession(s.auth, apply, failed);
    s.emit("INITIAL_SESSION", null);
    s.reject(new Error("network failed"));
    await Promise.resolve(); await Promise.resolve();
    expect(apply).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledOnce();
  });
  it("破棄後の復元結果を無視し、認証イベントの購読を解除する", async () => {
    const s = source(); const apply = vi.fn();
    const stop = observeAuthSession(s.auth, apply, vi.fn());
    stop();
    s.resolve({ data: { session }, error: null });
    s.emit("SIGNED_IN", session);
    await Promise.resolve();
    expect(apply).not.toHaveBeenCalled();
    expect(s.unsubscribe).toHaveBeenCalledOnce();
  });
});
