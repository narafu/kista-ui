import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Badge } from './Badge'

describe('Badge', () => {
  it('말줄임 배지는 잘린 값 전체를 title로 보인다', () => {
    render(<Badge overflow="truncate">아주 긴 계좌 별칭입니다</Badge>)

    expect(screen.getByTitle('아주 긴 계좌 별칭입니다')).toHaveTextContent('아주 긴 계좌 별칭입니다')
  })

  it('넘침 처리를 정하지 않은 배지는 title을 붙이지 않는다', () => {
    render(<Badge>매수</Badge>)

    expect(screen.getByText('매수')).not.toHaveAttribute('title')
  })
})
