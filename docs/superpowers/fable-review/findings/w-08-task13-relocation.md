# 08 태스크 13 — 레이어 문서 폐지와 `findings/f` 항목별 새 위치 (2026-12-06, S11 세션 3)

대상: `findings/f-retained-decisions.md`에서 출처 열이 레이어 문서 5개(`app.md`·`entities.md`·`features.md`·`widgets.md`·`shared.md`)나 레이어 시절 디렉토리 `CLAUDE.md`(`widgets/*`·`features/*`)인 항목, 그리고 `architecture.md`의 FSD·alias 절(A-01·A-08). 출처가 `copy.md`·`a11y.md`·`react-query.md`뿐인 항목은 태스크 12(`v-08-task12-ui-merge.md`)가 다뤘다. `finance-widgets.md`만 출처인 항목은 대상이 아니다.

"삭제 (…)"는 이번 태스크 전에 다른 지침서가 이미 지운 것을 포함한다. 그때는 지금 코드에 그 식별자가 없음을 `git grep`(docs 밖)으로 확인했다.

## 항목별 새 위치

| # | 결정(요약) | 새 위치 또는 처리 |
|---|---|---|
| A-01 | FSD 5계층 단방향 의존 | 변경(03 재심): `docs/agents/architecture.md` "범위 구조" — 네 범위 + `domainDeps` |
| A-02 | entities 간 import 금지 | 대체: `architecture.md` "범위 구조"의 도메인 순서(`eslint.config.mjs` `domainDeps`가 강제) |
| A-03 | features 간 import 금지 | 삭제 (features 계층이 없다. 도메인 순서·화면 사이 import 금지 lint가 대신한다) |
| A-04 | shared가 상위 계층 import 금지 | lint가 강제(`shared/**` 경계 메시지에 이유 포함). `shared/CLAUDE.md` 머리말 한 줄 |
| A-05 | widget 화이트리스트 | 삭제 (03 재심에서 폐지, 화면 사이 import 금지 lint) |
| A-06 | slot 조립·render-prop | 삭제 (03 재심에서 폐지, `f27f5e36`이 `marketPanels`·`renderHousingExtras`를 걷음) |
| A-07 | app cross-import, `@app/*` 예외 | 삭제 (04가 인터셉트 라우트를 없앴고 `@app/*` alias도 없다) |
| A-08 | `@/lib`·`@/components`는 shadcn 호환용 | `architecture.md` "경로 alias" |
| A-09 | shadcn 생성·수동 병합 | `shared/CLAUDE.md` "components/ui (shadcn)" |
| A-10 | `shared/ui`는 도메인 무관 | `architecture.md` "범위 구조"(shared)·승격 규칙. "cross-widget 회피로 shared 이동" 이유는 삭제(화면 사이 import 금지가 같은 결론을 낸다) |
| A-13 | 401 자동 로그아웃 | `shared/CLAUDE.md` "api"(`clientFetch`는 없다 — `$api`·`fetchWithSession`, 갱신 거절 시 로그아웃) |
| A-14 | privacy만 Server `apiFetch` 직접 | 삭제 (`apiFetch` 없음. privacy는 `$api` 커서 목록 — `domains/CLAUDE.md` "admin") |
| A-15 | 프록시 `requireAuth` 기본 true | `app/CLAUDE.md` "Route Handler" 프록시 라우트 인증 게이트(`public: true` 표 행) |
| A-18 | `/dashboard` 비회원·`isAuthenticated` 게이팅 | `architecture.md` "레이아웃 그룹" + `screens/dashboard/CLAUDE.md` |
| A-19 | admin 가드 `ROLE_COOKIE` | `app/CLAUDE.md` "proxy.ts (Edge runtime)"(캐시 쿠키 대신 AT `role` 클레임 — 앞 정리에서 바뀜) |
| A-20 | 상태·역할 캐시 쿠키 3600초 | 삭제 (캐시 쿠키 없음, AT 클레임으로 대체 — `app/CLAUDE.md` "proxy.ts (Edge runtime)") |
| A-22 | PENDING을 캐시 쿠키에 저장 안 함 | 삭제 (같은 이유. 대기 화면은 `PendingStatusWatcher`가 갱신 — `app/CLAUDE.md` "proxy.ts (Edge runtime)") |
| A-23 | PENDING의 telegram 호출 허용 | `app/CLAUDE.md` "PWA · FCM" 마지막 줄 |
| A-24 | 인터셉트 라우트 모달 PC/모바일 | 삭제 (04가 인터셉트 라우트를 없앰. 대체 규칙은 `app/CLAUDE.md` "Next.js quirk" 폼 형태) |
| A-25 | 하위 뷰 이력 `subviewHistory` | `app/CLAUDE.md` "Next.js quirk" `FormDialog` 닫기와 뒤로 가기(`RouteModal` 없음) |
| A-26 | 예산 목록 필터 `history.replaceState` | `domains/finance/manage-budgets/CLAUDE.md`(일반 페이지 + `FormDialog`) |
| A-27 | 인증 레이아웃 동적 렌더링 | `app/CLAUDE.md` "Next.js quirk"(`(admin)`만 `force-dynamic`, `(main)`은 `getAuthToken()`) |
| A-28 | Route Handler origin 직접 구성 | `app/CLAUDE.md` "Route Handler" Docker standalone |
| A-29 | 리다이렉트 origin `nextUrl.clone()` | `app/CLAUDE.md` "proxy.ts (Edge runtime)" 리다이렉트 origin |
| A-30 | `cookies.set()` 뒤 raw append | `app/CLAUDE.md` "쿠키" 세션 쿠키(지금은 raw `Set-Cookie` append 하나로만) |
| A-31 | Secure 플래그 `x-forwarded-proto` | `app/CLAUDE.md` "쿠키" Safari |
| A-32 | HTTP-only 쿠키 삭제는 Route Handler | `app/CLAUDE.md` "쿠키"(`clearSession`) |
| A-33 | 카카오 redirect_uri | `app/CLAUDE.md` "쿠키" 첫 줄 |
| A-34 | SSE Bearer 중계 | `app/CLAUDE.md` "Route Handler" SSE 인증 |
| A-35 | SSE 인증 실패는 200 + `auth-error` | `app/CLAUDE.md` "Route Handler" |
| A-36 | SSE `request.signal` | `app/CLAUDE.md` "Route Handler" |
| A-37 | undici timeout 0 | `app/CLAUDE.md` "Route Handler" |
| A-38 | Toaster 하나 | `app/CLAUDE.md` "Toaster · UI 전역" |
| A-39 | SW 런타임 생성 | `app/CLAUDE.md` "PWA · FCM" |
| A-40 | FCM 자동 등록 판정 | `app/CLAUDE.md` "PWA · FCM" FCM 마운트(`useMeQuery` → `$api` me 조회) |
| A-41 | iOS `PushManager` 체크 | `app/CLAUDE.md` "PWA · FCM" |
| A-43 | `unstable_retry` | `app/CLAUDE.md` "Next.js quirk" 에러 페이지 |
| A-44 | 새 라우트에 `loading.tsx` | `app/CLAUDE.md` "Next.js quirk" |
| A-45 | NEXT_PUBLIC 누락 시 FCM 조용히 실패 | `app/CLAUDE.md` "PWA · FCM" SW 항목 |
| D-03 | 가변 SSR 데이터 요청별 prefetch | `domains/CLAUDE.md` "타입·hook·캐시" |
| D-04 | 가변 인증 데이터에 persistent cache 없음 | `app/CLAUDE.md` "캐싱 (Server Component)" + `docs/agents/ui.md` "캐시·체결 갱신" |
| D-05 | server-safe `queryOptions.ts` | 삭제 (02: 파일 없음. `createServerApi(token).queryOptions` — `app/CLAUDE.md` "캐싱") |
| D-06 | queryKey factory·배열 정렬 | `ui.md` "서버 상태" queryKey(`queryKeys.ts`는 없다 — `$api` 경로 키, 배열 정렬은 유지) |
| D-07 | QueryClient 기본값 | `shared/CLAUDE.md` "query" |
| D-08 | staleTime 표 | 삭제 (02: `shared/api/cachePolicy.ts` `STALE_TIMES`가 정본. `shared/CLAUDE.md` "query" 포인터) |
| D-09 | runtime-config no-store | `domains/CLAUDE.md` "meta"(`getMetaBundle` `no-store`) |
| D-10 | admin-settings 저장 | `domains/CLAUDE.md` "admin" 운영 설정 |
| D-11 | 삭제 후 캐시 정리 | `domains/CLAUDE.md` "타입·hook·캐시" |
| D-12 | broad root 삭제 금지 | `domains/CLAUDE.md` "타입·hook·캐시" |
| D-13 | partial cache 금지 | `domains/CLAUDE.md` "타입·hook·캐시" |
| D-15 | 호출부 `onError` 금지 | `ui.md` "서버 상태"(S12가 정본으로 옮김) |
| D-16 | 실패를 빈 목록으로 위장 금지 | `ui.md` "서버 상태" |
| D-23 | 휴장일 24h·실패 dehydrate 제외 | `domains/CLAUDE.md` "market" |
| D-24 | queryKeys·queryOptions 서버·클라 공유 | 삭제 (파일 없음. 같은 `$api` 경로 키 — `architecture.md` "API 호출 경로") |
| D-25 | mutation 성공에 `router.refresh()` 금지 | `ui.md` "캐시·체결 갱신" router.refresh() 허용 범위 |
| D-26 | `router.refresh()` 예외 | `ui.md` "캐시·체결 갱신"(예외는 이제 셋 — `AdminSettingsForm` 저장 포함) |
| D-27 | 체결 SSE는 무효화만 | `ui.md` "캐시·체결 갱신" |
| D-28 | 체결 민감 값 SSR prop 금지 | `ui.md` "캐시·체결 갱신" 새 화면 규칙 |
| D-29 | 체결 무효화 대상·순서 | `ui.md` "캐시·체결 갱신"(전략 단건 GET이 생겨 `lists → details` 순서 의존은 앞 정리에서 없어짐) |
| D-30 | housing-comparison 대상, 시장 시계열 제외 | `ui.md` "캐시·체결 갱신" 제외 줄 |
| D-31 | 시드 미리보기 제외 | `ui.md` "캐시·체결 갱신" 제외 줄 |
| D-32 | targeted 무효화 안 함 | `ui.md` "캐시·체결 갱신" |
| D-33 | 브리지 위치 | `ui.md` "캐시·체결 갱신"(앱 셸이 정하는 이유) + `domains/strategy/CLAUDE.md` trade/providers |
| D-34 | stats 서버 TTL | `domains/CLAUDE.md` "stats" 서버 TTL |
| D-35 | SectionError 다시 시도 범위 | `ui.md` "공용 UI 사용 규칙" |
| D-37 | 목록 필터 URL 상태 | `ui.md` "공용 UI 사용 규칙" 목록 필터 상태(`widgets/all-strategies`·`use-search-param`은 없다 — `useUrlState`·`useUrlRange`) |
| D-38 | 리스트 캐시 이관은 목록성 상태에만 | `architecture.md` "API 호출 경로" 캐시 이관 + `ui.md` 새 화면 규칙 |
| T-02 | enum은 `api-schema`에서 | `domains/CLAUDE.md` "타입·hook·캐시" 첫 줄 |
| T-03 | `normalize.ts` | 삭제 (01: 파일 없음) |
| T-04 | live 응답 필드명 대조 | `domains/CLAUDE.md` "증권사 live API"(normalizer 없이 `gen:types`) |
| T-06 | `getPrices` 반복 파라미터 | `domains/CLAUDE.md` "증권사 live API" |
| T-07 | `PriceMap` 변환 | `domains/CLAUDE.md` "증권사 live API" |
| T-08 | 통화 USD/KRW | `domains/CLAUDE.md` "증권사 live API" |
| T-09 | stats 타입 수기 정의 | `domains/CLAUDE.md` "stats"(01에서 생성 스키마 별칭으로 바뀜) |
| T-10 | 미종료 사이클 null 가드 | `domains/CLAUDE.md` "stats" |
| T-11 | `getStrategyCycleHistory({})` 기본 30d | 삭제 (함수 없음. 커서 훅 `useCycleHistory`로 바뀜) |
| T-12 | admin settings 프록시 | `domains/CLAUDE.md` "admin" 운영 설정(단일 프록시) |
| T-13 | 5xx 숨김·503 예외 | `shared/CLAUDE.md` "proxy"(title 대신 `BROKER_UNAVAILABLE`·`ENGINE_RESTARTING` code) |
| T-14 | 4xx relay | `shared/CLAUDE.md` "proxy" |
| T-15 | 새 프록시 라우트 공개 여부 확인 | `app/CLAUDE.md` "Route Handler" |
| T-24 | `targetProfitRate` 타입 | `domains/CLAUDE.md` "meta"(지금은 생성 타입 `number`) |
| T-28 | 전략 수정 폼은 단건 캐시 사용 | `ui.md` "캐시·체결 갱신" 새 화면 규칙의 예 |
| T-30 | `availableCurrencies` | `domains/CLAUDE.md` "stats" |
| T-49 | DCA 원장 값 | `docs/agents/strategy.md` "화면·카드" DCA 분기 |
| U-03 | glass-card·pull-to-refresh 인라인 style | `shared/CLAUDE.md` "ui" |
| U-04 | shadcn `asChild` 대신 `buttonVariants` | `ui.md` "공용 UI 사용 규칙" 버튼 |
| U-05 | Base UI Select `items` | `ui.md` "공용 UI 사용 규칙" |
| U-06 | AlertDialog 직접 제어 | `ui.md` "공용 UI 사용 규칙" |
| U-07 | disabled 툴팁 | `ui.md` "공용 UI 사용 규칙" |
| U-08 | 시맨틱 토큰 용도 | `ui.md` "공용 UI 사용 규칙" 색 토큰 |
| U-09 | `--gold` 다크 오버라이드 | `ui.md` "공용 UI 사용 규칙" 색 토큰 |
| U-11 | 표 정렬 | `ui.md` "공용 UI 사용 규칙" 표(지금은 셀도 가운데 정렬 — S12 사용자 결정) |
| U-12 | `TableHeadCell`·`TableDataCell` 짝 | `ui.md` "공용 UI 사용 규칙" 표 |
| U-13 | 정렬 세트 | `ui.md` "공용 UI 사용 규칙" 표 |
| U-14 | 서버 페이지·날짜 그룹 표 정렬 없음 | `ui.md` "공용 UI 사용 규칙" 표 |
| U-15 | `.reveal-stagger` 절제 | `ui.md` "공용 UI 사용 규칙" |
| U-16 | Client Component 분리 | `ui.md` "공용 UI 사용 규칙" 컴포넌트 설계 |
| U-17 | JSX IIFE 금지 | `ui.md` "공용 UI 사용 규칙" 컴포넌트 설계 |
| U-18 | 토스트 vs 고정 텍스트 | `ui.md` "공용 UI 사용 규칙" 컴포넌트 설계 |
| U-19 | `IconButton`·`ICON_LINK_GHOST_CLASS` | `ui.md` "공용 UI 사용 규칙" |
| U-20 | 세그먼트 셋 의미 구분 | `ui.md` "공용 UI 사용 규칙" |
| U-21 | 기간 필터 "적용"은 `brand-soft` | `ui.md` "공용 UI 사용 규칙" 버튼 |
| U-22 | CTA 위계 | `ui.md` "공용 UI 사용 규칙" 버튼 |
| U-23 | 파괴적 트리거 `destructive` | `ui.md` "공용 UI 사용 규칙" 버튼 |
| U-24 | `SelectionCard` 테두리만 | `ui.md` "공용 UI 사용 규칙" 선택형 카드 |
| U-26 | 선택 상태는 모두 `SelectionCard` | `ui.md` "공용 UI 사용 규칙" 선택형 카드 |
| U-27 | `YearMonthSelect` 사파리 대체 | `ui.md` "공용 UI 사용 규칙" 월·연 선택 |
| U-48 | 자산 폼 기본값 CASH·DOMESTIC | `domains/finance/save-asset/CLAUDE.md` |
| U-49 | 운용전략 필드 노출·전송 | `domains/finance/save-asset/CLAUDE.md` |
| U-68 | 체크 배지 대신 테두리 | `ui.md` "공용 UI 사용 규칙" 선택형 카드 |
| U-69 | `dialog.tsx` "닫기" 한글 | `shared/CLAUDE.md` "components/ui (shadcn)" |
| U-70 | Next.js Image style | `app/CLAUDE.md` "Next.js quirk" |
| V-11 | `cacheArchitecture.test.ts` | 삭제 (파일 없음. `eslint.config.mjs` `cacheSelectors`·`hookRefreshSelector`가 강제, 이유는 `ui.md` "캐시·체결 갱신") |
| V-12 | `metadata.test.ts` | 삭제 (파일 없음. `eslint.config.mjs` `titleSuffixSelectors`가 강제 — `ui.md` 카피 탭 제목) |
| V-13 | `TradeNotificationBridge.test.tsx` 고정 | `ui.md` "캐시·체결 갱신" 대상 줄 |
| V-14 | `queryOptions.test.ts` 1회 호출 | 삭제 (02: 파일 없음) |
| G-02 | 계좌 생성 4·3단계 | `domains/account/CLAUDE.md` create-account |
| G-51 | 전략 상세 주문 필터 | `docs/agents/strategy.md` "화면·카드" strategy-detail |
| G-69 | `AssetForm`은 네이티브 `useState` | 변경 반영: `domains/finance/save-asset/CLAUDE.md`(지금 코드는 `useAppForm` — 문서가 틀려 고침) |
| G-70 | 계단식 카테고리 Select | `domains/finance/save-asset/CLAUDE.md` |
| G-72 | 추천 목록은 유저별 설정 | `domains/finance/manage-strategy-suggestions/CLAUDE.md` |
| G-73 | 거래 등록은 다이얼로그·조건부 마운트 | `domains/finance/save-transaction/CLAUDE.md` |
| G-74 | `windowFrom`/`windowTo` | `domains/finance/save-transaction/CLAUDE.md` |
| G-75 | 거래 삭제 `ConfirmDeleteDialog` | 삭제 (컴포넌트 없음. 실행 취소 토스트로 바뀜 — `save-transaction/CLAUDE.md`, `ui.md` 삭제 실행 취소) |
| G-76 | 재무 계좌와 브로커 계좌 분리 | `domains/finance/manage-accounts/CLAUDE.md` |
| G-77 | 시스템 카테고리 완전 분리 | `domains/finance/manage-categories/CLAUDE.md` |
| G-78 | 예산 목록 인터셉트 라우트 | `domains/finance/manage-budgets/CLAUDE.md`(04: 일반 페이지 + `FormDialog`) |
| G-79 | 탈퇴·추방 시 `group_id` 이관 없음 | `domains/finance/manage-group/CLAUDE.md` |
| G-80 | 1인 1그룹 초대 수락 | `domains/finance/manage-group/CLAUDE.md` |
| G-81 | OWNER 자동 승계 | `domains/finance/manage-group/CLAUDE.md` |
| G-82 | 발급 코드 재조회 불가 | `domains/finance/manage-group/CLAUDE.md` |
| G-83 | 수정 화면 기존 값 유지 | 삭제 (S7 `6b861b66`: 허용값 판정이 서버 계약으로 옮겨 문서에서 지움) |
| G-84 | 신규는 활성 증권사·전략만 | 삭제 (같은 커밋) |
| G-85 | 관리자 설정 꺼진 전략·강제 펼침 | `domains/CLAUDE.md` "admin" 운영 설정 |
| G-86 | 저장 effect hook-level 주입 | `domains/CLAUDE.md` "admin" 운영 설정 |
| G-87 | 관리자 화면 Server `apiFetch` | 삭제 (`apiFetch` 없음 — `$api`, `domains/CLAUDE.md` "admin") |
| G-88 | 시스템 카테고리 캐시 분리 | `domains/finance/CLAUDE.md` "관리자 시스템 카테고리 CRUD"(`systemCategoriesRoot` 대신 경로 키 분리) |
| G-89 | 관리자 화면 그룹 구독 금지 | `domains/finance/CLAUDE.md` "관리자 시스템 카테고리 CRUD" |

## 지운 레이어 문서 5개 — 줄별 처리

`app.md`(59줄) → `app/CLAUDE.md` 본문으로 거의 그대로 옮겼다.
- 3행(캐시 SSOT 포인터): 삭제. `ui.md`를 import해 같은 내용이 실린다.
- 25행(API URL): `shared.md` env 항목과 합쳐 여기 하나로 남겼다.
- 36행: 근거 포인터만 `ui.md` "캐시·체결 갱신"으로 고쳤다.
- 45행: "옮기지 않은 도메인은 `entities/*/model/queryOptions.ts`" 구절을 지웠다(파일 없음).
- 47행(persistent cache): 삭제. 정본은 `ui.md` "캐시·체결 갱신".

`entities.md`(58줄)
- 3·4행(계층 규칙·포인터): 삭제. 도메인 순서는 `architecture.md`가 맡는다.
- 6·7행(필수 Read): 가계부는 `domains/finance/CLAUDE.md` 본문이 됐다. 전략은 `domains/strategy/CLAUDE.md` 첫 줄로 옮겼다.
- 11~15행(hook 패턴): `domains/CLAUDE.md` "타입·hook·캐시".
- 16~18행(휴장일): `domains/CLAUDE.md` "market".
- 20행(queryKey)·22행(실패 위장 금지): `ui.md` "서버 상태"로 옮겼다. 화면도 `$api`를 직접 쓰기 때문이다.
- 24~26행(index.ts 공개 API): 삭제. barrel 금지가 `architecture.md`에 있다.
- 30행(account): `domains/account/CLAUDE.md`.
- 31~33행(meta): `domains/CLAUDE.md` "meta".
- 34·35·39·40행(관리자 설정·admin·privacy): `domains/CLAUDE.md` "admin".
- 36~38행(strategy·order·trade): `domains/strategy/CLAUDE.md`.
- 41행(fcm): `domains/CLAUDE.md` "user".
- 42~47행(stats): `domains/CLAUDE.md` "stats".
- 49~54행(live API): `domains/CLAUDE.md` "증권사 live API".
- 56~58행(`getStrategyCycleHistory`): 삭제. 함수가 없다.

`features.md`(19줄)
- 3·5·6행(계층 규칙·필수 Read): 삭제. 같은 일을 범위·도메인 문서가 한다.
- 10~12행(create-account·edit-account): `domains/account/CLAUDE.md`.
- 13·14행(reapply·telegram-connect): `domains/CLAUDE.md` "user".
- 15~19행(admin/settings): `domains/CLAUDE.md` "admin" 운영 설정.

`widgets.md`(62줄)
- 8~19행(화이트리스트·slot·대표 슬라이스): 삭제. 03 재심에서 폐지됐다.
- 23~26행(shadcn·Select·AlertDialog·툴팁): `ui.md` "공용 UI 사용 규칙".
- 30~41행(토큰·표·표기·reveal-stagger): 같은 곳. `.reveal-stagger`의 키프레임·`nth-child` delay·`prefers-reduced-motion` 처리 설명은 CSS가 말해 지웠다.
- 45행(반응형 그리드): 같은 곳.
- 50~53행(컴포넌트 설계): 같은 곳.
  - 도메인 UI(전략 카드 등)가 이제 `domains/`에 있어, 화면에서만 읽히던 규칙을 네 범위가 모두 읽는 `ui.md`로 옮겼다.
- 57행(슬라이스 CLAUDE.md 목록): 삭제.
- 58행(`kpi-card` "그리드 패턴 유지"): 삭제(규칙 내용 없음).
- 59행(`AnomaliesSection` 타입 설명): 삭제(타입이 말한다).
- 60행(`WeeklyMarketCalendar`): `screens/dashboard/CLAUDE.md`.
- 61·62행(glass-card·pull-to-refresh·GlassCard): `shared/CLAUDE.md` "ui".
- 33행("거래내역 테이블 헤더는 전용 클래스 패턴 유지")·46행("AuthLayout flex 자식 수축 이슈에 주의"): 삭제. 가리키는 대상을 코드에서 특정할 수 없다(보고서에 사용자 확인 항목으로 올림).

`shared.md`(145줄)
- 3·4행: `shared/CLAUDE.md` 머리말로 줄였다.
- 8~13행(api): `shared/CLAUDE.md` "api".
- 17행(date-range): 만드는 쪽 설명은 `shared/CLAUDE.md` "date-range"에 두고, 소비 규칙(URL 상태 훅·breakpoints)은 `ui.md`로 옮겼다.
- 19~24행(cache): `ui.md` "캐시·체결 갱신"으로 옮겼다. 24행(lint가 강제하는 목록)은 지웠다 — `eslint.config.mjs` 메시지가 `ui.md`를 가리킨다.
- 28~34행(query·stale time): `shared/CLAUDE.md` "query".
- 36~64행(router.refresh·체결 SSE): `ui.md` "캐시·체결 갱신". 48~50행의 "이관을 마쳤다" 서사는 새 화면 규칙의 예로 바꿨다.
- 68행(api-schema): `domains/CLAUDE.md` "타입·hook·캐시".
- 72행(env): `app/CLAUDE.md` API URL과 합쳤다.
- 76행(metadata): 삭제. `ui.md` 카피와 eslint가 말한다.
- 80~87행(proxy): `shared/CLAUDE.md` "proxy".
- 91~133행(ui 컴포넌트): 둘로 나눴다.
  - 소비처 규칙(Surface·SectionTitle·IconButton·숫자 입력·useAppForm 사용·undoableDelete·CsvExportLink·ConfirmDialog 사용·DataList·Amount·RevealableValue·chart·표·SelectionCard·SectionError·월 선택·세그먼트)은 `ui.md` "폼"·"공용 UI 사용 규칙"으로 옮겼다.
  - 만드는 쪽 규칙(useAppForm 토스트·옵션 전달, ConfirmDialog 회차 가드, AsyncSection, SectionError 문구, YearMonthSelect 범위, iconButtonStyles 분리 이유)은 `shared/CLAUDE.md` "ui"에 남겼다.
  - 컴포넌트가 스스로 하는 동작 설명은 지웠다: `AmountInput`의 `unit=""`·`CURRENCY_SCALE`, `SegmentedTabs`의 화살표 이동·비활성 패널 언마운트, `YearSelect` 설명, `ChartFrame` 크기 프리셋, `DataList`의 `groupBy`·`loadMore`, `CsvExportLink`가 금액 감추기 사용자에게 "파일 금액은 원값"을 보이는 것, 세그먼트 활성색 `--brand-fg-soft`, `Amount`의 설정 위치(`domains/user/hide-amounts`). `type="number"` 폼 예시 4개(`CategoryFormDialog` 등)도 지웠다. `skeletons`는 `app/CLAUDE.md` loading.tsx에 있다.
- 135행(shadcn): `shared/CLAUDE.md` "components/ui (shadcn)".
- 137~145행(선택형 카드·CTA 위계): `ui.md` "공용 UI 사용 규칙".

## 같이 정리한 문서

- `docs/agents/finance.md` + `finance-group-share.md`: `domains/finance/CLAUDE.md` 본문으로 합쳤다. 슬라이스 5개의 group-share `@import`를 지웠다 — 슬라이스 작업 때는 부모 `domains/finance/CLAUDE.md`가 함께 로드된다.
- `docs/agents/finance-widgets.md` → `finance-screens.md`(수동 Read): 23·24행의 "위젯 cross-import 금지·`marketPanels`" 이유를 "공통 부모"로 고쳤다. 41행 화이트리스트 문장은 지웠다.
- `domains/strategy/cycle-history/CLAUDE.md`: `domains/strategy/CLAUDE.md`로 합쳤다.
- `screens/stats-benchmark/{benchmark-comparison,housing-quintile-trend}/CLAUDE.md`: `screens/stats-benchmark/CLAUDE.md`로 합쳤다. "`renderHousingExtras`로 연결" 문장은 `f27f5e36` 뒤로 틀려 지웠다.
