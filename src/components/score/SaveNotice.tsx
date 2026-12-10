"use client";

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { localStorageLabel } from "@/lib/native-platform";

/** 保存成功の応答を受けた操作だけに表示する。 */
export function SaveNotice({ cloud }: { cloud: boolean }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 4500);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;
  return (
    <div className="pointer-events-none fixed inset-x-4 top-[calc(env(safe-area-inset-top,0px)+1rem)] z-50 mx-auto flex max-w-sm items-center gap-3 rounded-card border border-primary bg-primary-dark p-4 text-white shadow-raised" role="status" aria-live="polite" aria-atomic="true">
      <CheckCircle2 size={28} className="shrink-0" aria-hidden="true" />
      <div>
        <p className="text-lg font-bold">保存しました</p>
        <p className="text-sm">{cloud ? "チームの記録に反映しました" : `${localStorageLabel}に記録を保存しました`}</p>
      </div>
    </div>
  );
}
