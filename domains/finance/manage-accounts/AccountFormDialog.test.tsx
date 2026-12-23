import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { FINANCE_MEMO_MAX_LENGTH, FINANCE_NAME_MAX_LENGTH } from '@domains/finance/model/inputLimits'
import { AccountFormDialog } from './AccountFormDialog'
import type { FinanceAccount } from '@domains/finance/model/types'

const saved: FinanceAccount = { id: 'acc-1', accountType: 'SECURITIES', name: '새 계좌' }

function setup(handlers: Parameters<typeof mockApi>[0] = {}, groups = true) {
  return mockApi({ 'GET /api/finance/accounts': { items: [] }, 'GET /api/finance/groups': { items: groups ? [{ id: 'g1', name: '우리집' }] : [] }, ...handlers })
}

const detail: FinanceAccount = { id: 'acc-9', accountType: 'BANK', name: '신한은행', institution: '신한', owner: '홍길동', accountNo: '123-456-789', accountNoMasked: '****6789' }

describe('AccountFormDialog 제출 요청', () => {
  it('생성은 POST로 보내고 그룹 소속이면 shareToGroup=true 쿼리를 붙인다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ 'POST /api/finance/accounts': saved as never })
    renderApp(<AccountFormDialog open onClose={() => {}} />)
    expect(await screen.findByRole('switch', { name: '그룹으로 저장' })).toBeChecked()

    await user.type(screen.getByLabelText('계좌 이름'), ' 새 계좌 ')
    await user.type(screen.getByLabelText('계좌번호', { exact: false }), '12ab-34')
    await user.click(screen.getByRole('button', { name: '추가' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('계좌를 추가했습니다'))
    const posts = requests.filter((r) => r.method === 'POST')
    expect(posts).toHaveLength(1)
    expect(posts[0].query.get('shareToGroup')).toBe('true')
    expect(posts[0].body).toEqual({ accountType: 'SECURITIES', name: '새 계좌', accountNo: '1234' })
  })

  it('그룹으로 저장을 끄면 쿼리가 없고, 그룹 미소속이면 스위치 자체가 없다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ 'POST /api/finance/accounts': saved as never })
    renderApp(<AccountFormDialog open onClose={() => {}} />)
    await user.click(await screen.findByRole('switch', { name: '그룹으로 저장' }))
    await user.type(screen.getByLabelText('계좌 이름'), '새 계좌')
    await user.click(screen.getByRole('button', { name: '추가' }))

    await waitFor(() => expect(requests.some((r) => r.method === 'POST')).toBe(true))
    expect(requests.find((r) => r.method === 'POST')!.query.has('shareToGroup')).toBe(false)
  })

  it('그룹 미소속이면 스위치가 없다', async () => {
    setup({}, false)
    renderApp(<AccountFormDialog open onClose={() => {}} />)
    await screen.findByLabelText('계좌 이름')
    expect(screen.queryByRole('switch', { name: '그룹으로 저장' })).not.toBeInTheDocument()
  })

  it('이름·기관·계좌번호·소유자·메모 칸은 서버 글자 수 상한을 둔다', async () => {
    setup()
    renderApp(<AccountFormDialog open onClose={() => {}} />)
    await screen.findByLabelText('계좌 이름')
    for (const label of ['계좌 이름', '기관', '계좌번호', '소유자']) {
      expect(screen.getByLabelText(label, { exact: false })).toHaveAttribute('maxlength', String(FINANCE_NAME_MAX_LENGTH))
    }
    expect(screen.getByLabelText('메모', { exact: false })).toHaveAttribute('maxlength', String(FINANCE_MEMO_MAX_LENGTH))
  })

  it('이름이 비면 제출 시 필드 오류가 보이고 요청이 나가지 않는다', async () => {
    const user = userEvent.setup()
    const { requests } = setup()
    renderApp(<AccountFormDialog open onClose={() => {}} />)
    await user.click(await screen.findByRole('button', { name: '추가' }))
    expect(await screen.findByText('계좌 이름을 입력하세요.')).toBeInTheDocument()
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(0)
  })

  it('수정은 PUT — legacy accountNo는 숫자만 정규화하고 비운 필드는 생략한다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({ 'GET /api/finance/accounts/{id}': detail, 'PUT /api/finance/accounts/{id}': detail })
    renderApp(<AccountFormDialog open onClose={() => {}} accountId="acc-9" />)

    await user.clear(await screen.findByLabelText('소유자', { exact: false }))
    await user.click(screen.getByRole('button', { name: '저장' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('계좌를 수정했습니다'))
    const puts = requests.filter((r) => r.method === 'PUT')
    expect(puts).toHaveLength(1)
    expect(puts[0].path).toBe('/api/finance/accounts/acc-9')
    expect(puts[0].query.has('shareToGroup')).toBe(false)
    expect(puts[0].body).toEqual({ accountType: 'BANK', name: '신한은행', institution: '신한', accountNo: '123456789' })
  })

  // 계좌번호를 생략한 PUT은 저장된 번호를 지운다 — 전체 번호를 받기 전에는 저장할 수 없어야 한다
  it('수정은 단건을 받아야 폼이 열리고, 실패하면 저장할 수 없으며 다시 시도로 이어진다', async () => {
    const user = userEvent.setup()
    let fail = true
    const { requests } = setup({ 'GET /api/finance/accounts/{id}': () => (fail ? apiError(500, {}) : detail) as never })
    renderApp(<AccountFormDialog open onClose={() => {}} accountId="acc-9" />)

    expect(await screen.findByText('계좌 정보를 불러오지 못했습니다.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '저장' })).not.toBeInTheDocument()

    fail = false
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByLabelText('계좌번호', { exact: false })).toHaveValue('123456789')
    expect(requests.filter((r) => r.method === 'PUT')).toHaveLength(0)
  })

  it('저장하고 닫으면 전체 계좌번호를 조회·저장 캐시에 남기지 않는다', async () => {
    const user = userEvent.setup()
    setup({ 'GET /api/finance/accounts/{id}': detail, 'PUT /api/finance/accounts/{id}': detail })
    const { unmount, queryClient } = renderApp(<AccountFormDialog open onClose={() => {}} accountId="acc-9" />)
    await screen.findByLabelText('계좌번호', { exact: false })
    vi.mocked(toast.success).mockClear()
    await user.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('계좌를 수정했습니다'))
    unmount()
    await waitFor(() => {
      const cached = JSON.stringify([...queryClient.getQueryCache().getAll(), ...queryClient.getMutationCache().getAll()].map((entry) => entry.state))
      expect(cached).not.toMatch(/123-?456-?789/)
    })
  })
})
