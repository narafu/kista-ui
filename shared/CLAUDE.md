# shared/ — 도메인을 모르는 공용 코드

`shared/`는 도메인·화면을 import하지 않는다(lint). 공용 컴포넌트의 사용 규칙은 소비처에서도 보이도록 `docs/agents/ui.md` "공용 UI 사용 규칙"에 두고, 여기에는 만드는 쪽의 규칙만 둔다.

## api

`shared/api/client.ts`의 `$api`(Client Component, Route Handler 경유)·`api`(openapi-fetch 직접 호출)와 `createServerApi(token)`(Server Component 전용)이 kista-api를 부른다. 에러 타입과 문구 헬퍼(`ApiError`·`apiMsg`·`apiFieldErrors`·`isServerRestarting` 등)는 `@shared/api/errors`다. 204 응답은 `undefined`로 돌려준다.

- 401이면 RT로 갱신해 재시도하고, **갱신이 거절되면 자동 로그아웃**한다. 로그아웃은 갱신 거절(401)과, 갱신 성공 뒤 재시도도 401일 때뿐이다.
- 401 코드가 `TOKEN_STALE_ROLE`(상태·역할 변경)이고 GET이면 재시도 뒤 `location.reload()`로 proxy가 새 AT 클레임으로 화면을 다시 가르게 한다. 쓰기는 다시 부르지 않는다(성공 토스트·이동이 끊겨 중복 제출 위험).
- 갱신 결과를 알 수 없으면(`/api/auth/refresh`가 401 외 상태이거나 네트워크 실패 — Route Handler는 api의 5xx·408·429·timeout(5초)·연결 실패를 503으로 낸다) 로그아웃하지 않고 503 `ApiError`를 던진다.
- 이유: kista-api는 회전된 RT를 다시 내도 회전 후 1일 안이고 후계가 미사용이면 같은 후계를 돌려주므로(재시도 안전) 응답 유실 뒤 재시도해도 전체 세션 폐기가 나지 않는다.

## date-range

`lib/date-range.ts`: `RangePreset`, `PRESET_RANGE_CODE`(URL 코드 → 서버 `range` 코드 표, 변환은 여기 하나), `resolveRange`/`resolveRangeStrict`(프리셋은 `{ range }`만, custom만 `{ from, to }`), `parseRangePreset`, 목록 한 번에 받는 건수 `PAGE_SIZE`(사용자가 고르지 않는다 — 이어 받기는 "더 보기"). 필터 UI(`UrlRangeFilterBar`·`RangeFilterControls`)는 프리셋 라벨을 메타에서 읽어 `domains/meta/ui`에 있다.

## error-report

`lib/error-report/`는 전역 오류 보고다. 브라우저 오류는 `GlobalErrorReporter`(루트 레이아웃)와 `useReportClientError`(오류 경계 화면)가 `/api/client-errors`로, 서버 오류는 `instrumentation.ts`의 `reportServerError`가 kista-api로 직접(자기 프록시를 거치지 않아 재귀가 없다) 보낸다. 보고 실패는 화면에 영향을 주지 않게 여기서 흡수한다. `notFound()`·`redirect()`가 일으킨 React 복구 오류(#419)는 화면 전환이라 보내지 않는다. 관리자 오류 로그 목록 화면은 `domains/admin/error-log`다(보는 쪽만 admin이다).

`GlobalErrorReporter`는 CSP 위반(`securitypolicyviolation`, 차단·Report-Only 둘 다)도 `CspViolation`으로 같은 경로에 보낸다 — 지시어·차단 주소(쿼리 제거)를 메시지로, 확장 주소는 버리고, 같은 위반 1회·페이지당 상한은 오류와 같다. 초기 로딩 중의 위반은 `ReportingObserver`(buffered)로 받는데, 이를 지원하지 않는 브라우저의 초기 위반과 서비스 워커의 위반은 모이지 않는다. nonce 정책은 이 로그로 약 9일 동안 `script-src` 위반 0건을 보고 막는 정책으로 바꿨다(2027-01-01). 전환 뒤 막힌 기능은 이 로그에 남는다.

## query

`createQueryClient()`가 React Query 기본값을 중앙 관리한다(`staleTime=30s`, `gcTime=10m`, `retry=0`, `refetchOnWindowFocus=false`). 기본값은 이 파일에서만 바꾸고(다른 곳에서 `new QueryClient` 금지) 테스트를 함께 고친다. 개별 override에는 데이터 성격을 설명하는 주석이나 테스트가 있어야 한다. 경로별 `staleTime`은 `shared/api/cachePolicy.ts`의 `STALE_TIMES`(이유 주석 포함)가 정본이다.

`useCursorInfiniteQuery`는 커서 페이지형(`{items, nextCursor?, hasMore}`) 목록의 공용 훅이다. 조건이 바뀐 새 키의 첫 응답 전(placeholder)에는 `hasNextPage`를 꺼 이전 조건의 커서로 이어 받지 않고, "더 보기" 실패 안내는 조건이 바뀔 때까지 유지한다. 커서 목록은 이것과 `LoadMoreButton`을 쓴다.

## proxy

`apiProxy`(`app/api/[[...path]]`가 쓰는 단일 프록시)가 `upstream.ts` 표로 허용 메서드·공개 여부를 정하고 인증 토큰을 붙인다. 공개(`public`) 경로가 아니면 업스트림 응답과 401에 `Cache-Control: no-store`가 붙는다. 표는 allowlist다 — 표에 없는 경로는 백엔드로 보내지 않는다.

- 업스트림 연결 실패는 `fetchUpstream`이 502로 바꾼다(직접 fetch 하는 Route Handler도 이것을 쓴다). 모든 upstream fetch는 `cache: 'no-store'`이고, 경로는 브라우저가 보낸 인코딩 그대로 넘긴다. 그래서 백엔드와 해석이 갈릴 수 있는 경로(`;`·`%2F`·`%2E`·`%5C`·`%3B`·`%25`·제어 문자·빈 세그먼트)는 표 매칭 전에 404다 — `/`·`.`가 든 값을 경로에 싣지 않는다.
- 2xx 본문은 JSON만 넘기고(빈 본문은 빈 응답), 그 밖의 타입은 502 `{ error: 'Failed' }`로 숨긴다. SSE는 전용 Route Handler(`trades/stream`)라 여기 오지 않는다.
  - 예외: 표의 `download` 행(가계부 CSV 내보내기 2개)은 업스트림이 `text/csv` + `Content-Disposition: attachment`일 때만 본문을 스트림 그대로 넘기고 `nosniff`를 붙인다. `text()`로 읽으면 서버가 Excel용으로 넣은 UTF-8 BOM이 떨어진다.
- 업스트림 에러는 `relayUpstreamError`가 매핑한다 — 4xx는 JSON body를 그대로 relay, 5xx는 `{ error: 'Failed' }`로 숨긴다.
- **예외: 사용자용 고정 문구 502·503** — 503 증권사 장애(`BROKER_UNAVAILABLE`, 모든 메서드), 502 증권사·시세 조회의 예상 밖 실패(`BROKER_CALL_FAILED`, 모든 메서드 — 쓰기 전 조회에서 나서 커밋되지 않는다), 503 엔진 재시작(`ENGINE_RESTARTING`, Caddy `handle_errors`가 싣는다, GET만 — 쓰기에 재시도 문구를 띄우지 않는다)만 `title`/`detail`/`status`/`code`를 골라 relay한다. 상태와 code가 짝이 맞지 않으면 숨긴다.
- 이유: 다른 502·503(`Trading Core Unavailable` 등)은 `detail`에 내부 호스트가 담긴 예외 메시지가 올 수 있어 숨긴다. kista-api가 이 code를 바꾸면 UI도 함께 바꾼다(422 자격증명 오류·429 호출 한도는 4xx라 원래 relay됨).

## ui

- `useAppForm`: 실패 토스트는 전역 `MutationCache`가 띄운다 — 여기서 또 띄우지 않는다. 서버 필드 거절 400은 `detail`이 요약 문장이고 필드 문장은 `fieldErrors[{field, detail}]`에만 있다 — 토스트는 요약 `detail`만 띄운다. `schema`·`mutation`·`toPayload`·`successMessage`·`onDone`·`onInvalid` 밖의 옵션은 `useForm`에 그대로 넘긴다.
- `ConfirmDialog`: 닫힌 뒤·다시 연 뒤 도착한 이전 회차의 성공은 새 다이얼로그를 닫지 못한다(회차 가드). 닫히는 애니메이션 중에는 확인 버튼이 잠긴다. 다이얼로그 안(투자금 추가·인출 시트)에서 열어도 배경을 그려 뒤 시트를 덮는다 — Base UI는 겹친 창의 배경을 기본으로 그리지 않아 `AlertDialogOverlay`가 `forceRender`를 준다.
- `AsyncSection`은 한 구역의 로딩·실패·빈 상태 판정의 단일 구현이고 `DataList`도 이것을 쓴다. 제목은 받지 않는다(호출부가 `SectionTitle`을 둔다).
- `SectionError`: `error`로 조회 오류를 받으면 502·503(서버 `detail` 없음)은 넘긴 문구 대신 서버 재시작 안내를, `ENGINE_RESTARTING`·`BROKER_UNAVAILABLE`·`BROKER_CALL_FAILED`면 서버 `detail`을 보인다. 문구 색은 실패면 `text-status-error`, 재시작 안내면 `text-muted-foreground`(곧 풀리는 상태).
- `YearMonthSelect`·`YearSelect`: `minYear`/`maxYear`가 없으면 `today` 기준 15년 전 ~ 올해이고, 현재 선택 연도가 그 밖이면 범위를 그 연도까지 넓힌다(선택값이 화살표로 닿지 못하는 상태를 만들지 않는다).
- `iconButtonStyles.ts`는 Fast Refresh 때문에 `IconButton` 컴포넌트 파일과 분리돼 있다.
- `glass-card`·`pull-to-refresh`는 동적 계산(픽셀 위치, `rotate()` 각도) 때문에 인라인 style을 유지한다(`constraints.md` 스타일링 예외).
- `GlassCard`의 `topBar`는 인증 흐름 화면(로그인·pending·rejected) 좌상단 로고와 우상단 액션을 `justify-between` 오버레이 행으로 둔다(`BrandWordmark`와 함께, `app/pending/page.tsx` 참고). 배경은 `brand-radial-bg`(`globals.css`) 고정이다.

## components/ui (shadcn)

shadcn에서 시작해 직접 고쳐 쓰는 컴포넌트를 `components/ui/`에 둔다(lint 대상). 새 컴포넌트는 `npx shadcn@latest add <component> --yes`로 추가한다. `button-variants.ts`(버튼 스타일 SSOT)는 커스텀 variant(`brand`/`brand-soft`)·size(`form`/`cta`)가 있어 `button`을 다시 add하면 덮어쓰인다 — 재생성 시 수동 병합한다. `dialog.tsx`도 닫기 버튼 sr-only 문구를 한글("닫기")로 바꿔 두었으니 다시 add하면 같은 수정을 다시 적용한다. `alert-dialog.tsx`도 배경(`AlertDialogOverlay`)에 `forceRender`·라이트 30% 농도, 모바일 시트에 위쪽 그림자를 더해 두었으니 다시 add하면 같은 수정을 다시 적용한다(`forceRender`는 `ConfirmDialog.test.tsx`가 잡는다).

@../docs/agents/ui.md
