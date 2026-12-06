# 07 태스크 6 — finance-asset 묶음 대응표 (2026-12-06)

집계 hook(`useAssetSummaryQuery` 등 `entities/finance/hooks/useFinanceQueries.ts`)은 전부 `useQuery(xxxQuery($api, …))`로 `$api` fetch를 한다. 클라이언트 계산이 없어 남길 이유가 없다 → 전부 `mockApi`로 전환. `useAssetCategoryLabel`도 `GET /api/finance/categories?type=ASSET` fetch라 `testing/financeFixtures.ts`의 `assetCategoryLabel`(함수 대역)을 `assetCategoriesReply()`(응답 빌더)로 바꿨다.

| 파일 | 판정 | 케이스 수(전→후) |
|---|---|---|
| AssetComposition | 전환 | 6→6 |
| AssetOverview | 전환 | 16→16 |
| AssetTrend | 전환 | 9→9 |
| FinanceSummary | 전환 | 12→12 |
| FinanceBudgetProgress | 전환 | 9→9 |
| BulkRegisterForm | 전환(meta mock 제거) | 13→13 |
| AssetRecordCheck | 남김 | 13→13 |
| AssetSettingsPanel | 남김 | 1→1 |

## AssetComposition
| 기존 | 새 |
|---|---|
| basis·기간·기준 월로 조회 | 요청 쿼리(basis/months/endMonth) 단언 |
| 로딩 스켈레톤 | 응답 대기(pending) |
| 조회 실패 | `apiError(500)` |
| 빈 상태 / L1 4개 범례 / 자산군 범례 | 동일(응답 빌더). 자산군 표기는 testMeta 라벨(주식·현금성·원자재·크립토, `CRYPTO` 일반 대상) |

## AssetOverview
| 기존 | 새 |
|---|---|
| summaryMonth로 조회 / 월 없이 조회 | 요청 `month` 쿼리 단언(2026-08 / 없음) |
| 로딩 / 실패 | pending / `apiError(500)` |
| 재조회 실패해도 요약 유지 | 첫 응답 성공 → `refetchQueries` → 500, 쿼리 status=error 확인 후 에러 섹션 없음·데이터 유지 |
| 나머지 11건 | 동일 단언, `findBy`로 비동기화 |

## AssetTrend
기존 9건 모두 응답 대역(pending·`apiError(500)`·`{points}`)으로 1:1 전환. `@entities/meta` mock(assetClasses 라벨)은 단언에 쓰이지 않아 제거.

## FinanceSummary
| 기존 | 새 |
|---|---|
| 유형·기간 조회 + 부모 확정 전 조회 미룸 | `isLoading` 때 요청 0건, 이후 쿼리 `type/mode/month` 단언 |
| 연간 전년대비 | 동일 + 연간 요청이 `YEARLY`·`2026-01`로 정규화됨을 단언 추가 |
| 나머지 9건 | 동일, `findBy` |

## FinanceBudgetProgress
| 기존 | 새 |
|---|---|
| 조회 파라미터·로딩 미룸 | 요청 0건 → 렌더 후 쿼리 `type/mode/month` 단언 |
| 실패 / 빈 상태 / Σ 소계 2 / 초과 2 / 행 클릭 | 응답 대역(`budget-progress`) |
| 빠른 등록(POST) | 기존 mockApi에 budget-progress GET을 합침(한 테스트 한 번 호출 규칙) |

## BulkRegisterForm
이미 mockApi. `@entities/meta` identity mock 제거 → testMeta. 자산 행 단언 `GLOBAL · EQUITY · VR` → `해외 · 주식 · VR`(표기만 바뀜).

## 남김
| 파일 | mock | 이유 |
|---|---|---|
| AssetRecordCheck | `@features/asset/toggle-monthly-check` 스텁 | 자식 UI 스텁(월·완료 props만 노출). 데이터 공급이 아니다. 나머지는 이미 mockApi |
| AssetSettingsPanel | `manage-categories`·`manage-accounts`·`manage-strategy-suggestions`·`manage-group` null 스텁 | 조립 테스트의 자식 UI 스텁 |

## 변이 확인
- AssetOverview.test: `AssetOverview.tsx:51` `isError && !data` → `isError` → 1건 실패
- AssetComposition.test: `AssetCompositionInner.tsx:154` 두 쿼리 `isError`를 `!isError`로 → 1건 실패
- AssetTrend.test: `AssetTrendInner.tsx:115` `isError` → `!isError` → 1건 실패
- FinanceSummary.test: `FinanceSummary.tsx:60` `incomeRatio`를 `null`로 → 1건 실패
- FinanceBudgetProgress.test: `FinanceBudgetProgress.tsx:62` `isGroup` → `!isGroup` → 2건 실패
- BulkRegisterForm.test: `BulkRegisterForm.tsx:144` `shareToGroup` 조건 반전 → 2건 실패
