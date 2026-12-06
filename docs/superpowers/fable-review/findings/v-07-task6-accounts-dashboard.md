# 07 태스크 6 — accounts-dashboard 대응표

## widgets/account-card/AccountCard.test.tsx (10건 → 10건, 전환)
| 기존 | 새 |
|---|---|
| `@entities/meta` useMeta mock(findBroker·findStrategyType·labelOf) | 삭제 → `renderApp(..., { meta: { strategyTypes: [strategyTypeMeta({code:'INFINITE', divisionCounts:[20,40]})] } })`. 증권사 라벨은 testMeta |
| `next/link` mock | 삭제 — 전역 대역(vitest.setup.ts) |
| 케이스 10건(만료 배지·로딩·실패·미등록·링크·상태 띠·DCA) | 그대로(이미 mockApi/캐시 시드) |

## widgets/account-detail/AccountDetailTabs.test.tsx (3 → 3, 전환)
| 기존 | 새 |
|---|---|
| identity labelOf `@entities/meta` mock | 삭제 → renderApp 기본 testMeta |
| `@widgets/strategy-list`·`./TradesTab` 스텁 | 남김: 자식 UI 스텁 |

## widgets/account-detail/AccountSummaryCard.test.tsx (11 → 11, 전환)
| 기존 | 새 |
|---|---|
| `@entities/meta` labelOf mock + `render` | 삭제 → `renderApp` |

## widgets/accounts-grid/AccountsPageContent.test.tsx (8 → 8, 전환)
| 기존 | 새 |
|---|---|
| `@entities/meta` findBroker mock(토스/코드) | 삭제 → testMeta 라벨. 단언 `토스 2→토스증권 2`, `MERITZ 1→메리츠증권 1`, `MOCK 2→모의계좌 2` |
| `next/navigation` useSearchParams mock + 변수 | 삭제 → `window.history.replaceState`로 주소 설정(전역 대역이 window.location을 읽음) |
| `next/link` mock, QueryClientProvider 직접 구성 | 삭제 / `renderApp({ queryClient })` |
| `@widgets/account-card`·`@features/account/create-account` 스텁 | 남김: 자식 UI 스텁(후자는 V8 계열) |
| 목록 캐시 시드(setQueryData) | 유지 — "쿼리 캐시가 SSOT, 삭제 시 재마운트 없이 반영"이 검증 대상 |

## widgets/dashboard/DashboardContent.test.tsx (3 → 3, 전환)
| 기존 | 새 |
|---|---|
| `@entities/meta` labelOf mock, `next/link` mock | 삭제 |
| 비회원: fetchStatus/dataUpdateCount 단언 | `mockApi({})` + `requests`가 비어 있음 단언 |
| 계좌 조회 실패: `vi.stubGlobal('fetch', reject)` | `mockApi({ 'GET /api/accounts': apiError(500), 'GET /api/trading-cycles': 빈 목록 })` |
| `next/image`·`@widgets/dashboard/MarketChartCard`·`@features/account/create-account` | 남김: 브라우저/Next 경계·자식 UI 스텁 |

## widgets/market-holiday-calendar/WeeklyMarketCalendar.test.tsx (9 → 9, 전환)
| 기존 | 새 |
|---|---|
| `@entities/market`·`@entities/account`·`@entities/trade` hook mock | `mockApi`(`GET /api/market/holidays`·`/api/accounts`·`/api/daily-trades`) + `renderApp`, Date만 fake timer |
| "비회원이면 accounts query disabled"(`toHaveBeenCalledWith({enabled:false})`) | "비회원이면 계좌·체결 요청이 나가지 않는다" — `requests`에 `/api/accounts`·`/api/daily-trades` 없음 |
| 나머지 7건 | 같은 단언, `findBy`로 비동기화. 오류 케이스는 `apiError(500)` |

## widgets/stats-overview/CyclePerformanceList.test.tsx (9 → 9, 부분 전환)
| 기존 | 새 |
|---|---|
| `@entities/stats` useStatsCyclesQuery mock + 인자 단언 | `GET /api/stats/cycles` 핸들러 + 요청 query 단언(`status=ACTIVE&size=10` 등) |
| placeholder 케이스(hook이 isPlaceholderData 반환) | 상태 필터를 바꾸면 2번째 조회를 보류시켜 "갱신 중" 확인 |
| "더 보기" 케이스(fetchNextPage mock) | cursor 응답(`nextCursor`)으로 2번째 페이지 요청 1회 + 버튼 사라짐 |
| 종목 사라짐 → 전체 복귀(hook 인자) | 선택 시 `ticker=SOXL` 요청, 사라진 뒤엔 캐시된 첫 조회로 복귀해 행이 사라지고 `전체 종목` 표시(같은 키라 새 요청이 없다) |
| `@entities/meta` identity mock, `next/navigation` mock | 삭제 |
| `@features/strategy/manage-strategy` 스텁 | 남김: 자식 UI(삭제 다이얼로그) 스텁 |

## app/(main)/dashboard/page.test.tsx · app/(main)/accounts/[id]/edit/page.test.tsx (4 + 2, 변경 없음)
이미 mockApi 사용. 남은 mock은 모두 남김: `@shared/lib/auth/token`(next/headers 경계), HydrationBoundary 관찰용 spy, `@widgets/*`, `@features/auth/logout`·`@features/account/edit-account` 자식 UI 스텁, `next/navigation notFound`(Server Component 경계).

## features/account/create-account/steps/BrokerStep.test.tsx — 남김
V8(증권사 스테퍼, S10 대상).

## 변이 확인
- AccountCard.test: AccountCard.tsx:22 `> 0`→`=== 0` → 1건 실패
- AccountDetailTabs.test: AccountDetailTabs.tsx defaultValue `summary`→`strategy` → 1건 실패
- AccountSummaryCard.test: AccountSummaryCard.tsx:48 실제 번호 노출 제거 → 1건 실패
- AccountsPageContent.test: AccountsPageContent.tsx:29 `length === 0`→`=== 99` → 2건 실패
- DashboardContent.test: DashboardContent.tsx:15 `enabled: isAuthenticated`→`true` → 1건 실패
- WeeklyMarketCalendar.test: WeeklyMarketCalendar.tsx:185 `enabled: isAuthenticated`→`true` → 1건 실패
- CyclePerformanceList.test: CyclePerformanceList.tsx `status === ALL ? undefined`→`'ACTIVE'` → 2건 실패. (참고: 52행 사라진 종목 복귀 조건을 뒤집어도 통과한다. 변이 상태에서도 종목 Select가 목록에 없는 값을 받으면 스스로 전체로 되돌려 최종 화면이 같고, 전환 중에는 정상·변이 모두 placeholder로 이전 행이 남아 동기 단언도 둘 다 실패한다. 조건별로 다른 행을 주는 핸들러로 최종 상태를 단언하도록 보강했지만 이 변이를 구별하지는 못한다 — 화면에서 관찰 불가능한 중복 방어로 판단)
