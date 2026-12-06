# 가계부 그룹 공유 전환 — save-transaction·manage-budgets·manage-accounts·manage-categories·asset/save-asset 공통

## 공유·귀속 전환

- **공유**: 개인 소유(`groupId` 없음) 거래내역·예산을 소유자의 현재 그룹으로 전환하는 `PATCH .../{id}/share`가 있다(`$api.useMutation('patch', '/api/finance/transactions/{id}/share')`·`.../budgets/{id}/share`, 성공 시 `/api/finance` 아래 GET은 전역 정책이 자동 무효화)
- **귀속(unshare)**: 역방향 `PATCH .../{id}/unshare`(`.../{id}/unshare`를 같은 방식으로 `$api.useMutation`)도 있다
  - 소유자 한정이 아니라 같은 그룹 멤버면 누구든 개인 소유로 되돌릴 수 있다. 되돌린 뒤 `userId`는 실행자가 아니라 기존 소유자 그대로이고, 이미 개인 소유면 멱등 200이다
- **자산 스냅샷**도 동일 패턴이다(`/api/finance/asset-snapshots/{id}/share`·`/unshare`, `AssetSnapshotResponse.groupId`). account는 `domains/finance/manage-accounts/CLAUDE.md` 참고
- **버튼 노출**: `screens/finance-flow/finance-record-list`·`screens/finance-assets/asset-record-list`의 복제 버튼 옆, `manage-budgets/BudgetManager`의 수정 버튼 옆에 그룹 소속(`useCanShareToGroup()` — 그룹 목록 `items.length > 0`) 상태에서 소유 형태에 따라 "공유"(`!item.groupId`) 또는 "귀속"(`item.groupId` 있음) 버튼 하나만 노출한다. 무그룹 상태에서는 둘 다 없다

## 카테고리 전환

- 카테고리는 트리 구조라 `PATCH .../{id}/share`·`.../unshare`가 대상 노드 하위 전체(임의 depth)를 cascade로 함께 전환한다(kista-api recursive CTE 벌크 UPDATE)
- `CategoryManager`가 `$api.useMutation('patch', '/api/finance/categories/{id}/share')`·`.../unshare`를 직접 쓰고, 성공 뒤 카테고리 재조회는 전역 무효화가 한다(다른 category 뮤테이션과 동일)
- `manage-categories/CategoryRow`가 `canShare`/`onShare`/`onUnshare` prop을 재귀로 하위까지 전달해 각 행이 자신의(서버가 이미 cascade 반영한) `groupId`를 그대로 렌더한다
- system 카테고리(`category.system`)는 그룹 개념이 없어 버튼 자체가 렌더되지 않는다. `SystemCategoryManager`는 이 prop들을 넘기지 않아 관리자 화면엔 노출되지 않는다

## 신규 생성도 그룹 소유로 한 번에

- **규칙**: **신규 생성도 `POST /{resource}?shareToGroup=true` 한 번으로 그룹 소유로 원자적으로 만든다**(5개 리소스 공통). 대상 그룹은 서버가 `userId`로 해석하므로 클라가 groupId를 보내지 않는다
- **스위치**: `BudgetForm`/`TransactionFormDialog`/`CategoryFormDialog`의 생성 모드와 `AssetForm`의 생성/복제 모드(`mode!=='edit'`), `AccountFormDialog` 생성 모드에 "그룹으로 저장" 스위치가 있다
  - `useCanShareToGroup()`으로 게이팅하고 기본값은 켜짐이다. 체크 시 `$api.useMutation('post', …)` 변수의 `params.query`에 `{ shareToGroup: true }`를 얹으면 단일 호출로 끝난다(부분 실패 상태 없음)
- **예산 겹침**: 그룹 기간 겹침(EXCLUDE 409)은 create 자체가 실패로 반환한다(전역 `MutationCache` 실패 토스트가 서버 `detail`을 띄운다). 개인 스코프 겹침은 서버가 규칙대로 자동 트림/삭제한다
- **카테고리는 계층이라 부모가 개인 소유면 서버가 400**: `CategoryFormDialog`가 선택된 부모의 `groupId` 유무(`getCategoryPath(l1Categories, parentId).at(-1)`)로 토글을 게이팅해, 개인 부모 아래에서는 토글을 숨기고 "개인 카테고리 하위에는 그룹 공유 카테고리를 만들 수 없습니다" 안내를 띄운다
- **일괄 등록**: `screens/finance-bulk-register`도 같은 `?shareToGroup=true`로 서버가 각 항목을 그룹 소유로 생성하며(항목별 실패는 응답 `failures[]`), 기본값도 단건 폼과 동일하게 그룹 소속이면 켜짐(`useState(true)`)이다
