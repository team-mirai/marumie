# 開発環境セットアップガイド

このドキュメントは、初めて marumie プロジェクトをクローンする人向けのセットアップ手順をまとめたものです。

## 動作環境

**macOS** または **WSL2（Windows Subsystem for Linux 2）** で開発してください。

## 1. 事前準備

以下のツールをインストールし、動作確認してください。

| ツール | 確認コマンド | 期待される結果 |
|--------|-------------|---------------|
| Node.js 20 以上 | `node -v` | `v20.x.x` 以上 |
| pnpm 10.34.9 | `pnpm -v` | `10.34.9` |
| Docker | `docker info` | エラーなく情報が表示される |

pnpm のバージョンはリポジトリの `package.json` にある `packageManager` に合わせてください。

### インストール方法（概要）

- **Node.js**: nvm や nodenv などのバージョン管理ツール経由でインストール
- **pnpm**: `corepack enable && corepack prepare pnpm@10.34.9 --activate` または `npm install -g pnpm@10.34.9`
- **Docker**: [Docker Desktop](https://www.docker.com/products/docker-desktop/) をインストールして起動

### WSL2 を使う場合の注意

- Windows 側に Docker Desktop をインストールし、「Use the WSL 2 based engine」を有効化
- Settings > Resources > WSL Integration で使用する WSL ディストリビューションを有効化

## 2. リポジトリのクローン

```bash
git clone https://github.com/team-mirai/marumie.git
cd marumie
```

## 3. 環境変数ファイルの作成

以下の 3 つのファイルをコピーして作成してください。

```bash
cp .env.example .env
cp admin/.env.example admin/.env.local
cp webapp/.env.example webapp/.env.local
```

### 環境変数ファイルの一覧

| ファイル | 用途 | 備考 |
|----------|------|------|
| `.env` | Prisma / データベース接続 | そのままで OK |
| `admin/.env.local` | admin アプリ | `pnpm run dev` で admin を動かすには Supabase キーの設定が必要（後述）。seed / E2E は設定不要 |
| `webapp/.env.local` | webapp アプリ | そのままで OK |

## 4. 初回セットアップ

```bash
pnpm run dev:setup
```

このコマンドで以下が実行されます：
1. 依存関係のインストール
2. Supabase の起動・マイグレーション実行
3. シードデータの投入

初回は Docker イメージのダウンロードがあるため、数分かかります。

## 5. Supabase キーの設定

ローカル Supabase の anon key / service_role key は `supabase start` 時に CLI が生成します。

**シード（`pnpm run db:seed` / `db:reset`）と admin の E2E（`pnpm run test:e2e:admin`）は、
起動中の Supabase から接続情報を自動取得する**（[scripts/supabase-env.mjs](../scripts/supabase-env.mjs)）ため、キーを手で設定する必要はありません。
`.env` に古い値が残っていても、起動中の Supabase の値で上書きされます。
Supabase が起動していないときは、必要な環境変数がすべて設定済みならその値で続行し、そうでなければエラーで終わります。
`SUPABASE_ENV_OPTIONAL=1` を付けると、環境変数が揃っていなくても続行します（シードはユーザーの作成だけを飛ばします）。

`pnpm run dev` で admin を動かす場合のみ、以下のコマンドでキー情報を取得して `admin/.env.local` に設定してください：

```bash
pnpm run supabase:status --output json
```

出力（JSON）のうち使うのは次の 3 つです：

| JSON のキー | 設定先（`admin/.env.local`） |
|-------------|---------------------------|
| `API_URL` | `SUPABASE_URL`（`http://127.0.0.1:54331`） |
| `ANON_KEY` | `SUPABASE_ANON_KEY` |
| `SERVICE_ROLE_KEY` | `SUPABASE_SERVICE_ROLE_KEY` |

> **注意**: `SUPABASE_URL` は必ず `54331` を指してください。Supabase のデフォルトポート `54321` を指したままだと、
> 同じマシンで別プロジェクトの Supabase が動いている場合にそちらへリクエストが飛び、
> 「メールアドレスまたはパスワードが正しくありません」「invalid JWT」のような紛らわしいエラーになります。

## 6. 開発サーバーの起動

```bash
pnpm run dev
```

Supabase、webapp（ポート 3000）、admin（ポート 3001）が同時に起動します。

### 確認用 URL

| アプリ | URL | 説明 |
|--------|-----|------|
| webapp | http://localhost:3000 | 一般ユーザー向けフロントエンド |
| admin | http://localhost:3001 | 管理画面 |
| Supabase Studio | http://127.0.0.1:54333 | データベース管理 GUI |
| Mailpit | http://127.0.0.1:54334 | メールテスト用ツール |

### テスト用ログイン情報（admin）

| ロール | Email | Password |
|--------|-------|----------|
| Admin（全機能） | foo@example.com | foo@example.com |
| 政治資金（political_fund。担当は「サンプル党」） | bar@example.com | bar@example.com |
| 調査研究費（research_fund） | baz@example.com | baz@example.com |

## データベースのマイグレーション

### 本番環境・開発環境

Vercelで行われるwebappのbuild過程で自動的にマイグレーションが実行されます（`build:vercel` スクリプト内で `db:setup` を実行）。

### ローカル開発環境

マイグレーションは初回セットアップ（`pnpm run dev:setup`）時に自動実行されます。手動でマイグレーションやデータベースリセットを行う場合は、以下のコマンドをプロジェクトルートから実行してください：

```bash
pnpm run db:migrate           # マイグレーション実行（開発環境）
pnpm run db:migrate:deploy    # マイグレーション実行（本番同等）
pnpm run db:reset             # データベース完全リセット（Supabaseリセット + マイグレーション + シード）
pnpm run db:seed              # シードデータのみ投入
```

## モックデータの使用

webappでモックデータを使用する場合は、`webapp/.env.local` に以下を追加してください：

```env
USE_MOCK_DATA=true
```

設定後、トランザクションページのバックエンドがモックデータを返すようになります。

## 調研費の書類の公開領収書をローカルで作る

本番・staging（Vercel 上のデプロイ）では、書類を登録・作り直すと Vercel Queues 経由でサーバー側で公開領収書が作られ、
取りこぼしは Vercel Cron（5 分ごと）が拾い直します。ローカル・CI・E2E ではキューを使わないので、書類は未作成のまま残ります。

ローカルで作りたいときは、`admin/.env.local` に `CRON_SECRET`（任意の文字列）と `ANTHROPIC_API_KEY` を設定して admin を起動し、
定期実行の入口を手で呼びます。キューを使えない環境では、この呼び出しの中で未作成の公開領収書がなくなるまで順に作ります
（作成中のまま止まった書類も作り直しの対象に戻します）。

```bash
# シェルは admin/.env.local を読まないので、そこに設定したのと同じ値を渡す
export CRON_SECRET=<admin/.env.local の CRON_SECRET>
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3001/api/cron/document-masking
# => {"retried":0,"failedStale":0,"notified":0,"processed":2,"remaining":0}
```

作り終えたら admin の画面を再読み込みすると、状態が反映されます。

## サンプルデータ

`data/sampledata.csv` に政治資金の取引データのサンプルが含まれています。管理画面（http://localhost:3001）の「CSVアップロード」機能からこのファイルをアップロードして確認できます。

## シードデータ

`pnpm db:seed` / `pnpm db:reset` は [prisma/seed.ts](../prisma/seed.ts) の順にデータを入れます。後のシードは前のシードの行を参照します。
調研費の科目マスタはシードではなくマイグレーションで入ります。

`sample-party` の取引は、政治資金収支報告書の各シートに行が出ることと、明細に記載する金額の境界（その他の収入は 10 万円、寄附と経費は 5 万円）を確かめられるように選んであります。
交付金に係る支出は、経費のシートと交付金のシートの両方に出ます。

調研費の議員は、それぞれ次の確認のために入れています。

| 議員 | 確かめること |
|------|--------------|
| サンプル 太郎（`sample-taro`） | 調研費の公開ページ全体。領収書はストレージに原本を置かないので、画像は開けず、ピルの表示とモーダルの開閉だけを確認できる |
| サンプル 花子（`sample-hanako`） | 所属する政治団体が無くても議員を登録できること |
| サンプル 次郎（`sample-jiro`） | 政党ページで、公開した仕訳がまだ無い所属議員もグレーで表示すること |
| サンプル 美咲（`sample-misaki`） | トップの SP で議員カードを複数枚同時に開けることと、「所属議員の調研費」の年の切り替え（2025・2026 年分）。ふりがなの無い議員は名前の順に並ぶので、太郎の後ろに来る名前にしている |
| サンプル 健太（`sample-kenta`） | トップの PC で「準備中」の議員を選んでも右のカードの高さが変わらないこと。政党ページに出さないよう無所属にしている |

`e2e-test-org` と「E2E」で始まるデータは E2E 用です。

## 大きいファイルで環境間同期の取り込みを確かめる

「環境間の同期」の政治資金の取り込み（`/data-sync?direction=import&kind=political-fund`）に実運用サイズ（取引 70,000 件・約 70MB）のファイルを取り込めることは、生成したファイルを使ってローカルで確かめられます。

```bash
# sync-imports バケットは supabase/config.toml から作られる。config を変えたら supabase を再起動する
pnpm supabase:start && pnpm db:reset
node scripts/generate-sync-import-fixture.mjs sample-party 70000 > /tmp/sync-import-70000.json
cd admin && pnpm build && DATA_SYNC_IMPORT_ENABLED=true node ../scripts/supabase-env.mjs pnpm start --port 3001
```

`foo@example.com` でログインし、`/data-sync?direction=import&kind=political-fund` で生成したファイルを選びます。
確認内容に「取引 70,000 件を取り込み」と出て、slug を入力して置き換えると同じ件数が取り込まれます。

## Supabase のポート番号

ポート番号は `supabase/config.toml` で設定されています。
同じマシンで別プロジェクトの Supabase（デフォルトポート 54321〜）が動いていても衝突しないよう、
すべて Supabase デフォルトから +10 ずらしています。CI も同じ設定ファイルをそのまま使います。

| サービス | ポート | 設定箇所 | Supabase デフォルト |
|----------|--------|----------|-------------------|
| API | 54331 | `[api]` port | 54321 |
| PostgreSQL (DB) | 54332 | `[db]` port | 54322 |
| Studio | 54333 | `[studio]` port | 54323 |
| Mailpit (メール) | 54334 | `[local_smtp]` port | 54324 |
| Analytics | 54337 | `[analytics]` port | 54327 |

## トラブルシューティング

### Docker が起動していない

```
Error: Cannot connect to Docker daemon
```

→ Docker Desktop が起動しているか確認: `docker info`

### ポートが使用中

```
Error: Port 3000 is already in use
```

→ 該当プロセスを終了: `lsof -i :3000` で PID を確認し `kill -9 <PID>`

### Supabase が正常に起動しない

→ 停止してから再起動: `pnpm run supabase:stop && pnpm run supabase:start`

### データベースをリセットしたい

→ `pnpm run db:reset`

### E2E でログインに失敗する / 「invalid JWT」になる

→ `admin/.env.local` の `SUPABASE_URL` が `http://127.0.0.1:54331` を指しているか確認（`54321` は別プロジェクトの Supabase の可能性）。
　`pnpm test:e2e:admin` 経由なら自動で正しい値が使われるので、ポート 3001 で動いている古い開発サーバーを止めてから再実行する。

### db:reset 後に古いデータが画面に残る

→ Next.js のキャッシュを削除: `rm -rf admin/.next/cache`

### 依存関係のエラー

→ クリーンインストール: `pnpm run fresh`

## よく使うコマンド

### 開発

```bash
pnpm run dev           # webapp + admin を同時起動（推奨）
pnpm run dev:webapp    # webapp のみ起動
pnpm run dev:admin     # admin のみ起動
```

### データベース

```bash
pnpm run db:reset             # データベース完全リセット（Supabaseリセット + マイグレーション + シード）
pnpm run db:migrate           # マイグレーション実行（開発環境）
pnpm run db:migrate:deploy    # マイグレーション実行（本番同等）
pnpm run db:seed              # シードデータ投入
pnpm run db:studio            # Prisma Studio 起動
```

### コード品質

```bash
pnpm run lint          # Lint 実行
pnpm run format        # コードフォーマット
pnpm run typecheck     # 型チェック
pnpm run test          # テスト実行
```

### E2Eテスト（webapp / admin）

E2E はローカルの Supabase（認証）とシードデータに依存するため、プロジェクトルートから以下の順で実行します：

```bash
pnpm supabase:start && pnpm db:reset && pnpm test:e2e
```

- `pnpm test:e2e` は webapp → admin の順に実行します。片方だけ回すなら `pnpm test:e2e:webapp` / `pnpm test:e2e:admin`
- `pnpm test:e2e:admin` / `pnpm test:e2e:ui` は起動中の Supabase から接続情報を自動取得するため、
  `admin/.env.local` のキー設定は不要です（`pnpm --filter admin test:e2e` と直接呼ぶ場合は自動取得されません）
- webapp / admin とも、E2E は CI と同じ本番ビルド（`next build` → `next start`）を自動で起動します
  （webapp はポート 3000、admin はポート 3001）。該当ポートで開発サーバーが動いていると起動できないので、
  先に止めてください（dev サーバーは並行実行中に Fast Refresh で RSC ストリームが切れ、
  ハイドレーション前のクリックが握り潰されて E2E が不安定になるため使いません）。
  ビルドから走るので初回は数分かかります
- デバッグ目的で dev サーバーに当てたいときは `E2E_DEV_SERVER=1 pnpm test:e2e:webapp` /
  `E2E_DEV_SERVER=1 pnpm test:e2e:admin`。この場合は起動中の開発サーバーを再利用します
  （結果は CI と一致しないことがあります）

```bash
pnpm test:e2e:webapp                   # webapp の E2E（ヘッドレス）
pnpm test:e2e:admin                    # admin の E2E（ヘッドレス）
pnpm test:e2e:ui                       # UIモードで実行（デバッグ用）
pnpm --filter admin test:e2e:headed    # ブラウザを表示して実行（キーは admin/.env.local から）
```

WSL2 で初めて実行する場合、ブラウザのシステム依存関係が必要です：

```bash
# Playwrightの依存関係をインストール（sudo必要）
pnpm --filter admin exec playwright install-deps chromium
```

### 見た目の比較の基準画像を更新する（webapp）

`webapp/e2e/tests/visual.spec.ts` は、主要画面の見た目を `visual.spec.ts-snapshots/` の基準画像と比べ、崩れたら CI を落とします
（tailwindcss などの更新を自動マージするときの安全網です）。
文字の描画は OS で違うので、基準画像は Linux のブラウザで撮ったものでなければなりません。Mac で普通に E2E を回したときは、このテストは飛ばされます。

見た目を意図的に変えたときは、次のどちらかで更新します。

**A. CI の結果から取る（確実）**

1. PR の CI で webapp ジョブがこのテストで落ちたら、Artifacts の `webapp-e2e-report` をダウンロードする
2. `test-results/visual-*/` の差分（`*-diff.png`）が意図どおりか確認する
3. `*-actual.png` を、`webapp/e2e/tests/visual.spec.ts-snapshots/` の同名ファイル（`-actual` を除いた名前）に上書きしてコミットする

**B. 手元で Linux のブラウザを使って撮る（Docker が必要）**

サーバーは手元で動かし、ブラウザだけを Playwright 公式の Linux イメージで動かします。
CI と同じく、シードだけを入れた空の DB と UTC のサーバーで撮ってください（admin の E2E が同じ DB に作った政治団体や取引があると、数字が変わります）。

```bash
# 1. CI と同じ素の Postgres にマイグレーションとシードを入れる
docker run -d --rm --name visual-db -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:55432:5432 postgres:18
export DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55432/postgres
export DIRECT_URL="$DATABASE_URL"
pnpm db:migrate:deploy && SUPABASE_ENV_OPTIONAL=1 pnpm db:seed

# 2. Linux のブラウザを起動する。バージョンが webapp の @playwright/test と違うと
#    `Playwright version mismatch`（428）で全テストが落ちるので、入っているバージョンを読んで合わせる
PW_VERSION=$(pnpm --filter webapp exec node -p "require('@playwright/test/package.json').version")
docker run -d --rm --name visual-browser --platform linux/amd64 --init -p 127.0.0.1:53333:3000 \
  "mcr.microsoft.com/playwright:v${PW_VERSION}-noble" \
  npx -y "playwright@${PW_VERSION}" run-server --port 3000 --host 0.0.0.0

# 3. UTC のサーバーに対して、Linux のブラウザで撮り直す（webapp/.env.local の Supabase 設定は空で上書きする）
#    Apple Silicon の Mac では amd64 のエミュレーションでブラウザが落ちる（Target crashed）ことがある。
#    そのときは --workers=1 を付けて 1 つずつ撮る
TZ=UTC SUPABASE_URL= SUPABASE_SERVICE_ROLE_KEY= \
  PW_TEST_CONNECT_WS_ENDPOINT=ws://127.0.0.1:53333/ PW_TEST_CONNECT_EXPOSE_NETWORK='<loopback>' \
  pnpm --filter webapp exec playwright test visual.spec.ts --update-snapshots
docker stop visual-db visual-browser
```

撮る画面を足すときは、表示がシードの値だけで決まるページ・年度を選びます。シードの取引はすべて 2025 年度なので、政治団体のページは 2025 年度を撮ります
（現在の年度は「現時点での貸借対照表」の見出しが年をまたいで変わります）。

### 実際の LLM API を使う E2E（admin）

`admin/e2e/tests/scan-payee.integration.spec.ts` は、書類スキャンで支払先が登録され、2 枚目がそれに紐づくことを、
実際の LLM API とマスク済みの領収書の画像で確かめます。普段の E2E と CI では飛ばされます。
`admin/.env.local` に有効な `ANTHROPIC_API_KEY` を設定して、次を実行します。

```bash
pnpm supabase:start && pnpm db:reset
pnpm test:integration:e2e
```

### 領収書のマスクのルールを変えたとき（admin）

マスクのルール・プロンプト（`personal-info-masking-prompt.ts` / `personal-info-masking-rules.ts`）やモデル（`RESEARCH_FUND_MASKING_MODEL`）を
変えたときは、漏れや塗りすぎが増えていないかを、架空の領収書と実際の LLM API で測ります。
`admin/.env.local` に有効な `ANTHROPIC_API_KEY` を設定して、変更の前と後に次を実行し、結果を比べます。普段の `pnpm test` と CI では飛ばされます。

```bash
pnpm test:integration:masking                              # 1 回だけ測る
MASKING_EVALUATION_REPEAT=5 pnpm test:integration:masking  # 5 回ずつ測り、「5 回中 2 回」のように出す
```

- 漏れか塗りすぎが 1 つでもある書類のテストは失敗します。今のルールやモデルで見つかっている失敗もあるので、変更の前の結果と比べてください
- 結果の一覧（`report.md`）とマスク後の PDF は、`data/integration-output/receipt-masking/evaluation/` に書き出されます（コミットされません）
- `pnpm test:integration` でも、他の実際の LLM API を使うテストと一緒に動きます

書類の一覧、ルールの項目との対応、正解の付け方は
[admin/tests/data/research-fund/masking-evaluation/README.md](../admin/tests/data/research-fund/masking-evaluation/README.md) にあります。
ルールの項目を足したら、`sources/` の HTML に値を足し、`admin/tests/support/masking-evaluation/criteria.ts` に項目を足して作り直します。
フォントをダウンロードするのでネットワークが必要です。

```bash
pnpm --filter admin exec playwright install chromium
pnpm --filter admin generate:masking-evaluation-fixtures
```

### マスクの種類の名前を変えたとき（admin）

マスク箇所に描く種類の名前（`MASKING_LABELS`）を足したり変えたりしたら、字形を作り直します。フォントをダウンロードするのでネットワークが必要です。

```bash
pnpm --filter admin generate:masking-label-glyphs
```

### Supabase

```bash
pnpm run supabase:start   # Supabase 起動
pnpm run supabase:stop    # Supabase 停止
pnpm run supabase:status  # Supabase 状態確認
```

## 次のステップ

- [README.md](../README.md) - プロジェクト概要
- [CLAUDE.md](../CLAUDE.md) - コード規約・アーキテクチャ
- [backend-architecture-guide.md](backend-architecture-guide.md) - バックエンドのアーキテクチャ詳細
- [admin-ui-guidelines.md](admin-ui-guidelines.md) - admin の UI コンポーネントガイドライン
