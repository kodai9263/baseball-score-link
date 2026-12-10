import Link from 'next/link';
export const metadata={title:'使い方・お問い合わせ | スコア連携'};
export default function SupportPage(){return <main className="mx-auto max-w-3xl space-y-6 p-5 pb-16 leading-relaxed">
  <Link href="/" className="inline-block min-h-11 content-center underline">スコアに戻る</Link><h1 className="text-2xl font-bold">使い方・お問い合わせ</h1>
  <section className="space-y-2"><h2 className="text-lg font-bold">登録なしでスコアをつける</h2><p>開始画面の「登録せずに始める」または「端末内で使う」から、チーム・選手・試合を登録できます。記録、紙スコア、通算・学年別・期間別の成績、バックアップは無料です。</p></section>
  <section className="space-y-2"><h2 className="text-lg font-bold">チームで共有する</h2><p>ログインしてチームを作成し、管理者が招待コードを発行します。招待された方は同じメールアドレスでログインして参加してください。iPhoneとWebで同じアカウント・チームを選ぶと共有記録を開けます。</p><p>チームプランは月額500円（税込）で、管理者1人の契約が1チーム全員に適用されます。購入画面に表示される価格をご確認ください。販売準備中は購入できません。</p></section>
  <section className="space-y-2"><h2 className="text-lg font-bold">購入の復元・解約</h2><p>購入時と同じApple Account、スコアのログインアカウント、チームを選び、iPhoneアプリで「購入を復元」を押してください。支払い後に反映されない場合は、追加購入せず復元をお試しください。</p><p>解約は「契約を管理・解約」またはiPhoneの設定 → Apple Account → サブスクリプションから行います。解約後も利用期限まで利用できます。アプリやアカウントを削除するだけでは解約されません。</p></section>
  <section className="space-y-2"><h2 className="text-lg font-bold">保存とバックアップ</h2><p>保存結果は「端末に保存済み」「チームに保存済み」の表示で確認できます。未保存や通信エラーが表示された場合は、完了するまで画面を閉じずに内容を確認してください。「データのバックアップ・復元」からファイルへ書き出せます。</p></section>
  <section className="space-y-2"><h2 className="text-lg font-bold">アカウント削除</h2><p>ログイン後の「アカウント設定・削除」から削除対象を確認できます。他の参加者がいるチームで最後の管理者の場合は、「チームへの招待・権限管理」で別の参加者を管理者に変更してください。削除した記録は元に戻せません。</p></section>
  <section className="space-y-2"><h2 className="text-lg font-bold">お問い合わせ</h2><p>運営者：Kodai Yabe</p><a className="inline-block min-h-11 break-all content-center underline" href="mailto:carpool.app.2026@gmail.com?subject=スコア連携のお問い合わせ">carpool.app.2026@gmail.com</a><p>「スコア連携」と明記し、起きたこと、操作手順、端末・OS、発生日時をお知らせください。パスワードや確認コード、不要な選手の個人情報は送らないでください。</p></section>
  <Link href="/privacy" className="inline-block min-h-11 content-center underline">プライバシーポリシー</Link>
</main>;}
