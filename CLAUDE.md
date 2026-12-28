# Claude Code 設定

## ドキュメントの読み方（最初に読むこと）

`docs/` 配下には「現行の正（正本）」と「作成時点のスナップショット」が混在しています。
**作業ルールや仕様を探す前に [docs/README.md](docs/README.md) を読み、どれを根拠にしてよいかを確認してください。**

- 現行の根拠にしてよいのは正本（`docs/` 直下と `docs/reference/`）だけです
- `docs/old/` は実装当時の設計メモです。記述と実装が食い違ったら**実装が正**です
- 新しく書く設計ドキュメントは `docs/old/` に置きます

## アプリケーション概要

政治家・政治団体が会計データを透明に公開し、市民が政治資金の流れを理解しやすくするためのWebアプリケーションです。クラウド会計ソフト（MFクラウド・freee等）から取得したデータを可視化し、政治資金報告書の作成も支援します。

- webapp（公開用フロントエンド）は既に稼働中
- admin（管理画面）では政治資金報告書XML生成機能を開発中
- 技術スタック: Next.js 16 (App Router) / Prisma / Supabase (PostgreSQL) / Vercel / pnpm
- 詳細は [README.md](README.md) を参照

## コード構成

webapp / admin ともに Bounded Context パターンとレイヤードアーキテクチャに基づく設計を採用しています。

```
{webapp,admin}/src/
├── app/          # App Router に基づくルーティング、API エンドポイント
├── client/
│   ├── components/  # Reactコンポーネント
│   └── lib/         # クライアントで動作するヘルパーなど
├── server/contexts/
│   └── {コンテキスト名}/  # Bounded Context ごとにディレクトリを分割
└── types/        # 型定義
```

### Bounded Context 一覧

| アプリ | コンテキスト | 責務 |
|--------|-------------|------|
| webapp | **public-finance** | 政治資金データの公開・可視化 |
| admin | **data-import** | MFクラウドCSVインポート、取引データプレビュー |
| admin | **report** | 政治資金報告書XML生成、Counterpart（取引先）管理 |
| admin | **auth** | 認証・認可、ユーザー管理 |
| 共通 | **shared** | コンテキスト横断で共有（prisma client、汎用リポジトリなど） |

### 各コンテキストの構造

```
contexts/{コンテキスト名}/
├── presentation/
│   ├── loaders/     # サーバーサイドでのデータ取得処理
│   └── actions/     # サーバーアクション（"use server"）による副作用処理
├── application/
│   └── usecases/    # loaderやactionから呼び出されるトップレベル関数
├── domain/
│   ├── services/    # ドメインサービス（複数エンティティをまたぐ処理）
│   ├── models/      # ドメインモデル
│   └── repositories/  # リポジトリインターフェース
└── infrastructure/
    └── repositories/  # データベースアクセス層（リポジトリ実装）
```

詳細は [docs/backend-architecture-guide.md](docs/backend-architecture-guide.md) を参照すること。

## 実装ルール

### Next アプリケーション

- 動的に更新する必要がある画面（チャットなど）以外は、データ取得はなるべくサーバーコンポーネントに寄せる
- client 側で動作する必然性（状態管理・ブラウザ API 利用・重い UI ライブラリ等）がない限り "use client" は利用しない
- サーバーコンポーネントからのデータ取得は、原則 loaders などに切り出したサーバー処理を使い責務を分離する
- サーバー側で動作することを期待する処理には import "server-only" を書き、誤ってクライアントから参照されないようにする
- サーバーアクション（"use server"処理）は、データ更新やファイルアップロードなど副作用を伴う操作のためだけに使い、あわせて revalidatePath や revalidateTag などの再検証処理までを 1 セットで行う
- クライアント側でのデータ取得は例外として、リアルタイム通信・高頻度ポーリング・ユーザー操作に即応する検索・オフライン最適化（React Query など）に限って許容する

### 業務ルールの置き場所（ドメインモデル貧血の防止）

- 業務ルール（状態による操作の可否、値の業務上の検証、金額の計算・集計の定義、却下理由の文言、業務上の定数）は
  ドメインモデル / ドメインサービスに置き、usecase・action・リポジトリ実装・画面に書き直さない
- 却下理由はドメインが返した文言をそのまま表示する。プレゼンテーションで文言に変換するのは、外部サービスのエラーや技術的なエラーだけ
  （詳細と認証の例外は [6.3.4](docs/backend-architecture-guide.md#634-利用者に見せる文言の置き場所) を参照）
- 書く前に、同じルールがドメインに既に無いか探す。あれば呼ぶ。無ければドメインに足してから呼ぶ
- 判定の正はサーバー側。画面はサーバーの却下理由か loader が渡した判定結果を表示すれば足りる。
  画面とサーバーで関数を共有すること自体を目的にしない（画面からドメインを呼ぶのは、入力中にすぐ知らせたいときと定数の参照に限る）
- 貧血の形に当てはまるだけで実害の無いものは直さない。直すために API の形・画面の state・変換用の型を足す必要があるなら、その部分はやらない
- 詳細（どこまで直すか、画面とサーバーの関係、貧血の 7 つの形、層ごとの自己点検、`pnpm check:domain-anemia`）は
  [docs/backend-architecture-guide.md の 4.5 ドメインモデル貧血](docs/backend-architecture-guide.md#45-ドメインモデル貧血) を参照

### コメント

- コメントは原則書かない。書きたくなったら、まず名前・型・関数の抽出・テストで伝える
- 残してよいコメントは `why:` で始め、次のどちらかに当たるものだけにする
  1. 外部（ライブラリ・API・ブラウザ・法令や様式など）に強いられた、コードから読み取れない挙動
     （良い例: `// why: Vercel の関数は本文 4.5MB が上限なので、Storage に直接送る`）
  2. 今のコードを縛っている歴史的経緯（1〜2 行。あれば Issue 番号を添える）
- 自分たちの仕様の説明は残す理由にならない（悪い例: `// why: 一覧に表示するため`）。検査を通すためだけに `why:` を付けない
- ツールへの指示（`biome-ignore`、`@ts-expect-error`、`@jest-environment`、JS の型注釈 `@type` など）とライセンス表記は `why:` なしで書ける
- `pnpm check:comments`（`pnpm verify` と CI に含まれる）が、`admin/`・`webapp/`・`shared/`・`prisma/`・`scripts/` の
  TypeScript / JavaScript（テスト・E2E を含む）から `why:` で始まらないコメントを検出して落とす。連続した行コメントは先頭だけを見る

### 日付とタイムゾーン

- サーバーの時計は UTC なので、年月日・時分は実行環境のタイムゾーンで読まず日本時間で扱う。
  `shared/date/jst.ts` の `jstDateParts` / `currentYearInJst` / `todayInJst` を使い、日付の `toLocale*String` と `Intl.DateTimeFormat` には `timeZone: "Asia/Tokyo"` を指定する
- `pnpm check:timezone`（`pnpm verify` と CI に含まれる）が、`admin/src`・`webapp/src`・`shared/` で `getFullYear` などのローカル時刻の読み書きや、`timeZone` を指定しない日付の書式化を検出して落とす

### 認可（admin）

- admin のサーバーアクション・ログイン後のページ・API の Route Handler は、それぞれの先頭で認可のガード（`requireRole` / `requireRolePage` / `requireRoleResponse` など）を呼ぶ
- `pnpm check:auth-guard`（`pnpm verify` と CI に含まれる）が呼び忘れを検出して落とす。検査を通すために例外の一覧へ足さない。
  ガードの選び方は [docs/backend-architecture-guide.md の 4.1 認可のガード](docs/backend-architecture-guide.md#認可のガードadmin) を参照

### import

- TypeScript の import は `@/` から始まる絶対パスを使用する（相対パス禁止）
- admin / webapp の `src/` では Biome の `noRestrictedImports`（`biome.json`）が相対パスの import・re-export・動的 import を検出して `pnpm verify` と CI を落とす（CSS の import は対象外）

### テストの配置

- ユニットテストは `{webapp,admin}/tests/` に、`src/` と同じ階層構造で置く
  （例: `src/client/lib/format.ts` → `tests/client/lib/format.test.ts`）
- **`src/` 配下に `*.test.ts` / `*.test.tsx` を置かない**。jest の `roots` は `tests/` のみなので `src/` 配下のテストは実行されず、
  落ちていても気づけない。dependency-cruiser（`pnpm depcruise`）が `src/` 配下のテストファイルを検出して CI を落とす

### 画面の変更と E2E

- 利用者の操作（ボタン・フォーム・画面遷移など）や、条件によって変わる表示（ロールや状態による出し分けなど）を足す・変える PR では、
  それを利用者の視点で確かめる E2E（`{webapp,admin}/e2e/`）を同じ PR で足すか、既存の E2E を直す
  （例: 管理者だけに見えるカードを足すなら、管理者には見え、それ以外のロールには見えないことを E2E で確かめる）
- 対象外: 既存の E2E が既にその振る舞いを確かめている変更と、余白・色・文言など見た目だけの変更
- E2E を足さない場合は、PR 本文に理由（どの既存の E2E がその振る舞いを確かめているか、など）を書く。
  「既存の導線を変えていない」は理由にならない（CI の E2E は既存の導線の破損に気づけるが、足した機能が動くことは確かめない）

## バックエンドアーキテクチャガイド

webapp / admin のバックエンド実装に関する詳細なルールは [docs/backend-architecture-guide.md](docs/backend-architecture-guide.md) を参照すること。

## admin UI コンポーネント

admin で UI コンポーネントを使用する際は [docs/admin-ui-guidelines.md](docs/admin-ui-guidelines.md) を参照すること。
admin はライトモードのみ（ダークモード非対応）。

## ループエンジニアリング（AIによる自律実装）

`loop:ready` ラベルの付いたIssueをAIエージェントが自律実装し、CI green で自動マージする運用を行っている。
運用ルールは [docs/loop-engineering.md](docs/loop-engineering.md)、セッション共通の規則は [docs/loop-session-rules.md](docs/loop-session-rules.md)、
各セッションの手順は `.claude/commands/loop-implement.md` / `loop-fix-ci.md` / `loop-fix-main.md` / `loop-resolve-coderabbit.md`、
ループ向け Issue の起票手順は [.claude/commands/loop-issue.md](.claude/commands/loop-issue.md) を参照すること。
