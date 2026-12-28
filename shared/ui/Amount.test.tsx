import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// 모듈 스토어가 첫 조회 시 localStorage를 캐시하므로 테스트마다 모듈을 새로 불러온다
async function loadAmount() {
  vi.resetModules()
  return (await import('./Amount')).Amount
}

describe('Amount', () => {
  beforeEach(() => window.localStorage.clear())

  it('설정이 꺼져 있으면 금액을 그대로 보인다', async () => {
    const Amount = await loadAmount()
    render(<p><Amount value={1234.5} currency="USD" /> / <Amount value={-1000} currency="KRW" signed /></p>)

    expect(screen.getByText('$1,234.50 / -1,000원')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('쿠키로 감추기가 꺼진 것을 알면 서버 렌더부터 금액을 보인다', async () => {
    vi.resetModules()
    const { Amount } = await import('./Amount')
    const { AmountHiddenProvider } = await import('./AmountHiddenProvider')
    const html = (saved: boolean | null) => renderToString(<AmountHiddenProvider saved={saved}><Amount value={1234.5} currency="USD" /></AmountHiddenProvider>)

    expect(html(false)).toContain('$1,234.50')
    expect(html(true)).not.toContain('1,234')
    expect(html(null)).not.toContain('1,234')
  })

  it('서버 렌더는 설정을 모르면 가린 채 그리고, 실제 숫자를 HTML에 싣지 않는다', async () => {
    const Amount = await loadAmount()
    const html = renderToString(<Amount value={1234.5} currency="USD" />)

    expect(html).toContain('$●,●●●.●●')
    expect(html).not.toContain('1,234')
    expect(html).not.toContain('<button')
  })

  it('설정이 켜져 있으면 첫 렌더부터 가리고, 누르면 그 값만 보인다', async () => {
    window.localStorage.setItem('kista-amount-hidden', '1')
    const Amount = await loadAmount()
    const user = userEvent.setup()
    const onAncestorClick = vi.fn()
    render(
      // 소비처의 클릭 가능한 행·카드를 흉내 내는 버블링 감지용 래퍼
      <div role="presentation" onClick={onAncestorClick}>
        <Amount value={1234.5} currency="USD" />
        <Amount value={99} currency="USD" />
      </div>,
    )

    expect(screen.queryByText('$1,234.50')).not.toBeInTheDocument()
    const [first] = screen.getAllByRole('button', { name: '금액 보기' })
    await user.click(first)

    expect(first).toHaveAccessibleName('$1,234.50 숨기기')
    expect(screen.queryByText('$99.00')).not.toBeInTheDocument()
    expect(onAncestorClick).not.toHaveBeenCalled()

    await user.click(first)
    expect(first).toHaveAccessibleName('금액 보기')
  })

  it('revealable이 false면 버튼 없이 가리고 숨긴 금액임을 읽어 준다', async () => {
    window.localStorage.setItem('kista-amount-hidden', '1')
    const Amount = await loadAmount()
    render(<Amount value={1234.5} currency="USD" revealable={false} />)

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('숨긴 금액')).toBeInTheDocument()
    expect(screen.getByText('$●,●●●.●●')).toHaveAttribute('aria-hidden')
  })

  it('값이 없으면 가림과 무관하게 -', async () => {
    window.localStorage.setItem('kista-amount-hidden', '1')
    const Amount = await loadAmount()
    const { container } = render(<Amount value={null} currency="USD" />)

    expect(container).toHaveTextContent(/^-$/)
  })
})
