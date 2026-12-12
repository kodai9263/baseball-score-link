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

既存のテスト専用DBに対し、初回は`tests/bootstrap.sql`、基礎スキーマ、課金SQLの順で準備する。`service_role`のテスト用ロールも必要。以降は`billing-isolation.sql`、`billing-hardening.sql`、`billing-schema-access.sql`、`tests/account-bootstrap.sql`、`account-deletion.sql`、`billing-test-teams.sql`、`billing-owner-recovery.sql`を順に適用する。

`tests/team_cloud.sql`、`tests/billing.sql`、`tests/account-deletion.sql`はいずれもトランザクションをROLLBACKする。`tests/account-bootstrap.sql`は配車と認証の最小構成を再現するためのローカル専用SQLであり、本番に適用しない。

## Apple商品登録（2026-12-11）

- アプリApple ID：`6845943422`。サブスクリプショングループID：`22691315`。グループ参照名：スコア連携 チームプラン、日本語表示名：チームプラン。
- 商品Apple ID：`6845945427`。製品ID：`com.kodai.baseballscorelink.team.monthly`、1か月自動更新。
- 日本の価格500円を保存し、商品の配信地域を日本だけに設定。表示名「チームプラン（月額）」、説明「1チームのスコアを共有・共同編集・端末間同期。管理者1名の購入でメンバーも利用できます。」を保存。
- 本番・SandboxのApp Storeサーバ通知URLを、どちらも`https://wfdwvvdyukczellzdakl.supabase.co/functions/v1/score-apple-notifications`へ保存。
- Appleの購入検証キー・Issuer ID・Key ID、サーバー秘密情報は未設定。Sandbox許可トークン、専用テストチームも未設定。課金制限を全体有効化していない。
- ストリームライン購入はデフォルトのオンのまま。オフへの変更は、必要なStoreKit APIを含む**承認済み**バイナリが未確認として自動承認チェックに拒否された。キャンセル済み。`PurchaseIntent`は現行Swiftに未実装。外部購入を扱うプロモーション、再獲得オファー、条件付き価格、オファーコードは設定していない。将来これらを使う場合は、購入意図を受け取り、ログイン・対象チーム確認後に購入する導線を実装・検証し、承認済みビルドで設定を再確認する。
- Apple商品画面のマルチシート購入は既定の許可状態を確認したが、未変更。現行の1購入者・1チームへの紐付けと整合する購入オプションを、販売開始前に確認する。
- 商品の審査スクリーンショットと実機Sandbox購入・復元・更新・失効の確認は未完了。商品登録だけを販売開始・購入検証完了とは扱わない。
- アプリ内購入キー一覧を確認し、既存は配車用の1件だけ。スコア用`Score Link Purchase Server`の生成フォームまで準備。認証情報の生成・ダウンロードは本人操作待ちで、サーバー秘密情報には未設定。配車用キーは変更していない。

## サーバー設定（2026-12-12）

- Apple画面で`Score Link Purchase Server`の生成と本人によるダウンロードを確認。Key IDは`8VBKQD2M2A`、Issuer IDは`f57e327d-83e8-418b-b07c-98b3e9823d1f`。秘密キーの本文は取得・表示していない。
- 共用Supabaseプロジェクト`wfdwvvdyukczellzdakl`のEdge Function Secretsへ、`SCORE_APPLE_APP_ID=6845943422`、`SCORE_APPLE_GROUP_ID=22691315`、上記Key ID・Issuer ID、`SCORE_APPLE_ENVIRONMENT=Production`、`SCORE_APPLE_ENABLED=false`の6項目を保存し一覧反映を確認。
- `SCORE_APPLE_PRIVATE_KEY`は名前だけ入力した状態で本人の貼り付け・保存待ち。購入検証は無効のまま。Sandbox許可トークンと専用テストチームは未設定。
- 本番DBの読み取り確認で全体の課金制限`false`、テスト対象チーム0件、Apple契約0件。実購入・復元・通知検証前に販売開始や全体課金制限を有効にしない。

## 購入・復元の実機確認準備（2026-12-12 14:37 JST）

- 専用チーム「購入・復元確認用 2026-12-12」（`02ce96c4-3e12-434c-8590-5772e6f3f845`）を作成し、この1チームだけ`billing_test_teams`へ登録。全体の`enforced=false`を保持。
- 上記チームの課金アカウントだけをSandbox許可対象に設定し、`SCORE_APPLE_ENABLED=true`を保存。環境はProductionのまま。実購入や契約の付与はまだ行っていない。
- 本人が`SCORE_APPLE_PRIVATE_KEY`を保存したことは確認したが、事前リクエストが503。秘密値を出さない診断を追加し、本番ログで`private_key_format`を確認。PKCS8 PEM本文として不正な形式のため、本人による再入力待ち。保存成功は鍵の有効性を意味しない。
- 診断を`score-apple-notifications` v6（JWTなし）・`score-apple-verify` v5（JWT必須）へ反映。エラー分類だけを出し、秘密値・例外本文・取引情報をログに出さない。署名・鍵・購入者の検証は保持。
- 鍵の形式・P-256曲線・壊れた鍵の拒否・安全なログを含む関連17テストとlint成功。実購入、復元、サーバー反映、通知の正常処理は未確認。

### 同日14:45 JSTの再確認

- 本人の再保存（05:40:13 UTC）を確認したが、事前チェックは503のまま。固定分類を追加し、最新ログの`missing_begin_marker`でPEM開始行が保存値に含まれていないことを確認。秘密値そのものは取得・表示していない。
- ダウンロード済みのスコア用p8ファイルをローカルでプログラム検証し、P-256秘密キーとして解析可能と確認。キー本文やハッシュは出力せず、検証の真偽だけを出力した。ファイルの破損ではなく、設定へのコピー範囲を修正する必要がある。
- 診断版は通知v8・購入検証v7。関連17テストとTypeScriptチェック成功。iPhoneへログインコードを再送したが、本人入力待ち。購入・復元は未実行のまま。

### 同日16:49 JSTの鍵設定・互換性修正

- 05:47:51 UTCの再保存値は、ダウンロード済みの正しいP-256キーと一致することをハッシュの真偽だけで確認。コピー範囲の不備は解消した。
- 次に本番Edge RuntimeのNode互換暗号APIで鍵の曲線詳細・JWK exportの互換性問題が判明。標準Web Cryptoの`importKey('pkcs8', ..., {name:'ECDSA', namedCurve:'P-256'}, false, ['sign'])`で検証する方式へ修正。異なる曲線・RSA・破損した鍵は引き続き拒否し、秘密キーは出力しない。
- 設定取得を非同期に変更し、購入・通知の両経路が検証完了を待つよう修正。通知v11・購入検証v10へ反映。鍵読み込みで503だった同じ不正JWSが400になり、Apple SDKの署名検証による拒否まで進むことを本番で確認。正常なApple署名・実取引の検証完了とは区別する。
- Vitest全193件・18ファイル、lint、TypeScriptチェック成功。
- 本人がログインしたのはSafari版と確認。TestFlight版へ16:48 JSTにコードを再送し、アプリ内での本人ログイン待ち。購入・復元・契約反映は未実行。

### 署名検証の実行環境分離（同日17:00 JST）

- Apple Sandboxの`requestTestNotification`で正規TEST通知を発行。同じ通知がローカルNode.jsのApple SDKでは成功し、Edge Runtimeでは証明書チェーン処理で失敗することを確認。偽署名の拒否だけではこの互換性問題を検出できなかった。
- `src/pages/api/apple-signed-data.ts`で署名検証だけをVercelのNode.js上のApple公式SDKへ移動。Appleルート証明書・オンライン失効確認・アプリID・環境の検証を保持。秘密キーやDB権限をこのAPIへ渡さない。
- Supabase側の`apple-clients.ts`は固定のHTTPS検証URLだけを使用し、リダイレクトを拒否。Apple APIの認証JWTは標準Web CryptoでES256署名し、秘密キーをSupabaseから移動しない。購入者・商品・チーム・現在の契約状態・DB反映の制御は従来のEdge Functionに保持。
- 197テスト・19ファイル、lint・TypeScriptチェック、iOS静的ビルド成功。ローカルAPIでAppleの正規TEST通知200、同じ通知の別環境指定400、偽署名400を確認。Web Crypto認証でApple Sandboxの存在しない取引への照会は4000006（無効な取引ID）を返した。
- Web反映後に正規TEST通知のサーバー間受理を確認してから実購入へ進む。本人からTestFlightログイン完了の返信を受領したが、実機画面と購入・復元はこれから確認。

### 本番の通知成功・ログインメールの確認（同日17:09 JST）

- コミット`56502b6`をmainへpushし、Vercel本番の`/api/apple-signed-data`で正規TEST通知200を確認。Edge Function通知v14・購入検証v11へ反映。
- Edge Function経由で正規Apple通知200・偽署名400を確認。さらにAppleへ新しいSandbox TEST通知を要求し、Appleの`getTestNotificationStatus`が`SUCCESS`を返すことを確認（attemptDate `1797062944104`）。正規署名・オンライン証明書検証・Appleからの実配送まで成功。
- 本人からログインメール未着の申告。SupabaseのOTP送信は16:48・16:58とも200。Gmailの正しい宛先アカウントで、件名「Your Magic Link」、差出人「Carpool」のメール4件が迷惑メールに入っていることを確認。最新16:58のメールを開いて、コードは本人入力へ引き渡した。共用SMTP・テンプレートは変更していない。
- 実購入・復元・契約のDB反映は引き続き未実行。TEST通知成功を購入成功として扱わない。

### 実購入で判明した公開前API制限（2026-12-13 07:12 JST）

- TestFlight版で管理者のログインと専用テストチームの選択を確認。Apple購入シートに「テスト用」「請求は発生しません」と表示され、本人のApple認証後「購入手続きが完了しました」を確認した。アプリの契約反映は503で失敗し、DBの契約行は0件だった。追加購入は行っていない。
- 安全な診断（環境・処理分類・HTTPステータス・数値エラーコードのみ）を追加。復元操作で`Production transaction 401 no_code`を確認。同じキーを使ったローカルの公式SDKでもProductionは401、Sandboxは存在しない取引に4040010を返し、公開前のProduction API制限と一致した。Apple公式回答: https://developer.apple.com/forums/thread/806452
- `apple-verification.ts`を修正し、明示的にSandboxを許可したアカウントだけ、Productionの401でもSandboxを再照会する。Apple署名・環境・商品・購入所有者・現在の状態の検証は維持。未許可アカウントの401、別所有者の購入の拒否を回帰テストへ追加。
- 購入検証v13へ修正を反映。通知v15は診断ログ追加のみ。全201テスト・19ファイル、lint、TypeScriptチェック成功。
- 修正後の「購入を復元」を開始したが、Appleが再度パスワードを要求。07:12時点で本人入力待ち。修正後の復元成功・DB反映・チーム保存は未確認。全体の課金制限や一般販売は有効にしていない。

### 実購入の反映・共有保存成功（2026-12-13 07:39 JST）

- 本人の再認証後の復元は503。Appleの実SUBSCRIBED通知を取得し、同じ購入・通知検証コードで正規署名とSandboxのactive契約を確認できた。通知エンドポイントの再処理では`SAVE_FAILED`となり、PostgreSQLログは`permission denied for schema public`だった。
- `service_role`は購入反映RPCのEXECUTEを持っていたが、`public`スキーマのUSAGEが欠けていた。`billing-schema-access.sql`を追加し、本番へ`score_billing_service_schema_access`として適用。一般ユーザーと匿名ユーザーの購入反映RPCの実行権限は引き続きfalse。スコアの課金テーブルへの直接権限は追加していない。
- 一時PostgreSQLで暗黙のPUBLIC権限を外して同じ条件を再現し、修正適用後のチーム共有・課金（所有者、期限切れ、返金、再送）・退会のSQLテストが全て成功。一時サーバーは停止済み。
- 正規のApple SUBSCRIBED通知を既存の通知処理へ再送して200/receivedを確認。DBはSandbox・activeの1契約、専用テストチームの有効判定true、期限は2026-12-14 07:00:54 JST。全体の課金制限はfalseのまま。
- 実機TestFlightとWebの両方で「チームプラン 利用中」「利用期限：2026/12/14」を確認。Webで確認用の9選手・1試合とレフト前ヒット1件を保存し、再読み込み後に専用チームを再選択して記録の維持を確認。DBはrevision=2、選手18人（相手の仮名9人を含む）、試合1件。
- 残る実機確認：修正後の「購入を復元」の成功表示。iPhoneミラーリングの読み取りは可能だがクリックが`noWindowsAvailable`で失敗するため、本人操作を依頼中。実機に残る赤字は修正前の失敗表示で、復元成功とは扱わない。
- セキュリティ診断は課金表の意図的な直接アクセス禁止、本人・所属確認付きSECURITY DEFINER RPC、および既存の漏えいパスワード保護未有効の指摘。今回の権限付与で一般ユーザーの購入反映権限が増えていないことを実DBで確認した。

### 復元のサーバー成功と実機表示の修正（2026-12-13 07:50 JST）

- 本人から赤字が残るスクリーンショットを受領。07:43:39 JSTの`score-apple-verify`は200で、DBの契約も同時刻に更新されactiveを維持していた。実機では赤字が残るため、復元の画面表示まで正常とは判断しない。
- `TeamBilling`の自動再確認経路は成功しても以前のエラーを消していなかった。再確認成功時にエラーを消し、確認済みメッセージを表示するよう修正。
- サーバー検証後のStoreKit取引完了処理と購入検証の失敗を分離。端末側の完了処理だけが失敗した場合は「購入情報を確認しました。端末側の同期は次回起動時に再試行します。」とし、unfinishedからの再試行を保持。今回の実機エラーが取引完了処理に由来するかは未確定。
- Appleからの復元情報取得失敗にも専用の案内を追加。複数・重複取引の検証と成功表示を共通化し、サーバー拒否時に成功扱いしない回帰テストを追加。
- 全204テスト・19ファイル、lint、型チェック、iOS静的ビルド・同期、署名付きRelease archive成功。1.0.0（2）を作成し、TestFlightアップロード中。実機インストール後の表示確認は未完了。
- 同日07:51 JSTにアップロード成功。ビルドID`da3af202-f5ab-49c7-ae5f-3f0fd72fd847`。承認済みの同じ暗号化申告を保存し、「スコア連携 本人確認」にビルド2を追加。「1人のテスター・2個のビルド」、1.0.0（2）の「テスト中」を確認。修正版は本人のTestFlightへ配布済み。実機更新・復元の成功表示は本人操作待ち。

### 本人による復元成功の確認（2026-12-13 08:05 JST）

- 修正版への更新・復元を案内した後、本人から「購入情報を確認しました。」と表示された実機スクリーンショットを受領。赤字の失敗案内は消えており、利用期限2026/12/14と購入復元ボタンが確認できる。
- 実DBでも08:04:11 JSTに契約が更新され、Sandbox・active・確認用チームの有効判定trueを確認。テスト購入、契約のサーバー反映、iPhone/Webでの利用中表示、共有保存・再読み込み、復元の成功表示まで確認済み。
- App Store Connectのバージョン1.0.0は引き続き「提出準備中」。ビルド未選択、審査用ユーザー名・パスワード・連絡先欄は未入力。掲載画像、App Privacy等の審査項目、審査用ログイン手段を整える必要があり、審査提出・一般公開は未実施。
