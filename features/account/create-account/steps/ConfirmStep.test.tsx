import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmStep } from './ConfirmStep'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { StepData } from '../CreateAccountStepper'

const pushMock = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}))

const saved = { id: 'account-1', nickname: '메인 계좌', broker: 'TOSS', currency: 'USD', apiKeyExpiry: { status: 'OK' } }
// 등록 성공 뒤 hook이 목록 캐시를 맞추려 목록을 다시 받는다
const created = { 'POST /api/accounts': saved, 'GET /api/accounts': { items: [saved] } } as never

const data: StepData = {
  broker: 'TOSS',
  apiKey: 'app-key-1234',
  apiSecret: 'app-secret-1234',
  accountNo: '131-01-001931',
  nickname: '메인 계좌',
  apiKeyExpiresOn: '',
}

async function submit() {
  await userEvent.setup().click(screen.getByRole('button', { name: '계좌 연결' }))
}

function postBody(requests: { method: string; body: unknown }[]) {
  return requests.find((r) => r.method === 'POST')?.body as Record<string, unknown>
}

describe('ConfirmStep', () => {
  it('submits the create-account request with the collected step data', async () => {
    const { requests } = mockApi(created)
    renderApp(<ConfirmStep data={data} onBack={vi.fn()} />)
    await submit()

    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true))
    expect(postBody(requests)).toEqual({
      nickname: '메인 계좌',
      appKey: 'app-key-1234',
      secretKey: 'app-secret-1234',
      accountNo: '131-01-001931',
      broker: 'TOSS',
    })
  })

  it('추정 만료일 broker는 입력한 만료일을 요청에 담고 확인 행을 보여준다', async () => {
    const { requests } = mockApi(created)
    renderApp(<ConfirmStep data={{ ...data, apiKeyExpiresOn: '2027-03-01' }} onBack={vi.fn()} />)
    expect(screen.getByText('2027-03-01')).toBeInTheDocument()
    await submit()
    await waitFor(() => expect(postBody(requests)).toMatchObject({ apiKeyExpiresOn: '2027-03-01' }))
  })

  it('만료일이 비어 있으면 apiKeyExpiresOn을 생략한다', async () => {
    const { requests } = mockApi(created)
    renderApp(<ConfirmStep data={data} onBack={vi.fn()} />)
    await submit()
    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true))
    expect(Object.keys(postBody(requests))).not.toContain('apiKeyExpiresOn')
  })

  it('shows the server detail message when the account number is already registered (409)', async () => {
    mockApi({ 'POST /api/accounts': apiError(409, { detail: '이미 등록된 계좌번호입니다.', code: 'DUPLICATE_ACCOUNT' }) })
    renderApp(<ConfirmStep data={data} onBack={vi.fn()} />)
    await submit()

    expect(await screen.findByText('이미 등록된 계좌번호입니다.')).toBeInTheDocument()
  })

  it('shows a broker-specific credential error on BROKER_CREDENTIAL_INVALID', async () => {
    mockApi({ 'POST /api/accounts': apiError(422, { detail: '증권사 API 키가 유효하지 않습니다.', code: 'BROKER_CREDENTIAL_INVALID' }) })
    renderApp(<ConfirmStep data={data} onBack={vi.fn()} />)
    await submit()

    expect(await screen.findByText(/Toss 자격증명 인증에 실패했습니다\. Client ID와 Client Secret을 확인하세요/)).toBeInTheDocument()
  })

  it('MOCK broker: omits accountNo/appKey/secretKey and hides those rows', async () => {
    const { requests } = mockApi(created)
    const mockData: StepData = { broker: 'MOCK', apiKey: '', apiSecret: '', accountNo: '', nickname: '모의 계좌', apiKeyExpiresOn: '' }
    renderApp(<ConfirmStep data={mockData} onBack={vi.fn()} />)

    expect(screen.queryByText('계좌번호')).not.toBeInTheDocument()
    expect(screen.queryByText('API Key')).not.toBeInTheDocument()

    await submit()

    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true))
    expect(postBody(requests)).toEqual({ nickname: '모의 계좌', broker: 'MOCK' })
  })

  it('navigates after the create mutation has synchronized the account cache', async () => {
    mockApi(created)
    renderApp(<ConfirmStep data={data} onBack={vi.fn()} />)
    await submit()

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/accounts/account-1'))
  })

  it('메리츠는 계좌번호 없이 키만 보낸다', async () => {
    const { requests } = mockApi(created)
    renderApp(<ConfirmStep data={{ broker: 'MERITZ', apiKey: 'app-key-1234', apiSecret: 'app-secret-1234', accountNo: '', nickname: '메리츠', apiKeyExpiresOn: '' }} onBack={vi.fn()} />)
    expect(screen.queryByText('계좌번호')).not.toBeInTheDocument()
    await submit()
    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true))
    expect(Object.keys(postBody(requests))).not.toContain('accountNo')
  })
})
