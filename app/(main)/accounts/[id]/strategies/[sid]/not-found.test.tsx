import { render, screen } from '@testing-library/react'
import { useParams } from 'next/navigation'
import { describe, expect, it, vi } from 'vitest'

import StrategyNotFound from './not-found'

vi.mock('next/navigation', () => ({ useParams: vi.fn() }))

describe('StrategyNotFound', () => {
  it('없는 전략 안내와 계좌 링크를 보인다', () => {
    vi.mocked(useParams).mockReturnValue({ id: 'account-1' })
    render(<StrategyNotFound />)
    expect(screen.getByText('전략을 찾을 수 없습니다')).toBeInTheDocument()
    expect(screen.getByText('삭제되었거나 없는 전략입니다.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '계좌로 돌아가기' })).toHaveAttribute('href', '/accounts/account-1')
  })
})
