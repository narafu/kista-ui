import { test, expect, type Locator, type Page } from '@playwright/test'
import axe from 'axe-core'
import { FAKE_TOTAL_USERS } from './fakeApi'
import { signInAs } from './fakeToken'

// 스모크 화면의 접근성 회귀 — scripts/a11y-check와 같은 axe 태그로 PC·모바일 × 라이트·다크를 본다.
// 대역 api라 데이터는 최소지만 화면 골격(제목·메뉴·표 머리·폼)의 위반은 여기서 잡는다. 전체 점검은 npm run a11y-check(dev 서버)
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

const VIEWPORTS = { pc: { width: 1280, height: 800 }, mo: { width: 390, height: 844 } } as const
type Claims = Parameters<typeof signInAs>[2]

const heading = (name: string) => (page: Page) => page.getByRole('heading', { name, exact: true }).first()
const ADMIN: Claims = { sub: 'e2e-admin', role: 'ADMIN', status: 'ACTIVE' }

// ready는 그 화면이 떴다고 볼 요소 — 서버 데이터를 쓰는 화면은 대역 api 값이 있어야 그려지는 것을 고른다(fake-api.spec.ts와 같은 기준).
// 나머지 구역이 로딩을 끝냈는지는 waitForSettled가 본다
const SCREENS: { name: string; path: string; as?: Claims; ready: (page: Page) => Locator }[] = [
  { name: '로그인', path: '/login', ready: heading('KISTA') },
  { name: '비회원 대시보드', path: '/dashboard', ready: heading('해외주식 분할매매를 증권사 API로 자동 실행합니다') },
  { name: '승인 대기', path: '/pending', as: { sub: 'e2e-pending', status: 'PENDING' }, ready: heading('승인 대기 중입니다') },
  // 오늘의 주문은 계좌가 있는 회원에게만 그려진다(없으면 DashboardEmpty)
  { name: '대시보드', path: '/dashboard', as: { sub: 'e2e-user', role: 'USER', status: 'ACTIVE' }, ready: heading('오늘의 주문') },
  { name: '관리자 개요', path: '/admin', as: ADMIN, ready: (page) => page.getByText(String(FAKE_TOTAL_USERS), { exact: true }) },
  // PC는 표, 모바일은 카드 목록
  { name: '관리자 사용자 목록', path: '/admin/users', as: ADMIN, ready: (page) => page.getByRole('table').or(page.getByRole('list', { name: '사용자 목록' })).first() },
]

// 로딩 표시(스켈레톤·스피너·aria-busy·로딩 문구)가 모두 사라질 때까지 기다린다 — 제목은 데이터보다 먼저 떠서, 그것만 기다리면 로딩 중인 화면을 검사한다.
// 대역 api에 없는 조회는 404를 받아 오류 안내로 바뀌며 로딩 표시가 사라진다(재시도 없음). 체결 스트림이 계속 다시 연결해 networkidle은 쓰지 못한다
async function waitForSettled(page: Page) {
  const loading = page.locator('.animate-pulse, .animate-spin, [aria-busy="true"]').or(page.getByText(/불러오는 중|확인 중/))
  await expect(loading.filter({ visible: true })).toHaveCount(0)
}

async function axeViolations(page: Page) {
  // page.evaluate는 CSP의 script-src를 받지 않는다 — 인라인 스크립트 태그 대신 이것으로 넣는다
  if (!(await page.evaluate(() => 'axe' in window))) await page.evaluate(axe.source)
  const result = await page.evaluate((tags) => (window as unknown as { axe: typeof axe }).axe.run(document, { runOnly: { type: 'tag', values: tags } }), AXE_TAGS)
  return result.violations.map((v) => `${v.id}: ${v.help} — ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)
}

for (const [viewport, size] of Object.entries(VIEWPORTS)) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`접근성 ${viewport} ${colorScheme}`, () => {
      // 동작 줄이기로 연다 — .reveal-stagger 등장 애니메이션(app/globals.css) 도중의 반투명 글자를 color-contrast가 위반으로 잡는다.
      // toBeVisible()은 투명도를 보지 않아 애니메이션이 끝나기를 기다려 주지 못한다
      test.use({ viewport: size, colorScheme, isMobile: viewport === 'mo', hasTouch: viewport === 'mo', contextOptions: { reducedMotion: 'reduce' } })

      for (const screen of SCREENS) {
        test(`${screen.name}(${screen.path})에 axe 위반이 없다`, async ({ context, page, baseURL }) => {
          if (screen.as) await signInAs(context, baseURL!, screen.as)
          await page.goto(screen.path)
          await expect(screen.ready(page)).toBeVisible()
          await waitForSettled(page)
          expect(await axeViolations(page)).toEqual([])
        })
      }
    })
  }
}
