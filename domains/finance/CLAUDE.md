# domains/finance — 가계부 도메인

`/finance` 탭 화면(`screens/finance-*`) 규칙은 `docs/agents/finance-screens.md`. 슬라이스 quirk는 각 슬라이스 `CLAUDE.md`에 있다.

## finance 리소스

- **네임스페이스**: `/api/finance/*` 하나를 소비한다. 리소스는 자산 스냅샷(`asset-snapshots`)·카테고리(`categories`, 4타입 CRUD)·계좌(`accounts`, CRUD)·월 마감(`monthly-closings`)·그룹(`groups`/멤버/초대)·거래내역(`transactions`)·예산(`budgets`)
- **자산 스냅샷 필드**: `AssetSnapshot.categoryId`는 `finance_categories`(개인·그룹 소유 카테고리 트리, depth 제한 없음) FK다
  - 응답의 `rootCategoryId`·`categoryName`·`accountName`을 그대로 렌더링에 쓴다(별도 이름 조회 불필요)
  - `assetClass`(`AssetClass` 6값)와 `market`(`Market` 2값)은 서버가 정의한 닫힌 enum이라 `useMeta()`의 `assetClasses`/`markets`(`labelOf('assetClasses'|'markets', code)`)로 라벨을 얻는다
  - 자산(ASSET) L1 카테고리 4개는 고정 UUID 시스템 시드(`f1000000-...-0401`~`0404`, 예적금/부동산/투자/대출)다. `SYSTEM_INVESTMENT_CATEGORY_ID` 등 4개 상수로 export한다
- **자산 집계는 서버**: 요약·전월 요약·추이·구성비·기록 점검은 kista-api 집계 엔드포인트(`/asset-snapshots/{summary,trend,composition,check}`)가 하고 UI는 응답을 그린다
  - 화면에서 스냅샷 목록으로 다시 계산하지 않는다. 부채(대출) 제외·구성비 분모 같은 규칙도 서버 소유다
  - 집계 결과는 루트 카테고리를 `categoryId`로만 주므로 라벨은 `useAssetCategoryLabel()`(ASSET 카테고리 목록에서 이름 조회, 목록에 없으면 "삭제된 카테고리")로 얻는다. 루트는 고정 L1 4개 뒤에 사용자 루트·삭제된 루트가 붙으니 응답 항목 기준으로 그린다(`docs/agents/finance-screens.md` "자산 탭 카드"). 기록 점검의 누락 계좌 라벨("계좌 미지정"·자산군 라벨)은 UI가 메타로 조립한다
- **자산 탭 기본 월**: 월 없이 조회한 `summary`의 `month`(최근 기록 월)다
  - 자산 탭 `(dashboard)/page.tsx`가 프리페치하고 이어서 그 달 `/api/finance/asset-snapshots` 목록도 프리페치한다
  - 사용자가 월을 고르기 전엔 `AssetOverview`도 같은 월 없는 키를 써 첫 진입에 한 번만 받는다
- **자산 기록 목록**(`GET /asset-snapshots`): `month` 필수의 월 전량형이다 — 서버가 그 달만 주고(월 없으면 400) 카테고리 하위트리·자산군·시장·메모 필터와 정렬은 전량 안의 즉시 반응이라 UI(`AssetRecordList`)가 한다
  - 목록 응답은 `{ items }` 봉투이고 소비처가 `data?.items`를 읽는다
  - 자산 등록 폼의 카테고리 Select는 기존 카테고리(임의 depth 계단식) 선택만 가능하다. 새 세부카테고리 생성은 `/finance` 설정 탭(`domains/finance/manage-categories`)에서 한다
- **자산 단건·삭제**: 단건 GET·벌크 삭제 엔드포인트가 없다
  - `loadAssetSnapshotById(id, month, token)`는 그 달 목록에서 find한다(목록의 편집·복제 링크가 `?month=`를 싣는다, month 없으면 null)
  - 자산 수정·삭제는 월별 목록 캐시를 upsert하지 않고 전역 무효화(`/api/finance` 아래 GET 전부)로 재조회한다. 이유: 수정으로 기준일이 다른 달로 옮겨질 수 있다
  - 한 건 삭제는 거래·카테고리처럼 `$api.useMutation` + `deleteWithUndo`(서버 사유가 전역 토스트로 뜬다). 선택 삭제만 `useDeleteManyAssetSnapshotsMutation`이 개별 DELETE를 `Promise.allSettled`로 병렬 호출하고, 실패 안내에 첫 실패의 서버 사유(`failureReason`)를 붙인다
  - 그 달이 마감되면(`isMonthClosed`) 선택을 비운다 — 체크박스는 잠기는데 선택이 남으면 "선택 삭제"가 전부 409가 된다
- **월 마감**은 `PATCH /monthly-closings/{month}`

- **금액 칸**: 거래·자산·예산·일괄 등록의 원화 금액은 `ui/KrwAmountField` 하나다 — 천 단위 콤마 표시, 숫자 문자열(`''` = 빈 값, `'0'` = 0원)을 넘기고 서버 상한 999,999,999,999원(12자리)에서 자른다. shared `AmountInput`(자체 상자·콤마 없음)으로 바꾸지 않는다
- **입력 상한**: 글자 수(이름류 50·메모 255)·금액 상한·날짜 범위(1900-01-01~2100-12-31, 날짜 칸 `min`/`max`)·운용전략 추천 목록(30자·20개)은 kista-api 요청 검증 값을 `model/inputLimits.ts` 한 곳에 둔다(메타에 실리지 않는다). 넘으면 서버가 400 `fieldErrors`로 거절한다. `inputLimits.test.ts`가 openapi.json의 `maxLength`·`maximum`·설명과 맞는지 확인하니, 스펙을 다시 만든 뒤 깨지면 상수를 고친다. 초대 유효 시간(서버 1~720시간)은 프리셋(최대 168시간)만 골라 따로 막지 않는다

## 그룹 스코프

- **서버 판정**: kista-api는 1인 1그룹 정책이고, 모든 finance 리소스의 그룹 스코프를 호출자의 실제 소속(`findCurrentGroupId(userId)`)으로 판정한다 — 클라이언트는 그룹을 지정할 수 없다(목록 API가 `groupId` 파라미터를 받지 않음)
  - 그래서 목록 조회 init에는 그룹 인자가 없고, SSR 프리페치도 토큰만으로 클라이언트 캐시 키와 일치한다
- **소속 변경 mutation**: 초대 수락·초대 발급(무그룹이면 그룹 생성)·탈퇴·추방도 `$api.useMutation`이라 전역 무효화가 전 목록을 새 스코프로 재조회한다
- **클라이언트는 그룹 id를 쓰지 않는다**: 공유 게이팅(`useCanShareToGroup`)은 그룹 유무만 본다. 월 마감 목록(`GET /monthly-closings`)은 서버가 내 개인 마감 행 ∪ 현재 그룹 마감 행을 월마다 한 행으로 합쳐 준다(하나라도 완료면 완료) — `groupId`는 출처 표시일 뿐이다

## 카테고리 CRUD

- **생성**: POST는 `type` 필수다(누락 시 400)
- **수정**: **PUT은 `parentId`/`type`을 서버가 무시**한다 — 이름·정렬순서만 실제 반영(카테고리 이동 불가)
- **삭제**: 같은 장부의 하위 트리를 cascade 소프트 삭제하며 참조 중인 기록은 그대로 유지되고 집계에도 남는다(서버가 참조 검사 안 함). 하위에 다른 장부 카테고리가 섞여 있으면 409(`SubtreeConflictException`) — detail은 전역 토스트가 그대로 띄운다
- **시스템 카테고리**(`system:true`): 그룹 스코프 엔드포인트(`/api/finance/categories`)에서 수정·삭제 시 서버가 403
- **생성 다이얼로그**: `CategoryFormDialog`(시스템 카테고리는 `system` prop)는 `getCascadeLevels`로 임의 depth 계단식 부모 Select를 구성한다(depth 제한 없음)
- **하위는 부모와 같은 장부에만**(kista-api `FinanceCategory.canParent`, 어기면 400): 그룹 부모 → 그룹 하위만(공유 스위치 켜짐 고정, 늘 `shareToGroup=true`), 개인 부모 → 개인 하위만(스위치 숨김), 시스템 부모·최상위 → 고른다. `parentLedgerOf`가 부모의 장부를 판정한다. 자산 타입도 최상위(사용자 루트)를 만들 수 있고 집계에 고정 L1 뒤로 붙는다
- **캐시**: 카테고리 뮤테이션은 응답으로 캐시를 직접 쓰지 않고 전역 무효화로 재조회한다. 이유: POST/PUT 응답의 `children`이 항상 `[]`로 고정돼 있어 직접 캐시 쓰기가 트리를 깨뜨린다

## 거래내역(`transactions`)·예산(`budgets`)

수입/소비/저축 탭(`app/(main)/finance/(dashboard)/(flow)/{income,expense,saving}/page.tsx` → `screens/finance-flow/FlowPage`(첫 접속 프리페치) → `FlowPageView` + 공유 client 훅 `useFinanceFlowData.ts`)이 소비한다.

- **행 렌더**: `FinanceTransactionResponse`엔 `type`/`categoryName`/`rootCategoryId`가 없다 — 이름·색은 `lib/categoryIndex.ts`의 `buildCategoryIndex({INCOME,EXPENSE,SAVING})`로 만든 `categoryId -> {type, rootId, name}` 인덱스를 쓴다
  - 탭 분리(`type`)는 서버가 한다. 삭제된(목록 밖) 카테고리의 거래도 서버가 거래 카테고리의 유형으로 `type` 필터에 넣고 집계(요약·추이·예산 대비)에도 포함한다(카테고리를 지워도 마감된 달 합계가 바뀌지 않게). 인덱스에 없는 id는 "삭제된 카테고리"(`DELETED_CATEGORY_LABEL`)로 그린다 — 거래 행, 추이의 카테고리별 선(`orderedFlowRootIds`가 트리 루트 뒤에 응답의 목록 밖 루트를 붙인다). 예산 대비 `nodes`·`unbudgeted`는 서버가 원래 이름을 주므로 이름 뒤에 "(삭제됨)"을 붙이고, 그 행은 내역 필터·"예산 추가"를 두지 않는다(목록 필터로 고를 수 없고, 삭제된 카테고리로는 예산을 새로 만들 수 없다 — 서버 404). 남은 예산을 지우는 버튼은 개인 예산에만 둔다 — 그룹 예산은 다른 구성원이 쓰는 개인 카테고리에 걸린 것일 수 있는데 응답으로 구분되지 않는다
  - 삭제된 카테고리 거래의 수정 폼은 그 카테고리를 선택지에 남겨 그대로 저장할 수 있다(아래 "기록 폼의 카테고리·계좌 선택지")
  - 예산 관리 목록은 예산 응답에 유형이 없어 목록 밖 카테고리 예산을 어느 유형 화면에도 보이지 못한다(예산 대비에는 나온다)
- **집계는 서버**: 요약(합계·전월·전년 동기간·월평균·남은 금액·수입 대비 비율)·추이·예산 대비는 서버 집계 엔드포인트(`/transactions/{summary,trend,budget-progress}`, `type`·`mode=MONTHLY|YEARLY`·`month`, 기준일은 서버 Clock KST)를 각 카드가 직접 조회한다
  - 기간 규칙은 서버(kista-api FlowPeriod) 소유다: 연간은 올해도 1/1~12/31(예산 배정액도 12개월치), 전년 비교만 양쪽 다 오늘까지라 `comparableTotal - previousYearTotal`로 계산한다(`total`에서 빼지 않는다)
- **거래 목록은 커서 페이지형**: `useFinanceTransactionsInfiniteQuery`가 서버 `type`·`categoryId`(하위 트리 포함)·`memo`(디바운스)·`sort`(`key,dir`)·`from/to`로 조회하고 "더 보기"(`LoadMoreButton`)로 이어 받는다
  - `from/to`는 `periodRange(period)`다: 월간은 그 달, 연간은 올해도 1~12월(서버 집계와 같은 기간). 연간 모드의 `Period.month` mm은 신뢰하지 않는다
  - 커서는 같은 sort에서만 유효해(다르면 400) 조건이 바뀐 새 키 첫 응답 전(`isPlaceholderData`)엔 더 보기를 막는다
- **자동 월 보정**: 오늘 기준 12개월 범위의 최신 거래 1건(`useLatestTransactionDateQuery`, 세 타입 전체, 키는 `latestTransactionQuery` — `(flow)/layout.tsx`가 카테고리 3종과 함께 SSR 프리페치)을 조회해 `autoAdjustedMonth`가 "거래가 있는 최근 달"로 옮긴다
  - 보정이 끝나기 전(`isPeriodPending`)엔 집계 카드가 로딩으로 그리고 조회를 미룬다
  - 추이 기간 `TrendRange`의 `'all'`은 `range`를 생략해 서버가 가장 오래된 거래부터 버킷을 만든다
- **예산**: INCOME/EXPENSE/SAVING 카테고리에 걸 수 있다(ASSET 카테고리 예산 등록만 kista-api가 400)
  - 세 타입 모두 대상이라 `domains/finance/manage-budgets/BudgetManager`는 세그먼트 없이 라우트(`/finance/budgets/[type]`)가 경로에서 고정해 넘긴 `type` prop 하나로 동작한다
- **캐시**: 거래·예산 뮤테이션도 전역 무효화로 재조회한다(캐시 키에 조회 조건 from/to·type·categoryId·memo·sort가 섞여 있다)
  - 이유: 커서 페이지 캐시에 saved 항목을 직접 upsert하려면 "어느 조건·페이지에 속하는지" 판정이 필요해 더 복잡하다

## 서버 집계 캐시

- **키 구조**: 집계 쿼리는 `/api/finance/…` 경로 키(`$api`)다. 빌더는 `domains/finance/model/aggregateQueries.ts`(서버 prefetch와 hook이 공유)
  - 이유: 집계 하나가 여러 원본에 걸려(예산 대비 = 거래·예산·카테고리, 일괄 등록 미리보기 = 자산·거래·카테고리, 자산 점검 = 자산·카테고리명) 원본 루트 prefix로는 의존을 표현할 수 없다
- **무효화**: `$api.useMutation` 성공 시 `/api/finance` 아래 GET 전부(집계 포함)를 무효화한다(`shared/api/cachePolicy.ts` R1b). 관리자 `/api/admin/finance/…`는 `/api/admin/finance` 아래만이다. 실패 토스트도 전역이 띄운다
- **조회 옵션**: 집계 빌더는 `placeholderData: keepPreviousData`(`@shared/lib/query`)로 월·모드 전환 중 이전 응답을 유지하고, 연간 모드 키·요청의 month는 `YYYY-01`로 정규화한다

## 관리자 시스템 카테고리 CRUD

- `/api/admin/finance/categories`(GET/POST/PUT/DELETE)는 같은 `FinanceCategoryResponse`/`FinanceCategoryRequest` 형태를 재사용하지만 `groupId=null`·`system:true`로 고정된 공통 카테고리를 관리한다
- 시스템 카테고리는 `/api/admin/finance/categories` 경로 키라 그룹 스코프 카테고리(`/api/finance/categories`)와 캐시가 섞이지 않는다
- 그룹 목록(`/api/finance/groups`)을 구독하지 않는다. 이유: 구독하면 admin 전용 화면에서 불필요하게 `/api/finance/groups`가 호출된다

## 계좌 CRUD·그룹

- **계좌**: flat 목록이다. 목록 화면은 `accountNoMasked`만 쓰고, 전체 `accountNo`는 단건 조회와 쓰기 응답에만 있고 목록에서는 항상 null이다. PUT에서 `accountNo`를 생략하면 저장된 번호가 지워지므로 수정 창은 단건 조회 값으로 채운다
- **그룹**: 생성/삭제/이름수정 API가 없다 — 그룹은 무그룹 유저가 초대 코드를 발급할 때 서버가 만든다(1인 1그룹, 정책은 `manage-group/CLAUDE.md`)
  - 초대 코드는 발급 응답에서 한 번만 내려오고 재조회 불가다
  - 멤버 응답(`FinanceGroupMember`)은 `userId`·`role`·`nickname`(없을 수 있음)이다 — `nickname ?? userId.slice(0,8)`로 그린다
  - 멤버 삭제(`DELETE /api/finance/groups/{id}/members/{userId}`)는 탈퇴/추방 겸용이다(variables=대상 userId, 본인 또는 OWNER만 가능)

## 삭제 실행 취소·CSV 내보내기

- **실행 취소**: 거래·자산 기록·계좌·카테고리 삭제는 확인 없이 바로 지우고 성공 토스트의 "실행 취소"가 `POST …/{id}/restore`(204, 멱등)를 부른다(`shared/ui/undoableDelete`). 거절(403 남의 기록·409 `MONTH_CLOSED` 마감월·409 계좌번호/이름 충돌·409 `RESTORE_BLOCKED` 상위 카테고리나 연결 계좌 삭제됨·상위와 공유 상태 다름·입력자 탈퇴)은 서버 detail이 전역 토스트로 뜬다. `RESTORE_BLOCKED`는 다시 받을 캐시가 없어 `ERROR_CODE_INVALIDATES`에 넣지 않는다. 자산 다건 삭제의 실행 취소는 성공한 id들의 restore를 한 mutation(`useRestoreManyAssetSnapshotsMutation`)으로 묶어 무효화를 한 번만 한다. 토스트가 사라진 뒤의 복구 화면(휴지통)은 만들지 않는다. 연타는 `ShareableRowActions`의 `deletePending`으로 막는다
- **확인을 남기는 삭제**: 예산(서버 하드 삭제, 복구 없음)·그룹 탈퇴·강퇴·관리자 시스템 카테고리(`/api/admin/finance/categories`, 복구 없음)
- **CSV**: 거래 목록·자산 기록 목록이 `CsvExportLink`로 서버 `…/export`를 받고, 파일 이름은 서버 `Content-Disposition`을 그대로 쓴다(거래는 `finance-transactions[-유형][-시작~종료].csv`). 거래는 목록 조회 객체 그대로(`from`/`to`, 기간이 월·연 `Period`라 서버 `range` 프리셋으로 옮기지 않는다), 자산은 `month`·`categoryId`·`assetClass`·`market`·`memo`(목록 GET에는 `memo`가 없어 화면은 UI가 거르고, export는 같은 규칙 — trim·대소문자 무시 부분 일치 — 으로 서버가 거른다). 열·인코딩(UTF-8 BOM)은 서버 소유

## 월 마감 쓰기 동결

- 마감(`MonthlyClosing.completed`)된 달은 kista-api가 재무 기록(자산 스냅샷·수입/소비/저축 거래)의 등록·수정·삭제·그룹 공유 전환을 409로 막는다
  - UI는 `isMonthClosed(closings, month)`(`domains/finance`)로 제출·행 작업을 선제 잠근다
  - 다른 그룹원이 마감해 409(`MONTH_CLOSED`)를 받으면 전역 `MutationCache`가 마감 목록(`/api/finance/monthly-closings`)을 다시 받아 그 뒤로 선제 잠금이 걸린다(성공 때만 도는 일반 무효화의 예외, `shared/api/cachePolicy.ts`)
- 서버 가드는 **기록의 장부** 기준이다: 그룹 기록은 그 그룹 마감, 개인 기록은 소유자 개인 마감 또는 소유자가 지금 속한 그룹 마감으로 막힌다. 목록은 내 개인 행 ∪ 현재 그룹 행을 월마다 합친 것이라 UI는 월로만 찾는다 — 그룹 소속 사용자가 그룹에 들어오기 전 해 둔 개인 마감만 있는 달은 그룹 기록까지 미리 잠가 서버보다 조금 넓게 잠근다(그룹 소속 사용자가 마감을 해제하면 그 개인 마감도 함께 풀린다). 클라이언트에서 그룹 범위를 다시 판정하지 않고, 쿠키 `activeGroupId`도 쓰지 않는다

## 그룹 공유 전환 — save-transaction·manage-budgets·manage-accounts·manage-categories·save-asset 공통

### 공유·귀속 전환

- **공유**: 개인 소유(`groupId` 없음) 거래내역·예산을 소유자의 현재 그룹으로 전환하는 `PATCH .../{id}/share`가 있다(성공 시 `/api/finance` 아래 GET은 전역 정책이 자동 무효화)
- **`hooks/useShareToggle(resource)`**: 목록 5곳(거래·예산·계좌·카테고리·자산 기록)이 share·unshare mutation 두 개와 성공 토스트를 이 hook 하나로 쓴다. `toggle(id, shared)`가 방향을 고르고, 진행 상태는 `isPending(id)`로 행별이다(한 행 요청 중 다른 행 버튼을 막지 않는다). 성공 콜백은 hook 옵션에 둔다(호출별 콜백은 마지막 호출에만 불린다). 행 삭제의 진행 상태도 같은 파일의 `usePendingIds('delete', 경로)`로 행별이다 — mutation의 `isPending`·`variables`는 마지막 호출만 가리켜 앞 행이 일찍 풀린다
- **귀속(unshare)**: 역방향 `PATCH .../{id}/unshare`도 있다
  - 소유자 한정이 아니라 같은 그룹 멤버면 누구든 개인 소유로 되돌릴 수 있다. 되돌린 뒤 `userId`는 실행자가 아니라 기존 소유자 그대로이고, 이미 개인 소유면 멱등 200이다. 되돌린 사람은 다시 공유할 수 없어(재공유는 소유자만) `ShareableRowActions`가 `ConfirmDialog`로 확인받은 뒤에만 `onToggleShare`를 부른다 — 함께 바뀌는 것이 있으면 `unshareNote`로 덧붙인다(카테고리)
  - 입력한 사람이 그룹을 떠난 기록은 해제할 수 없다(409, 전역 토스트가 서버 detail을 띄운다)
- **자산 스냅샷**도 동일 패턴이다(`/api/finance/asset-snapshots/{id}/share`·`/unshare`, `AssetSnapshotResponse.groupId`). account는 `domains/finance/manage-accounts/CLAUDE.md` 참고
- **버튼 노출**: `screens/finance-flow/finance-record-list`·`screens/finance-assets/asset-record-list`의 복제 버튼 옆, `manage-budgets/BudgetManager`의 수정 버튼 옆에 그룹 소속(`useCanShareToGroup()` — 그룹 목록 `items.length > 0`) 상태에서 소유 형태에 따라 "공유"(`!item.groupId`) 또는 "귀속"(`item.groupId` 있음) 버튼 하나만 노출한다. 무그룹 상태에서는 둘 다 없다

- **행 작업 버튼 접근 이름**: `ShareableRowActions`는 `itemLabel`(행 이름)을 받아 "점심 식대 삭제"처럼 모든 버튼 이름에 붙인다(마우스 툴팁은 동작만). 행 이름은 거래 = 카테고리+메모, 자산 기록 = 카테고리+계좌(없으면 메모), 예산 = "카테고리 예산", 계좌·카테고리 = 이름

### 기록 폼의 카테고리·계좌 선택지

- **그룹 기록의 카테고리는 시스템·그룹 것만**(kista-api `FinanceScope.verifyReferable`, 개인 카테고리면 400 — 그룹원마다 합계가 달라진다): 거래(`TransactionFormDialog`)·자산(`AssetForm`)·예산(`BudgetForm`) 폼은 그룹 소유가 될 기록(생성·복제에서 "그룹으로 저장"이 켜짐, 수정은 기록의 `groupId`가 있음)이면 선택지를 `groupLedgerCategories`(시스템·그룹 카테고리, 개인 부모는 하위째 빠짐)로 좁힌다. 개인 기록은 목록 전체(시스템·내 개인·현재 그룹)를 쓴다. 목록 조회·선택지 계산·고른 경로는 세 폼이 `useCategoryPathState` 하나로 쓴다 — 폼은 `groupLedger`와 원본 id만 넘긴다
  - 고른 카테고리가 좁힌 선택지에 없으면(스위치를 켰거나 복제 원본이 개인 카테고리) `useCategoryPathState`가 `categoryId`를 비우고 `excluded`로 알린다 — 폼은 `GroupLedgerCategoryNotice`를 띄우고(제출은 zod 필수 오류, 자산은 잠금), 스위치를 끄면 고른 값이 돌아온다. 조상으로 조용히 바꾸지 않는다
- **수정은 기록이 이미 가리키는 값을 남긴다**: 서버는 그대로 둔 카테고리·계좌를 다시 검사하지 않는다. `withKeptCategory`가 좁힌 선택지에 없는 카테고리를 붙인다 — 전체 목록에 있으면(예전 그룹 기록의 개인 카테고리) 그 경로를, 목록에도 없으면(삭제됨) 최상위 끝 노드로(거래·예산은 "삭제된 카테고리", 자산은 응답의 `categoryName`). 목록을 받은 뒤에만 판정한다. 복제는 새 참조라 남기지 않는다(삭제된 카테고리는 서버 404)
- **자산 기록의 계좌**: 내 계좌 목록(내 개인 ∪ 현재 그룹)은 개인·그룹 기록 어디에 연결해도 된다(그룹 기록 = 그 그룹 계좌·본인 개인 계좌, 개인 기록 = 내 장부 계좌 — 목록이 곧 그 범위라 거르지 않는다). 수정은 목록 밖 연결 계좌(다른 그룹원의 개인 계좌·삭제된 계좌)를 응답의 계좌 이름·기관·소유자로 "지금 연결된 계좌" 선택지에 남기고(`keptAccountOption`), 복제는 그 계좌를 쓸 수 없어(서버 403·404) 목록을 받은 뒤 "계좌 미지정"으로 비우고 알린다

### 카테고리 전환

- 카테고리는 트리 구조라 `PATCH .../{id}/share`·`.../unshare`가 대상 노드와 같은 장부의 활성 하위(임의 depth, 해제는 같은 입력자 것만)를 cascade로 함께 전환한다(kista-api recursive CTE 벌크 UPDATE)
- 옮길 트리가 대상 장부의 같은 부모·같은 이름과 겹치면 409(겹친 이름이 detail에 담긴다), 다른 사람이 만든 하위가 있으면 해제 409, 하위만 옮겨 상위와 장부가 갈라지면 공유·해제 409 — UI는 분기하지 않고 전역 토스트가 detail을 그대로 띄운다
- `CategoryManager`가 `useShareToggle('categories')`를 쓰고, 성공 뒤 카테고리 재조회는 전역 무효화가 한다(다른 category 뮤테이션과 동일)
- `manage-categories/CategoryRow`가 `canShare`/`onToggleShare`/`isSharePending` prop을 재귀로 하위까지 전달해 각 행이 자신의(서버가 이미 cascade 반영한) `groupId`를 그대로 렌더한다
- system 카테고리(`category.system`)는 그룹 개념이 없어 버튼 자체가 렌더되지 않는다. `SystemCategoryManager`는 이 prop들을 넘기지 않아 관리자 화면엔 노출되지 않는다

### 신규 생성도 그룹 소유로 한 번에

- **규칙**: **신규 생성도 `POST /{resource}?shareToGroup=true` 한 번으로 그룹 소유로 원자적으로 만든다**(5개 리소스 공통). 대상 그룹은 서버가 `userId`로 해석하므로 클라가 groupId를 보내지 않는다
- **스위치**: `BudgetForm`/`TransactionFormDialog`/`CategoryFormDialog`의 생성 모드와 `AssetForm`의 생성/복제 모드(`mode!=='edit'`), `AccountFormDialog` 생성 모드에 "그룹으로 저장" 스위치가 있다
  - `useCanShareToGroup()`으로 게이팅하고 기본값은 켜짐이다. 체크 시 `$api.useMutation('post', …)` 변수의 `params.query`에 `{ shareToGroup: true }`를 얹으면 단일 호출로 끝난다(부분 실패 상태 없음)
- **예산 겹침**: 등록(추가·복제)은 같은 카테고리·같은 장부(개인끼리·그룹끼리, 그룹 예산을 만들어도 개인 예산은 그대로)의 겹치는 예산을 서버가 자동 조정한다 — 앞쪽은 새 시작 전달까지 줄이고, 새 기간 안에 드는 것은 지우고, 기존이 새 기간을 감싸거나(무기한 포함) 새 종료 월 뒤로 이어지면 409(전역 `MutationCache` 실패 토스트가 서버 `detail`을 띄운다). 수정은 자동 조정 없이 겹치면 409다. 규칙은 서버 소유이고 UI는 `BudgetFormDialog` 모드별 안내 문구로 그 사실만 알린다 — 복제는 원본 기간 그대로 같은 장부에 저장하면 원본이 지워진다는 것까지 말한다
- **카테고리는 계층이라 하위는 부모와 같은 장부만**(어기면 서버 400): `CategoryFormDialog`가 선택된 부모의 장부(`parentLedgerOf` — 시스템·그룹·개인)로 토글을 정한다. 개인 부모 아래에서는 토글을 숨기고 "개인 카테고리 하위에는 그룹 공유 카테고리를 만들 수 없습니다", 그룹 부모 아래에서는 토글을 켠 채 잠그고 "그룹 카테고리 하위에는 그룹 공유 카테고리만 만들 수 있습니다" 안내를 띄운다
- **일괄 등록**(`screens/finance-bulk-register`): 소유는 줄마다 정하고 기본값은 원본을 따른다(미리보기 항목의 `groupId`). 화면 전체 스위치 하나로 정하면 개인 기록이 그룹에 공개되거나 그룹 기록이 내 개인 기록으로 복제된다. 그룹 소속이거나 그룹 기록이 있으면 줄마다 개인·그룹 칩(`OwnershipChip`)을 보인다. 두 칸 토글은 거의 바꾸지 않는 값이 계좌명·금액보다 먼저 보여 쓰지 않는다
  - **접기**: 구역·대분류의 "전체 포함"을 끄면 접히고 켜면 펼쳐진다. 접기 버튼은 포함 여부를 바꾸지 않는다. 줄은 포함이 기본이라, 접힌 줄이 새로 등록 대상이 되면(소스월·대상월 변경, 재조회) 반드시 펼친다 — 모르는 채 등록되지 않게(`BulkRegisterSection`)
  - 서버의 `shareToGroup`은 요청당 하나라 그룹 줄(`true`)과 개인 줄을 두 요청으로 차례로 보낸다. 한쪽이 실패해도 다른 쪽은 보내고, 결과는 하나로 모아 보인다(전역 실패 토스트는 `silent`)
  - 실패가 있으면 화면에 남아(전부 성공일 때만 `/finance`로 이동) 실패한 줄 아래와 결과 목록에 사유(메타 `financeBulkFailureCodes` 라벨 · 서버 `message`)를 보인다. `failedItems[].index`는 그 요청의 배열(`kind` ASSET=`assets`, TRANSACTION=`transactions`) 안 순번이라 포함을 끈 줄·금액이 빈 줄이 빠진 순서다 — `toBulkRegisterBody`가 함께 돌려주는 `rowIds`(요청 순번 → 미리보기 항목 id)로 화면 행을 찾는다. 행을 못 찾은 실패는 목록에만 "종류 N번째"로, `failedItems`가 없는 응답(이전 서버)은 `failures[]` 문구를 그대로 보인다
  - 저장된 줄은 소스→대상 월 조합별로 기억해(`savedRows`, 보낸 값 포함) "등록됨"으로 잠그고 다시 확정할 때 보내지 않는다 — 서버에 멱등 키가 없어 다시 보내면 중복된다. 어느 줄이 실패했는지 알 수 없는 응답이면 그 요청의 줄을 모두 저장된 것으로 본다. 5xx·연결 끊김은 저장 여부를 알 수 없어 그 줄의 포함을 끄고, 가계부에서 확인한 뒤 다시 켜라고 안내한다. 잠금은 화면 상태라 떠나면 사라지므로 결과 안내의 가계부 링크는 새 탭으로 연다. 결과는 월 조합별로 남겨, 다른 월을 보다 돌아와도 다시 보인다
  - 요청 하나의 자산·거래가 각각 500건(`BULK_REGISTER_MAX_ITEMS`)을 넘으면 확정을 막는다(개인·그룹 따로 센다)
  - 요청의 항목에 null이 있거나 한 항목이라도 형식 검증(상한·날짜 범위 등)을 어기면 서버가 요청 전체를 400으로 거절한다(저장 없음, 결과 안내에 사유)
  - 소스월 = 대상월은 확정을 막는다. 금액 칸을 비운 줄은 0원으로 보내지 않고(`RowState.amount` null) 포함돼 있으면 확정을 막는다
