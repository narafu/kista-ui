## 환경변수

목록은 `.env.example`이 SSOT다(`NEXT_PUBLIC_*` 8개: 카카오 클라이언트 ID, Firebase FCM 7개 + 서버·빌드·도구 키). 코드는 `process.env`를 `shared/lib/env.ts`에서만 읽는다(테스트·설정 파일·`scripts` 제외).

- 새 `NEXT_PUBLIC_*` 추가 시 고칠 곳은 `.env.example`, 레포 루트 `.env.production.public`(평문 커밋), `shared/lib/env.ts` 셋이다. 빌드 값의 원본은 `.env.production.public` 하나다 — `Dockerfile`이 이 파일을 `.env.production`으로 복사해 `next build`가 읽는다(`ARG`/`ENV`·compose args·workflow build-args 없음, 빈 값이 있으면 빌드 실패). 공개 클라이언트 번들에 노출되는 값이라 평문 커밋이 안전하다는 판단이고, GitHub Secrets는 쓰지 않는다.
- 그래서 로컬 `docker compose build`도 운영 공개 값으로 빌드된다(로컬 `.env`보다 `.env.production`이 우선). kista-api 주소는 빌드 값이 아니라 compose의 `API_BASE_URL`이다(빌드에는 필요 없고, 없으면 api 호출이 실패한다).
- `DEPLOYMENT_VERSION`(빌드 인자, `server-deploy.yml`이 커밋 SHA로 전달)는 `next.config.ts`의 `deploymentId`로 쓰인다 — 배포 뒤 열려 있던 탭이 옛 청크를 요청하면 Next가 전체 새로고침으로 복구한다. 그래도 `ChunkLoadError`가 나면 `useReloadOnChunkError`가 30초 안에 1회 새로고침한다. 로컬 개발은 미설정.

## CORS / API 연동

- CORS는 `Origin` 헤더가 있는 요청에만 걸린다. Server Component fetch는 `Origin`을 보내지 않아 영향이 없고, 브라우저 요청은 Route Handler가 대신 보낸다.
- kista-api 로그에 요청이 없는데 403이면 CORS 필터 차단 가능성을 먼저 본다
- `CORS_ALLOWED_ORIGINS`에 UI 도메인(`https://kista-app.com`)이 등록돼 있어야 한다 — SSOT는 `kista-infra` 레포의 `secrets/kista-api.env`(sops 암호화, `sops edit secrets/kista-api.env`로 편집 후 커밋), kista-api 서버 `.env` 직접 수정은 다음 배포 때 덮어써져 무효
- `/api/meta` 계약이 바뀌는 배포(거래소·종목 메타 추가 등)는 kista-api를 먼저 배포하고 kista-ui를 나중에 배포한다 — UI가 새 필드(`enabled`·`fields`·`approvalRequired`·`benchmarkEtf` 등)를 필수로 읽어, 구 API에 새 UI가 붙으면 화면이 깨진다. UI 서버는 메타를 캐시하지 않으므로(`getMetaBundle`, `cache: 'no-store'`) API 배포 직후 바로 새 메타가 반영된다.
## Docker

설정:
- API URL: `API_BASE_URL=http://host.docker.internal:8080` + `docker-compose.yml` `extra_hosts: host-gateway` 설정
- Node.js 26 고정 — CI `node-version`과 `Dockerfile` 세 단계, `@types/node` 메이저를 함께 올린다(`@types/node`가 런타임보다 낮으면 새 API 타입이 빠진다). 직접 의존성 `undici` 8(SSE Route Handler)이 Node 22.19 이상을 요구하므로 그 아래로 내리지 않는다
- 이미지 최적화를 끄고(`images.unoptimized`) sharp·`@img`를 standalone 추적에서 뺀다(`next.config.ts`) — 이미지는 `public/` 로고뿐이다. 원격 이미지를 `next/image`로 최적화해야 하면 둘 다 되돌린다
- `.dockerignore`가 문서·`.claude`·워크플로·화면 점검 스크립트·`*.md`를 빌드 문맥에서 뺀다 — 빌드가 읽는 파일을 그 경로에 두지 않는다(`e2e/`는 `tests/`가 import해 타입 검사에 필요하다)
- 세부 쿠키, 프록시, Route Handler quirk는 `app/CLAUDE.md` 참고

## OCI 배포

kista-ui는 OCI(Oracle Cloud, arm64) 단일 인스턴스 `kista-api-server`에서 `kista-api`와 함께 운영된다. 토폴로지 상세는 `deploy/server/README.md` 참고.

- 배포 파일·롤백 runbook: `deploy/server/README.md`가 SSOT, 워크플로는 `.github/workflows/server-deploy.yml`
- 도메인: apex `kista-app.com` (kista-api `api.kista-app.com`, fida `fida.kista-app.com`와 구분)
- 헬스체크 대상: `app/api/health/route.ts` — 인증 불필요, Caddy·Docker healthcheck 공용
- 보안 헤더: 공용 헤더(HSTS 등)는 kista-infra Caddyfile `(site)` snippet 소유. 앱은 운영 빌드에만 CSP를 보내고(정책은 `shared/lib/csp.ts`) `X-Powered-By`를 끈다. 정책은 두 가지이고 둘 다 막는 정책(`Content-Security-Policy`)이다. 인라인 스크립트를 허용하는 바닥 정책은 `next.config.ts`가 모든 응답에 붙이고, 요청마다 바뀌는 nonce 정책은 `proxy.ts`가 화면 응답에서 같은 이름 헤더를 덮어 붙인다. 그래서 화면 응답에는 nonce 정책 하나만 실리고, 바닥 정책은 `proxy.ts`를 거치지 않는 응답(정적 파일·서비스 워커)에 남는다. nonce 정책은 Report-Only로 약 9일(2026-12-23~2027-01-01) 동안 `script-src` 위반 0건을 보고 막는 정책으로 바꿨다. 인라인 스크립트를 새로 넣으면 루트 레이아웃이 받는 nonce를 단다. `instrumentation-client.ts`가 zod의 eval 시험을 꺼 `script-src eval` 위반을 막는다. 위반은 관리자 오류 로그에 남는다(`GlobalErrorReporter`, source `csp`). Caddy가 CSP를 따로 붙이면 함께 적용되니 거기에는 두지 않는다. 막힌 기능이 생겨 되돌릴 때는 `proxy.ts`의 헤더 이름을 `content-security-policy-report-only`로 바꿔 배포한다
- 세부 절차는 `deploy/server/README.md`가 SSOT — 이 문서에는 요약만 유지
