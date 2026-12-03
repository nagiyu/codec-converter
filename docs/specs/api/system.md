---
sources:
  - web/src/app/api/health/route.ts
sources_hash: 3232b339b353f726a80a7fac9a3612a4cfcf59c7bd38658f1b106362eee91522
---

# システム系の API

業務の機能ではない API。死活確認だけがある。

## エンドポイント

| メソッド | パス | 権限 |
|---|---|---|
| GET | `/api/health` | なし |

## 入力と出力

- `{ status: 'ok', service: 'codec-converter', version, timestamp }` を返す。`version` は環境変数 `APP_VERSION`、なければ `1.0.0`。`timestamp` は ISO 8601
- 入力はない。DynamoDB、S3、Batch への接続は確かめず、サーバーが応答できるかだけを示す

## エラー

- ここで返すエラーを決めていない

## つながり

```mermaid
flowchart TD
    M[死活確認の呼び出し元] --> H["/api/health"]
```
