import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { mockApi, type ApiRequest } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { AdminAccountsContent } from './AdminAccountsContent'

const OWNER = '00000000-0000-4000-8000-000000000001'
const account = { id: 'a1', userId: OWNER, ownerNickname: '홍길동', nickname: '메인', accountNoMasked: '****7801', broker: 'TOSS', strategies: [] }

// 필터는 URL에 둔다 — 테스트끼리 새지 않게 매번 다시 연다
const visit = (search = '') => window.history.replaceState(null, '', `/admin/accounts${search}`)
const lastAccountsQuery = (requests: ApiRequest[]) => Object.fromEntries(requests.filter((r) => r.path === '/api/admin/accounts').at(-1)!.query)

function setup() {
  return mockApi({
    'GET /api/admin/users': { items: [{ id: OWNER, nickname: '홍길동' }], hasMore: false } as never,
    'GET /api/admin/accounts': { items: [account], hasMore: false } as never,
  })
}

describe('AdminAccountsContent', () => {
  beforeEach(() => visit())

  it('URL의 소유자·증권사를 목록 조회에 싣고, 형식이 틀린 값은 버린다', async () => {
    visit(`?owner=${OWNER}&broker=TOSS&strategyType=NOPE`)
    const { requests } = setup()
    renderApp(<AdminAccountsContent period={{}} />)

    await screen.findAllByText('메인')
    expect(lastAccountsQuery(requests)).toMatchObject({ userId: OWNER, broker: 'TOSS' })
    expect(lastAccountsQuery(requests)).not.toHaveProperty('strategyType')
  })

  it('UUID가 아닌 소유자는 조회에 싣지 않는다', async () => {
    visit('?owner=not-a-uuid')
    const { requests } = setup()
    renderApp(<AdminAccountsContent period={{}} />)

    await screen.findAllByText('메인')
    expect(lastAccountsQuery(requests)).not.toHaveProperty('userId')
  })

  it('필터를 고르면 URL을 바꿔(서버 페이지를 다시 그리지 않고) 목록을 다시 받고, 전체는 파라미터를 지운다', async () => {
    const user = userEvent.setup()
    const { requests } = setup()
    renderApp(<AdminAccountsContent period={{}} />)
    await screen.findAllByText('메인')

    await user.click(screen.getByRole('combobox', { name: '소유자 필터' }))
    await user.click(await screen.findByRole('option', { name: '홍길동' }))
    expect(window.location.search).toBe(`?owner=${OWNER}`)
    await waitFor(() => expect(lastAccountsQuery(requests)).toMatchObject({ userId: OWNER }))

    await user.click(screen.getByRole('combobox', { name: '소유자 필터' }))
    await user.click(await screen.findByRole('option', { name: '전체 소유자' }))
    expect(window.location.search).toBe('')
  })
})
