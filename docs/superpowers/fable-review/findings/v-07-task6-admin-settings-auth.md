# 07 태스크 6 — admin-settings-auth 대응표

케이스는 전부 유지(삭제 0). 파일별 변경만 적는다.

| 파일 | 판정 | 변경 / 남긴 이유 |
|---|---|---|
| features/admin/change-role/ChangeRoleButton.test.tsx (5) | 전환 | `@entities/meta` useMeta mock 제거 → renderApp 기본 testMeta |
| features/admin/error-logs/ErrorLogsSectionClient.test.tsx (5) | 전환 | `@entities/admin` mutation mock → mockApi `DELETE /api/admin/logs/errors/{id}`(부분 실패는 id별 apiError(500)); sonner mock → 전역 toast; button-variants mock 제거. 남김: `next/navigation` refreshMock(refresh 미호출 단언용 spy) |
| features/admin/settings/ui/AdminSettingsForm.test.tsx (27) | 전환 | `@entities/meta` mock → renderApp `meta`(strategyTypes·etfBenchmarkSymbols 덮어쓰기, vi.hoisted 제거), sonner/router mock 제거 |
| features/admin/settings/ui/AdminSettingsForm.lifecycle.test.tsx (12) | 부분 | `@entities/meta` mock 제거. 남김: router.refresh·toast 단언용 spy mock |
| widgets/admin-log-list/ErrorLogsSectionContent.test.tsx (2) | 부분 | next/navigation mock 제거(전역). 남김: `@features/admin/error-logs` 자식 UI 스텁 |
| widgets/admin-trade-list/AdminTradesTable.test.tsx (2) | 전환 | identity labelOf mock 제거 → renderApp |
| widgets/admin-trade-list/AdminTradesWorkbench.test.tsx (9) | 전환 | meta·next/navigation mock 제거, sonner → 전역 toast.error |
| widgets/layout/FcmBridge.test.tsx (2) | 남김 | `@entities/fcm` FcmAutoRegister·ForegroundListener는 firebase 경계 UI 스텁 |
| widgets/layout/nav.test.tsx (5) | 남김 | usePathname 가변 mock, next/image, ThemeToggle·LogoutButton 자식 UI 스텁 |
| widgets/settings/SettingsPageContent.test.tsx (1) | 남김 | 이미 mockApi. 자식 feature UI 스텁만 남음 |
| features/settings/notification-channel/NotificationSettings.test.tsx (6) | 남김 | 이미 mockApi. `@entities/fcm` ensurePushRegistered·unregisterPush는 firebase 경계, router/toast spy |
| app/(admin)/layout.test.tsx (1) | 부분 | `@entities/meta` mock → mockApi `GET /api/meta`(API_BASE_URL은 vi.stubEnv). 남김: widgets 스텁, `next/headers` 경계의 token mock |
| app/(auth)/login/page.test.tsx (5) | 전환 | getMetaBundle mock → mockApi `GET /api/meta`(성공·approvalRequired·500). next/navigation·next/image mock 유지(searchParams 가변·이미지 대역) |
| features/auth/reapply/ReapplyButton·RejectedReapplyButton | 남김 | 스펙 밖 경로(mockApi 키 없음) — 수정 안 함 |

## 변이 확인 (전환·부분 전환 파일마다 1회, 되돌린 뒤 git diff --quiet 확인)
- ChangeRoleButton.test.tsx: ChangeRoleButton.tsx:31 `if (isSelf)`→`if (!isSelf)` → 5건 실패
- ErrorLogsSectionClient.test.tsx: ErrorLogsSectionClient.tsx `failedCount === 0`→`!== 0` → 2건 실패
- login/page.test.tsx: login/page.tsx `meta.approvalRequired`→`!meta.approvalRequired` → 1건 실패
- AdminSettingsForm.test.tsx: AdminSettingsForm.tsx:48 `field.onChange(next)`→`(!next)` → 3건 실패
- AdminSettingsForm.lifecycle.test.tsx: AdminSettingsForm.tsx:144 `&& !form.getValues(...)`에서 `!` 제거 → 3건 실패
- AdminTradesTable.test.tsx: AdminTradesTable.tsx:50 `?? 'USD'`→`?? 'KRW'` → 2건 실패
- AdminTradesWorkbench.test.tsx: AdminTradesWorkbench.tsx:44 `enabled: !!selectedUserId`→`!selectedUserId` → 9건 실패
- ErrorLogsSectionContent.test.tsx: ErrorLogsSectionContent.tsx:46 `logs.length === 0`→`!== 0` → 2건 실패
- app/(admin)/layout.test.tsx: layout.tsx `<PullToRefresh />`→`{null}` → 1건 실패
