import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { account } from '@entities/account/model/fixtures'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { AddStrategyButton } from './AddStrategyButton'

describe('AddStrategyButton', () => {
  it('계좌가 없으면 그리지 않는다', async () => {
    const { requests } = mockApi({ 'GET /api/accounts': { items: [] } })
    const { container, queryClient } = renderApp(<AddStrategyButton />)
    // 목록을 받은 뒤에 본다 — 받기 전에도 비어 있어 바로 보면 항상 통과한다
    await waitFor(() => expect(requests).toHaveLength(1))
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    expect(container).toBeEmptyDOMElement()
  })

  it('계좌가 둘 이상이면 계좌를 고르는 목록이 각 계좌의 등록 화면을 가리킨다', async () => {
    mockApi({
      'GET /api/accounts': { items: [account({ id: 'a1', nickname: '모의', broker: 'MOCK' }), account({ id: 'a2', nickname: '토스', broker: 'TOSS' })] },
    })
    renderApp(<AddStrategyButton />)
    await userEvent.click(await screen.findByRole('button', { name: '전략 추가' }))
    expect(screen.getByRole('link', { name: /모의/ })).toHaveAttribute('href', '/accounts/a1/strategies/new')
    expect(screen.getByRole('link', { name: /토스/ })).toHaveAttribute('href', '/accounts/a2/strategies/new')
  })
})
