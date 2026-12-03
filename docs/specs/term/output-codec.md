---
sources:
  - core/src/types.ts
  - core/src/constants.ts
  - batch/src/index.ts
  - web/src/app/page.tsx
sources_hash: 7131d6d5f4f4ca6a382eddbf945490e1c0f3c2fd92b50ade09f3761c65c067dc
---

# 出力コーデック

変換後の動画の形式。利用者が[アップロード画面](../screen/upload.md)で 1 つ選ぶ。`h264`、`vp9`、`av1` の 3 種類で、入力は MP4 だけ。

## 説明

| 値 | 画面の表示 | 動画 | 音声 | 品質 | コンテナ |
|---|---|---|---|---|---|
| `h264` | H.264 - 互換性重視 (MP4) | `libx264` | `aac` | `-crf 23` | `mp4` |
| `vp9` | VP9 - バランス型 (WebM) | `libvpx-vp9` | `libopus` | `-crf 30` | `webm` |
| `av1` | AV1 - 高圧縮率 (WebM) | `libaom-av1` | `libopus` | `-crf 30 -cpu-used 4` | `webm` |

- 既定は `h264`
- 音声のビットレートは指定せず、FFmpeg の既定に任せる
- 出力の S3 キーの拡張子はコンテナで決まる (`h264` は `.mp4`、それ以外は `.webm`)
- ジョブのコーデックによって、Batch の[ジョブ定義のサイズ](./job-definition-size.md)も変わる
