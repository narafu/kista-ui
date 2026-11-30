import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import AccountNotFound from './not-found'

describe('AccountNotFound', () => {
  it('없는 계좌 안내와 목록 링크를 보인다', () => {
    render(<AccountNotFound />)
    expect(screen.getByText('계좌를 찾을 수 없습니다')).toBeInTheDocument()
    expect(screen.getByText('삭제되었거나 없는 계좌입니다.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '계좌 목록으로' })).toHaveAttribute('href', '/accounts')
  })
})
