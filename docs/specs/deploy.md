---
sources:
  - infra/bin/app.ts
  - infra/lib/codec-converter-stack.ts
  - infra/lib/github-actions-stack.ts
  - .github/workflows/deploy.yml
sources_hash: 9ccd106f05bf7b1bfd478aca1c4e43472ca0425022c90e5b3f9241a1d4ec3932
---

# Codec Converter のデプロイ先

Codec Converter の Web は Lambda (コンテナイメージ) の Function URL を CloudFront の背後に置いて公開する。変換の実行は AWS Batch が行う。アプリ本体のリソースは 1 つのスタックにまとまっている。dev と prod の両方にデプロイする。

## ホスト名

| 環境 | ホスト名 |
|---|---|
| dev | `codec-converter.dev.nagiyu.com` |
| prod | `codec-converter.nagiyu.com` |

ホスト名は、共通のホスト名の組み立て関数ではなく、SSM のドメイン名 (`ACM_DOMAIN_NAME`) の値の前に `codec-converter.` を付けて作る (`infra/lib/codec-converter-stack.ts`)。SSM の値はアカウントごとに違い、dev アカウントでは `dev.nagiyu.com`、prod アカウントでは `nagiyu.com` が入る。そのため dev と prod で分岐せず同じ式で足りる。

DNS レコードは、dev だけ `NagiyuCodecConverterDev` が自分のスタックで ALIAS を作る。prod は shared の CNAME 一覧に入っており、このスタックでは作らない。詳しくは nagiyu-platform の [DNS レコードの作り方](https://github.com/nagiyu/nagiyu-platform/blob/develop/docs/platform/specs/deploy.md#dns-レコードの作り方) を参照。

## スタック

`infra/bin/app.ts` が作る。環境は CDK の context `env` (既定は `dev`) で決まり、`{Env}` は `Dev` または `Prod`。dev と prod は別の AWS アカウントにある。

| スタック | 役割 | 含むリソース |
|---|---|---|
| `NagiyuCodecConverterECR{Env}` | Web のイメージの置き場 | ECR リポジトリ |
| `NagiyuCodecConverterBatchECR{Env}` | 変換ワーカーのイメージの置き場 | ECR リポジトリ |
| `NagiyuCodecConverter{Env}` | アプリ本体 | S3 バケット、DynamoDB テーブル、Lambda (Function URL つき)、AWS Batch、CloudFront、Route53 の ALIAS (dev のみ) |
| `NagiyuCodecConverterGitHubActions{Env}` | このリポジトリの GitHub Actions が AWS に入るためのロール | IAM ロール (dev のアカウントは `codec-converter-github-actions-dev` と `-pr`、prod のアカウントは `-prod`) |

アプリのスタックのリージョンは、環境変数 `CDK_DEFAULT_REGION` で決まり、既定を持たない。ロールのスタックは、未設定なら `us-east-1`。

### GitHub Actions のロール

ロールは、同じ名前の GitHub Environment (`dev` / `prod`) のジョブか、PR のジョブ (`-pr`) だけが引き受けられる。権限は、デプロイが実際に使う操作を、このサービスの資材に絞っている。どのロールにも同じ権限が付く。

| 権限 | 使うところ |
|---|---|
| CDK の bootstrap のロール (`cdk-hnb659fds-*`) の引き受け | `cdk diff` と `cdk deploy` |
| `nagiyu-codec-converter-ecr-{env}` と `nagiyu-codec-converter-batch-ecr-{env}` への push (push の最後に確かめるマニフェストの読み取りを含む) と、ECR のログイン | イメージの push |
| `NagiyuCodecConverter*` のスタックの `cloudformation:DescribeStacks` | スタックの出力の読み取り |
| public ECR のログイン | イメージのビルド (ベースイメージの pull) |

ロールができるまで CI は AWS に入れないため、スタックを最初に作るときは、合成したテンプレートを人が CloudFormation の画面から上げる。

## デプロイの流れ

`.github/workflows/deploy.yml` が行う。

| 項目 | 内容 |
|---|---|
| トリガー | develop・`integration/**`・master への push (文書・テスト・画面の撮影の仕組み・検査のワークフローなど、デプロイする資材に関わらないものだけの変更では走らない)。手動実行 (環境と、差分を見るだけ (`diff`) かデプロイまで行う (`deploy`) かを選ぶ。dev へデプロイするときは、対象の PR 番号と、ロックを持ち越すかを渡す。デプロイせずに、ロックを持ち越しに付け替えるだけにもできる (`hold-only`)) |
| デプロイ先の環境 | 手動実行は選んだ環境。master への push は prod、それ以外の push は dev |
| AWS の認証 | デプロイ先の環境と同じ名前の GitHub Environment の変数 `AWS_ROLE_ARN` のロール |
| 並行実行 | 環境ごとに直列化する。実行中の run は止めず、待機中は最新だけ残す。dev のロックの判定と書き込みも、この直列化の中で行う |
| dev の排他 | dev へのデプロイは、ロックで、ほかのブランチのデプロイと排他する (下の「dev のロック」) |
| イメージのタグ | コミットの SHA。web と batch で同じ |
| 版 | web と batch の、それぞれの `package.json` の `version`。イメージのビルドの `APP_VERSION` に渡す。CDK に渡す `APP_VERSION` は web の版 |

```mermaid
flowchart TD
    A[diff<br/>dev のロック・全スタックの差分] --> B[infrastructure-base<br/>ロール・ECR 2 つ]
    B --> C[build<br/>web と batch のイメージ]
    C --> D[infrastructure-app<br/>全スタック]
    D --> E[verify<br/>ヘルスチェック]
```

| ジョブ | 内容 |
|---|---|
| `diff` | dev へデプロイするときは、先にロックを取る (下の「dev のロック」)。全スタックの `cdk diff` をログに残す。手動実行で `diff` を選んだときは、ここで終わる |
| `infrastructure-base` | ロールと、ECR の 2 スタックをデプロイする。ロールに足した権限が、同じ実行の後続のジョブから効くよう、ロールのスタックを先に置く |
| `build` | ECR のスタックの出力からリポジトリを取り出し、web と batch のイメージを並行してビルドして push する |
| `infrastructure-app` | 全スタックをデプロイする (`--all`) |
| `verify` | アプリ本体のスタックの出力から CloudFront のドメイン名 (`CloudFrontDomainName`) を取り出し、そのドメインの `/api/health` が 200 を返すまで確かめる。dev では、載せたブランチとコミットを、ロックの置き場の `codec-converter/current` に書く |

CloudFront のキャッシュ削除は行わない。

### dev のロック

dev へのデプロイ (push と、手動実行の `deploy`) と、手動実行の `hold-only` では、`diff` の初めに nagiyu-workflows の dev のロックの部品を呼ぶ。ロックの置き場は dev のアカウントの S3 バケット `nagiyu-dev-lock` で、キーの形と部品の振る舞いは [nagiyu-workflows の dev のロック](https://github.com/nagiyu/nagiyu-workflows/blob/develop/docs/dev-lock.md) にある。手動実行の `diff` と、prod へのデプロイでは、ロックを使わない。

| 場面 | 振る舞い |
|---|---|
| push で、先頭のコミットをマージコミットに持つ PR を引けない | デプロイせずに、成功で終わる (`diff` の後続のジョブは走らない) |
| ほかのブランチのロックがある | 持ち主を警告に出し、差分を取らずに `diff` が成功で終わる。後続のジョブは走らず、デプロイしない。ロックが消えたら、手動実行で流し直す |
| 手動実行 | 渡した PR 番号をロックの持ち主にし、実行したブランチの最新を載せる。持ち越しを選ぶと、ロックのキーを `pr-{PR 番号}.hold` にする |
| 手動実行の `hold-only` | デプロイせずに、渡した PR 番号のロックを `pr-{PR 番号}.hold` に付け替えるだけにする。環境は dev を選ぶ (prod では失敗する) |
| develop で走る | ロックを取る前に、マージ元の integration のロックを、持ち越しを含めてすべて消す |

ロックへの読み書きは、dev のロール (`codec-converter-github-actions-dev`) で行う。権限はロックのバケットのポリシーが与えるので、ロールのスタックには足さない ([dev のロックの置き場](https://github.com/nagiyu/nagiyu-shared-infra/blob/develop/docs/specs/resource/dev-lock.md))。

## 理由

ECR のスタックを本体と分けるのは、本体より先にデプロイしてイメージを push できる状態にするためである。
