# 月額チームプランの公開準備

更新日：2026-12-10。実装・一部の本番サーバー準備まで。App Storeでの販売・審査提出・公開は未実施。

## 承認済みの仕様

- 月額500円（税込）。管理者1人の契約で1チームを共有し、参加者の個別購入は不要。
- 端末内の記録、紙スコア、選手成績、バックアップは無料。
- iPhoneのApp Store課金で購入・復元・契約管理。同じチームをWebからも利用できる。
- 契約終了後も共有済み記録の閲覧・バックアップを残し、共有保存と新しい招待を停止する。

## 実装

- StoreKit 2のネイティブブリッジ：`ios/App/App/ScoreViewController.swift`。
- 購入・復元画面：`src/components/account/TeamBilling.tsx`、`src/lib/team-plan.ts`。
- Apple公式`@apple/app-store-server-library` 3.1.0で署名と現在の契約状態を検証する。商品・Bundle ID・サブスクリプショングループ・環境・購入アカウントを照合する。
- サーバー検証とDB反映が成功してからStoreKitの取引を完了する。クライアントの申告だけで編集権限を与えない。
- 返金後に古い購入を再送してもAppleの最新状態を確認する。DBも署名時刻の古い状態への巻き戻しを拒否する。
- 課金情報は`score_private`に隔離。購入反映RPCは`service_role`専用。本人・チーム・管理者権限を確認する。
- チームや共用認証IDの削除によって他アプリの処理を妨げないよう、課金アカウントの参照は`ON DELETE SET NULL`。これは退会機能全体の完成を意味しない。

## 本番に適用済みの範囲

Supabaseの共用プロジェクト`wfdwvvdyukczellzdakl`に以下を順番に適用済み。初期SQLを再実行しない。

1. `supabase/billing.sql`（`score_team_billing`）
2. `supabase/billing-isolation.sql`（`score_billing_account_isolation`）
3. `supabase/billing-hardening.sql`（`score_billing_identity_and_refund_guards`）

Edge Functions `score-apple-verify`、`score-apple-notifications`はv1をデプロイ済み。
本番の`score_private.billing_settings.enforced`は**false**。既存利用者の共有保存は止めていない。Appleの販売設定・秘密情報は未登録で、販売はまだできない。
Webフロントエンドの本番デプロイ・Git pushは未実施。

## Apple側で必要な設定

- Bundle ID：`com.kodai.baseballscorelink`
- 商品ID：`com.kodai.baseballscorelink.team.monthly`
- 自動更新サブスクリプション：1か月、日本の価格500円。App Storeの実表示価格を確認する。
- App Storeアプリレコード、サブスクリプショングループ、商品メタデータ、審査スクリーンショットを作成する。
- 通知URL：`https://wfdwvvdyukczellzdakl.supabase.co/functions/v1/score-apple-notifications`
- 必要なサーバー環境変数：`SCORE_APPLE_ENABLED`、`SCORE_APPLE_APP_ID`、`SCORE_APPLE_GROUP_ID`、`SCORE_APPLE_KEY_ID`、`SCORE_APPLE_ISSUER_ID`、`SCORE_APPLE_PRIVATE_KEY`。
- `SCORE_APPLE_ENVIRONMENT`の本番値は`Production`。Sandbox利用は`SCORE_APPLE_SANDBOX_TOKENS`の指定アカウントだけに限定する。
- 秘密鍵はチャット・ソース・ログに出さず、秘密情報の保管先に設定する。

## 検証済み

- Vitest：187件・17ファイル成功。別アプリの商品、別環境・グループ・所有者、無効署名、不正な日付、返金済み取引、Apple API失敗を含む。
- lint、TypeScriptチェック成功。
- iOS静的書き出しとCapacitor同期成功。
- StoreKit追加後の実機向けRelease署名なしビルド成功（`/tmp/score-ios-billing-native.log`）。
- PostgreSQLで`supabase/tests/billing.sql`と既存`supabase/tests/team_cloud.sql`成功。未契約、期限切れ、猶予期間、返金、権限、古い通知の再送を検証。
- 本番で匿名の購入検証要求は401、不正署名の通知は400。匿名RPC実行不可、認証済み一般ユーザーから購入反映RPC実行不可を確認。
- ローカル実DBを使うブラウザ検証で、確認用チームと9人の選手・試合の保存と再読み込みを確認。
- 同じローカルチームで、未契約時の閲覧専用、有効契約時の編集復帰、期限経過後の編集停止を確認。閲覧専用でもメンバー・成績画面を開ける。
- ブラウザ検証の契約はローカル専用のテストデータ。Appleの実購入・Sandbox購入を検証した証拠にはしない。

## 公開前に残る作業

1. Appleの再ログイン、アプリ・商品登録とサーバー設定。App Store Connectの新規アプリ作成は、アクセス範囲の確認待ち。
2. 実機/TestFlightで購入、復元、再起動、別アカウント・別チーム拒否、期限切れ・返金通知を検証する。
3. 課金制限の有効化と販売開始を分離して検証できる運用を決める。現在の購入ボタンは課金制限無効時に停止するため、本番既存チームへ影響させずにSandbox確認できる設定が必要。
4. 最初に購入準備をした管理者が課金担当として固定される。キャンセル後に別管理者へ交代する運用は未実装。購入待ち取引の流用や二重購入を防ぐ条件を決めて対応する。
5. プライバシー・サポートページと、共用認証基盤に配慮したアカウント削除を実装する。現在の`/privacy/`リンクは未実装のため、このまま公開しない。
6. 開発用依存関係の監査指摘が残る。実機認証、ネイティブバックアップ、署名・配布、審査情報は`docs/ios-release.md`も確認する。
7. 必要な検証後にコミット・push・Web反映、署名済みビルドのアップロード・審査提出を行う。Appleの審査通過と一般公開は別途確認する。

## 2026-12-11の更新

- 本番適用を追加：`supabase/account-deletion.sql`、`supabase/billing-test-teams.sql`、`supabase/billing-owner-recovery.sql`。
- `score_private.billing_test_teams`に登録したチームだけ課金制限を先行適用できる。現在は0件、全体の`enforced=false`。指定チームだけ制限されるSQLテスト成功。
- 退会済み課金担当者の契約が終了した場合、新管理者には新しい購入識別子を発行する。旧識別子を再利用しない。購入キャンセル後の生存アカウント間の課金担当者変更はサポート対応とし、購入前の画面で案内する。
- `/privacy/`と`/support/`を実装し画面確認済み。問い合わせ先はユーザー承認済み。
- アカウント削除の実装・サーバー適用と権限・共用認証の保護テストが完了。実機での購入・復元、実メールコード認証とストアの商品登録は未完了。
- App Store掲載・審査用原稿：`docs/app-store-listing.md`。

## ローカルDBの再現手順

既存のテスト専用DBに対し、初回は`tests/bootstrap.sql`、基礎スキーマ、課金SQLの順で準備する。`service_role`のテスト用ロールも必要。以降は`billing-isolation.sql`、`billing-hardening.sql`、`tests/account-bootstrap.sql`、`account-deletion.sql`、`billing-test-teams.sql`、`billing-owner-recovery.sql`を順に適用する。

`tests/team_cloud.sql`、`tests/billing.sql`、`tests/account-deletion.sql`はいずれもトランザクションをROLLBACKする。`tests/account-bootstrap.sql`は配車と認証の最小構成を再現するためのローカル専用SQLであり、本番に適用しない。
