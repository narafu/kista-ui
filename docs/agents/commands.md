## 자주 쓰는 명령어

npm 스크립트 목록은 `package.json`이 SSOT다 (`dev`/`build`/`typecheck`/`test`/`test:run`/`test:coverage`/`fetch:spec`/`gen:types` 등).

### shadcn/ui

```bash
npx shadcn@latest add <component> --yes
```

### 개발 로그 / 디버깅

```bash
cat /tmp/kista_dev.log | grep "Local:"   # dev 서버 실제 포트 확인
tail -f .next/dev/logs/next-development.log
npx playwright screenshot --browser chromium --viewport-size "1440,900" http://localhost:3000/path /tmp/out.png
cd ../kista-api && ./gradlew compileJava
npm run visual-diff -- <base-ref>   # 리팩토링 전후 화면 픽셀 비교 (scripts/visual-diff/README.md)
npm run a11y-check -- --url http://localhost:3000   # 접근성 회귀 점검: axe·포커스 링·다이얼로그 (scripts/a11y-check/README.md)
```

참고:

- `npm run lint`는 `--max-warnings 0`이라 warning도 실패로 처리한다 — 새 error·warning을 만들지 않는다. 의도된 미사용 변수·인자는 `_` 접두로 표기한다. 쓸모없어진 `eslint-disable` 주석은 lint 오류다(`reportUnusedDisableDirectives: 'error'`). 기본 검증은 `npm run typecheck` + `npm run lint`.
- `npm run knip`은 미사용 파일·export·의존성 점검이며 0건 상태다 — 의도적 예외(자동 생성 파일, 수동 실행 스크립트, 공개 API 유지 export)는 `knip.json` 또는 해당 export의 `/** @public */` 태그로 관리한다. 새로 잡힌 항목은 지우는 게 기본이고, 남겨야 하면 이유와 함께 예외를 추가한다.
- dev 서버가 떠 있으면 `.next` 잠금 때문에 `test:e2e` webServer가 "was not able to start"로 실패한다(포트 문제 아님). 임시 worktree에서 돌린다 — `node_modules` symlink는 Turbopack 패닉이라 금지, `cp -cR`(APFS 복제)로 복사: `git worktree add --detach <scratchpad>/e2e-wt <sha>` → `cp -cR node_modules <wt>/node_modules` → `.env` 복사 → worktree에서 `npm run test:e2e` → `git worktree remove --force <wt>`. 로컬 API 전제는 아래 `test:e2e` 항목과 같다.
- Playwright 첫 실행 시 브라우저 설치가 필요하면 `npx playwright install chromium`.
- `npm run test:smoke`는 kista-api 없이 도는 스모크다(`e2e/smoke`, `playwright.smoke.config.ts`). `npm run build` 뒤에 standalone 서버를 띄우고, globalSetup이 띄운 대역 api(`e2e/smoke/fakeApi.ts`)를 `API_BASE_URL`로 준다. proxy 인증 가드(가짜 AT 클레임으로 역할·상태 분기 포함)·로그인·대기 화면·404·로그인 화면 CSP 위반 없음, 대시보드(회원·비회원)·관리자 개요·사용자 목록의 골격을 본다. `a11y.spec.ts`는 그 화면들을 PC·모바일 × 라이트·다크로 axe 검사한다(`scripts/a11y-check`와 같은 태그, 등장 애니메이션을 피하려고 동작 줄이기로 연다). 실제 브라우저에서만 드러나는 사용자 흐름(예수금 경고, 규칙 편집 중 뒤로 가기, 일괄 등록 응답 유실, 세션 만료, 404 오류 보고 제외)은 `user-flows.spec.ts`가 브라우저 응답을 `page.route`로 고정해 본다. CI `check` job이 빌드 뒤에 돌린다 — PR과 배포 경로(main push) 모두에서 실패하면 막는다. 대역 api는 스모크가 기대는 응답만 주고 등록하지 않은 요청은 404와 `[fake-api]` 로그를 남긴다(그래서 일부 구역은 오류 상태로 그려진다) — 테스트가 새 응답에 기대게 되면 거기에 더한다. 경로와 응답 모양은 `testing/mockApi.ts`의 `ApiHandlers`로 타입 검사한다.
- `npm run test:e2e`는 CI에서 돌지 않는다(인증 가드·대시보드·관리자 골격은 스모크로 옮겼다 — 여기는 실데이터·쓰기 흐름만 남는다). 사용자가 기동한 로컬 kista-api(:8080, local 프로파일, KISTA_ROLE=all)가 떠 있어야 한다. 화면 흐름·라우팅·문구를 바꾼 작업은 커밋 전에 로컬에서 한 번 돌린다. CI가 잡지 못하므로 낡은 단언이 조용히 쌓이기 쉽다.
- 포트 충돌: Docker가 3000 점유 시 `npm run dev`는 3001 등으로 fallback — 실제 포트는 `cat /tmp/kista_dev.log | grep "Local:"`로 확인.
- `npm run typecheck`가 `.next/dev/types` 스테일 참조(삭제된 라우트)로 실패하면 `.next` 삭제 후 재실행 — 라우트 삭제·이동 뒤 발생하는 산출물 문제이며 코드 오류가 아님.

### 테스트 작성

- 무엇을 어디서 검증하나: 순수 로직은 그 함수의 단위 테스트(`it.each`), 프리미티브(`DataList`·`AsyncSection`·`ConfirmDialog`·`FormField`·`useAppForm`·`AmountInput`)는 그 컴포넌트 테스트 한 벌, 전송·캐시 규칙은 `shared/api` 테스트, 화면은 `mockApi` + `renderApp`(`@testing/*`) 통합 테스트로 "이 데이터가 오면 이렇게 보이고, 이 동작이면 이 요청이 나간다"만. 구조 규칙은 ESLint, 사용자 흐름은 e2e.
  - 화면 테스트에서 프리미티브의 로딩·실패·빈 상태·필드 오류 표시를 다시 검증하지 않는다. 상수 표 재진술, 타입이 막는 것, 전달만 하는 코드는 테스트하지 않는다.
- 데이터를 공급하는 mock(hook·api 함수)은 `vi.mock` 대신 `mockApi`로 응답을 준다. `vi.mock`은 자식 UI 스텁과 fetch가 아닌 경계(firebase, 스펙 밖 경로)에만 쓴다. 메타는 `renderApp(ui, { meta })`로 덮는다.
- 픽스처는 생성 타입 빌더(`domains/*/model/fixtures.ts`)로 만든다. 문구는 그 문구를 소유한 컴포넌트의 테스트에서만 값으로 단언하고, 코드값 라벨은 `testMeta` 값을 쓴다.
- 폼의 "채우고 제출하면 나가는 요청 바디" 테스트는 안전망이다. 깨지면 기대값을 고치지 않고 변경을 의심한다.
