# iPhoneアプリ公開準備

更新日：2026-12-10。App Storeへのアップロード・審査提出・公開はまだ行っていない。

月額500円のチームプランを実装中。課金の本番適用範囲・187件のテスト結果・残る公開条件は[課金公開準備](./billing-release.md)を参照。以下の170件のテストなどは課金追加前の記録。

## 構成と実装

- Capacitor 8.6.3（Node 22対応）で既存のスコア画面・集計処理をiOSアプリに同梱する。
- `npm run ios:sync` は静的書き出しとiOSプロジェクトへのコピーを行う。公開Webサイトを読み込む`server.url`は使わない。
- `npm run build` は通常のWebビルドを維持する。iOSビルドだけ`NEXT_PUBLIC_APP_TARGET=ios`を設定する。
- Bundle ID：`com.kodai.baseballscorelink`。Apple DeveloperのTeam `6F83KW7546`（Kodai Yabe）に登録済み。XcodeのDebug/Releaseにも同Teamを設定した。
- 表示名：スコア連携、バージョン：1.0.0、ビルド：1。初回はiPhone（iOS 16以上）を対象にする。
- Web版のSVGアイコンをiOS用の1024pxアイコンと起動画面に使用する。
- 端末保存・紙スコア・個人成績はWeb版と同じロジック。WebブラウザとiOSアプリの保存領域は別。移行はチーム共有かJSONバックアップを使う。
- iOSのバックアップ書き出しは`UIDocumentPickerViewController`で「ファイル」へ保存する。保存先選択のキャンセルを成功扱いにしない。
- iOSログイン画面はメールコード方式。GoogleのWeb用ログイン画面をWKWebView内に表示しない。送信先メールを固定してコード照合する。
- ログイン情報の更新・復元は既存のSupabase処理を利用する。ネイティブブリッジのログは無効化した。

## ビルド

```sh
npm ci --legacy-peer-deps
npm run ios:sync
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer xcodebuild \
  -project ios/App/App.xcodeproj -scheme App -configuration Debug \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath /tmp/baseball-score-ios-build CODE_SIGNING_ALLOWED=NO build
```

実機・配布用の署名は、Apple Developerの正しいTeamと登録済みBundle IDを設定してから行う。
署名なしビルド成功は、実機起動やTestFlight配信の証拠にはしない。

## 公開前の必須作業

1. **メールコード配信**：Supabaseの現在のMagic Linkテンプレート・新規登録確認テンプレートを確認し、必要な箇所へ`{{ .Token }}`を追加する。配車アプリと認証基盤を共有しているので、既存の`{{ .ConfirmationURL }}`とブランド・遷移条件を保持し、テンプレート全体を置き換えない。変更案を確認してから本番適用する。新規・既存ユーザーへの実メール到達、コード入力、再起動後のログイン維持は未確認。
2. **アカウント削除**：未実装。配車と共用の`auth.users`をそのまま削除すると他アプリへ影響するため、共用IDの利用状況・関連データを確認してスコア側の削除範囲を設計する。チームの最後の管理者・共同記録の扱いを含め、本人の削除操作と他アプリへの影響を検証する。ログアウトやチーム退出だけをアカウント削除と表示しない。
3. **プライバシー・サポート**：運営者情報、問い合わせ先、データ削除案内を確定し、アプリ内リンクと公開URLを用意する。メール、表示名、チーム・選手・試合記録、ユーザーIDを扱うため「データ収集なし」と申告しない。端末内のみの記録とクラウドに送る記録を分けて説明する。
4. **Apple登録**：App Store Connectへの本人ログイン、Bundle ID/Team確認、アプリレコード作成、署名、TestFlightアップロード。
5. **実機検証**：初回登録、機内モードで端末内保存→終了・再起動→成績、ホームバーとキーボード、縦横回転、バックアップの保存・キャンセル・復元、クラウドの権限・競合、メールコード認証を確認する。Web版のiPhone検証をネイティブ版の検証で代用しない。
6. **審査準備**：実機スクリーンショット、説明文、年齢区分、プライバシー回答、審査用ログイン方法を準備する。OTPが必要な共有機能を審査担当者が確認できる手段も必要。公開価格・課金機能はまだ設定していない。

## 検証記録

- 170テスト成功（メールコードの宛先・不正形式・期限切れ・セッションなし・送信失敗を含む）。
- lint成功。Next.js 16.5.1でWebビルド・iOS用静的書き出し成功。
- Xcode 27.2でiOSシミュレーター用の署名なしビルド成功。
- 実機向け（iphoneos / arm64）のReleaseビルドも署名なしで成功。ログは`/tmp/baseball-score-ios-release-build.log`。実機起動や配布可能な署名済み成果物の確認とは別。
- Next.js 16.5.1、sharp 0.35.6、source-map-js 1.3.0へ更新後、`npm audit --omit=dev`は指摘0件。開発用依存には別途指摘が残っている。
- 画面操作ツールからSimulatorを開けず、ネイティブ画面操作・実機保存は未確認。
- iOS用静的ファイルを`127.0.0.1:3003`で配信し、ブラウザでメールコード入力画面、端末内の確認用チーム作成、SK記録、保存通知、再読み込み後の1アウト・個人成績（1試合・1打数）の保持を確認。これはネイティブ実機の確認とは別。
- App Store Connectへログイン済み。専用Bundle IDの登録を一覧で確認。新規アプリフォームに「スコア連携」、iOS、日本語、SKU `baseball-score-link-ios`、専用Bundle IDを入力済み。「アクセス制限なし」の選択が自動承認レビューで拒否され、明示承認待ち。アプリレコードは未作成。
- Apple Development証明書の存在を確認。配布署名・アップロードは未実施。
- Supabase本番のMagic Link本文へ既存リンクを残して`{{ .Token }}`を追記した。
- 新規登録確認メールは、`.RedirectTo`がスコア本番URL（末尾スラッシュ有無）のときだけ専用案内とコードを表示し、それ以外では既存のCarpool本文を保持する。件名は共通の「メールアドレスの確認」に変更。保存後の再読み込みで反映確認。上記必須作業1のテンプレート設定は完了したが、実メール受信と認証は未確認。
- 読み取り調査で、配車の`Admin.supabaseUid`と引継ぎ先にも共用認証IDを使用していることを確認。スコア退会で認証IDを無条件に削除してはいけない。配車側の既存削除処理も認証IDを直接削除するため、双方向の影響を設計上の課題として残す。
- 課金追加前の段階ではDB変更は未実施だった。その後、課金用スキーマと検証用Edge Functionsを本番へ適用済み（詳細は`billing-release.md`）。課金制限は無効のまま。Web本番デプロイ、Git pushは未実施。問い合わせ先の共用可否も確認待ち。

## 公式資料

- [Capacitorの環境要件](https://capacitorjs.com/docs/v8/getting-started/environment-setup)
- [Supabaseのメールコード認証](https://supabase.com/docs/guides/auth/auth-email-passwordless)
- [Appleの審査ガイドライン](https://developer.apple.com/app-store/review/guidelines/)：4.2、4.8、5.1.1を公開前に再確認する。

## 2026-12-11の追加実装と検証

- アカウント削除、プライバシー・サポートページを実装。公開問い合わせ先は`carpool.app.2026@gmail.com`の共用についてユーザー承認済み。
- Supabase本番に`score_account_deletion`、`score_billing_test_teams`、`score_billing_owner_recovery`を適用。匿名から削除RPCを実行できないことを確認。
- アカウント削除は有効な本人セッションと確認内容を照合する。配車の`Admin.supabaseUid`・引継ぎ先、Storage所有を確認し、他サービス利用中の認証情報は保持する。単独チームは削除し、他の参加者がいるチームは管理者引継ぎ後に本人の登録だけを削除する。
- ローカルDBで単独・共有アカウントの削除、古いJWTの拒否、確認後の変更検知、購入者退会後の新しい課金担当者への切り替えを確認。共有・課金の既存SQLテストも成功。
- 本番ではトランザクション内に新規作成した検証用ユーザー・チームだけで削除処理を確認し、最後に全操作をROLLBACK。既存ユーザーは削除していない。
- ローカルブラウザで削除対象・確認入力・中止、プライバシー・サポートページ表示を確認。画面からの最終削除とiPhone実機操作は未確認。
- lint、型チェック、187テスト成功。本番依存のnpm auditは指摘0件。
- Turbopackはこの環境のポート制約で失敗。`npm run build -- --webpack`でWebビルド、`npm run ios:sync`で静的書き出し・同期は成功。
- Apple Development署名付きReleaseアーカイブ作成成功：`/tmp/score-ios-release-20261211.xcarchive`。App Store配布署名・アップロード・審査提出とは区別する。
- 掲載原稿は`docs/app-store-listing.md`。App Store Connectには未保存。
- ユーザーのログイン完了連絡後、操作中のChromeでApp Store Connectのアクセス画面を開き直したが、再度Appleのサインイン画面に遷移。ストア登録はまだ進められていない。
- App Store配布用IPAのローカル書き出し成功：`/tmp/score-app-store-export-20261211/App.ipa`。Bundle ID・バージョン1.0.0・ビルド1を確認。macOSでIPAを展開後、`codesign --verify --deep --strict`成功。Apple Distribution: Kodai Yabe署名と証明書チェーンを確認。アップロードは未実施。
