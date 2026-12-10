import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "スコア連携アプリ",
  description: "少年野球チーム向けのスコア入力・ライブ共有・紙スコア清書アプリ"
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // 画面下の固定操作バーで safe-area-inset を使うために必要
  viewportFit: "cover",
  themeColor: "#173f2a"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja">
      <body>{children}<footer data-account-panel className="mx-auto flex max-w-3xl flex-wrap gap-5 p-5 pb-24 text-sm text-muted print:hidden"><a className="min-h-11 content-center underline" href="/privacy/">プライバシーポリシー</a><a className="min-h-11 content-center underline" href="/support/">使い方・お問い合わせ</a></footer></body>
    </html>
  );
}
