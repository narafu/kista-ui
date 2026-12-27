// 화면 경로 표 — a11y-check가 전부 돌고, visual-diff 시나리오가 경로를 여기서 가져간다. 앱 화면과의 일치는 check-routes.mjs가 lint에서 검사한다.
// 이 파일은 import가 없다(seed.mjs를 읽지 않는다 — 정적 검사가 네트워크를 타면 안 된다). 시드 값 해석은 fill()을 부르는 쪽이 한다.
// 행: { path(앱 라우트 모양), role('guest'|'user'|'admin'), seed?(시드 키 — [id]=accountId, [sid]=strategyId),
//       params?({ 세그먼트: 값 또는 ctx => 값 }), query?(ctx => 'k=v' 쿼리스트링, 없으면 행 제외), status?('PENDING'|'REJECTED' — dev 토큰의 status 클레임을 바꿔 연다. proxy.ts가 클레임으로 화면을 가른다), cookies?(추가 쿠키), setup?(page => 준비), redirect?(항상 다른 화면으로 가 점검 대상 아님),
//       dialogs?(트리거 다이얼로그 점검), formDialog?([이름, 트리거 셀렉터] — 열림 상태를 부모가 쥐는 FormDialog) }

// 대기 화면은 /api/auth/me를 주기 조회해 ACTIVE면 /dashboard로 간다 — dev 사용자(ACTIVE)라 응답의 status만 PENDING으로 바꾼다
// 대기·반려 화면은 status 클레임만 바꾼 토큰으로 연다(서명이 틀려 api가 401). 브라우저의 /me 주기 조회는 고정 응답으로 덮는다 —
// 그대로 보내면 401 → refresh(RT 없음) → 로그아웃으로 /dashboard에 간다
const stubMe = (status) => (p) => p.route('**/api/auth/me', (r) =>
  r.fulfill({ json: { status, reapplyAvailableAt: null, hasTelegram: false } }).catch(() => {}))

const ACCT = '/accounts/[id]'
const STRATEGY = `${ACCT}/strategies/[sid]`
const snapshot = { id: (ctx) => ctx.assetSnapshotId } // 가계부 자산 스냅샷 id는 월이 바뀌면 달라져 실행 시 조회한다(수정·복제 화면은 그 기록의 월도 query로 실어야 한다)

export const ROUTES = [
  { path: '/', role: 'guest', redirect: true },
  { path: '/login', role: 'guest' },
  { path: '/dashboard', role: 'guest' },
  { path: '/pending', role: 'user', status: 'PENDING', setup: stubMe('PENDING') },
  { path: '/rejected', role: 'user', status: 'REJECTED', setup: stubMe('REJECTED') },
  { path: '/dashboard', role: 'user' },
  { path: '/accounts', role: 'user' },
  { path: '/accounts/new', role: 'user' },
  { path: ACCT, role: 'user', seed: 'infinite', dialogs: true },
  { path: `${ACCT}/edit`, role: 'user', seed: 'infinite', dialogs: true },
  { path: `${ACCT}/strategies/new`, role: 'user', seed: 'infinite' },
  // 가용 예수금 힌트·채우기 버튼은 availableCash가 있어야 뜬다 — TOSS 시드 계좌로 열고 stubSeedCash로 채운다
  { path: `${ACCT}/strategies/new`, role: 'user', seed: 'toss' },
  { path: STRATEGY, role: 'user', seed: 'infinite', dialogs: true },
  { path: STRATEGY, role: 'user', seed: 'vr' },
  { path: STRATEGY, role: 'user', seed: 'capital', formDialog: ['투자금 추가', 'button:has-text("투자금 추가"):visible'] },
  { path: `${STRATEGY}/edit`, role: 'user', seed: 'infinite' },
  { path: `${STRATEGY}/reconfigure-vr`, role: 'user', seed: 'vr' },
  { path: '/stats', role: 'user' },
  { path: '/stats/benchmark', role: 'user' },
  { path: '/stats/backtest', role: 'user' },
  { path: '/finance', role: 'user', dialogs: true },
  { path: '/finance/income', role: 'user' },
  { path: '/finance/expense', role: 'user' },
  { path: '/finance/saving', role: 'user' },
  { path: '/finance/new', role: 'user' },
  { path: '/finance/[id]/edit', role: 'user', params: snapshot, query: (ctx) => ctx.assetSnapshotMonth && `month=${ctx.assetSnapshotMonth}` },
  { path: '/finance/bulk-register', role: 'user' },
  { path: '/finance/budgets/[type]', role: 'user', params: { type: 'expense' }, formDialog: ['예산 추가', 'button:has-text("예산 추가"):visible'] },
  { path: '/finance/settings', role: 'user', dialogs: true },
  { path: '/settings', role: 'user', dialogs: true },
  { path: '/admin', role: 'admin' },
  ...['users', 'accounts', 'privacy-trades', 'stock-splits', 'settings', 'logs'].map((p) => ({ path: `/admin/${p}`, role: 'admin', dialogs: true })),
  { path: '/admin/trades', role: 'admin' },
  // 시드에 분할이 없다 — "찾을 수 없습니다" 화면으로 연다
  { path: '/admin/stock-splits/[id]', role: 'admin', params: { id: '00000000-0000-0000-0000-000000000000' } },
]

export const findRow = (path, seed, role) => {
  const row = ROUTES.find((r) => r.path === path && r.seed === seed && (!role || r.role === role))
  if (!row) throw new Error(`경로 표에 없는 행: ${path} seed=${seed}`)
  return row
}

/** 행의 경로 틀을 실제 경로로. 채울 값이 없으면 null(시드·데이터 없음). ctx: { seed, assetSnapshotId, assetSnapshotMonth } */
export function fill(row, ctx, overrides = {}) {
  const s = row.seed && ctx.seed[row.seed]
  const values = { ...(s && { id: s.accountId, sid: s.strategyId }), ...row.params, ...overrides }
  let missing = false
  const path = row.path.replace(/\[(\w+)\]/g, (_, key) => {
    const v = typeof values[key] === 'function' ? values[key](ctx) : values[key]
    missing ||= v == null
    return v
  })
  const query = row.query?.(ctx) // 경로 틀에 없는 쿼리스트링(예: 자산 수정 화면의 ?month=)
  missing ||= row.query && !query
  return missing ? null : query ? `${path}?${query}` : path
}
