---
name: exploratory-test
description: Codec Converter の探索的テストの、サービスに固有の部分。探索的テストの Issue を進めるとき、Codec Converter をローカルで起動してブラウザで探索するとき、探索担当のサブエージェントに Codec Converter の起動の手順と勘所を渡すときに使う。探索担当に渡すパス、起動の手順と勘所、偽の AWS (DynamoDB / S3 / Batch) の場所を持つ。
---

# 探索的テスト (Codec Converter)

進め方の指針 (準備、探索担当の回し方、後片付け、起票の進め方、探索担当への共通の指示) は、nagiyu-platform の [`exploratory-test`](https://github.com/nagiyu/nagiyu-platform/blob/develop/.claude/skills/exploratory-test/SKILL.md) スキルにある。nagiyu-platform を `add_repo` で足し (読み取りだけでよい)、develop ブランチのそのスキルを読んで進める。このスキルは、指針の言う「サービスのスキル」にあたる。

記号の意味は次のとおり。

- `<ROOT>`: リポジトリルート
- `<W>`: web に割り当てたポート
- `<F>`: 偽の AWS に割り当てたポート

## 探索担当に渡すパス

| 記号 | 値 |
|---|---|
| `<web ディレクトリ>` | `<ROOT>/web` |
| `<docs ディレクトリ>` | `<ROOT>/docs` |
| `<CI ワークフロー>` | `<ROOT>/.github/workflows/check.yml` |

## 起動の手順

起動の形は、指針の共通の指示の「起動手順」の手順 3 を基本にし、ここでは「事前のビルド」と「渡す環境変数」だけを書く。

事前のビルド: `npm run build --workspace=@nagiyu/codec-converter-core`

ジョブの DB には `USE_IN_MEMORY_DB=true` の切り替えがあるが、S3 と Batch には無い。偽の AWS に `AWS_ENDPOINT_URL` で全部を向ける。

1. 偽の AWS を起動する: `FAKE_PORT=<F> node <ROOT>/capture/fake-aws.js` (`setsid` で起動し、グループ ID を控える)
2. web を、次の環境変数を渡して起動する。エンドポイントは `127.0.0.1` の IP にする (S3 が path-style になる。`localhost` だと virtual-host 形式になる)。`.env.test` が無いので、`DOTENV_CONFIG_PATH` と `NODE_OPTIONS` の指定は外し、環境変数を直接渡す。
    コンテナの環境変数にある `AWS_SESSION_TOKEN`・`AWS_PROFILE`・`AWS_CA_BUNDLE` は、`env -u` で外して起動する。

    ```
    AWS_ENDPOINT_URL=http://127.0.0.1:<F>
    AWS_ACCESS_KEY_ID=fakekey
    AWS_SECRET_ACCESS_KEY=fakesecret
    AWS_REGION=us-east-1
    DYNAMODB_TABLE_NAME=ダミー  S3_BUCKET=ダミー  BATCH_JOB_QUEUE=ダミー  BATCH_JOB_DEFINITION_PREFIX=ダミー
    ```

## 勘所

- 認証もロールも無い。画面はアップロードとジョブ詳細の 2 つだけ。
- ブラウザでは、web を `http://localhost:<W>` で開く。`http://127.0.0.1:<W>` で開くと、`next dev` が `/_next/hmr` へのクロスオリジンの要求を止め、ハイドレーションが終わらない。画面は出るが、ファイルを選んでも何も起きず、エラーも出ない。偽の AWS のエンドポイントは、上のとおり `127.0.0.1` のままにする。
- ブラウザから署名付き URL へ直接 PUT するので、偽のサーバーは CORS に応える。
- job と patch の引数は camelCase (`status` / `outputFile` / `errorMessage` / `expiresAt` など。`expiresAt` は秒)。偽のサーバーが保存時に、実データと同じ PascalCase (`Status` / `OutputFile` / `ErrorMessage` / `TTL` など) に直す。キーの `jobId` だけは camelCase のまま。
- 管理用: `POST /__admin/job` (seed)、`POST /__admin/patch {jobId,status,outputFile,errorMessage}` (状態の遷移)、`POST /__admin/toggles` (障害注入: s3PutFail / s3HeadFail / batchFail / ddbFail / delayMs)。
- アップロード中の「変換開始」ボタンは、role の名前で引けなくなる。`button[type=submit]` で取る。
- 偽のサーバーは、署名、チェックサム、DynamoDB の 400KB の上限を検証しない。
- 結果は偽のサーバーで確かめる。作られたジョブは `GET /__admin/items`、PUT されたファイルは `GET /__admin/objects`、Batch への投入 (`input.jobDefinition` など) は `GET /__admin/log` で見られる。
- `POST /__admin/toggles {"delayMs":1500}` で、アップロード中や読み込み中の画面を捕まえられる。障害注入は、終わったら全項目を戻す。
- 500MB を超えるファイルは、`truncate -s` で作った疎ファイルを `setInputFiles` に渡すと、すぐに用意できる。MIME が空のファイルや複数のファイルは、`DataTransfer` を作って `drop` のイベントで流す。
- 連打は、実際のダブルクリックではジョブが 1 件しかできない。DOM から同期でクリックを連発したときだけ多重になる。報告では、どちらで試したかを書き分ける。
- `POST /__admin/job` は、ストアの検証を通らない値 (`status` の列挙の外など) も入る。入れると取得の API が 500 になるので、データが不正なときの画面を作るのに使える。
- `ERROR_EVENTS_TABLE_NAME` を渡していないので、エラーを報告するたびに、それが無いという警告がサーバーのログに出る。探索には響かない。

### 勘所の足し方

探索担当が返す「このサービスを探索するときの勘所」のうち、次回の手戻りを減らすものを、この節に足す。コードや既存の E2E を読めば分かることは足さない。足すときは、探索的テストの Issue の対応として、このファイルを変える Draft の PR を出す。

## 偽の AWS

偽の AWS は `<ROOT>/capture/fake-aws.js` にある。起動方法、対応する API、管理用エンドポイントは先頭に書いてある。画面の撮影 (`capture/`) も、同じものを補助のプロセスとして使う。
