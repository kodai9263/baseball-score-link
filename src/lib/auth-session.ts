import type { AuthChangeEvent, Session, SupabaseClient } from "@supabase/supabase-js";

type SessionSource = Pick<SupabaseClient["auth"], "getSession" | "onAuthStateChange">;

// 認証中の変更を優先し、古い復元結果でログイン・ログアウト状態を戻さない。
export function observeAuthSession(
  auth: SessionSource,
  onSession: (session: Session | null, event?: AuthChangeEvent) => void,
  onFailure: () => void,
) {
  let live = true;
  let changed = false;
  const { data } = auth.onAuthStateChange((event, session) => {
    if (!live || (event === "INITIAL_SESSION" && !session)) return;
    changed = true;
    onSession(session, event);
  });
  void auth.getSession().then(({ data, error }) => {
    if (!live || changed) return;
    if (error) onFailure();
    else onSession(data.session);
  }).catch(() => {
    if (live && !changed) onFailure();
  });
  return () => {
    live = false;
    data.subscription.unsubscribe();
  };
}
