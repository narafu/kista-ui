# kista-ui

[![Server Deploy](https://github.com/narafu/kista-ui/actions/workflows/server-deploy.yml/badge.svg)](https://github.com/narafu/kista-ui/actions/workflows/server-deploy.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-38bdf8)

KISTA(Key Investment Strategy & Trading Automation) — 정밀한 투자 전략을 기반으로 작동하는 다중 증권사 통합 자동매매 SaaS의 프론트엔드.
백엔드는 별도 저장소 [`kista-api`](https://github.com/narafu/kista-api)(Java 25 + Spring Boot 4)이며, 백엔드 내부 구조는 그쪽 README를 참고한다.

## 기술 스택

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui · React Query 5 · Firebase FCM

## 로컬 개발

```bash
cp .env.example .env.local   # 값 채우기 (API_BASE_URL 등)
npm install
npm run dev                  # http://localhost:3000
```

검증·스크립트는 `package.json`과 `docs/agents/commands.md`, 작업 규칙은 `CLAUDE.md` · `docs/agents/`, 아키텍처(요청 경로·FSD·인증 흐름·SSE)는 `docs/agents/architecture.md` 참고.

## 배포

`main` push 시 GitHub Actions가 arm64 Docker 이미지를 빌드하고 `kista-infra`에 배포를 요청(dispatch)하면, kista-infra reconcile이 OCI 단일 인스턴스 `kista-api-server`에 적용한다. Caddy·PostgreSQL·Redis와 백엔드는 같은 인스턴스를 공유하며(kista-infra 소유), 이 레포는 `kista-ui` 컨테이너만 배포한다.

- 상세·롤백 절차: `deploy/server/README.md`
- `NEXT_PUBLIC_*`는 빌드 타임 인라인 — 값은 `.env.production.public`(공개값, 평문 커밋)
- 로컬 Docker 실행: `docker compose up -d --build`
