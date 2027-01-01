# 開発への参加

Funmary の開発に参加するときの手順と決まりです。初めて参加する方は[手元で動かす](#手元で動かす)から始めてください。文書、コードのコメント、コミットメッセージ、Issue、PR は日本語で書きます。

## 手元で動かす

### 用意するもの

- Git
- [fnm](https://github.com/Schniz/fnm) (Node.js の版の管理)。シェルの設定に `fnm env --use-on-cd` を入れておくと、リポジトリに入ったときに `.nvmrc` の版 (24 系) へ自動で切り替わります
- [pnpm](https://pnpm.io/ja/installation)。版は `package.json` の `packageManager` に書いたものが使われます

### 初回の手順

```sh
git clone --recurse-submodules https://github.com/funmary-app/funmary.git
cd funmary
fnm install
fnm use
pnpm install
pnpm dev
```

`pnpm install` のときに、コミット前の検査を行う Git のフック (simple-git-hooks) も入ります。

学内マップのデータは、別のリポジトリ [funmary-app/fun-map](https://github.com/funmary-app/fun-map) にあり、`apps/web/src/lib/fun-map/` にサブモジュールとして置いています。`--recurse-submodules` を付けずに clone したときや、`git pull` で参照するコミットが変わったときは、`git submodule update --init` で取り込みます。

地図を直すときは、サブモジュールの中でブランチを切り、`pnpm dev` の画面で確かめてから、fun-map に PR を出します。マージされたら、サブモジュールを fun-map の `main` に進めるコミットを Funmary に入れます (`git submodule update --remote`)。Dependabot も、週に 1 回この更新の PR を作ります。

### よく使うコマンド

| コマンド             | 内容                                                                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`           | 開発サーバーを起動する (http://localhost:5173)                                                                                          |
| `pnpm lint`          | ESLint で検査する (変わったファイルだけ)                                                                                                |
| `pnpm lint:ci`       | ESLint で検査する (キャッシュを使わず、すべてのファイル)                                                                                |
| `pnpm knip`          | 使っていないファイル、export、依存と、循環した読み込みを調べる                                                                          |
| `pnpm format`        | Prettier で整形する。`pnpm format:check` は確認だけ                                                                                     |
| `pnpm typecheck`     | TypeScript 7 の `tsc` と svelte-check で型を検査する。`pnpm typecheck:ts6` は 6 系の `tsc6` での検査 (7 系と判定が食い違わないかを見る) |
| `pnpm test`          | Vitest で単体テストを実行する。`pnpm test:watch` は変更を見張って実行し直す                                                             |
| `pnpm test:mutation` | `core` の単体テストがコードの変化を検出できるか、mutator で確認する                                                                     |
| `pnpm test:e2e`      | Playwright で E2E テストを実行する。初回は `pnpm --filter @funmary/web exec playwright install chromium` でブラウザを入れる             |
| `pnpm build`         | 本番用にビルドし、ページごとの JavaScript の量 (圧縮後 300 KB まで) を検査する                                                          |

### TypeScript は 2 つの版を併用する

型の検査には TypeScript 7 (`tsc`) を使います。ただし typescript-eslint は、JavaScript の API を `typescript` という名前で読み込み、この名前では 6 系までしか受け付けません (8.79 の時点)。svelte-check は 7.1 から対応していますが、同じ名前で読み込みます。そのため、これらには、Microsoft が橋渡しとして出している `@typescript/typescript6` (6 系) を渡します。`package.json` では次のように入れています。

- `typescript` は `npm:@typescript/typescript6@^6.0.2` の別名。ツールが読み込む 6 系。コマンドは `tsc6`
- `@typescript/native` は `npm:typescript@^7.1.2` の別名。型検査に使う 7 系。コマンドは `tsc`

`typescript` を 7 系に更新するだけだと、`tsc` は速くなっても lint が動かなくなります。この 2 つを分けて持つのが、7 系が出た時点での正規の使い方です。役割は次のとおりです。

| 使うもの                        | 用途                                                                   |
| ------------------------------- | ---------------------------------------------------------------------- |
| `tsc` (7 系)                    | `.ts` の型検査 (約 3 秒。6 系の約 4 分の 1)                            |
| `tsc6` (6 系)                   | 7 系と判定が食い違わないかの確認 (`pnpm typecheck:ts6`。CI でも動かす) |
| typescript-eslint、svelte-check | 6 系の API を使う                                                      |

TypeScript を更新するときは、6 系と 7 系で型検査の結果が一致するかを確認する PR と、処理速度を測る PR を分けます。差分を分けると、不具合の原因を追いやすくなります。typescript-eslint が `typescript` という名前の 7 系に対応したら、別名をやめて 7 系だけにします (Issue #43)。

## 作業の流れ

1. 作業は Issue から始めます。Issue がなければ、テンプレート (不具合の報告、機能の提案、作業) を選んで作ります。
2. main からブランチを切ります。main に直接 push はしません。
3. 変更をコミットし、PR を作ります。PR の本文に `Closes #123` のように Issue の番号を書くと、マージしたときに Issue が閉じます。
4. 初めて PR を送るときは、PR に届く案内のリンクから GitHub でログインし、ライセンスに同意してください。メンテナーも含め、Bot (Dependabot など) を除くすべての人が対象です。同意はこのリポジトリで 1 人 1 回です。同意の文面が変わったときは、改めて同意してください。同意すると、検査「ライセンスへの同意」が通ります。仕組みは [funmary-app/license-agreement](https://github.com/funmary-app/license-agreement) にあります。
5. 必須の検査 (CI と「ライセンスへの同意」) がすべて通ったら、merge commit でマージします。PR の中のコミットはそのまま main の履歴に残り、merge commit のメッセージには PR のタイトルと本文が入ります。そのため、各コミットと PR のタイトルの両方をコミットメッセージの決まりに合わせます。

### ブランチ名

`<種類>/<内容>` の形で、英小文字の単語をハイフンでつなぎます。種類はコミットメッセージの種類と同じものを使います。

```
feat/timetable-expand
fix/ics-timezone
docs/contributing
```

## コミットメッセージ

[Conventional Commits](https://www.conventionalcommits.org/ja/v1.0.0/) の形に合わせます。接頭辞 (種類とスコープ) は英語、説明は日本語で書きます。

```
<種類>(<スコープ>): <説明>

<本文 (任意)>

<フッター (任意)>
```

例:

```
feat(core): 時限の時刻の初期値を追加
fix(web): 週の時間割で土曜の授業が表示されない問題を修正
docs: CONTRIBUTING にブランチ名の決まりを追記
chore(deps): 依存を更新: svelte → ^5.58.0
```

### 種類

| 種類       | 使うとき                                          |
| ---------- | ------------------------------------------------- |
| `feat`     | 機能を足す、変える                                |
| `fix`      | 不具合を直す                                      |
| `docs`     | 文書だけを変える                                  |
| `style`    | 動きを変えない見た目の整形 (空白、セミコロンなど) |
| `refactor` | 動きを変えずにコードの構造を直す                  |
| `perf`     | 速さや軽さを改善する                              |
| `test`     | テストを足す、直す                                |
| `build`    | ビルドの仕組みや依存を変える                      |
| `ci`       | CI の設定を変える                                 |
| `chore`    | 上のどれにも当てはまらない雑務                    |
| `revert`   | 以前のコミットを取り消す                          |

### スコープ

変更したパッケージや領域の名前を書きます。複数にまたがるときや、どれにも当てはまらないときは省きます。

`web`、`core`、`db`、`auth`、`api`、`sources`、`notify`、`jobs`、`extension`、`deploy`、`deps`、`ci`、`repo`、`docs`

### 説明の書き方

- 何をしたかを日本語で簡潔に書きます。目安は全角 30 字程度で、ヘッダー全体は 100 文字までです。
- 文末に句点 (。) を付けません。
- 本文には、なぜその変更をしたかを書きます。何を変えたかは差分を見れば分かるので、繰り返さなくてかまいません。
- 互換性を壊す変更は、種類の後ろに `!` を付け (`feat(api)!: ...`)、フッターに `BREAKING CHANGE: <内容>` を書きます。

### コミットの粒度

1 つのコミットには、目的が 1 つの変更を入れます。レビューする人がコミット単位で内容を追える大きさにしてください。

大きな変更は、目的ごとにコミットを分けて 1 つの PR にまとめます。

- `core` の計算、`db` の保存、`api` のエンドポイント、`web` の画面、`docs` の文書のように、層やパッケージで分けます。依存される側から順にコミットします
- 実装と、それを確かめるテストは、同じコミットに入れます
- 機能の追加と、動きを変えないリファクタ、整形だけの変更は、別のコミットにします
- フォルダや名前の移動と、中身の変更は、別のコミットにします (移動を、履歴で追えるようにするため)
- 無関係な変更を混ぜません。数十のファイルを、1 つのコミットにしません
- 各コミットで、ビルドとテストが通る状態にするのが望ましいです

PR を作ったあとに、コミットを分け直すときは、自分のブランチだけを、`git push --force-with-lease` で更新します。ほかの人のブランチと、main には、使いません。

コミットメッセージは commitlint で検査します。コミットのときには Git のフックが、PR では各コミットとタイトルを CI が検査します。

## コードの書き方

- 整形は Prettier に任せます。コミットのときに、変更したファイルだけ自動で整形されます。
- `packages/private/core` には I/O (ファイル、ネットワーク、DB) を持ち込みません。現在時刻も引数で受け取り、テストで日付を自由に変えられるようにします。
- 外部から取得した HTML の中身は信用しません。画面に出すときは Svelte の通常の出力だけを使い、`{@html}` は使いません。外部の文字列をキーにする入れ物には `Map` を使います。
- 秘密情報 (パスワード、トークン、Webhook の URL) と個人情報は、コード、テストのデータ、ログに入れません。テストに使う HTML は、実名と学籍番号を伏せてから入れます。
- README などで本番のドメインを書かず、`funmary.example.com` と書きます。CI が検査します。
- ほかのプロジェクトのコードをコピーしません。
- このリポジトリとミラーの `owner/repo` は、ルートの `repository.json` にまとめています。コードやスクリプトで使うときは、文字列を直書きせずに `repository.json` を読み込みます (アプリでは `#lib/repository.ts` の `REPOSITORY_URL`)。Markdown やシェルのように読み込めないファイルに書いた値は、`scripts/repository-references.test.js` が `repository.json` と食い違っていないかを検査します。リポジトリを移すときは、`repository.json` を書き換えてから `pnpm test` を動かし、示されたファイルを直します。
- GitHub Actions のワークフロー (`.github/workflows/`) に、数行を超えるシェルのスクリプトを直接書きません。JavaScript にして `scripts/workflows/<ワークフローのファイル名>/<処理の名前>.js` に置き、`node scripts/workflows/...` で呼びます。判断の部分は関数に分けて、隣に `*.test.js` を置きます。
- `scripts/` と `apps/web/scripts/` の補助のスクリプトは JavaScript で書き、型は JSDoc で書きます。`checkJs` で `pnpm typecheck` の検査を受けます。
- ツールの設定ファイル (`vitest.config.js`、`vite.config.js`、`playwright.config.js`、`tsdown.config.js`、`drizzle.config.js` など) も JavaScript で書きます。TypeScript の設定ファイルは、読み込むたびに変換が要り、起動が遅くなるためです。型は `defineConfig` などから付き、`checkJs` で検査を受けます。

用語の使い分けは [CONTEXT.md](CONTEXT.md) にまとめています。コードの名前もこれに合わせます。

## テスト

### 置き場所と道具

- 単体テストは Vitest で書き、対象のファイルと同じ場所に `*.test.js` として置きます。
- E2E テストは Playwright で書き、`apps/web/e2e/` に `*.test.js` として置きます。
- テストは、型を書かずに済むように JavaScript で書きます。`packages/`、`apps/web/src/`、`apps/web/e2e/` のテストは型の検査を受けないので、関数の引数や戻り値を変えたときは、使っているテストのデータも見直します。`scripts/` と `apps/web/scripts/` のテストは、対象のスクリプトと同じく型の検査を受けます。
- 複数のテストが使う部品 (`testing.ts`、`support.ts` など) は、TypeScript で書きます。DB に架空の利用者や科目を入れるときは、`@funmary/db/testing` の `addTestUser` と `addTestSubject` を使います。
- E2E テストはファイル単位で並列に実行します。同じファイル内のテストは順番に実行します。別のファイルと同時に動いても影響しないよう、テストごとに異なるメールアドレスで利用者を作ります。曜日と時限の登録方法、学期の期間、Webhook の上限などの全体設定を変えるテストは、`playwright.config.js` の `SHARED_SETTINGS` に指定したファイルに置きます。これらのファイルは、2 つ目のサーバーと別の DB で、ほかのファイルと同時に動きます。テストから DB を開くときは、`support.ts` の `testDataDir()` で、いま動いているサーバーの DB の場所を取ります。

### 作り方

- 原則として、コードを書いたあとにそのコードからテストを起こさず、TDD で進めます。Issue、設計、受け入れの条件から「何ができるべきか」をテストにし、落ちることを確かめてから、通す実装を書きます。
- 不具合を直すときは、先にその不具合を再現するテストを書き、直す前に落ちることを確かめます。
- 入力に対する戻り値、画面の表示、API の応答など、呼び出し側から見える結果を確かめます。実装を整理しただけでテストが落ちるなら、内部の作りに依存していないか見直します。
- モックは、時刻、ネットワーク、大学のサービスなど、制御できない外部だけに使います。モックの呼ばれ方を確かめるだけのテストと、テストのためだけに本体へ足したメソッドは作りません。
- 単体テストは、速さのために、テストのファイルどうしでスレッドと読み込んだモジュールを使い回します (`vitest.shared.js` の `isolate: false`)。`vi.stubGlobal`、`vi.stubEnv`、`vi.spyOn` で変えたものは、テストごとに自動で戻ります。`vi.useFakeTimers`、`process.env` への直接の代入、モジュールの中の状態など、それ以外の方法で変えたものは、`afterEach` で元に戻します。戻さないと、同じスレッドで後に動くほかのファイルのテストが、変わったままの状態で動き、順番によって落ちます。`vi.mock` は、ほかのファイルがすでに本物を読み込んでいると効かないことがあるので、使わずに済む形 (引数で渡すなど) にします。
- テストの名前には、守りたい振る舞いを日本語で書きます。
- 1 つのテストでは、1 つの振る舞いを確かめます。

### 作らないテスト

次のテストは作りません。すでにあるものも、見つけたら消します。

- ほかのテストと同じ振る舞いを、同じ経路で確かめているもの
- 型検査、lint、ライブラリの動きですでに保証されていることを確かめるもの
- 定数や設定値を同じ値と比較するなど、実装をなぞるだけで振る舞いを確かめていないもの
- 単体テストで確かめたことを、E2E テストで繰り返すもの。E2E は画面をまたぐ主な流れと、単体テストでは検出できない不具合に絞ります
- 件数や網羅率を増やすことが目的で、振る舞いが変わっても失敗しないもの

テストを足す前に、同じ振る舞いを確かめるテストがすでにないかを探します。あれば足さずに、既存のテストを直します。

### ミューテーションテスト

`pnpm test:mutation` は `core` のコードを 1 箇所ずつ変え、既存のテストが失敗するかを確かめます。検出されなかった変化が実際の使い方で結果を変えるか確認し、必要に応じて既存のテストの入力や期待値を見直します。

対象を絞るには `pnpm test:mutation --include src/calendar-date.ts` を実行します。結果とキャッシュは `packages/private/core/.mutator/` に保存されます。

### 動かし方

- CI は、PR では検査、ビルド、単体テスト、E2E テストをすべて動かします。main への push では、リリースの前に要る検査とビルドだけを動かします。Windows での単体テストは、PR の待ち時間を延ばさないよう、main への push のときだけ別のワークフロー (`windows.yml`) で動かします。Windows に関わる変更は、手元の Windows でも `pnpm test` を動かしてください。
- 文書 (Markdown、`docs/`) だけの変更では、main の CI を動かさず、リリースと本番への反映も行いません。
- PR では、文書だけの変更なら、検査とビルド、E2E テストを飛ばします。所有者とメンテナーは、PR のタイトルか本文、またはコメントに `!ignore_ci` と書くと、ほかの変更でも飛ばせます (コメントで頼むと、CI を動かし直します)。飛ばしたときは、手元で `pnpm format:check`、`pnpm lint`、`pnpm knip`、`pnpm typecheck`、`pnpm test` を通してください。仕組みは [設計書の 5.6](docs/design/05-tooling.md#56-ci-は-github-actions-で回す) にあります。

## 依存の置き方

- アプリが実行時に使うパッケージは `dependencies` に、ビルドやテストの道具は `devDependencies` に置きます。
- 本番のビルドは、better-sqlite3 のほかの依存を、`dependencies` にあるものも含めてすべて同梱します (`apps/web/bundled-deps.js`)。VPS に入れるのは better-sqlite3 だけです。リリースを作るとき、ほかのパッケージをビルドの外から読み込んでいれば止まります。
- package.json の依存の欄は、ほかの `*Dependencies`、`dependencies`、`devDependencies` の順に並べます。テストで確かめます。

## 依存の更新

依存の更新は Dependabot が PR を作ります。自分で依存を上げる PR は作らなくてかまいません。

- 毎週月曜の 10 時台 (日本時間) に、パッチとマイナーの更新を 1 つの PR にまとめます。CI が通れば自動でマージされます。
- メジャーの更新は、同じ時刻にパッケージごとの PR になります。変更点を読んでから手でマージします。
- 公開から 3 日たっていない版は取り込みません。
- 脆弱性の修正は、時刻を待たずに PR になります。

## AI エージェントを使うとき

AI エージェントへの指示は [AGENTS.md](AGENTS.md) にまとめています。人間にも共通する決まりの詳細はこの文書に、設計の理由は `docs/design/` に書き、AGENTS.md には、作業のたびに必ず守ることの要点と、エージェントだけに要る指示を書きます。AGENTS.md は毎回読み込まれるので、詳細を写さずにリンクします。

エージェント向けのスキルは `.agents/skills/` にあり、[skills CLI](https://github.com/vercel-labs/skills) で管理しています。`skills-lock.json` から復元するには `npx skills install` を実行します。

スキルは Dependabot の対象外です。スキルを足すときに、ほかのスキルも `npx skills check -p` で古くなっていないかを調べ、`npx skills update -p <スキル名>` で更新します。スキルはエージェントへの指示とスクリプトなので、更新の差分を読み、外部への通信や設定の書き換えが増えていないかを確かめてから取り込みます。
