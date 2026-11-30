import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiStep } from './ApiStep'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { StepData } from '../CreateAccountStepper'

const baseData: StepData = { broker: 'TOSS', apiKey: '', apiSecret: '', accountNo: '', nickname: '', apiKeyExpiresOn: '' }
const filled: StepData = { ...baseData, apiKey: '1234567890', apiSecret: 'abcdefghij' }
const connectionOk = { 'POST /api/accounts/connection-tests': undefined } as never

describe('ApiStep', () => {
  it('runs the Toss connection test with the entered credentials', async () => {
    const { requests } = mockApi(connectionOk)
    const user = userEvent.setup()
    renderApp(<ApiStep data={baseData} onNext={vi.fn()} onBack={vi.fn()} />)

    await user.type(screen.getByLabelText(/Client ID/), '1234567890')
    await user.type(screen.getByLabelText(/Client Secret/), 'abcdefghij')
    await user.click(screen.getByRole('button', { name: '연결 테스트' }))

    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].body).toEqual({ appKey: '1234567890', appSecret: 'abcdefghij', broker: 'TOSS' })
  })

  it('blocks proceeding to the next step until the connection test succeeds', () => {
    renderApp(<ApiStep data={filled} onNext={vi.fn()} onBack={vi.fn()} />)

    expect(screen.getByRole('button', { name: '다음' })).toBeDisabled()
  })

  it('enables the next step once the connection test has succeeded', async () => {
    mockApi(connectionOk)
    const onNext = vi.fn()
    const user = userEvent.setup()
    renderApp(<ApiStep data={filled} onNext={onNext} onBack={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: '연결 테스트' }))
    const nextButton = screen.getByRole('button', { name: '다음' })
    await waitFor(() => expect(nextButton).not.toBeDisabled())
    await user.click(nextButton)
    expect(onNext).toHaveBeenCalledWith({ apiKey: '1234567890', apiSecret: 'abcdefghij', apiKeyExpiresOn: '' })
  })

  it('추정 만료일 broker(TOSS)는 만료일 입력란을 보여주고 입력값을 넘긴다', async () => {
    mockApi(connectionOk)
    const onNext = vi.fn()
    const user = userEvent.setup()
    renderApp(<ApiStep data={filled} onNext={onNext} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: '연결 테스트' }))
    await user.type(screen.getByLabelText('API 키 만료일'), '2027-03-01')
    await waitFor(() => expect(screen.getByRole('button', { name: '다음' })).not.toBeDisabled())
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(onNext).toHaveBeenCalledWith({ apiKey: '1234567890', apiSecret: 'abcdefghij', apiKeyExpiresOn: '2027-03-01' })
  })

  it.each([
    ['TOSS', /증권사 API 인증에 실패했습니다\. Client ID 또는 Client Secret을 확인하세요\./],
    ['MERITZ', /증권사 API 인증에 실패했습니다\. App Key 또는 App Secret을 확인하세요\./],
  ] as const)('%s 연결 테스트가 자격증명 오류로 실패하면 broker에 맞는 입력 항목을 짚는다', async (broker, message) => {
    mockApi({ 'POST /api/accounts/connection-tests': apiError(422, { code: 'BROKER_CREDENTIAL_INVALID', detail: 'x' }) })
    const user = userEvent.setup()
    renderApp(<ApiStep data={{ ...filled, broker }} onNext={vi.fn()} onBack={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: '연결 테스트' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
  })
})
