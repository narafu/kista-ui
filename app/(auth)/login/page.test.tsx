import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { testMeta } from '@domains/meta/__fixtures__/testMeta'
import LoginPage from './page'

const { useSearchParamsMock } = vi.hoisted(() => ({
  useSearchParamsMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  useSearchParams: () => useSearchParamsMock(),
}))

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element -- 테스트용 next/image mock
  default: ({ alt, ...props }: React.ComponentProps<'img'>) => <img alt={alt} {...props} />,
}))

beforeEach(() => vi.stubEnv('API_BASE_URL', 'http://api.test'))
afterEach(() => vi.unstubAllEnvs())

const metaReply = (approvalRequired: boolean) => ({ 'GET /api/meta': { ...testMeta, approvalRequired } }) as const

function stubSearchParams(query: Record<string, string>) {
  useSearchParamsMock.mockReturnValue(new URLSearchParams(query))
}

// 카카오 authorize 주소와 일회용 state는 서버(/auth/login)가 만든다 — 버튼은 돌아갈 경로와 prompt만 넘긴다(app/auth/login/route.test.ts)
describe('LoginPage 카카오 로그인 시작', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'location', { value: { href: '', origin: 'http://localhost:3000' }, writable: true })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('안전한 next가 있으면 /auth/login에 실어 보낸다 — 카카오 state에는 경로를 싣지 않는다', async () => {
    mockApi(metaReply(false))
    stubSearchParams({ next: '/accounts/new' })
    render(await LoginPage())

    await userEvent.click(screen.getByRole('button', { name: /카카오로 시작하기/ }))

    expect(window.location.href).toBe('/auth/login?next=%2Faccounts%2Fnew')
  })

  it('외부 도메인을 가리키는 next는 오픈 리다이렉트로 악용되지 못하고 빠진다', async () => {
    mockApi(metaReply(false))
    stubSearchParams({ next: 'https://evil.com' })
    render(await LoginPage())

    await userEvent.click(screen.getByRole('button', { name: /카카오로 시작하기/ }))

    expect(window.location.href).toBe('/auth/login')
  })

  it('다른 카카오 계정으로 로그인은 prompt=login으로 보낸다', async () => {
    mockApi(metaReply(false))
    stubSearchParams({ next: '/accounts/new' })
    render(await LoginPage())

    await userEvent.click(screen.getByRole('button', { name: '다른 카카오 계정으로 로그인' }))
    expect(window.location.href).toBe('/auth/login?next=%2Faccounts%2Fnew&prompt=login')
  })

  it('콜백이 state 불일치로 돌려보내면 다시 시도하라고 안내한다', async () => {
    mockApi(metaReply(false))
    stubSearchParams({ error: 'state_mismatch' })
    render(await LoginPage())

    expect(screen.getByText('로그인 요청을 확인하지 못했습니다. 다시 시도해주세요.')).toBeInTheDocument()
  })
})

describe('LoginPage 오류 안내', () => {
  it.each([
    ['cancelled', '카카오 로그인을 취소했습니다.'],
    ['auth_failed', '카카오 인증에 실패했습니다. 다시 시도해주세요.'],
    // Object.prototype의 이름도 모르는 오류로 다룬다 — 객체를 그대로 그리면 화면 전체가 500이 된다
    ['constructor', '알 수 없는 오류가 발생했습니다.'],
    ['toString', '알 수 없는 오류가 발생했습니다.'],
  ])('error=%s는 "%s"로 알린다', async (error, message) => {
    mockApi(metaReply(false))
    stubSearchParams({ error })
    render(await LoginPage())
    expect(screen.getByRole('alert')).toHaveTextContent(message)
  })
})

describe('LoginPage 가입 승인 안내', () => {
  beforeEach(() => stubSearchParams({}))

  it('meta.approvalRequired가 true일 때만 승인 안내를 보인다', async () => {
    let approvalRequired = false
    mockApi({ 'GET /api/meta': () => ({ ...testMeta, approvalRequired }) })
    const { unmount } = render(await LoginPage())
    expect(screen.queryByText('가입 후 관리자 승인이 필요합니다.')).not.toBeInTheDocument()
    unmount()

    approvalRequired = true
    render(await LoginPage())
    expect(screen.getByText('가입 후 관리자 승인이 필요합니다.')).toBeInTheDocument()
  })

  it('meta 조회가 실패하면 승인이 필요하다고 단정하지 않고 페이지는 그대로 뜬다', async () => {
    mockApi({ 'GET /api/meta': apiError(500) })
    render(await LoginPage())
    expect(screen.queryByText(/관리자 승인/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /카카오로 시작하기/ })).toBeInTheDocument()
  })
})
