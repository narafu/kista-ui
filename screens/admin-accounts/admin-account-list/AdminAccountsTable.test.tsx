import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '@testing/renderApp'
import type { AdminAccount, AdminStrategy } from '@domains/admin/model/types'
import { AdminAccountsTable } from './AdminAccountsTable'

const soxl = {
  id: 's1', type: 'INFINITE', status: 'ACTIVE', ticker: 'SOXL', cycleSeedType: 'MAX',
  ledger: { holdings: 10, avgPrice: 28.1234, deposit: 1200.5, evaluation: 300 },
} as AdminStrategy

const account = {
  id: 'a1', userId: 'u1', ownerNickname: 'tester', nickname: '메리츠 메인', accountNoMasked: '****7801', broker: 'MERITZ',
  ledger: { currency: 'USD', deposit: 1200.5, evaluation: 300 },
  strategies: [soxl],
} as AdminAccount

const archived = (id: string, ticker: string): AdminStrategy => ({
  ...soxl, id, ticker, status: 'ARCHIVED', ledger: { holdings: 3, avgPrice: 50, deposit: 999, evaluation: 150 },
})

const toggleOf = (name = 'tester 메리츠 메인 ****7801 전략별 금액') => screen.getByRole('button', { name })

describe('AdminAccountsTable', () => {
  it('처음에는 접혀 있고 계좌 합계와 전략 배지만 보인다', () => {
    renderApp(<AdminAccountsTable accounts={[account]} />)
    expect(screen.getByRole('columnheader', { name: '예수금' })).toBeInTheDocument()
    expect(screen.getAllByText('$1,200.50')).toHaveLength(1)
    expect(screen.getByText('I-SOXL')).toBeInTheDocument()
    expect(toggleOf()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('columnheader', { name: '평단가' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('펼치면 전략별 보유·평단가·예수금·평가금이 보인다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[account]} />)
    expect(screen.queryByText('거래 내역')).not.toBeInTheDocument()

    await user.click(toggleOf())

    expect(toggleOf()).toHaveAttribute('aria-expanded', 'true')
    const details = document.getElementById(toggleOf().getAttribute('aria-controls')!)!
    const link = within(details).getByRole('link', { name: 'I-SOXL 거래 내역' })
    // 터치 화면에서도 링크임을 알도록 "거래 내역"은 화면에 보이는 글자다
    expect(within(link).getByText('거래 내역')).toBeVisible()
    expect(within(link).getByText('거래 내역')).not.toHaveClass('sr-only')
    const row = link.closest('tr')!
    expect(within(row).getByText('10주')).toBeInTheDocument()
    expect(within(row).getByText('$28.12')).toBeInTheDocument()
    expect(within(row).getByText('$1,200.50')).toBeInTheDocument()
    expect(within(row).getByText('$300.00')).toBeInTheDocument()

    await user.click(toggleOf())
    expect(toggleOf()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('행을 눌러도 펼쳐지고, 여러 계좌를 함께 펼칠 수 있다', async () => {
    const user = userEvent.setup()
    const other = { ...account, id: 'a2', nickname: '토스 메인', accountNoMasked: '****0001', strategies: [{ ...soxl, id: 's9', ticker: 'TQQQ' }] }
    renderApp(<AdminAccountsTable accounts={[account, other]} />)

    await user.click(screen.getByText('메리츠 메인'))
    await user.click(toggleOf('tester 토스 메인 ****0001 전략별 금액'))

    expect(toggleOf()).toHaveAttribute('aria-expanded', 'true')
    expect(toggleOf('tester 토스 메인 ****0001 전략별 금액')).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })

  it('시세를 못 받아 평가금이 없으면 대시로 보여준다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[{
      ...account,
      ledger: { currency: 'USD', deposit: 50, evaluation: null },
      strategies: [{ ...soxl, ledger: { holdings: 0, avgPrice: null, deposit: 50, evaluation: null } }],
    }]} />)
    await user.click(toggleOf())

    const row = screen.getByRole('link', { name: 'I-SOXL 거래 내역' }).closest('tr')!
    expect(within(row).getByText('0주')).toBeInTheDocument()
    expect(within(row).getAllByText('-')).toHaveLength(2)
    expect(screen.getAllByRole('cell', { name: '-' }).length).toBeGreaterThan(2)
  })

  it('종료 전략은 개수로 묶이고 금액이 보이지 않는다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[{ ...account, strategies: [soxl, archived('s2', 'TQQQ'), archived('s3', 'NVDL')] }]} />)

    // 접힌 행에는 종료 전략 배지 대신 개수만
    expect(screen.getByText('종료 2개')).toBeInTheDocument()
    expect(screen.queryByText(/TQQQ/)).not.toBeInTheDocument()

    await user.click(toggleOf())

    expect(screen.getAllByText('종료 2개')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'I-TQQQ 거래 내역' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'I-NVDL 거래 내역' })).toBeInTheDocument()
    expect(screen.queryByText('$999.00')).not.toBeInTheDocument()
    expect(screen.queryByText('3주')).not.toBeInTheDocument()
  })

  it('종료 전략만 있는 계좌는 작은 표 없이 종료 묶음만 보인다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[{ ...account, strategies: [archived('s2', 'TQQQ')] }]} />)

    await user.click(toggleOf())

    expect(screen.getByRole('link', { name: 'I-TQQQ 거래 내역' })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: '평단가' })).not.toBeInTheDocument()
  })

  it('서버가 일시중지를 먼저 줘도 운영중 전략이 앞에 온다', async () => {
    const user = userEvent.setup()
    const paused = { ...soxl, id: 's3', ticker: 'TQQQ', status: 'PAUSED' } as AdminStrategy
    const upro = { ...soxl, id: 's4', ticker: 'UPRO' }
    renderApp(<AdminAccountsTable accounts={[{ ...account, strategies: [paused, soxl, upro] }]} />)

    const badgeTexts = () => screen.getAllByText(/^I-(SOXL|UPRO|TQQQ)/).map((el) => el.textContent!.slice(0, 6))
    expect(badgeTexts()).toEqual(['I-SOXL', 'I-UPRO', 'I-TQQQ'])

    await user.click(toggleOf())

    const details = document.getElementById(toggleOf().getAttribute('aria-controls')!)!
    const linkTickers = within(details).getAllByRole('link').map((el) => el.textContent!.slice(0, 6))
    expect(linkTickers).toEqual(['I-SOXL', 'I-UPRO', 'I-TQQQ'])
  })

  it('일시중지 전략은 이름과 상태를 별도 배지로 보이고, 운영중 전략에는 상태 배지가 없다', async () => {
    const user = userEvent.setup()
    const paused = { ...soxl, id: 's3', ticker: 'TQQQ', status: 'PAUSED' } as AdminStrategy
    renderApp(<AdminAccountsTable accounts={[{ ...account, strategies: [soxl, paused] }]} />)

    // 접힌 행: 이름 배지와 상태 배지가 각자의 요소다
    expect(screen.getByText('I-TQQQ')).toHaveTextContent(/^I-TQQQ$/)
    expect(screen.getByText('일시중지')).toHaveTextContent(/^일시중지$/)
    expect(screen.getByText('I-SOXL')).toHaveTextContent(/^I-SOXL$/)
    expect(screen.getAllByText('일시중지')).toHaveLength(1)

    await user.click(toggleOf())

    // 펼친 표: 상태 배지는 일시중지 링크 안에만 있고 링크 이름은 띄어 쓴다
    const pausedLink = screen.getByRole('link', { name: 'I-TQQQ 일시중지 거래 내역' })
    expect(within(pausedLink).getByText('I-TQQQ')).not.toBe(within(pausedLink).getByText('일시중지'))
    const activeLink = screen.getByRole('link', { name: 'I-SOXL 거래 내역' })
    expect(within(activeLink).queryByText('운영중')).not.toBeInTheDocument()
  })

  it('전략 링크는 사용자·증권사·계좌·전략을 거래 화면 주소에 싣는다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[account]} />)

    await user.click(toggleOf())

    const href = screen.getByRole('link', { name: 'I-SOXL 거래 내역' }).getAttribute('href')!
    const [path, query] = href.split('?')
    expect(path).toBe('/admin/trades')
    expect(Object.fromEntries(new URLSearchParams(query))).toEqual({ user: 'u1', broker: 'MERITZ', account: 'a1', strategy: 's1' })
  })

  it('전략이 없으면 펼치기 버튼 없이 대시를 보인다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[{ ...account, strategies: [] }]} />)

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    await user.click(screen.getByText('메리츠 메인'))
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('원장이 없는 응답이면 펼친 표의 금액을 대시로 보인다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[{ ...account, ledger: null, strategies: [{ ...soxl, ledger: null }] }]} />)

    await user.click(toggleOf())

    const row = screen.getByRole('link', { name: 'I-SOXL 거래 내역' }).closest('tr')!
    expect(within(row).getAllByText('-')).toHaveLength(4)
  })
})
