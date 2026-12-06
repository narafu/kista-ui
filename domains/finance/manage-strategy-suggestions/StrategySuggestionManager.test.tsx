import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { StrategySuggestionManager } from './StrategySuggestionManager'

type Me = { strategySuggestions: string[] }
const me = (): Me => ({ strategySuggestions: ['VR', 'INFINITE'] })

function setup() {
  return mockApi({
    'GET /api/auth/me': me() as never,
    'PUT /api/settings/strategy-suggestions': undefined as never,
  })
}

describe('StrategySuggestionManager', () => {
  it('유저 정보 로딩 중에는 섹션 제목을 두고 로딩 상태를 표시한다', () => {
    setup()
    renderApp(<StrategySuggestionManager />)
    expect(screen.getByRole('heading', { name: '운용전략 관리' })).toBeInTheDocument()
    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()
  })

  it('새 운용전략을 추가하면 목록만 저장한다', async () => {
    const { requests } = setup()
    const user = userEvent.setup()
    renderApp(<StrategySuggestionManager />)

    await user.type(await screen.findByLabelText('운용전략 추가'), 'DCA-PLUS')
    await user.click(screen.getByLabelText('운용전략 추가 확정'))

    await waitFor(() => expect(requests.some((r) => r.method === 'PUT')).toBe(true))
    expect(requests.find((r) => r.method === 'PUT')).toMatchObject({ path: '/api/settings/strategy-suggestions', body: { suggestions: ['VR', 'INFINITE', 'DCA-PLUS'] } })
  })

  it('운용전략 삭제는 확인 다이얼로그를 거친 뒤 저장한다', async () => {
    const { requests } = setup()
    const user = userEvent.setup()
    renderApp(<StrategySuggestionManager />)

    await user.click(await screen.findByLabelText('VR 삭제'))
    expect(requests.some((r) => r.method === 'PUT')).toBe(false)

    await user.click(await screen.findByRole('button', { name: '삭제' }))
    await waitFor(() => expect(requests.some((r) => r.method === 'PUT')).toBe(true))
    expect(requests.find((r) => r.method === 'PUT')?.body).toEqual({ suggestions: ['INFINITE'] })
  })
})
