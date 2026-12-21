import { fireEvent, screen } from '@testing-library/react'
import { renderApp as render } from '@testing/renderApp'
import { describe, expect, it, vi } from 'vitest'
import type { AdminAnomalies, AdminAnomalyAccount } from '@domains/admin/model/types'
import { AnomaliesSection } from './AnomaliesSection'

const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/admin/logs',
  useSearchParams: () => new URLSearchParams(),
}))

const pausedAccount: AdminAnomalyAccount = {
  id: 'account-1',
  userId: 'user-1',
  ownerNickname: '홍길동',
  nickname: '키움 메인',
  accountNoMasked: '123-45****',
  accountNo: '123-4567890',
}

const inactiveAccount: AdminAnomalyAccount = {
  id: 'account-2',
  userId: 'user-2',
  ownerNickname: '김영희',
  nickname: '김영희 계좌',
  accountNoMasked: '987-65****',
  accountNo: '987-6543210',
}

describe('AnomaliesSection', () => {
  it('shows both empty states and no count badge when there are no anomalies', () => {
    const anomalies: AdminAnomalies = { pausedAccounts: [], inactiveAccounts: [] }
    render(<AnomaliesSection anomalies={anomalies} inactiveDays={7} />)

    expect(screen.getByText('일시중지된 계좌가 없습니다.')).toBeInTheDocument()
    expect(screen.getByText('비활성 계좌가 없습니다.')).toBeInTheDocument()
  })

  it('renders the paused accounts table and the total count badge when paused accounts exist', () => {
    const anomalies: AdminAnomalies = { pausedAccounts: [pausedAccount], inactiveAccounts: [] }
    render(<AnomaliesSection anomalies={anomalies} inactiveDays={7} />)

    expect(screen.getByText('홍길동')).toBeInTheDocument()
    expect(screen.queryByText('일시중지된 계좌가 없습니다.')).not.toBeInTheDocument()
    // 이상 징후 헤딩 옆에 총 개수(1) 배지가 표시된다
    const heading = screen.getByRole('heading', { name: /이상 징후/ })
    expect(heading).toHaveTextContent('1')
  })

  it('renders the inactive accounts table independently from the paused accounts section', () => {
    const anomalies: AdminAnomalies = { pausedAccounts: [], inactiveAccounts: [inactiveAccount] }
    render(<AnomaliesSection anomalies={anomalies} inactiveDays={7} />)

    expect(screen.getByText('김영희')).toBeInTheDocument()
    expect(screen.getByText('일시중지된 계좌가 없습니다.')).toBeInTheDocument()
    expect(screen.queryByText('비활성 계좌가 없습니다.')).not.toBeInTheDocument()
  })

  it('계좌명을 보여 주고 계좌번호가 없는 계좌(메리츠·업비트)는 계좌번호만 -로 둔다', () => {
    const meritz: AdminAnomalyAccount = { ...inactiveAccount, id: 'account-3', nickname: '메리츠 계좌', accountNo: null, accountNoMasked: null }
    const anomalies: AdminAnomalies = { pausedAccounts: [pausedAccount], inactiveAccounts: [meritz] }
    render(<AnomaliesSection anomalies={anomalies} inactiveDays={7} />)

    expect(screen.getAllByRole('columnheader', { name: '계좌명' })).toHaveLength(2)
    expect(screen.getByText('키움 메인')).toBeInTheDocument()
    const row = screen.getByText('메리츠 계좌').closest('tr')!
    expect(row).toHaveTextContent('-')
  })

  it('sorts rows by owner when the header is clicked', () => {
    const anomalies: AdminAnomalies = { pausedAccounts: [pausedAccount, inactiveAccount], inactiveAccounts: [] }
    render(<AnomaliesSection anomalies={anomalies} inactiveDays={7} />)

    fireEvent.click(screen.getByRole('button', { name: /소유자/ })) // desc 시작: 홍길동 → 김영희
    const owners = () => screen.getAllByRole('row').slice(1).map((r) => r.firstChild?.textContent)
    expect(owners()).toEqual(['홍길동', '김영희'])
    fireEvent.click(screen.getByRole('button', { name: /소유자/ }))
    expect(owners()).toEqual(['김영희', '홍길동'])
  })

  it('비활성 기준 일수를 제목에 보이고, 기준을 바꾸면 anoDays로 이동하며 기본값은 파라미터를 지운다', () => {
    render(<AnomaliesSection anomalies={{ pausedAccounts: [], inactiveAccounts: [] }} inactiveDays={14} />)

    expect(screen.getByRole('heading', { name: /비활성 계좌 \(14일 거래 없음\)/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '14일', pressed: true })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '30일' }))
    expect(push).toHaveBeenLastCalledWith('/admin/logs?anoDays=30')
    fireEvent.click(screen.getByRole('button', { name: '7일' }))
    expect(push).toHaveBeenLastCalledWith('/admin/logs')
  })

  it('계좌번호는 마스킹된 값만 보인다', () => {
    render(<AnomaliesSection anomalies={{ pausedAccounts: [pausedAccount], inactiveAccounts: [] }} inactiveDays={7} />)

    expect(screen.getByText('123-45****')).toBeInTheDocument()
    expect(screen.queryByText('123-4567890')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /보기|표시/ })).not.toBeInTheDocument()
  })
})
