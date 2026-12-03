# =====================================================================
# AIROUTE 콘텐츠 자동화 워커 — Node 20 + FFmpeg + Chromium (플랜 4-3절)
#
# 빌드 컨텍스트는 반드시 "레포 루트"(c:\dev\airoute)여야 한다. 워커가
# src/remotion/* 와 src/lib/restart/video/* 를 상대 경로로 직접 import해서
# Remotion 템플릿 버전을 Next.js 스튜디오와 한 벌로 고정하기 때문이다
# (worker/README.md "코드 공유 전략" 참고).
#
# 빌드 예:
#   cd c:\dev\airoute
#   docker build -f worker/Dockerfile -t airoute-content-worker .
#
# /app/node_modules 에는 src/remotion, src/lib/restart/video 가 직접 import
# 하는 패키지만 둔다. 레포 루트 npm ci(Next.js 전체)는 Railway 빌더 메모리를
# 넘겨 exit 137 로 죽는다.
# =====================================================================

FROM node:20-bookworm-slim AS deps-root
WORKDIR /app
COPY worker/runtime-deps/package.json worker/runtime-deps/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:20-bookworm-slim AS deps-worker
WORKDIR /app/worker
COPY worker/package.json worker/package-lock.json ./
RUN npm ci --omit=dev

FROM node:20-bookworm-slim AS runtime
ENV DEBIAN_FRONTEND=noninteractive

# Chromium(Remotion 헤드리스 렌더용) + FFmpeg(인코딩/먹싱) + 한글 폰트
# (Noto Sans/Serif CJK — 이게 없으면 자막/AI 표시 한글이 네모(tofu)로 깨진다).
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    ffmpeg \
    fonts-noto-cjk \
    ca-certificates \
    libnss3 \
    libnspr4 \
    libxss1 \
    libxtst6 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    libpango-1.0-0 \
    libcairo2 \
    && rm -rf /var/lib/apt/lists/*

ENV CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
ENV NODE_ENV=production

WORKDIR /app
COPY --from=deps-root /app/node_modules ./node_modules
COPY --from=deps-worker /app/worker/node_modules ./worker/node_modules

# 워커가 상대 경로로 import하는 Next.js 레포 소스(템플릿 + 공유 스키마/유틸).
COPY src/remotion ./src/remotion
COPY src/lib/restart/video ./src/lib/restart/video

# 워커 자체 소스.
COPY worker/package.json worker/tsconfig.json ./worker/
COPY worker/src ./worker/src

WORKDIR /app/worker
CMD ["node", "node_modules/.bin/tsx", "src/index.ts"]
