# 베이스 이미지는 태그+digest로 고정한다 — 태그만 두면 같은 커밋도 빌드 시점마다 다른 node·alpine이 들어간다.
# 세 단계가 같은 digest를 써야 한다(deps에서 설치한 네이티브 모듈을 runner가 그대로 쓴다). 갱신은 dependabot(docker)이 PR로 올린다
# 1. 의존성 설치 단계
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

# 2. 빌드 단계
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG DEPLOYMENT_VERSION
ENV DEPLOYMENT_VERSION=$DEPLOYMENT_VERSION
# NEXT_PUBLIC_* 원본은 .env.production.public 하나다 — next build가 production 빌드에서 자동으로 읽는 .env.production으로 복사한다.
# (빌드 인자·ENV 나열 없음. 공개 값이라 이미지에 들어가도 된다.) 빈 값이 있으면 번들에 빈 값이 조용히 인라인되므로 빌드를 멈춘다.
RUN cp .env.production.public .env.production && if grep -nE '^[A-Z0-9_]+=[[:space:]]*(""|'"''"')?[[:space:]]*(#.*)?$' .env.production; then echo '.env.production.public 값 미기입' >&2; exit 1; fi

# 빌드 시 lightningcss 등이 해당 OS(Linux)에 맞춰 컴파일되거나 설치됩니다.
RUN npm run build

# 3. 실행 단계
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS runner
WORKDIR /app

ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# 빌드 결과물 중 실행에 필요한 파일만 복사
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

CMD ["node", "server.js"]