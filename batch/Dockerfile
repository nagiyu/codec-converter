# ベースイメージ: Node.js 26 on Debian (FFmpeg含む)
FROM node:26-slim AS base

# FFmpegのインストール
RUN apt-get update && \
    apt-get install -y ffmpeg && \
    rm -rf /var/lib/apt/lists/*

# ビルドステージ
FROM base AS builder
WORKDIR /app

# ルートの package.json と、このサービスのワークスペースをコピー
COPY package*.json .npmrc ./
COPY core ./core/
COPY web ./web/
COPY batch ./batch/

# 依存関係をインストール（ソースコード存在下で実行）
# npm ci fails with "Exit handler never called" in Docker build environment
# Using npm install as workaround - still respects package-lock.json
RUN npm install --prefer-offline --no-audit

# モノレポのルートからビルド
RUN npm run build --workspace=@nagiyu/codec-converter-core
RUN npm run build --workspace=@nagiyu/codec-converter-batch

# 実行ステージ
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production

# モノレポのルートnode_modulesをコピー（依存関係のホイスティングに対応）
COPY --from=builder /app/node_modules ./node_modules

# 必要なビルド成果物とpackage.jsonをコピー
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/core/package*.json ./core/
COPY --from=builder /app/core/dist ./core/dist
COPY --from=builder /app/batch/package*.json ./batch/
COPY --from=builder /app/batch/dist ./batch/dist

# 一時ファイル用ディレクトリを作成
RUN mkdir -p /tmp && chmod 1777 /tmp

# ワーカースクリプトを実行
CMD ["node", "batch/dist/src/index.js"]
