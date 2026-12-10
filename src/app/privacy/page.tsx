import Link from 'next/link';
export const metadata={title:'プライバシーポリシー | スコア連携'};
export default function PrivacyPage(){return <main className="mx-auto max-w-3xl space-y-6 p-5 pb-16 leading-relaxed">
  <Link href="/" className="inline-block min-h-11 content-center underline">スコアに戻る</Link>
  <h1 className="text-2xl font-bold">プライバシーポリシー</h1><p>スコア連携 ／ 更新日：2026年12月11日</p>
  <section className="space-y-2"><h2 className="text-lg font-bold">運営者とお問い合わせ</h2><p>運営者：Kodai Yabe。個人情報の確認・訂正・削除に関するご相談は <a className="break-all underline" href="mailto:carpool.app.2026@gmail.com">carpool.app.2026@gmail.com</a> へお送りください。</p></section>
  <section className="space-y-2"><h2 className="text-lg font-bold">端末内だけで使う場合</h2><p>登録なしで入力したチーム・選手・試合・成績は、ブラウザまたはiPhoneアプリの保存領域に保管します。共有を選ぶまで、これらの記録をクラウドへ送信しません。端末やアプリの削除で失われる場合があるため、バックアップをご利用ください。</p></section>
  <section className="space-y-2"><h2 className="text-lg font-bold">ログイン・チーム共有で扱う情報</h2><p>メールアドレス、認証用ユーザーID、表示名、所属チーム、権限、招待先メール、共有した選手名・背番号・学年・試合・プレー・成績を扱います。ログイン、保存・同期、チーム内共有、権限管理、障害や不正利用への対応のために利用します。</p><p>チームに共有した記録は、そのチームの参加者が閲覧・書き出しできます。管理者と記録者は編集できます。選手や子どもの情報は本人・保護者など必要な方の了解を得て登録し、不要な個人情報は入力しないでください。</p></section>
  <section className="space-y-2"><h2 className="text-lg font-bold">購入情報</h2><p>定期購入の決済はAppleが行います。当アプリはカード番号を取得しません。契約確認・復元・返金対応・不正利用防止のため、Appleの取引ID、商品ID、契約状態、利用期限とチーム・購入者を関連付ける識別子をサーバーで扱います。</p></section>
  <section className="space-y-2"><h2 className="text-lg font-bold">利用するサービスと安全管理</h2><p>認証・共有データの保管にSupabase、Webサイト配信にVercel、iPhoneの購入処理にAppleを利用します。通信先ではIPアドレス、通信日時、端末・ブラウザ情報などが運用ログとして記録される場合があります。ログイン状態を保つため端末に認証情報を保存します。共有データは認証とチームごとの権限でアクセスを制御します。</p><p>配車アプリと認証基盤を共用していますが、スコアのチーム・記録は独立した権限で管理します。当アプリに広告配信・広告目的の追跡機能は設けていません。法令による場合を除き、記録を広告業者へ販売することはありません。</p></section>
  <section className="space-y-2"><h2 className="text-lg font-bold">保存・削除・解約</h2><p>共有記録は契約終了後も閲覧・バックアップのため保持します。アカウント削除はログイン後の「アカウント設定・削除」から行えます。自分だけのチームは記録ごと削除し、他の参加者がいるチームでは自分の登録を削除します。チームに残る選手情報の訂正・削除は管理者、または上記窓口へご相談ください。</p><p>配車など別サービスでも利用中の共通ログイン情報は、そのサービスのため保持します。スコアだけで利用している共通ログイン情報は削除します。購入履歴は返金対応・不正利用防止のため保持し、退会したスコア利用者との紐付けを外します。バックアップや運用ログはサービスの保管期間が終了するまで残る場合があります。</p><p>端末内記録と書き出し済みファイルはアカウント削除の対象外です。不要になった場合は端末側で削除してください。Appleの定期購入は別途Appleのサブスクリプション設定から解約してください。</p></section>
  <section className="space-y-2"><h2 className="text-lg font-bold">変更について</h2><p>機能や取り扱いを変更する場合は、このページを更新します。重要な変更はアプリ内などで案内します。</p></section>
  <Link href="/support" className="inline-block min-h-11 content-center underline">使い方・お問い合わせ</Link>
</main>;}
