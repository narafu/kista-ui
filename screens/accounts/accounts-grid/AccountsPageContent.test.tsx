import type { QueryClient } from '@tanstack/react-query'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Account } from '@domains/account/model/types'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { renderApp } from '@testing/renderApp'
import { AccountsPageContent } from './AccountsPageContent'

// 조회 조건은 주소창이 SSOT다 — 전역 useSearchParams 대역이 window.location을 읽는다
const setSearch = (search: string) => window.history.replaceState(null, '', `/accounts${search}`)

vi.mock('@screens/accounts/account-card/AccountCard', () => ({
  AccountCard: ({ account }: { account: Account }) => <div>{account.nickname}</div>,
}))

vi.mock('@domains/account/create-account/NewAccountButton', () => ({
  NewAccountButton: ({ children }: { children: React.ReactNode }) => <button type="button">{children}</button>,
}))

// 서버 순서 그대로의 목록 봉투를 캐시에 넣는다
const accountsKey = $api.queryOptions('get', '/api/accounts').queryKey
const seed = (client: QueryClient, accounts: Account[]) => client.setQueryData(accountsKey, { items: accounts })

const account: Account = {
  id: 'account-1',
  nickname: '캐시 계좌',
  accountNoMasked: '123-***',
  currency: 'USD',
  apiKeyExpiry: { status: 'NONE' },
  broker: 'MOCK',
}

function renderWithClient(client: QueryClient) {
  return renderApp(<AccountsPageContent />, { queryClient: client })
}

const toss: Account = { ...account, id: 'k1', nickname: '토스계좌 1', broker: 'TOSS' }
const meritz: Account = { ...account, id: 'z1', nickname: '메리츠 1', broker: 'MERITZ' }
const toss2: Account = { ...account, id: 'k2', nickname: '토스계좌 2', broker: 'TOSS' }

describe('AccountsPageContent', () => {
  beforeEach(() => {
    setSearch('')
  })

  function renderAccounts(accounts: Account[]) {
    const client = createQueryClient()
    seed(client, accounts)
    renderWithClient(client)
  }

  it('hides the broker filter when accounts share one broker', () => {
    renderAccounts([toss, toss2])
    expect(screen.queryByRole('group', { name: '증권사 필터' })).not.toBeInTheDocument()
  })

  it('shows counts per broker and updates the url on selection', async () => {
    renderAccounts([toss, meritz, toss2])
    expect(screen.getByRole('button', { name: '전체 3' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '토스증권 2' })).toBeInTheDocument()

    const replaceState = vi.spyOn(window.history, 'replaceState')
    await userEvent.click(screen.getByRole('button', { name: '메리츠증권 1' }))
    expect(replaceState).toHaveBeenCalledWith(null, '', '?broker=MERITZ')
    replaceState.mockRestore()
  })

  it('filters by the broker param', () => {
    setSearch('?broker=MERITZ')
    renderAccounts([toss, meritz, toss2])
    expect(screen.getByText('메리츠 1')).toBeInTheDocument()
    expect(screen.queryByText('토스계좌 1')).not.toBeInTheDocument()
  })

  it('treats an unknown broker param as all', () => {
    setSearch('?broker=NOPE')
    renderAccounts([toss, meritz, toss2])
    expect(screen.getByText('토스계좌 1')).toBeInTheDocument()
    expect(screen.getByText('메리츠 1')).toBeInTheDocument()
  })

  it('renders the account empty state from query data rather than a server-only branch', () => {
    const client = createQueryClient()
    seed(client, [])

    renderWithClient(client)

    expect(screen.getByText('등록된 계좌가 없습니다')).toBeInTheDocument()
  })

  it('resets "더 보기" to the first page when the broker filter changes', async () => {
    const many = Array.from({ length: 13 }, (_, i) => ({ ...toss, id: `k${i}`, nickname: `토스계좌 ${i}` }))
    const client = createQueryClient()
    seed(client, [...many, meritz])
    const { rerender } = renderWithClient(client)

    await userEvent.click(screen.getByRole('button', { name: /더 보기/ }))
    expect(screen.getByText('토스계좌 12')).toBeInTheDocument()

    setSearch('?broker=TOSS')
    rerender(<AccountsPageContent />)
    expect(screen.queryByText('토스계좌 12')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '더 보기 (1개 남음)' })).toBeInTheDocument()
  })

  it('removes a deleted account without remounting the page', async () => {
    const client = createQueryClient()
    seed(client, [account])

    renderWithClient(client)
    expect(screen.getByText('캐시 계좌')).toBeInTheDocument()

    seed(client, [])

    await waitFor(() => {
      expect(screen.queryByText('캐시 계좌')).not.toBeInTheDocument()
    })
    expect(screen.getByText('등록된 계좌가 없습니다')).toBeInTheDocument()
  })

  it('puts mock accounts and the mock filter option last', () => {
    const mock2: Account = { ...account, id: 'm2', nickname: '모의 2' }
    renderAccounts([account, toss, mock2, meritz])

    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['전체 4', '토스증권 1', '메리츠증권 1', '모의계좌 2'])
    const names = ['토스계좌 1', '메리츠 1', '캐시 계좌', '모의 2'].map((name) => screen.getByText(name))
    names.slice(1).forEach((node, i) => {
      expect(names[i].compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
  })
})
