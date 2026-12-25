import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CreateAccountStepper } from './CreateAccountStepper'
import { EMPTY_STEP_DATA, toAccountRequest } from './createAccountForm'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'

const pushMock = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}))
beforeEach(() => pushMock.mockReset())

describe('CreateAccountStepper MOCK broker', () => {
  it('collapses to a 3-step flow with no API key or account number steps', async () => {
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)

    await user.click(screen.getByRole('button', { name: /모의계좌/ }))

    // 3단계 스텝퍼: 증권사 / 계좌 별칭 / 확인 — 'API 키'/'계좌 정보' 라벨 없음
    expect(screen.getByText('증권사')).toBeInTheDocument()
    expect(screen.getAllByText('계좌 별칭').length).toBeGreaterThan(0)
    expect(screen.queryByText('API 키')).not.toBeInTheDocument()
    expect(screen.queryByText('계좌 정보')).not.toBeInTheDocument()

    // AccountInfoStep(별칭 전용)으로 바로 진입 — 계좌번호 입력 없음
    expect(screen.queryByLabelText(/계좌번호/)).not.toBeInTheDocument()

    await user.type(screen.getByLabelText(/계좌 별칭/), '모의 계좌')
    await user.click(screen.getByRole('button', { name: '다음' }))

    // 바로 확인 화면(ConfirmStep)으로 진입 — 키·계좌번호 행 없음
    expect(screen.getByRole('button', { name: '계좌 등록' })).toBeInTheDocument()
    expect(screen.queryByText('계좌번호')).not.toBeInTheDocument()
    expect(screen.queryByText(/Client ID|App Key/)).not.toBeInTheDocument()
  })

  it('메리츠는 증권사 → API 키 → 계좌 별칭 → 확인 4단계다', async () => {
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    expect(screen.getByText('증권사')).toBeInTheDocument() // 고르기 전 스텝퍼 1번째 라벨
    await user.click(screen.getByRole('button', { name: /메리츠증권/ }))
    expect(screen.getByText('계좌 별칭')).toBeInTheDocument() // 스텝퍼 3번째 라벨
    expect(screen.getByRole('heading', { name: '메리츠증권 API 키 입력' })).toBeInTheDocument()
  })
})

// 안전망: 단계를 끝까지 채우고 제출하면 나가는 요청 바디. 깨지면 기대값을 고치지 않고 변경을 의심한다
describe('CreateAccountStepper 요청 바디', () => {
  const saved = { id: 'account-1', nickname: 'x', broker: 'TOSS', currency: 'USD', apiKeyExpiry: { status: 'OK' } }
  function mockCreate() {
    return mockApi({
      'POST /api/accounts/connection-tests': undefined,
      'POST /api/accounts': saved,
      'GET /api/accounts': { items: [saved] },
    } as never)
  }
  function createBody(requests: { method: string; path: string; body: unknown }[]) {
    return requests.find((r) => r.method === 'POST' && r.path === '/api/accounts')?.body
  }
  async function passApiStep(user: ReturnType<typeof userEvent.setup>, key: RegExp, secret: RegExp, expiresOn?: string) {
    await user.type(screen.getByLabelText(key), 'app-key-1234')
    await user.type(screen.getByLabelText(secret), 'app-secret-1234')
    if (expiresOn) await user.type(screen.getByLabelText('API 키 만료일'), expiresOn)
    await user.click(screen.getByRole('button', { name: '연결 테스트' }))
    await screen.findByText('연결 성공')
    await user.click(screen.getByRole('button', { name: '다음' }))
  }

  it('확인 단계의 항목별 수정은 그 값을 입력한 단계로 돌아간다', async () => {
    mockCreate()
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await user.click(screen.getByRole('button', { name: /토스증권/ }))
    await passApiStep(user, /Client ID/, /Client Secret/, '2027-03-01')
    await user.type(screen.getByLabelText(/계좌 별칭/), '메인 계좌')
    await user.type(screen.getByLabelText(/계좌번호/), '13101001931')
    await user.click(screen.getByRole('button', { name: '다음' }))

    await user.click(screen.getByRole('button', { name: '계좌 별칭 수정' }))
    expect(screen.getByLabelText(/계좌 별칭/)).toHaveValue('메인 계좌')
    await user.click(screen.getByRole('button', { name: '다음' }))

    await user.click(screen.getByRole('button', { name: 'Client ID 수정' }))
    expect(screen.getByLabelText(/Client ID/)).toHaveValue('app-key-1234')
  })

  it('토스: 키·계좌번호·만료일을 채워 제출하면 그 값이 바디로 나간다', async () => {
    const { requests } = mockCreate()
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await user.click(screen.getByRole('button', { name: /토스증권/ }))
    await passApiStep(user, /Client ID/, /Client Secret/, '2027-03-01')
    await user.type(screen.getByLabelText(/계좌 별칭/), ' 메인 계좌 ')
    await user.type(screen.getByLabelText(/계좌번호/), '13101001931')
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '계좌 등록' }))
    await waitFor(() => expect(createBody(requests)).toBeDefined())
    expect(createBody(requests)).toEqual({
      nickname: '메인 계좌',
      appKey: 'app-key-1234',
      secretKey: 'app-secret-1234',
      accountNo: '131-01-001931',
      apiKeyExpiresOn: '2027-03-01',
      broker: 'TOSS',
    })
  })

  it('메리츠: 계좌번호 없이 키와 별칭만 나간다', async () => {
    const { requests } = mockCreate()
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await user.click(screen.getByRole('button', { name: /메리츠증권/ }))
    await passApiStep(user, /App Key/, /App Secret/)
    await user.type(screen.getByLabelText(/계좌 별칭/), '메리츠')
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '계좌 등록' }))
    await waitFor(() => expect(createBody(requests)).toBeDefined())
    expect(createBody(requests)).toEqual({ nickname: '메리츠', appKey: 'app-key-1234', secretKey: 'app-secret-1234', broker: 'MERITZ' })
  })

  it('모의계좌: 별칭과 증권사만 나간다', async () => {
    const { requests } = mockCreate()
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await user.click(screen.getByRole('button', { name: /모의계좌/ }))
    await user.type(screen.getByLabelText(/계좌 별칭/), '모의 계좌')
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '계좌 등록' }))
    await waitFor(() => expect(createBody(requests)).toBeDefined())
    expect(createBody(requests)).toEqual({ nickname: '모의 계좌', broker: 'MOCK' })
  })

  it('증권사를 바꾸면 이전 증권사의 키를 비운다', async () => {
    const { requests } = mockCreate()
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await user.click(screen.getByRole('button', { name: /토스증권/ }))
    await user.type(screen.getByLabelText(/Client ID/), 'toss-key-1234')
    await user.click(screen.getByRole('button', { name: '이전' }))
    await user.click(screen.getByRole('button', { name: /메리츠증권/ }))
    expect(screen.getByLabelText(/App Key/)).toHaveValue('')
    await passApiStep(user, /App Key/, /App Secret/)
    await user.type(screen.getByLabelText(/계좌 별칭/), '메리츠')
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '계좌 등록' }))
    await waitFor(() => expect(createBody(requests)).toBeDefined())
    expect(createBody(requests)).toMatchObject({ appKey: 'app-key-1234', broker: 'MERITZ' })
  })
})

// 단계 동작 — 옛 단계별 테스트(ApiStep·AccountInfoStep·ConfirmStep)를 스테퍼 하나로 옮겼다
describe('CreateAccountStepper 단계', () => {
  type User = ReturnType<typeof userEvent.setup>
  const saved = { id: 'account-1', nickname: '메인 계좌', broker: 'TOSS', currency: 'USD', apiKeyExpiry: { status: 'OK' } }
  const created = { 'POST /api/accounts/connection-tests': undefined, 'POST /api/accounts': saved, 'GET /api/accounts': { items: [saved] } }

  async function toApiStep(user: User, broker: RegExp = /토스증권/) {
    await user.click(screen.getByRole('button', { name: broker }))
  }
  async function fillKeys(user: User, key = 'app-key-1234', secret = 'app-secret-1234') {
    await user.type(screen.getByLabelText(/Client ID|App Key/), key)
    await user.type(screen.getByLabelText(/Client Secret|App Secret/), secret)
  }
  async function toAccountStep(user: User) {
    await toApiStep(user)
    await fillKeys(user)
    await user.click(screen.getByRole('button', { name: '연결 테스트' }))
    await screen.findByText('연결 성공')
    await user.click(screen.getByRole('button', { name: '다음' }))
  }
  async function toConfirmStep(user: User) {
    await toAccountStep(user)
    await user.type(screen.getByLabelText(/계좌 별칭/), '메인 계좌')
    await user.type(screen.getByLabelText(/계좌번호/), '13101001931')
    await user.click(screen.getByRole('button', { name: '다음' }))
  }
  const posts = (requests: { method: string; path: string; body: unknown }[], path: string) => requests.filter((r) => r.method === 'POST' && r.path === path)

  it('연결 테스트는 입력한 키로 나간다(복사하며 붙은 앞뒤 공백은 뺀다)', async () => {
    const { requests } = mockApi(created as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toApiStep(user)
    await fillKeys(user, ' 1234567890', 'abcdefghij ')
    await user.click(screen.getByRole('button', { name: '연결 테스트' }))
    await waitFor(() => expect(posts(requests, '/api/accounts/connection-tests')).toHaveLength(1))
    expect(posts(requests, '/api/accounts/connection-tests')[0]).toMatchObject({ body: { appKey: '1234567890', appSecret: 'abcdefghij', broker: 'TOSS' } })
  })

  it('짧은 키는 연결 테스트를 보내지 않고 칸에 오류를 보인다', async () => {
    const { requests } = mockApi(created as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toApiStep(user)
    await fillKeys(user, 'short', 'short')
    await user.click(screen.getByRole('button', { name: '연결 테스트' }))
    expect(await screen.findByText('유효한 Client ID를 입력하세요.')).toBeInTheDocument()
    expect(screen.getByText('유효한 Client Secret을 입력하세요.')).toBeInTheDocument()
    expect(posts(requests, '/api/accounts/connection-tests')).toHaveLength(0)
  })

  it('짧은 키로 다음을 누르면 (다른 단계 칸이 비어 있어도) 오류를 보이고 머문다', async () => {
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toApiStep(user)
    await fillKeys(user, 'short', 'app-secret-1234')
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByText('유효한 Client ID를 입력하세요.')).toBeInTheDocument()
    expect(screen.getByLabelText(/Client ID/)).toHaveFocus()
  })

  it('연결 테스트 없이 다음을 누르면 안내를 보이고 머문다', async () => {
    mockApi(created as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toApiStep(user)
    await fillKeys(user)
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByText('연결 테스트를 먼저 통과하세요.')).toBeInTheDocument()
    expect(screen.getByLabelText(/Client ID/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '연결 테스트' }))
    await screen.findByText('연결 성공')
    expect(screen.queryByText('연결 테스트를 먼저 통과하세요.')).not.toBeInTheDocument()
  })

  it('연결 테스트 뒤 키를 고치면 다시 테스트해야 한다', async () => {
    mockApi(created as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toApiStep(user)
    await fillKeys(user)
    await user.click(screen.getByRole('button', { name: '연결 테스트' }))
    await screen.findByText('연결 성공')
    await user.type(screen.getByLabelText(/Client ID/), 'x')
    expect(screen.queryByText('연결 성공')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByText('연결 테스트를 먼저 통과하세요.')).toBeInTheDocument()
  })

  it('키를 고치지 않고 돌아오면 연결 테스트를 다시 하지 않아도 되고, 증권사를 바꾸면 다시 해야 한다', async () => {
    const { requests } = mockApi(created as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toAccountStep(user)
    await user.click(screen.getByRole('button', { name: '이전' }))
    expect(screen.getByText('연결 성공')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByLabelText(/계좌번호/)).toBeInTheDocument()
    expect(posts(requests, '/api/accounts/connection-tests')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: '이전' }))
    await user.click(screen.getByRole('button', { name: '이전' }))
    await toApiStep(user, /메리츠증권/)
    expect(screen.queryByText('연결 성공')).not.toBeInTheDocument()
  })

  it('등록이 자격증명 오류로 거절되면 키 단계의 연결 성공을 지운다', async () => {
    mockApi({ ...created, 'POST /api/accounts': apiError(422, { detail: 'x', code: 'BROKER_CREDENTIAL_INVALID' }) } as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toConfirmStep(user)
    await user.click(screen.getByRole('button', { name: '계좌 등록' }))
    await screen.findByText(/Toss 자격증명 인증에 실패했습니다/)
    await user.click(screen.getByRole('button', { name: 'Client ID 수정' }))
    expect(screen.queryByText('연결 성공')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByText('연결 테스트를 먼저 통과하세요.')).toBeInTheDocument()
  })

  it('연결 테스트 실패는 단계를 떠나면 지운다', async () => {
    mockApi({ 'POST /api/accounts/connection-tests': apiError(422, { code: 'BROKER_CREDENTIAL_INVALID', detail: 'x' }) })
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toApiStep(user)
    await fillKeys(user)
    await user.click(screen.getByRole('button', { name: '연결 테스트' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/인증에 실패했습니다/)
    await user.click(screen.getByRole('button', { name: '이전' }))
    await toApiStep(user)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('단계가 바뀌면 새 단계 제목으로 포커스를 옮기고 현재 단계를 알린다', async () => {
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    expect(document.body).toHaveFocus()
    await toApiStep(user)
    expect(screen.getByRole('heading', { name: '토스증권 API 키 입력' })).toHaveFocus()
    expect(screen.getAllByRole('listitem').find((li) => li.getAttribute('aria-current') === 'step')).toHaveTextContent('API 키')
    await user.click(screen.getByRole('button', { name: '이전' }))
    expect(screen.getByRole('heading', { name: '증권사 선택' })).toHaveFocus()
  })

  it('지난 만료일은 오류를 보이고 머문다', async () => {
    mockApi(created as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toApiStep(user)
    await fillKeys(user)
    await user.type(screen.getByLabelText('API 키 만료일'), '2020-01-01')
    await user.click(screen.getByRole('button', { name: '연결 테스트' }))
    await screen.findByText('연결 성공')
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByText('내일 이후 날짜를 입력하세요.')).toBeInTheDocument()
    expect(screen.queryByLabelText(/계좌번호/)).not.toBeInTheDocument()
  })

  it.each([
    [/토스증권/, /증권사 API 인증에 실패했습니다\. Client ID 또는 Client Secret을 확인하세요\./],
    [/메리츠증권/, /증권사 API 인증에 실패했습니다\. App Key 또는 App Secret을 확인하세요\./],
  ] as const)('%s 연결 테스트가 자격증명 오류로 실패하면 broker에 맞는 입력 항목을 짚는다', async (broker, message) => {
    mockApi({ 'POST /api/accounts/connection-tests': apiError(422, { code: 'BROKER_CREDENTIAL_INVALID', detail: 'x' }) })
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toApiStep(user, broker)
    await fillKeys(user)
    await user.click(screen.getByRole('button', { name: '연결 테스트' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('토스 계좌번호는 하이픈을 자동으로 넣는다', async () => {
    mockApi(created as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toAccountStep(user)
    await user.type(screen.getByLabelText(/계좌번호/), '13101001931')
    expect(screen.getByLabelText(/계좌번호/)).toHaveValue('131-01-001931')
  })

  it('형식이 틀린 계좌번호로 다음을 누르면 오류를 보이고 머문다', async () => {
    mockApi(created as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toAccountStep(user)
    await user.type(screen.getByLabelText(/계좌 별칭/), '메인 계좌')
    await user.type(screen.getByLabelText(/계좌번호/), '123')
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByText(/올바른 계좌번호 형식으로 입력하세요/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '계좌 등록' })).not.toBeInTheDocument()
  })

  it('모의계좌: 빈 별칭으로 다음을 누르면 오류를 보이고, Enter로는 등록하지 않는다', async () => {
    const { requests } = mockApi(created as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await user.click(screen.getByRole('button', { name: /모의계좌/ }))
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(await screen.findByText('계좌 별칭을 입력하세요.')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/계좌 별칭/), '모의 계좌{Enter}')
    expect(screen.queryByRole('button', { name: '계좌 등록' })).not.toBeInTheDocument()
    expect(posts(requests, '/api/accounts')).toHaveLength(0)
  })

  it('만료일을 비우면 apiKeyExpiresOn 없이 모은 값을 보낸다', async () => {
    const { requests } = mockApi(created as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toConfirmStep(user)
    await user.click(screen.getByRole('button', { name: '계좌 등록' }))
    await waitFor(() => expect(posts(requests, '/api/accounts')).toHaveLength(1))
    expect(posts(requests, '/api/accounts')[0]).toMatchObject({
      body: {
        nickname: '메인 계좌',
        appKey: 'app-key-1234',
        secretKey: 'app-secret-1234',
        accountNo: '131-01-001931',
        broker: 'TOSS',
      },
    })
    expect(Object.keys(posts(requests, '/api/accounts')[0].body as object)).not.toContain('apiKeyExpiresOn')
  })

  it('확인 화면에 입력한 만료일 행을 보인다', async () => {
    mockApi(created as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toApiStep(user)
    await fillKeys(user)
    await user.type(screen.getByLabelText('API 키 만료일'), '2027-03-01')
    await user.click(screen.getByRole('button', { name: '연결 테스트' }))
    await screen.findByText('연결 성공')
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.type(screen.getByLabelText(/계좌 별칭/), '메인 계좌')
    await user.type(screen.getByLabelText(/계좌번호/), '13101001931')
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(screen.getByText('2027-03-01')).toBeInTheDocument()
  })

  it('계좌번호가 이미 등록돼 있으면(409) 서버 문구를 보인다', async () => {
    mockApi({ ...created, 'POST /api/accounts': apiError(409, { detail: '이미 등록된 계좌번호입니다.', code: 'DUPLICATE_ACCOUNT' }) } as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toConfirmStep(user)
    await user.click(screen.getByRole('button', { name: '계좌 등록' }))
    expect(await screen.findByText('이미 등록된 계좌번호입니다.')).toBeInTheDocument()
  })

  it('BROKER_CREDENTIAL_INVALID면 증권사별 자격증명 문구를 보인다', async () => {
    mockApi({ ...created, 'POST /api/accounts': apiError(422, { detail: '증권사 API 키가 유효하지 않습니다.', code: 'BROKER_CREDENTIAL_INVALID' }) } as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toConfirmStep(user)
    await user.click(screen.getByRole('button', { name: '계좌 등록' }))
    expect(await screen.findByText(/Toss 자격증명 인증에 실패했습니다\. Client ID와 Client Secret을 확인하세요/)).toBeInTheDocument()
  })

  it('등록하면 계좌 캐시를 맞춘 뒤 상세로 이동한다', async () => {
    mockApi(created as never)
    const user = userEvent.setup()
    const { queryClient } = renderApp(<CreateAccountStepper />)
    let cachedAtPush: unknown
    pushMock.mockImplementation(() => {
      cachedAtPush = queryClient.getQueriesData({ queryKey: ['get', '/api/accounts'] }).map(([, d]) => d)
    })
    await toConfirmStep(user)
    await user.click(screen.getByRole('button', { name: '계좌 등록' }))
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/accounts/account-1'))
    expect(JSON.stringify(cachedAtPush)).toContain('account-1')
    // 이동이 끝나기 전까지(요청은 끝났다) 다시 등록할 수 없다
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(screen.getByRole('button', { name: /중…$/ })).toBeDisabled()
  })

  it('등록 실패 뒤 이전 단계로 갔다 돌아오면 옛 실패 문구가 없다', async () => {
    mockApi({ ...created, 'POST /api/accounts': apiError(409, { detail: '이미 등록된 계좌번호입니다.', code: 'DUPLICATE_ACCOUNT' }) } as never)
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toConfirmStep(user)
    await user.click(screen.getByRole('button', { name: '계좌 등록' }))
    await screen.findByText('이미 등록된 계좌번호입니다.')
    await user.click(screen.getByRole('button', { name: '이전' }))
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(screen.queryByText('이미 등록된 계좌번호입니다.')).not.toBeInTheDocument()
  })

  it('같은 증권사를 다시 고르면 연결 테스트 안내가 남지 않는다', async () => {
    const user = userEvent.setup()
    renderApp(<CreateAccountStepper />)
    await toApiStep(user)
    await fillKeys(user)
    await user.click(screen.getByRole('button', { name: '다음' }))
    await screen.findByText('연결 테스트를 먼저 통과하세요.')
    await user.click(screen.getByRole('button', { name: '이전' }))
    await toApiStep(user)
    expect(screen.queryByText('연결 테스트를 먼저 통과하세요.')).not.toBeInTheDocument()
  })

  it('확인 단계에서 만료일이 지나 있으면 그 단계로 돌아가 오류를 보인다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2026-12-06T12:00:00+09:00'))
      mockApi(created as never)
      const user = userEvent.setup()
      renderApp(<CreateAccountStepper />)
      await toApiStep(user)
      await fillKeys(user)
      await user.type(screen.getByLabelText('API 키 만료일'), '2026-12-07')
      await user.click(screen.getByRole('button', { name: '연결 테스트' }))
      await screen.findByText('연결 성공')
      await user.click(screen.getByRole('button', { name: '다음' }))
      await user.type(screen.getByLabelText(/계좌 별칭/), '메인 계좌')
      await user.type(screen.getByLabelText(/계좌번호/), '13101001931')
      await user.click(screen.getByRole('button', { name: '다음' }))
      vi.setSystemTime(new Date('2026-12-07T00:30:00+09:00'))
      await user.click(screen.getByRole('button', { name: '계좌 등록' }))
      expect(await screen.findByText('내일 이후 날짜를 입력하세요.')).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('등록 바디의 키에서 앞뒤 공백을 뺀다', () => {
    const data = { ...EMPTY_STEP_DATA, broker: 'MERITZ', nickname: '메리츠', apiKey: ' app-key-1234', apiSecret: 'app-secret-1234\n' }
    expect(toAccountRequest(data, false)).toMatchObject({ appKey: 'app-key-1234', secretKey: 'app-secret-1234' })
  })
})
