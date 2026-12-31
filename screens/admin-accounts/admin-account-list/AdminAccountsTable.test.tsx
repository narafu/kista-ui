import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '@testing/renderApp'
import type { AdminAccount, AdminStrategy } from '@domains/admin/model/types'
import { AdminAccountsTable } from './AdminAccountsTable'

const soxl = {
  id: 's1', type: 'INFINITE', status: 'ACTIVE', ticker: 'SOXL', cycleAutoStart: true, cycleReinvestPercent: 100,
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

// PC 표와 모바일 카드가 함께 그려진다 — 표 안에서만 찾는다
const pc = () => within(screen.getByRole('region', { name: '계좌 목록 표' }))
const toggleOf = (name = 'tester 메리츠 메인 ****7801 전략별 금액') => pc().getByRole('button', { name })

describe('AdminAccountsTable', () => {
  it('처음에는 접혀 있고 계좌 합계와 전략 배지만 보인다', () => {
    renderApp(<AdminAccountsTable accounts={[account]} />)
    // 금액 열은 증권사 잔고가 아니라 원장 값임을 열 이름에 붙여 보인다
    expect(pc().getByRole('columnheader', { name: '예수금 원장 기준' })).toBeInTheDocument()
    expect(pc().getByRole('columnheader', { name: '평가금 원장 기준' })).toBeInTheDocument()
    expect(pc().getAllByText('$1,200.50')).toHaveLength(1)
    expect(pc().getByText('I-SOXL')).toBeInTheDocument()
    expect(toggleOf()).toHaveAttribute('aria-expanded', 'false')
    expect(pc().queryByRole('columnheader', { name: '평단가' })).not.toBeInTheDocument()
    expect(pc().queryByRole('link')).not.toBeInTheDocument()
  })

  it('펼치면 전략별 보유·평단가·예수금·평가금이 보인다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[account]} />)
    expect(pc().queryByText('거래 내역')).not.toBeInTheDocument()

    await user.click(toggleOf())

    expect(toggleOf()).toHaveAttribute('aria-expanded', 'true')
    const details = document.getElementById(toggleOf().getAttribute('aria-controls')!)!
    const link = within(details).getByRole('link', { name: 'I-SOXL 거래 내역' })
    // 터치 화면에서도 링크임을 알도록 "거래 내역"은 화면에 보이는 글자다
    expect(within(link).getByText('거래 내역')).toBeVisible()
    expect(within(link).getByText('거래 내역')).not.toHaveClass('sr-only')
    const row = link.closest('tr')!
    // 전략 줄은 계좌 표 자체의 줄이다 — 중첩 표면 열 폭이 따로 계산돼 계좌 합계와 세로줄이 어긋난다
    expect(row.closest('table')).toBe(toggleOf().closest('table'))
    expect(row.cells).toHaveLength(toggleOf().closest('tr')!.cells.length)
    expect(within(row).getByText('10주')).toBeInTheDocument()
    expect(within(row).getByText('$28.12')).toBeInTheDocument()
    expect(within(row).getByText('$1,200.50')).toBeInTheDocument()
    expect(within(row).getByText('$300.00')).toBeInTheDocument()

    await user.click(toggleOf())
    expect(toggleOf()).toHaveAttribute('aria-expanded', 'false')
    expect(pc().queryByRole('link')).not.toBeInTheDocument()
  })

  it('행을 눌러도 펼쳐지고, 여러 계좌를 함께 펼칠 수 있다', async () => {
    const user = userEvent.setup()
    const other = { ...account, id: 'a2', nickname: '토스 메인', accountNoMasked: '****0001', strategies: [{ ...soxl, id: 's9', ticker: 'TQQQ' }] }
    renderApp(<AdminAccountsTable accounts={[account, other]} />)

    await user.click(pc().getByText('메리츠 메인'))
    await user.click(toggleOf('tester 토스 메인 ****0001 전략별 금액'))

    expect(toggleOf()).toHaveAttribute('aria-expanded', 'true')
    expect(toggleOf('tester 토스 메인 ****0001 전략별 금액')).toHaveAttribute('aria-expanded', 'true')
    expect(pc().getAllByRole('link')).toHaveLength(2)
  })

  it('펼친 전략 줄은 계좌 표와 별개의 표로 읽혀 열 이름이 서로 섞이지 않는다', async () => {
    const user = userEvent.setup()
    const other = { ...account, id: 'a2', nickname: '토스 메인', accountNoMasked: '****0001' }
    renderApp(<AdminAccountsTable accounts={[account, other]} />)

    await user.click(toggleOf())

    // 브라우저는 셀에서 가장 가까운 table 역할 안의 열 머리만 그 셀에 붙인다
    const tableOf = (el: HTMLElement) => el.closest('[role="table"], table')
    const details = pc().getByRole('table', { name: '전략별 원장 기준 금액' })
    expect(tableOf(within(details).getByRole('columnheader', { name: '평단가' }))).toBe(details)
    expect(tableOf(within(details).getByRole('cell', { name: '$28.12' }))).toBe(details)
    expect(tableOf(pc().getByRole('cell', { name: '토스 메인' }))).toBe(tableOf(pc().getByRole('columnheader', { name: '계좌명' })))
    expect(details).not.toContainElement(pc().getByRole('cell', { name: '토스 메인' }))
  })

  it('시세를 못 받아 평가금이 없으면 대시로 보여준다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[{
      ...account,
      ledger: { currency: 'USD', deposit: 50, evaluation: null },
      strategies: [{ ...soxl, ledger: { holdings: 0, avgPrice: null, deposit: 50, evaluation: null } }],
    }]} />)
    await user.click(toggleOf())

    const row = pc().getByRole('link', { name: 'I-SOXL 거래 내역' }).closest('tr')!
    expect(within(row).getByText('0주')).toBeInTheDocument()
    expect(within(row).getAllByText('-')).toHaveLength(2)
    expect(pc().getAllByRole('cell', { name: '-' }).length).toBeGreaterThan(2)
  })

  it('종료 전략은 접힌 행에 개수로만 보이고, 펼치면 한 줄씩 금액 없이 보인다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[{ ...account, strategies: [soxl, archived('s2', 'TQQQ'), archived('s3', 'NVDL')] }]} />)

    // 접힌 행에는 종료 전략 배지 대신 개수만
    expect(pc().getByText('종료 2개')).toBeInTheDocument()
    expect(pc().queryByText(/TQQQ/)).not.toBeInTheDocument()

    await user.click(toggleOf())

    // 펼친 표에는 종료 묶음 없이 한 줄씩 — 원장 값(3주·$999.00)이 있어도 계좌 합계에 들지 않아 대시로 보인다
    expect(pc().getAllByText('종료 2개')).toHaveLength(1)
    for (const ticker of ['TQQQ', 'NVDL']) {
      const row = pc().getByRole('link', { name: `I-${ticker} 거래 내역` }).closest('tr')!
      expect(within(row).getByText('종료')).toBeInTheDocument()
      expect(within(row).getAllByText('-')).toHaveLength(4)
    }
    expect(pc().queryByText('$999.00')).not.toBeInTheDocument()
    expect(pc().queryByText('3주')).not.toBeInTheDocument()
  })

  it('종료 전략만 있는 계좌도 같은 표로 보인다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[{ ...account, strategies: [archived('s2', 'TQQQ')] }]} />)

    await user.click(toggleOf())

    expect(pc().getByRole('columnheader', { name: '상태' })).toBeInTheDocument()
    expect(pc().getByRole('columnheader', { name: '평단가' })).toBeInTheDocument()
    const row = pc().getByRole('link', { name: 'I-TQQQ 거래 내역' }).closest('tr')!
    expect(within(row).getByText('종료')).toBeInTheDocument()
  })

  it('서버가 종료·일시중지·운영중 순으로 줘도 운영중 → 일시중지 → 종료로 보인다', async () => {
    const user = userEvent.setup()
    const paused = { ...soxl, id: 's3', ticker: 'TQQQ', status: 'PAUSED' } as AdminStrategy
    const upro = { ...soxl, id: 's4', ticker: 'UPRO' }
    renderApp(<AdminAccountsTable accounts={[{ ...account, strategies: [archived('s5', 'NVDL'), paused, soxl, upro] }]} />)

    const badgeTexts = () => pc().getAllByText(/^I-(SOXL|UPRO|TQQQ)$/).map((el) => el.textContent)
    expect(badgeTexts()).toEqual(['I-SOXL', 'I-UPRO', 'I-TQQQ'])

    await user.click(toggleOf())

    const details = document.getElementById(toggleOf().getAttribute('aria-controls')!)!
    const rows = within(details).getAllByRole('row').slice(1)
    // 첫 칸은 펼치기 열 자리라 비어 있고, 전략 → 상태 순이다
    expect(rows.map((row) => within(row).getAllByRole('cell')[1].textContent)).toEqual(['I-SOXL', 'I-UPRO', 'I-TQQQ', 'I-NVDL'])
    expect(rows.map((row) => within(row).getAllByRole('cell')[2].textContent)).toEqual(['운영중', '운영중', '일시중지', '종료'])
  })

  it('일시중지 배지는 접힌 행에서 이름 앞에, 펼친 표에서는 링크 밖 상태 열에 보인다', async () => {
    const user = userEvent.setup()
    const paused = { ...soxl, id: 's3', ticker: 'TQQQ', status: 'PAUSED' } as AdminStrategy
    renderApp(<AdminAccountsTable accounts={[{ ...account, strategies: [soxl, paused] }]} />)

    // 접힌 행: 상태 배지와 이름 배지는 각자의 요소이고 상태가 앞에 온다. 운영중에는 상태 표시가 없다
    const status = pc().getByText('일시중지')
    const name = pc().getByText('I-TQQQ')
    expect(status).not.toBe(name)
    expect(status.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(pc().queryByText('운영중')).not.toBeInTheDocument()

    await user.click(toggleOf())

    // 펼친 표: 상태는 링크 밖이라 링크 이름에 들지 않는다
    const pausedLink = pc().getByRole('link', { name: 'I-TQQQ 거래 내역' })
    const pausedRow = pausedLink.closest('tr')!
    expect(within(pausedRow).getByText('일시중지')).toBeInTheDocument()
    expect(within(pausedLink).queryByText('일시중지')).not.toBeInTheDocument()
    const activeRow = pc().getByRole('link', { name: 'I-SOXL 거래 내역' }).closest('tr')!
    expect(within(activeRow).getByText('운영중')).toBeInTheDocument()
  })

  it('전략 링크는 사용자·계좌·전략을 거래 화면 주소에 싣는다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[account]} />)

    await user.click(toggleOf())

    const href = pc().getByRole('link', { name: 'I-SOXL 거래 내역' }).getAttribute('href')!
    const [path, query] = href.split('?')
    expect(path).toBe('/admin/trades')
    expect(Object.fromEntries(new URLSearchParams(query))).toEqual({ user: 'u1', account: 'a1', strategy: 's1' })
  })

  it('전략이 없으면 펼치기 버튼 없이 대시를 보인다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[{ ...account, strategies: [] }]} />)

    expect(pc().queryByRole('button')).not.toBeInTheDocument()
    await user.click(pc().getByText('메리츠 메인'))
    expect(pc().queryByRole('link')).not.toBeInTheDocument()
  })

  it('원장이 없는 응답이면 펼친 표의 금액을 대시로 보인다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[{ ...account, ledger: null, strategies: [{ ...soxl, ledger: null }] }]} />)

    await user.click(toggleOf())

    const row = pc().getByRole('link', { name: 'I-SOXL 거래 내역' }).closest('tr')!
    expect(within(row).getAllByText('-')).toHaveLength(4)
  })

  it('모바일 카드는 합계를 바로 보이고, 펼치면 전략별 금액과 거래 링크를 보인다', async () => {
    const user = userEvent.setup()
    renderApp(<AdminAccountsTable accounts={[{ ...account, strategies: [soxl, archived('s2', 'TQQQ')] }]} />)
    const cards = within(screen.getByRole('list', { name: '계좌 목록' }))
    expect(cards.getByText('$1,200.50')).toBeInTheDocument()
    expect(cards.getByText('원장 기준')).toBeInTheDocument()

    await user.click(cards.getByRole('button', { name: 'tester 메리츠 메인 ****7801 전략별 금액' }))

    const [live, closed] = within(cards.getByRole('list', { name: '전략별 금액' })).getAllByRole('listitem')
    expect(within(live).getByText('10주')).toBeInTheDocument()
    expect(within(live).getByRole('link', { name: 'I-SOXL 거래 내역' })).toBeInTheDocument()
    expect(within(closed).getAllByText('-')).toHaveLength(4)
  })
})
