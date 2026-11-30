import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CreateAccountStepper } from './CreateAccountStepper'
import { renderApp } from '@testing/renderApp'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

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

    // 바로 확인 화면(ConfirmStep)으로 진입 — API Key/계좌번호 행 없음
    expect(screen.getByRole('button', { name: '계좌 연결' })).toBeInTheDocument()
    expect(screen.queryByText('계좌번호')).not.toBeInTheDocument()
    expect(screen.queryByText('API Key')).not.toBeInTheDocument()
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
