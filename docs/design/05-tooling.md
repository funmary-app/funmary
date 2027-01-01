# 5. 開発ツール

pnpm workspace、TypeScript 7、ESLint、Prettier、Dependabot、GitHub Actions の使い方と、その理由をまとめます。

## 5.1 パッケージ管理は pnpm workspace

リポジトリ全体を pnpm workspace のモノレポにします。複数のパッケージで使う依存の版は、pnpm の catalog で 1 か所にまとめます。

```yaml
# pnpm-workspace.yaml (抜粋)
packages:
  - apps/*
  - packages/public/*
  - packages/private/*

catalog:
  svelte: ^5.57.1
  hono: ^4.13.12
  valibot: ^1.5.0
```

各パッケージの `package.json` では `"hono": "catalog:"` のように書きます。リポジトリの中のパッケージ同士は `"@funmary/core": "workspace:*"` で参照します。

開発中は workspace 内のパッケージを個別にビルドしません。各パッケージの `exports` は `.ts` のソースを指すため、アプリのビルド時に Vite がまとめて変換します。

## 5.2 TypeScript 7 は `tsc` に使い、型情報を読むツールには 6 系を渡す

TypeScript 7 は Go で書き直された版で、型検査が大幅に速くなっています。一方で、TypeScript の JavaScript API を使うツールには、まだ 7 系だけでは動かないものがあります。typescript-eslint は、`typescript` という名前では 6 系までしか受け付けません (8.79 の時点)。svelte-check は 7.1 から対応していますが、同じ名前で読み込むので、6 系を使います。

そこで、2 つの版を別名で入れます。

```jsonc
// package.json (ルート)
{
  "devDependencies": {
    // 型情報を読むツール (typescript-eslint、svelte-check) 向け。コマンドは tsc6
    "typescript": "npm:@typescript/typescript6@^6.0.2",
    // 型検査に使う TypeScript 7。コマンドは tsc
    "@typescript/native": "npm:typescript@^7.1.2",
  },
}
```

| 検査の対象         | 使うもの                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| `.ts` の型検査     | `tsc --noEmit` (TypeScript 7)。ルートの `tsconfig.json` 1 つで `apps/web` 以外をまとめて検査する |
| `.svelte` の型検査 | svelte-check (内部で 6 系の API を使う)                                                          |
| 型情報を使う lint  | typescript-eslint (6 系の API を使う)                                                            |

単体テストと E2E テスト (`*.test.js`) は、型を書かずに済むように JavaScript で書き、型の検査から外しています。`scripts/` と `apps/web/scripts/` のテストだけは、対象のスクリプトと一緒に検査します。

`.svelte` のファイルだけは 6 系で検査することになりますが、6 系は 7 系へ移るまでのつなぎとして出た版なので、型の判定はほぼ一致します。念のため、`pnpm typecheck:ts6` で 6 系の `tsc6` でも同じ検査を回し、7 系との結果を比べられるようにしています。

ESLint と Svelte の検査ツールは `typescript` という名前で 6 系の API を読み込みます。`@typescript/typescript6` をそのまま入れても、この名前では解決されません。pnpm の `overrides` や `packageExtensions` は peer dependency に適用できない場合や設定が複雑になる場合があるため、パッケージの別名を使います。typescript-eslint が `typescript` という名前の 7 系に対応したら、7 系に統一します。

tsconfig では、6 系で非推奨になった設定 (`baseUrl`、`moduleResolution: "node"` など) を使いません。基本は `"strict": true`、`"module": "preserve"`、`"moduleResolution": "bundler"`、`"verbatimModuleSyntax": true` です。

## 5.3 ESLint と Prettier

`eslint.config.js` はフラットな設定で 1 つにまとめます。ESLint の推奨に加えて、typescript-eslint の `recommendedTypeChecked`、eslint-plugin-svelte の推奨、Prettier との衝突を防ぐ設定を重ねています。API のパッケージ (`packages/private/api`) には、eslint-plugin-hono の推奨と `hono/route-grouping` もかけます。同じパスのルートが離れていると、そのパスで受け付けるメソッドを見落としやすいためです。単体テストには @vitest/eslint-plugin、E2E テストには eslint-plugin-playwright の推奨をかけ、`.only` の消し忘れ、条件しだいで実行されない検証、不安定な待ち方などを見つけます。正規表現には eslint-plugin-regexp の推奨をかけ、入力によって極端に遅くなる書き方や、使っていないグループなどを見つけます。`eslint-disable` には、@eslint-community/eslint-plugin-eslint-comments で、理由を書くことを求めます。`packages/private/core` では、Node.js のモジュールの import、`fetch`、現在時刻の取得を禁止し、I/O が入らないようにします。`packages/private/db` では、Drizzle の `delete` と `update` に `where` を付けることを求め、表のすべての行を誤って消したり書き換えたりしないようにします。eslint-plugin-drizzle は、安定版が 2023 年から更新されておらず、使っているパッケージを依存に書いていないので、ESLint に初めからある `no-restricted-syntax` を使います。eslint-plugin-sonarjs と eslint-plugin-unicorn からは、書き間違いや消し残しを見つけるルールを選んで使います。@e18e/eslint-plugin からは、配列のコピーと並べ替えを `toSorted()` にするなど、新しい標準の書き方にそろえるルールと、もっと軽い代わりがある依存を `package.json` に足すと知らせるルールを使います。eslint-plugin-no-unsanitized で `innerHTML` などへの代入を禁止し、eslint-plugin-baseline-js で、主要なブラウザで広く使えるようになっていない API を画面で使うと知らせます。JSON は、@eslint/json でキーの重複などを調べます。学内マップのデータ (`.layia`) は、`@layia/eslint-plugin` の推奨の設定で、書き間違いと部屋の重なりなどを調べます。

プラグインは推奨の設定から始め、指摘されたらコードのほうを直します。好みのルールが多いプラグインだけは、使うルールを選びます。ルールを無効にするのは、誤検出が多いときと、直すとコードが悪くなるときだけで、理由を `eslint.config.js` か `eslint-disable` の行に書きます。無効にする範囲は、その行か、`eslint-enable` で閉じた範囲にとどめます。ライブラリの不具合を避けるなど、あとで消すつもりのものには、Issue の番号も書きます。要らなくなった `eslint-disable` は ESLint が警告するので、残りません。警告を見過ごさないよう、`--max-warnings 0` で警告も失敗にします。

プラグインを足すときは、指摘の件数ではなく、直す価値のある指摘がどれだけあるかを見て決めます。プラグインをメジャーの版に上げるときと、`pnpm lint:ci` が手元で 1 分を超えるようになったときは、ルールを見直します。時間は `TIMING=all` を環境変数に付けて `pnpm lint:ci` を動かすと、ルールごとに出ます。型情報を使うルールは、最初に動いたものに型情報を作る時間が乗るので、そのルールが遅いとは限りません。`eslint-disable` が多いルールは、設定で対象を絞るか、外します。`svelte/no-navigation-without-resolve` だけは、外部へのリンクと、`resolve` した URL に検索の条件を足すリンクで無効にする行が多くあります。それでも、アプリの中のリンクで `resolve` を忘れると置き場所を変えたときに開けなくなるので、残しています。

Promise を `await` し忘れるなど、実行時の不具合につながる書き方を検出するため、型情報を使うルールを有効にしています。非推奨になった API を使っていないかも、型情報から調べます。検査には時間がかかります。

手元の `pnpm lint` は、前回から中身の変わっていないファイルをキャッシュで飛ばします。全体の検査は 40 秒ほど、変更がなければ 3 秒ほどです。ただし、型を変えたときに、それを使う側のファイルは中身が同じなので検査し直されません。CI では `pnpm lint:ci` でキャッシュを使わずに全体を検査し、この見落としを防ぎます。`--concurrency` での並列化や、`apps` とそれ以外に分けた同時の実行は、それぞれで型情報を作り直すため、ほとんど速くならないか、かえって遅くなります。

`.svelte` の型の検査では、svelte-eslint-parser の実験的な機能 (`SVELTE_ESLINT_PARSER_EXPERIMENTAL_TS_SYS_HOOK`) を有効にしています。この機能がないと、TypeScript はディスクの `.svelte` をそのまま読み、parser が変換した内容と食い違うので、`.svelte` を 1 つ検査するたびに型情報を作り直します。有効にすると、リポジトリ全体の lint は 50 秒ほどから 35 秒ほどになります。環境変数は `eslint.svelte-ts-sys-hook.js` で設定し、`eslint.config.js` の最初に読み込みます。parser は読み込まれたときに環境変数を見るので、ほかの import より先に設定する必要があるためです。実験的な機能なので、svelte-eslint-parser の更新で動かなくなったら、このファイルを消せば元の動きに戻ります。

Prettier は、タブでのインデント、シングルクォート、1 行 100 文字を基本にしています。Markdown と YAML だけは、インデントにスペースを使います。`.layia` は `@layia/prettier-plugin` が Layia の標準の書き方に整えるので、これらの設定の影響を受けません。

### 使っていないコードを knip で見つける

`pnpm knip` は、どこからも使っていないファイル、export、依存と、ファイルどうしの循環した読み込みを調べます。CI でも動かし、1 つでもあれば失敗にします。今ある分を見逃す一覧は作りません。設定は `knip.jsonc` にあり、誤検出を除くときは理由を書きます。npm に公開するパッケージの export は、リポジトリの中で使っていなくても利用者が使うので、調べません。

テストだけが使っている export は、使っているものとして扱われます。本体で使っているかは、`pnpm exec knip --production` で調べられます。

## 5.4 よく使うコマンド

| コマンド         | 内容                                                                                          |
| ---------------- | --------------------------------------------------------------------------------------------- |
| `pnpm dev`       | 開発サーバーを起動する                                                                        |
| `pnpm lint`      | ESLint (変わったファイルだけ)                                                                 |
| `pnpm lint:ci`   | ESLint (キャッシュを使わず、すべてのファイル)                                                 |
| `pnpm knip`      | 使っていないファイル、export、依存と、循環した読み込みを調べる                                |
| `pnpm format`    | Prettier で整形する。`pnpm format:check` は確認だけ                                           |
| `pnpm typecheck` | `tsc --noEmit` と svelte-check                                                                |
| `pnpm test:docs` | 文書のリンク、コマンド、スキルの一覧と、依存の図だけを確かめる (`pnpm test` にも含まれる)     |
| `pnpm test`      | Vitest                                                                                        |
| `pnpm test:e2e`  | Playwright                                                                                    |
| `pnpm build`     | 本番用にビルドする。ページごとの JavaScript の容量も検査する ([3.1](03-quality.md#31-目標値)) |

CI では、これらのコマンドに加えて、秘密情報の混入検査とコミットメッセージの検査を実行します ([5.6](#56-ci-は-github-actions-で回す))。

## 5.5 依存の更新は Dependabot にまとめる

Dependabot は、依存の新しい版が出たときに、更新の PR を自動で作る GitHub の機能です。設定は `.github/dependabot.yml` にあり、npm (pnpm workspace と catalog) と GitHub Actions のアクションを更新します。

### 更新の扱い

| 更新の種類                          | 扱い                                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------ |
| パッチとマイナー                    | 1 週間に 1 回 (月曜の 10 時) 1 つの PR にまとめ、CI が通れば自動でマージする                           |
| メジャー                            | パッケージごとに PR を作り、`major` のラベルを付ける。作るのは上と同じ周期で、自動ではマージしない     |
| SMUI (`@smui/*`、`@smui-extra/*`)   | 版をそろえて使うので、ほかのパッケージとは別の PR にまとめる                                           |
| 脆弱性の修正                        | Dependabot security updates が、周期を待たずに PR を作る                                               |
| GitHub Actions のアクション         | コミットのハッシュで固定し、上と同じ周期で 1 つの PR にまとめて更新する                                |
| Node.js (`.nvmrc`) と `@types/node` | 対応の下限の 24 系から上げない ([4.1](04-packages.md#41-選ぶ基準と版の方針) の例外)。`.nvmrc` は対象外 |

公開から 3 日たっていない版は取り込みません (`cooldown`)。公開直後に乗っ取られた版や、すぐに取り下げられた版を避けるためです。間接的な依存は、直接の依存を上げたときと、脆弱性の修正のときにだけ上がります。lockfile だけを定期的に更新することはしません。ワークフローの `docker run` で使う gitleaks のイメージは、Dependabot の対象にならないので、手で上げます。

自動マージは、ワークフロー `Dependabot の自動マージ` が有効にします。パッチとマイナーの PR では、GitHub の自動マージを有効にし、ruleset の必須の検査が通るとマージされます。CI が落ちた更新はマージされず、PR が残ります。残った PR は、直すか、その版を見送るかを判断します。

自動マージは、GitHub App のトークンで有効にします。ワークフローの既定のトークン (`GITHUB_TOKEN`) で有効にすると、マージしたときの main への push でワークフローが動かず、CI、Release、Deploy が走らないためです。

### 使い始める手順

自分のフォークで使うときは、GitHub の画面で次の設定をします。

1. GitHub App を作る。権限は Repository permissions の Contents と Pull requests を Read and write にし、対象のリポジトリに入れる
2. リポジトリの Settings の Secrets and variables の Dependabot に、App の Client ID を `AUTO_MERGE_APP_CLIENT_ID`、秘密鍵を `AUTO_MERGE_APP_PRIVATE_KEY` として登録する。Dependabot が起こしたワークフローは、Actions の secret を読めない
3. Settings の General で、「Allow auto-merge」を有効にする
4. Settings の Rules で main に ruleset を作り、「Require status checks to pass」に CI の必須のジョブを登録する。これがないと、CI を待たずにマージされてしまう
5. Settings の Advanced Security で、Dependabot alerts と Dependabot security updates を有効にする

## 5.6 CI は GitHub Actions で回す

ワークフローは `.github/workflows/` に置いています。

| ワークフロー              | 動くとき                 | 内容                                                                                                                                   |
| ------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `CI`                      | PR と、main への push    | 検査とビルド、E2E テスト、秘密情報の混入検査、コミットメッセージの検査                                                                 |
| `CI を飛ばす頼み`         | PR へのコメント          | コメントに `!ignore_ci` とあれば、その PR の `CI` を動かし直す (重い検査を飛ばすかは `CI` が決める)                                    |
| `Windows での単体テスト`  | main への push           | Windows で `pnpm install` と `test` を動かし、手元の開発環境で壊れていないかを見る。PR の待ち時間を延ばさないよう、CI とは別にしている |
| `Dependabot の自動マージ` | Dependabot の PR         | パッチとマイナーの更新に自動マージを設定する ([5.5](#55-依存の更新は-dependabot-にまとめる))                                           |
| `Release`                 | main の CI が通ったとき  | CI が作ったリリースの tar.gz を、GitHub Releases に置く                                                                                |
| `Deploy`                  | `Release` が終わったとき | VPS に新しいリリースを入れる                                                                                                           |
| `節目の版のリリース`      | 手で起動                 | patch、minor、major、または版の番号を指定して、節目の版のリリースを作る                                                                |
| `ミラーへの複製`          | main とタグの push       | ミラーのリポジトリへ複製する                                                                                                           |

### `CI` のジョブ

| ジョブ                   | 内容                                                                                                                                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| CI を飛ばすかの判定      | PR のときだけ動き、検査とビルド、E2E テストを飛ばすかを決める (下の「PR で重い検査を飛ばす」)                                                                                                                                        |
| 文書の検査               | `test:docs`。文書だけの PR でも動かす                                                                                                                                                                                                |
| 整形と lint              | `format:check`、`lint:ci`、`knip`                                                                                                                                                                                                    |
| 型の検査                 | `typecheck`、`typecheck:ts6`、クライアントの型の作り忘れの確認                                                                                                                                                                       |
| 単体テスト               | `test`                                                                                                                                                                                                                               |
| ビルドとリリースの確認   | `build` (ページごとの JavaScript の容量の検査を含む)、反映のスクリプトの検査、リリースの tar.gz を作って本番と同じエントリーポイントで起動できるかの確認。main への push では、tar.gz を artifact (`release`) に置き、Release が使う |
| 検査とビルド             | 文書の検査から、ビルドとリリースの確認までの 5 つの結果をまとめる。5 つは並べて動かし、待ち時間を短くする。必須のジョブはこの名前で登録している                                                                                      |
| E2E テスト               | Playwright。ブラウザは Chromium だけを入れる                                                                                                                                                                                         |
| 秘密情報の混入検査       | gitleaks と、本番のドメインの混入検査                                                                                                                                                                                                |
| コミットメッセージの検査 | PR に含まれる各コミットと PR のタイトルを commitlint で検査する。マージは merge commit で行い、PR の中のコミットは main の履歴に残り、merge commit のメッセージは PR のタイトルになるため。PR のときだけ動く                         |

これらは、main の ruleset で必須のジョブにしています。コミットメッセージの検査は main への push では飛ばされますが、GitHub は、飛ばされたジョブを成功として扱います。

### PR で重い検査を飛ばす

次のどちらかのとき、PR の検査とビルド、E2E テストを飛ばして、待ち時間を短くします。文書、秘密情報、コミットメッセージの検査は、すぐに終わるので、いつも動かします。

- 文書だけの変更 (`*.md`、`docs/`、`.github/ISSUE_TEMPLATE/`)。main への push の `paths-ignore` と同じ範囲です
- PR のタイトルか本文、またはコメントに `!ignore_ci` とある。書いた人が、リポジトリの所有者かメンテナー (役割が admin か maintain) のときだけ受けます。外部の人や、書き込みの権限だけの人が書いても飛ばしません。コメントで頼むと、`CI を飛ばす頼み` が CI を動かし直します

必須のジョブがあるので、`paths-ignore` でワークフローごと止めると、PR をマージできなくなります。そのため、判定のジョブ (`scripts/workflows/ci/ci-skip.js`) で決め、重いジョブを `if` で飛ばします。判定に失敗したときは、飛ばさずにすべて動かします。

### 共通の書き方

- pnpm は `pnpm/action-setup` で入れます。版は `package.json` の `packageManager` から読まれます
- Node.js は `actions/setup-node` の `node-version-file: .nvmrc` で入れ、`cache: pnpm` で依存のダウンロードをキャッシュします。手元と CI で Node.js の版が食い違いません
- 依存は `pnpm install --frozen-lockfile` で入れます。lockfile と `package.json` がずれていれば失敗します
- ワークフローの権限は、既定で `contents: read` に絞ります。書き込みが要るジョブだけ、個別に足します
- 同じブランチで新しい push があったら、古い実行は `concurrency` で取り消します
- アクションはコミットのハッシュで指定し、Dependabot が更新します。タグは付け替えられることがあるためです

### E2E テストのログイン

Google のログインは、CI で自動化できません。E2E テストでは、テスト用の OpenID Connect のサーバーを立てて、Google の代わりにします。本番と同じ openid-client の手順を通るので、ログインの処理を試験用に分岐させずに済みます。

E2E テストはファイル単位で並列に実行します。`e2e/global-setup.ts` がテスト用の OpenID Connect サーバーを 1 つ起動します。ブラウザは `x-e2e-worker` ヘッダーでワーカーを識別できるようにし、サーバーはログインに使うアカウントと ID トークンの検証条件をワーカーごとに保持します。

管理画面や Webhook の上限など、全体の設定を書き換えるテストファイルは、ほかのファイルの完了後に Playwright の teardown プロジェクトで実行します。ほかのテストが失敗したときも実行します。

テストが DB に直接書き込むときは、最初に書き込みロックを取得して、サーバーによる書き込みの完了を待てるようにします。

### 秘密情報の混入検査

- gitleaks は、公式の Docker イメージで CLI を直接動かします。gitleaks の GitHub Action は、組織のアカウントのリポジトリではライセンスキーを求めるためです
- 本番のドメインがコミットされていないかは、`git grep` で追跡中のファイルを検査します。探す文字列は Actions の secret に置きます。secret はログで伏せられるので、ドメインがログにも残りません。フォークからの PR では secret を読めないので、この検査は飛ばします

### リリース

main の CI が通ると、ビルドしてから次のファイルを GitHub Releases に置きます。VPS の更新スクリプトは、これを取得します。main から作るリリースは、`build-<コミットの短いハッシュ>` という名前のプレリリースです。節目の版は、手でタグを打つか、`節目の版のリリース` のワークフローで作ります。

- ビルド済みのアプリ、`deploy/`、better-sqlite3 だけを依存に持つ `package.json` をまとめた tar.gz
- 同梱したライブラリのライセンス文 (`THIRD_PARTY_LICENSES.txt`)
- tar.gz の SHA-256 のチェックサム
- ビルド結果のハッシュ。中身が前のリリースと同じなら (文書だけの変更など)、更新スクリプトは再起動を省く

`節目の版のリリース` で `sha` を空欄にすると、実行するブランチの履歴を第 1 親に沿ってたどり、最新の公開済みビルドのコミットを使います。npm の版を更新するコミットなど、CI が省略されたコミットは飛ばします。`sha` を指定した場合は、そのコミットに対応する公開済みビルドが必要です。対象のコミットはジョブのログに表示されます。

### npm への公開

npm に公開するのは、`funmary` (コマンド)、`@funmary/client`、`@funmary/mcp` の 3 つだけです。ほかのパッケージは `private` で、テスト (`scripts/publishable-packages.test.js`) が、この 3 つ以外に `private` を外したものがないこと、公開の設定 (範囲、provenance、含めるファイル) がそろっていることを確かめます。

- 公開は、ワークフロー `Publish npm` を、GitHub の Actions の画面から、手で実行して行います。入力は、`patch`、`minor`、`major` (npm にある、いちばん新しい版から上げます。まだなければ `0.0.0` から)、または版そのもの (`1.0.0`、`1.1.0-beta.0` のような先行版も可) です。3 つは、同じ版で出します。dist-tag は、空なら、先行版は先行版の名前 (`beta` など)、通常の版は `latest` になります
- main の最新から、CI と同じ検査 (整形、lint、型、単体テスト) を通し、版を 3 つの `package.json` に書き込んでビルドし、`pnpm pack` で tar.gz にして (`workspace:*` の依存が、公開する版に書き換わる)、依存される順 (client、mcp、funmary) に、npm の CLI で公開します。npm にある版は飛ばすので、途中で失敗しても、同じ版でやり直せます
- 公開したあと、版を書き込んだコミット (`chore(release): ...`) と、`npm-v<版>` のタグを、GitHub App (`funmary-release`) の名前で main に push します。main は保護されていて、この App だけが、ruleset の例外です。コミットには `[skip ci]` を付け、CI と本番へのデプロイは動かしません。App の ID と秘密鍵は、リポジトリの変数 `RELEASE_APP_CLIENT_ID` と secret `RELEASE_APP_PRIVATE_KEY` に置きます
- 公開のあと、`npm-v<版>` のタグと GitHub Release (変更の一覧は、自動で作る) を作ります。`v*` のタグは、アプリ本体の節目の版が使っているので、別の名前にしています。アプリの更新は、最新の Release (latest) を見るので、npm の Release は、latest にしません
- npm の trusted publishing (OIDC) で公開するので、npm のトークンを secret に置きません。公開の記録には、どのコミットから、どのワークフローで作ったかを示す provenance が付きます。npm 側で、3 つのパッケージのそれぞれに、このリポジトリ (`funmary-app/funmary`) とワークフローのファイル名 (`publish-npm.yml`) を、公開者 (trusted publisher) として登録しておきます
- 公開するパッケージのエントリーポイントは、ビルドした `dist` を指します (開発では `src` を指します)。ビルドは tsdown で、ESM と型定義を作ります
