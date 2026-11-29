import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AddStrategyButton } from './AddStrategyButton'

let mockAccounts: { id: string; nickname: string; broker: string }[] = []
vi.mock('@entities/account', () => ({ useAccountsQuery: () => ({ data: mockAccounts }) }))
vi.mock('@entities/meta', () => ({ useMeta: () => ({ findBroker: () => undefined }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

describe('AddStrategyButton', () => {
  it('계좌가 없으면 그리지 않는다', () => {
    mockAccounts = []
    const { container } = render(<AddStrategyButton />)
    expect(container).toBeEmptyDOMElement()
  })

  it('계좌가 둘 이상이면 계좌를 고르는 목록이 각 계좌의 등록 화면을 가리킨다', async () => {
    mockAccounts = [
      { id: 'a1', nickname: '모의', broker: 'MOCK' },
      { id: 'a2', nickname: '토스', broker: 'TOSS' },
    ]
    render(<AddStrategyButton />)
    await userEvent.click(screen.getByRole('button', { name: '전략 추가' }))
    expect(screen.getByRole('link', { name: /모의/ })).toHaveAttribute('href', '/accounts/a1/strategies/new')
    expect(screen.getByRole('link', { name: /토스/ })).toHaveAttribute('href', '/accounts/a2/strategies/new')
  })
})
