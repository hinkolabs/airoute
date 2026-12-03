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
# 알려진 트레이드오프: 레포 루트 package.json(Next.js 전체 의존성)을 그대로
# npm ci 하므로 이미지가 가볍지 않다(openai/stripe/apify 등 워커가 쓰지
# 않는 패키지도 함께 설치됨). 코드 공유(템플릿 버전 고정) 이점이 이미지
# 크기보다 중요하다고 판단해 v1은 이 방식으로 간다 — 추후 src/remotion +
# src/lib/restart/video만 뽑아낸 별도 패키지로 분리하는 최적화는 2단계
# 이후 트래픽이 늘면 고려한다.
# =====================================================================

FROM node:20-bookworm-slim AS deps-root
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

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
