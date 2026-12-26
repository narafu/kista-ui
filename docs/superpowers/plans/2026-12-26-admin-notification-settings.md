# 관리자 알림 설정 화면 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 관리자가 `/admin/settings`에서 관리자 알림의 수단·봇·종류를 정하고, 푸시 기기 등록이 개인·관리자 설정을 함께 따르게 한다.

**Architecture:** 개인 알림 설정의 수단 카드와 텔레그램 패널을 "표시"와 "요청"으로 나누고, 관리자 구역은 표시 조각에 관리자 요청을 꽂는다. 기기 등록·해지 판단은 `/api/auth/me`의 `pushEnabled` 하나로 모은다.

**Tech Stack:** Next.js 16 App Router, React Query(`$api`), `useAppForm`, Vitest(`mockApi`·`renderApp`)

**Spec:** `docs/superpowers/specs/2026-12-26-admin-notification-settings-design.md`

## 시작 조건

- kista-api 세션이 확정 스펙의 SHA를 알렸다. 필드 이름이 설계 4절과 다르면 설계부터 고친다.
- ui 일정 #6(알림 묶음), #15~#17, #24~#28이 main에 들어갔다. 같은 파일을 고치므로 그전에 시작하면 다시 옮겨야 한다. 이 계획의 파일 내용은 `test/smoke-flows`(c2b9a386)와 `origin/feat/notification-groups`(80e76812)를 읽고 적었다. 시작할 때 최신 main의 것과 대조한다.
- 이 브랜치(`feat/admin-notification-settings`)를 그 main 위로 옮긴다.

## Global Constraints

- 문구는 설계 2절 그대로 쓴다. 종류 이름은 meta가 준다(하드코딩 금지).
- `$api` mutation 호출부에 `onError`를 넣지 않는다. 실패 토스트는 전역 `MutationCache`가 띄운다.
- `domains/user`는 `domains/admin`을 import하지 않는다(`eslint.config.mjs`).
- barrel을 만들지 않는다. 인라인 `style`을 쓰지 않는다.
- 화면 변경 작업(Task 4) 전에 `frontend-design` 스킬을 부른다. 기존 토큰·패턴이 우선이다.
- 커밋 메시지는 한글. push하지 않는다.
- 로컬 실데이터에 쓰지 않는다. 쓰기 화면은 `playwright-cli`의 `route`로 응답을 가로챈다.

## Review Focus

1. 개인 푸시를 껐지만 관리자 푸시가 켜져 있다 → 기기를 해지하지 않는다. (Task 2)
2. 수단은 바뀌었는데 `/api/auth/me` 재조회가 실패했다 → 해지하지 않는다. (Task 2)
3. 처음 들어온 관리자의 자동 등록이 설정 조회보다 늦게 끝났다 → 경고가 남지 않게 설정을 다시 받는다. (Task 1)
4. 봇을 연결하자 GET이 먼저 갱신돼 연결 폼이 사라졌다 → 성공 토스트는 그래도 뜬다. (Task 4)
5. 종류 스위치 변경이 거절됐다 → 스위치가 서버 값으로 돌아온다. (Task 4)

## 파일

| 파일 | 맡는 일 |
|---|---|
| `domains/user/fcm/releaseDevice.ts` (새) | 새 `me`를 보고 필요 없을 때만 기기 해지 |
| `domains/user/fcm/providers/FcmAutoRegister.tsx` | 마운트되면 등록. 채널을 모른다 |
| `screens/shell/layout/FcmBridge.tsx` | `pushEnabled`로 등록·수신을 마운트 |
| `domains/user/notification-channel/ChannelPicker.tsx` (새) | 수단 카드, 권한 요청, 기기 상태 |
| `domains/user/notification-channel/NotificationSettings.tsx` | 개인 수단 요청만 |
| `domains/user/telegram-connect/TelegramPanel.tsx` (새) | 봇 연결 상태 표시 |
| `domains/user/telegram-connect/useTelegramForm.ts` (새) | 봇 폼 스키마·제출 |
| `domains/user/telegram-connect/DisconnectTelegramDialog.tsx` (새) | 해제 확인 |
| `domains/admin/notification/AdminNotificationSettings.tsx` (새) | 구역 조립, 조회, 경고 |
| `domains/admin/notification/AdminTelegramPanel.tsx` (새) | 관리자 봇 요청 |
| `domains/admin/notification/AdminNotificationTypeToggle.tsx` (새) | 종류 스위치 하나 |

---

### Task 1: 스펙 반영과 `pushEnabled` 기준 자동 등록

**Files:**
- Modify: `openapi.json`, `shared/lib/api-types.ts`(생성), `domains/meta/__fixtures__/testMeta.ts`, `e2e/smoke/fakeApi.ts`, `e2e/smoke/user-flows.spec.ts`
- Modify: `domains/user/fcm/providers/FcmAutoRegister.tsx`, `screens/shell/layout/FcmBridge.tsx`, `app/(admin)/layout.tsx`, `app/CLAUDE.md`("FCM 마운트")
- Test: `FcmAutoRegister.test.tsx`, `FcmBridge.test.tsx`, `app/(admin)/layout.test.tsx`

**Interfaces:**
- Produces: `FcmAutoRegister({ onRegistered }: { onRegistered?: () => void })`. 등록 결과가 `'registered'`일 때마다(토스트 버튼 포함) 부른다.
- Produces: `me.pushEnabled: boolean`, `Schema<…>`의 관리자 알림 타입, meta `adminNotificationTypes`

- [ ] **Step 1:** 확정된 api 스펙으로 `openapi.json`을 바꾸고 `npm run gen:types`. testMeta에 `adminNotificationTypes: [{ code: 'ERROR', label: '오류·경보' }, { code: 'SIGNUP', label: '가입 신청' }, { code: 'SYSTEM', label: '작업·안내' }]`, `fakeApi`의 me에 `pushEnabled: false`, `user-flows.spec.ts`의 me 응답에 `pushEnabled: true`를 더한다. `shared/lib/proxy/upstream.ts`는 `/api/admin`을 모두 허용하므로 고치지 않는다.
- [ ] **Step 2: 실패하는 테스트.** `FcmBridge.test.tsx`의 도우미가 `notificationChannel` 대신 `me` 일부를 받게 하고 아래로 바꾼다.

```tsx
it('개인 수단이 텔레그램이어도 pushEnabled면 등록과 수신을 마운트한다', async () => {
  renderWithMe({ notificationChannel: 'TELEGRAM', pushEnabled: true })
  expect(await screen.findByTestId('fcm-auto-register')).toBeInTheDocument()
  expect(await screen.findByTestId('fcm-foreground-listener')).toBeInTheDocument()
})
it('pushEnabled가 false면 아무것도 렌더링하지 않는다', () => {
  renderWithMe({ notificationChannel: 'NONE', pushEnabled: false })
  expect(screen.queryByTestId('fcm-auto-register')).not.toBeInTheDocument()
})
it('기기를 등록하면 관리자 알림 설정 캐시를 무효화한다', async () => {
  // FcmAutoRegister 대역이 마운트 때 onRegistered를 부르게 한다
  const key = $api.queryOptions('get', '/api/admin/notification-settings').queryKey
  const client = renderWithMe({ pushEnabled: true }, { seed: [key, {}] })
  await waitFor(() => expect(client.getQueryState(key)?.isInvalidated).toBe(true))
})
```

`FcmAutoRegister.test.tsx`: `notificationChannel` prop을 모두 빼고 "텔레그램 채널이면 등록하지 않는다"를 지운다(판단이 `FcmBridge`로 갔다). 더할 테스트:

```tsx
it('등록되면 onRegistered를 부르고, 실패하면 부르지 않는다', async () => {
  const onRegistered = vi.fn()
  const { unmount } = render(<FcmAutoRegister onRegistered={onRegistered} />)
  await waitFor(() => expect(onRegistered).toHaveBeenCalledTimes(1))
  unmount()
  ensurePushRegistered.mockResolvedValue('denied')
  render(<FcmAutoRegister onRegistered={onRegistered} />)
  await waitFor(() => expect(toastMock.warning).toHaveBeenCalled())
  expect(onRegistered).toHaveBeenCalledTimes(1)
})
```

`app/(admin)/layout.test.tsx`: `FcmBridge`를 `data-testid="fcm-bridge"` 대역으로 두고, 관리자 화면에서 보이는지 단언한다.

- [ ] **Step 3:** `npx vitest run screens/shell/layout/FcmBridge.test.tsx domains/user/fcm/providers "app/(admin)/layout.test.tsx"` → 새 테스트가 FAIL.
- [ ] **Step 4: 구현.** `FcmAutoRegister`의 effect는 마운트 때 한 번 돈다. `onRegistered`가 렌더마다 새 함수여도 다시 등록하지 않게 한다. `FcmBridge`는 `mounted && me?.pushEnabled`로 판단하고, `onRegistered`에서 `invalidateApiPaths(queryClient, ['/api/admin/notification-settings'])`를 부른다. #24의 `dynamic` import와 `useSyncExternalStore`는 그대로 둔다. 관리자 레이아웃은 `<FcmBridge />`를 `MetaProvider` 안 마지막에 둔다.
- [ ] **Step 5:** 같은 명령이 PASS. `npm run typecheck`가 0건.
- [ ] **Step 6:** `app/CLAUDE.md`의 "FCM 마운트"를 `pushEnabled`와 두 레이아웃 기준으로 고치고 커밋: `feat(push): 푸시 기기 등록을 pushEnabled로 판단하고 관리자 화면에서도 받는다`

### Task 2: 수단 선택을 나누고, 필요 없을 때만 기기를 해지한다

**Files:**
- Create: `domains/user/fcm/releaseDevice.ts`, `domains/user/notification-channel/ChannelPicker.tsx`
- Modify: `domains/user/notification-channel/NotificationSettings.tsx`
- Test: `NotificationSettings.test.tsx`

**Interfaces:**
- Produces: `releaseDeviceIfUnused(queryClient: QueryClient): Promise<void>`
- Produces: `ChannelPicker({ currentChannel, hasTelegram, onChange, onDeviceRegistered }: { currentChannel: NotificationChannel; hasTelegram: boolean; onChange: (channel: NotificationChannel) => Promise<unknown>; onDeviceRegistered?: () => void })`
- `NotificationSettings({ currentChannel, hasTelegram })`의 props는 그대로다.

- [ ] **Step 1: 실패하는 테스트.** 기존 해지 테스트 두 개("FCM에서 NONE", "ALL에서 TELEGRAM")에는 `'GET /api/auth/me': { pushEnabled: false } as never`를 더한다. 요청 단언은 `requests[0]`이 PATCH인 것을 유지한다. 더할 테스트:

```tsx
it('개인 푸시를 꺼도 관리자 푸시가 남아 있으면(pushEnabled) 기기를 해지하지 않는다', async () => {
  const { requests } = mockApi({ ...patchHandlers(), 'GET /api/auth/me': { pushEnabled: true } as never })
  renderApp(<NotificationSettings currentChannel="FCM" hasTelegram={false} />)
  await userEvent.click(screen.getByRole('button', { name: /끄기/ }))
  await waitFor(() => expect(requests.some((r) => r.path === '/api/auth/me')).toBe(true))
  await waitFor(() => expect(screen.queryByText('적용 중…')).not.toBeInTheDocument())
  expect(unregisterPushMock).not.toHaveBeenCalled()
})
it('바꾼 뒤 내 정보를 다시 받지 못하면 기기를 해지하지 않는다', async () => {
  // 위와 같고 'GET /api/auth/me': apiError(503)
})
```

두 번째 테스트의 동작과 단언은 첫 번째와 같다.

- [ ] **Step 2:** `npx vitest run domains/user/notification-channel` → 새 테스트 두 개가 FAIL(해지가 불린다).
- [ ] **Step 3: `releaseDeviceIfUnused` 구현.** `queryClient.fetchQuery($api.queryOptions('get', '/api/auth/me'))`로 읽는다. mutation이 이미 다시 받았으면 캐시를 쓰고, 실패해서 무효인 채면 다시 받는다. 결과의 `pushEnabled === false`일 때만 `unregisterPush()`를 부르고, 예외는 삼킨다.
- [ ] **Step 4: `ChannelPicker`로 옮기기.** 지금 `NotificationSettings`의 상태·JSX·문구를 그대로 옮긴다. `mutation.mutateAsync({ body: { channel: next } })`는 `onChange(next)`로, `if (wasFcm) unregisterPush()…`는 `if (wasFcm) void releaseDeviceIfUnused(queryClient)`로 바꾼다. "이 기기에서 켜기"가 성공하면 `onDeviceRegistered?.()`를 부른다. `NotificationSettings`에는 mutation(`invalidates: ['/api/auth/me']`)과 `<ChannelPicker>`만 남긴다.
- [ ] **Step 5:** 같은 명령이 PASS(기존 테스트 전부 포함).
- [ ] **Step 6:** 커밋: `fix(push): 관리자 푸시를 쓰면 개인 푸시를 꺼도 기기 등록을 남긴다`

### Task 3: 텔레그램 연결 조각에서 개인 요청을 떼어 낸다

동작을 바꾸지 않는 이동이다. 안전망은 `TelegramSection.test.tsx`이고 기대값을 고치지 않는다.

**Files:**
- Create: `domains/user/telegram-connect/{TelegramPanel.tsx,useTelegramForm.ts,DisconnectTelegramDialog.tsx}`
- Modify: `TelegramSection.tsx`, `useTelegramConnectForm.ts`, `TelegramDisconnectButton.tsx`, `TelegramConnectForm.tsx`(form 타입의 출처만)

**Interfaces:**
- Produces: `useTelegramForm({ mutation, onDone }: { mutation: MutationLike<{ body: TelegramCredentials }>; onDone?: () => void }): AppForm<TelegramCredentials>`, `type TelegramCredentials = { botToken: string; chatId: string }`. 성공하면 "텔레그램을 연결했습니다" 토스트 → 폼 비우기 → `onDone`.
- Produces: `TelegramPanel({ description, hasTelegram, botUsername, form, disconnect }: { description: string; hasTelegram: boolean; botUsername?: string | null; form: AppForm<TelegramCredentials>; disconnect: ReactNode })`
- Produces: `DisconnectTelegramDialog({ mutation, description, size, className }: { mutation: ConfirmMutation<Record<string, never>>; description: string; size?: 'sm' | 'form'; className?: string })`

- [ ] **Step 1:** `npx vitest run domains/user/telegram-connect` → PASS(기준선).
- [ ] **Step 2:** 위 시그니처로 옮긴다. `TelegramSection`·`useTelegramConnectForm`·`TelegramDisconnectButton`은 이름과 props를 유지하고 개인 요청만 갖는다. `TelegramSection`의 설명은 지금의 "매매 체결 및 시스템 이벤트 실시간 알림"이다.
- [ ] **Step 3:** 같은 명령이 PASS, `npm run typecheck` 0건.
- [ ] **Step 4:** 커밋: `refactor(settings): 텔레그램 연결의 표시와 개인 설정 요청을 나눈다`

### Task 4: 관리자 알림 구역

**Files:**
- Create: `domains/admin/notification/{AdminNotificationSettings.tsx,AdminTelegramPanel.tsx,AdminNotificationTypeToggle.tsx}`
- Modify: `app/(admin)/admin/settings/page.tsx`, `shared/api/cachePolicy.ts`(`STALE_TIMES`), `e2e/smoke/fakeApi.ts`(운영 설정 화면을 스모크가 열 때만)
- Test: `domains/admin/notification/AdminNotificationSettings.test.tsx`

**Interfaces:**
- Consumes: Task 2 `ChannelPicker`, Task 3 `useTelegramForm`·`TelegramPanel`·`DisconnectTelegramDialog`, `domains/user/ui/SettingRow`
- Produces: `AdminNotificationSettings()` (props 없음)

- [ ] **Step 1: 실패하는 테스트.** `settings(overrides)` 도우미의 기본값은 `{ channel: 'ALL', hasTelegram: true, telegramBotUsername: 'kista_admin_bot', types: { ERROR: true, SIGNUP: true, SYSTEM: false }, noReachableAdmin: false }`다. `@domains/user/fcm/api`는 `NotificationSettings.test.tsx`처럼 대역을 쓴다. PATCH·PUT은 상태를 바꾸는 핸들러로 두고 GET이 그 상태를 돌려준다.

| 테스트 | 단언 |
|---|---|
| 종류 이름은 meta로, 켜짐은 서버 값으로 그린다 | `switch` 이름 "오류·경보" checked, "작업·안내" unchecked |
| 받을 수 있는 관리자가 없으면 경고한다 | `noReachableAdmin: true`면 설계 2절 경고 문구가 있고, false면 없다 |
| 가입 신청은 확인 없이 끈다 | 요청 `PATCH /api/admin/notification-settings/types/SIGNUP`, body `{ enabled: false }`, `alertdialog` 없음 |
| 오류·경보는 확인한 뒤 끈다 | 스위치 클릭 뒤 PATCH 0건, 확인 창 "끄기" 뒤 `types/ERROR` 1건 |
| 종류 변경이 거절되면 스위치가 되돌아온다 | `apiError(500)` 뒤 "가입 신청" checked |
| 수단이 끄기면 스위치를 잠근다 | `channel: 'NONE'`이면 세 스위치 모두 disabled |
| 수단을 바꾸면 관리자 경로로 보내고 내 정보를 다시 받는다 | `PATCH …/channel` body `{ channel: 'TELEGRAM' }`, 뒤이어 `GET /api/auth/me`. `pushEnabled: false`면 `unregisterPush` 1회 |
| 봇을 연결하면 수단은 따로 바꾸지 않는다 | `PUT …/telegram` body `{ botToken: '123456:ABC', chatId: '-100123456789' }`, `…/channel` 요청 0건, "@…" 표시, 토스트 "텔레그램을 연결했습니다" |
| 봇 해제는 확인을 거친다 | 확인 전 0건, 확인 뒤 `DELETE …/telegram` 1건, 토스트 "텔레그램 연결을 해제했습니다" |

- [ ] **Step 2:** `npx vitest run domains/admin/notification` → FAIL(모듈 없음).
- [ ] **Step 3: 구현.**
  - `AdminNotificationSettings`: `$api.useQuery('get', '/api/admin/notification-settings')` + `AsyncSection`(오류 문구 "관리자 알림 설정을 불러오지 못했습니다."), `Surface as="section"`. 경고는 `AdminSettingsForm`의 승인 해제 경고와 같은 모양(`border-warn bg-warn-bg`, `AlertTriangle`).
  - 수단 mutation은 `meta: { invalidates: ['/api/auth/me'] }`. 같은 리소스의 GET은 전역 규칙이 무효화한다. `onDeviceRegistered`는 `invalidateApiPaths(queryClient, ['/api/admin/notification-settings'])`.
  - `AdminTelegramPanel`: `useTelegramForm`을 이 컴포넌트에서 부른다. 연결 뒤 폼이 사라져도 토스트가 뜨게 하려는 것이다. 설명은 "관리자 알림 전용 봇", 해제 확인 문구는 "해제하면 텔레그램으로 관리자 알림을 받을 수 없습니다." 해제 성공 토스트는 `useMutation`의 `onSuccess`에 둔다.
  - `AdminNotificationTypeToggle({ type, label, enabled, locked, confirmOff })`: 진행 중에는 보낸 값을, 아니면 서버 값을 그린다(`mutation.isPending ? mutation.variables.body.enabled : enabled`). 전역 무효화가 끝날 때까지 `isPending`이라 깜빡이지 않는다. `confirmOff`의 모양과 확인 창 버튼 문구는 `NotificationTypeToggle`과 같다.
  - `page.tsx`: 두 GET을 `Promise.all`로 미리 받고 `HydrationBoundary` 하나로 폼과 새 구역을 감싼다. 새 구역은 폼 아래 `mt-10`.
  - `STALE_TIMES`에 `['/api/admin/notification-settings', 0]`. 다른 관리자의 변경이 `noReachableAdmin`을 바꾼다.
- [ ] **Step 4:** 같은 명령이 PASS.
- [ ] **Step 5:** 커밋: `feat(admin): 운영 설정에 관리자 알림 구역을 둔다`

### Task 5: 전체 검증

- [ ] **Step 1:** `npm run typecheck && npm run lint && npm run knip && npm run test:run` → 모두 통과. 이어서 `npm run build && npm run test:smoke` → 통과.
- [ ] **Step 2: 화면 확인.** `playwright-cli`로 `/admin/settings`를 1440px와 390px, 밝은·어두운 테마로 연다. 쓰기 응답은 `route`로 가로챈다. 확인할 상태: 기본, 경고, 수단 "끄기", 봇 미연결, 조회 실패. `/settings`의 알림 구역은 이전과 같아야 한다. production 빌드에서 `/admin/settings`·`/settings`에 React #418이 없는지 콘솔로 본다.
- [ ] **Step 3:** `npm run a11y-check -- --url http://localhost:3000` → 새 위반 없음.
- [ ] **Step 4:** `/code-review medium`. 지적을 고치고 관련 테스트를 다시 돌려 커밋한다.
- [ ] **Step 5:** ui-deploy에 SHA, 고유 커밋, 검사 결과, 확인하지 않은 것(실제 FCM 수신, 실제 봇 연결)을 넘긴다. 선행은 api 관리자 알림 배포다.
