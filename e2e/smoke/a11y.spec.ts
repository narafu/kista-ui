import { test, expect, type Locator, type Page } from '@playwright/test'
import axe from 'axe-core'
import { signInAs } from './fakeToken'

// 스모크 화면의 접근성 회귀 — scripts/a11y-check와 같은 axe 태그로 PC·모바일 × 라이트·다크를 본다.
// 대역 api라 데이터는 최소지만 화면 골격(제목·메뉴·표 머리·폼)의 위반은 여기서 잡는다. 전체 점검은 npm run a11y-check(dev 서버)
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']

const VIEWPORTS = { pc: { width: 1280, height: 800 }, mo: { width: 390, height: 844 } } as const
type Claims = Parameters<typeof signInAs>[2]

const heading = (name: string) => (page: Page) => page.getByRole('heading', { name, exact: true }).first()
const ADMIN: Claims = { sub: 'e2e-admin', role: 'ADMIN', status: 'ACTIVE' }

// ready는 화면이 다 그려졌다고 볼 요소 — 대역 api가 준 데이터로 그려진 뒤에 검사한다(fake-api.spec.ts와 같은 기준)
const SCREENS: { name: string; path: string; as?: Claims; ready: (page: Page) => Locator }[] = [
  { name: '로그인', path: '/login', ready: heading('KISTA') },
  { name: '비회원 대시보드', path: '/dashboard', ready: heading('해외주식 분할매매를 증권사 API로 자동 실행합니다') },
  { name: '승인 대기', path: '/pending', as: { sub: 'e2e-pending', status: 'PENDING' }, ready: heading('승인 대기 중입니다') },
  { name: '대시보드', path: '/dashboard', as: { sub: 'e2e-user', role: 'USER', status: 'ACTIVE' }, ready: heading('오늘의 주문') },
  { name: '관리자 개요', path: '/admin', as: ADMIN, ready: heading('개요') },
  // PC는 표, 모바일은 카드 목록
  { name: '관리자 사용자 목록', path: '/admin/users', as: ADMIN, ready: (page) => page.getByRole('table').or(page.getByRole('list', { name: '사용자 목록' })).first() },
]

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
          expect(await axeViolations(page)).toEqual([])
        })
      }
    })
  }
}
