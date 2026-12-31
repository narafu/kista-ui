import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { AccountManager } from './AccountManager'
import type { FinanceAccount } from '@domains/finance/model/types'

const accounts: FinanceAccount[] = [
  { id: 'acc-3', accountType: 'SECURITIES', name: '삼성증권' },
  { id: 'acc-1', accountType: 'SECURITIES', name: '미래에셋증권', institution: '미래에셋', accountNoMasked: '****7890', owner: '홍길동', memo: '주 계좌' },
  { id: 'acc-2', accountType: 'BANK', name: '국민은행', groupId: 'group-1' },
]

// 필터·정렬은 계좌가 6개부터 보인다 — 필터 테스트는 보험 계좌로 수를 채운다
const manyAccounts: FinanceAccount[] = [
  ...accounts,
  ...[1, 2, 3].map((n): FinanceAccount => ({ id: `ins-${n}`, accountType: 'INSURANCE', name: `보험${n}` })),
]

function setup(canShare = true, handlers: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    'GET /api/finance/accounts': { items: accounts },
    'GET /api/finance/groups': { items: canShare ? [{ id: 'group-1', name: '우리집' }] : [] },
    ...handlers,
  })
}

async function renderManager() {
  renderApp(<AccountManager />)
  await screen.findByText('미래에셋증권')
}

function rowOf(name: string): HTMLElement {
  return screen.getByText(name).closest('li') as HTMLElement
}

function ariaLabelsOf(row: HTMLElement): (string | null)[] {
  return Array.from(row.querySelectorAll('[aria-label]')).map((el) => el.getAttribute('aria-label'))
}

describe('AccountManager', () => {
  // 필터를 주소에 두므로 테스트마다 비운다
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('계좌 목록을 유형·이름과 함께 렌더한다', async () => {
    setup()
    await renderManager()

    expect(screen.getByText('미래에셋증권')).toBeInTheDocument()
    expect(screen.getAllByText('증권사').length).toBeGreaterThan(0)
    expect(screen.getByText('국민은행')).toBeInTheDocument()
    expect(screen.getByText('은행')).toBeInTheDocument()
  })

  it('그룹 소유 계좌에만 공유 배지를 붙인다(그룹 미소속이어도 groupId 기준)', async () => {
    setup(false)
    await renderManager()

    expect(within(screen.getByText('국민은행').closest('li') as HTMLElement).getByText('공유')).toBeInTheDocument()
    expect(within(screen.getByText('삼성증권').closest('li') as HTMLElement).queryByText('공유')).not.toBeInTheDocument()
  })

  it('서버가 가린 계좌번호를 보여준다', async () => {
    setup()
    await renderManager()

    expect(screen.getByText('****7890')).toBeInTheDocument()
  })

  it('기관·소유자를 계좌번호·메모와 함께 부가정보 줄에 보여준다', async () => {
    setup()
    await renderManager()

    const details = screen.getByText('****7890').parentElement as HTMLElement
    expect(details).toHaveTextContent('미래에셋 · ****7890 · 홍길동 · 주 계좌')
  })

  it('삭제 버튼을 누르면 확인 없이 바로 DELETE를 보내고, 토스트의 실행 취소가 restore를 부른다', async () => {
    const user = userEvent.setup()
    const { requests } = setup(true, { 'DELETE /api/finance/accounts/{id}': undefined, 'POST /api/finance/accounts/{id}/restore': undefined })
    await renderManager()

    await user.click(within(rowOf('미래에셋증권')).getByRole('button', { name: '미래에셋증권 삭제' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('계좌를 삭제했습니다', expect.objectContaining({ action: expect.objectContaining({ label: '실행 취소' }) })))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(requests.filter((r) => r.method === 'DELETE').map((r) => r.path)).toEqual(['/api/finance/accounts/acc-1'])
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(0)

    const action = vi.mocked(toast.success).mock.calls[0][1]?.action as unknown as { onClick: () => void }
    action.onClick()

    await waitFor(() => expect(requests.filter((r) => r.method === 'POST').map((r) => r.path)).toEqual(['/api/finance/accounts/acc-1/restore']))
  })

  it('실행 취소가 409 RESTORE_BLOCKED로 막히면 서버 사유를 토스트로 띄우고 되돌림을 알리지 않는다', async () => {
    const user = userEvent.setup()
    const detail = '탈퇴한 사용자의 기록은 복구할 수 없습니다.'
    setup(true, {
      'DELETE /api/finance/accounts/{id}': undefined,
      'POST /api/finance/accounts/{id}/restore': apiError(409, { detail, code: 'RESTORE_BLOCKED' }),
    })
    await renderManager()

    await user.click(within(rowOf('미래에셋증권')).getByRole('button', { name: '미래에셋증권 삭제' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('계좌를 삭제했습니다', expect.anything()))
    const action = vi.mocked(toast.success).mock.calls[0][1]?.action as unknown as { onClick: () => void }
    action.onClick()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(detail))
    expect(toast.success).not.toHaveBeenCalledWith('삭제를 되돌렸습니다')
  })

  it('공유가 409(그룹 장부에 같은 계좌번호)로 거절되면 서버 사유를 토스트로 띄우고 그 행 버튼을 다시 푼다', async () => {
    const user = userEvent.setup()
    const detail = '이 장부에 이미 등록된 계좌번호입니다.'
    setup(true, { 'PATCH /api/finance/accounts/{id}/share': apiError(409, { detail }) })
    await renderManager()

    const share = await within(rowOf('미래에셋증권')).findByRole('button', { name: '미래에셋증권 공유' })
    await user.click(share)

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(detail))
    expect(toast.success).not.toHaveBeenCalledWith('그룹에 공유했습니다')
    await waitFor(() => expect(share).toBeEnabled())
  })

  it('두 행을 잇달아 지우면 앞 행도 끝날 때까지 잠겨 있고, 실행 취소 토스트가 행마다 뜬다', async () => {
    const user = userEvent.setup()
    vi.mocked(toast.success).mockClear()
    let finish = () => {}
    const gate = new Promise<void>((resolve) => { finish = resolve })
    const api = setup(false, { 'DELETE /api/finance/accounts/{id}': () => gate as never })
    await renderManager()
    const deleteButton = (name: string) => within(rowOf(name)).getByRole('button', { name: `${name} 삭제` })

    await user.click(deleteButton('미래에셋증권'))
    await waitFor(() => expect(deleteButton('미래에셋증권')).toBeDisabled())
    expect(deleteButton('국민은행')).toBeEnabled()
    await user.click(deleteButton('국민은행'))
    await waitFor(() => expect(deleteButton('국민은행')).toBeDisabled())
    expect(deleteButton('미래에셋증권')).toBeDisabled()

    finish()
    await waitFor(() => expect(vi.mocked(toast.success).mock.calls.filter(([message]) => message === '계좌를 삭제했습니다')).toHaveLength(2))
    expect(api.requests.filter((r) => r.method === 'DELETE').map((r) => r.path)).toEqual(['/api/finance/accounts/acc-1', '/api/finance/accounts/acc-2'])
  })

  it('그룹 소속이면 개인 소유 계좌엔 공유→수정→삭제, 그룹 소유 계좌엔 귀속→수정→삭제 순서로 버튼을 배치한다', async () => {
    setup()
    await renderManager()

    await waitFor(() => expect(ariaLabelsOf(rowOf('미래에셋증권'))).toEqual(['미래에셋증권 공유', '미래에셋증권 수정', '미래에셋증권 삭제']))
    expect(ariaLabelsOf(rowOf('국민은행'))).toEqual(['국민은행 귀속', '국민은행 수정', '국민은행 삭제'])
  })

  it('그룹 미소속이면 공유·귀속 버튼이 노출되지 않는다', async () => {
    setup(false)
    await renderManager()

    expect(ariaLabelsOf(rowOf('미래에셋증권'))).toEqual(['미래에셋증권 수정', '미래에셋증권 삭제'])
  })

  it('공유 버튼을 누르면 해당 계좌 id로 공유 요청을 보낸다', async () => {
    const user = userEvent.setup()
    const { requests } = setup(true, { 'PATCH /api/finance/accounts/{id}/share': accounts[1] })
    await renderManager()

    await user.click(await within(rowOf('미래에셋증권')).findByRole('button', { name: '미래에셋증권 공유' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('그룹에 공유했습니다'))
    expect(requests.filter((r) => r.method === 'PATCH').map((r) => r.path)).toEqual(['/api/finance/accounts/acc-1/share'])
  })

  it('귀속 버튼을 누르면 해당 계좌 id로 귀속 요청을 보낸다', async () => {
    const user = userEvent.setup()
    const { requests } = setup(true, { 'PATCH /api/finance/accounts/{id}/unshare': accounts[2] })
    await renderManager()

    await user.click(await within(rowOf('국민은행')).findByRole('button', { name: '국민은행 귀속' }))
    await user.click(await screen.findByRole('button', { name: '되돌리기' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('입력한 사람의 개인 소유로 되돌렸습니다'))
    expect(requests.filter((r) => r.method === 'PATCH').map((r) => r.path)).toEqual(['/api/finance/accounts/acc-2/unshare'])
  })

  it('한 계좌를 공유하는 동안 그 행 버튼만 잠기고, 다른 행은 이어서 공유할 수 있다(두 행 모두 끝나면 풀린다)', async () => {
    const user = userEvent.setup()
    // 응답을 붙잡아 두었다가 차례로 풀어 준다
    const release: Array<() => void> = []
    const { requests } = setup(true, {
      'PATCH /api/finance/accounts/{id}/share': () => new Promise((resolve) => release.push(() => resolve(accounts[1]))),
    })
    await renderManager()

    const firstShare = await within(rowOf('미래에셋증권')).findByRole('button', { name: '미래에셋증권 공유' })
    const secondShare = within(rowOf('삼성증권')).getByRole('button', { name: '삼성증권 공유' })
    await user.click(firstShare)
    await waitFor(() => expect(firstShare).toBeDisabled())
    expect(secondShare).toBeEnabled()

    await user.click(secondShare)
    await waitFor(() => expect(secondShare).toBeDisabled())
    expect(requests.filter((r) => r.method === 'PATCH').map((r) => r.path)).toEqual(['/api/finance/accounts/acc-1/share', '/api/finance/accounts/acc-3/share'])

    release.forEach((resolve) => resolve())
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(firstShare).toBeEnabled())
    expect(secondShare).toBeEnabled()
  })

  it('계좌가 적으면 필터·정렬을 두지 않고, 유형 제목에 개수를 붙인다', async () => {
    setup()
    await renderManager()

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.getByText('증권사')).toHaveTextContent('증권사 2')
  })

  it('계좌 유형 필터를 적용하면 목록이 좁혀진다', async () => {
    const user = userEvent.setup()
    setup(true, { 'GET /api/finance/accounts': { items: manyAccounts } })
    await renderManager()

    await user.click(screen.getByRole('combobox', { name: '계좌 유형 필터' }))
    await user.click(await screen.findByRole('option', { name: '은행' }))

    expect(screen.getByText('국민은행')).toBeInTheDocument()
    expect(screen.queryByText('미래에셋증권')).not.toBeInTheDocument()
    expect(screen.queryByText('삼성증권')).not.toBeInTheDocument()
  })

  it('이름순 정렬을 적용하면 유형 그룹 내부 순서가 가나다순으로 바뀐다', async () => {
    const user = userEvent.setup()
    setup(true, { 'GET /api/finance/accounts': { items: manyAccounts } })
    await renderManager()

    // 유형별로 묶여 표시된다(meta.financeAccountTypes 순서: 증권사 -> 은행) — 기본(등록순)은
    // 그룹 내부에서 서버 응답 순서(삼성증권 -> 미래에셋증권) 그대로.
    const namesInOrder = () => screen.getAllByRole('listitem').filter((li) => !li.textContent?.includes('보험')).map((li) => (li.textContent?.includes('국민은행')
      ? '국민은행'
      : li.textContent?.includes('미래에셋증권')
        ? '미래에셋증권'
        : '삼성증권'))
    expect(namesInOrder()).toEqual(['삼성증권', '미래에셋증권', '국민은행'])

    await user.click(screen.getByRole('combobox', { name: '정렬 기준' }))
    await user.click(await screen.findByRole('option', { name: '이름순' }))

    // 증권사 그룹 내부가 가나다순(미래에셋 -> 삼성)으로 바뀌고, 은행 그룹은 여전히 뒤에 온다.
    expect(namesInOrder()).toEqual(['미래에셋증권', '삼성증권', '국민은행'])
  })

  it('유형·정렬을 주소에서 읽고, 바꾸면 주소에 남긴다(기본값은 지운다)', async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, '', '/finance/settings?accType=SECURITIES&accSort=name')
    setup()
    await renderManager()

    expect(screen.queryByText('국민은행')).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: '정렬 기준' })).toHaveTextContent('이름순')

    await user.click(screen.getByRole('combobox', { name: '계좌 유형 필터' }))
    await user.click(await screen.findByRole('option', { name: '유형 전체' }))
    expect(screen.getByText('국민은행')).toBeInTheDocument()
    expect(window.location.search).toBe('?accSort=name')
  })

  it('모르는 유형·정렬은 기본값으로 읽는다', async () => {
    window.history.replaceState(null, '', '/finance/settings?accType=x&accSort=x')
    setup(true, { 'GET /api/finance/accounts': { items: manyAccounts } })
    await renderManager()

    expect(screen.getByText('국민은행')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: '정렬 기준' })).toHaveTextContent('등록순')
  })
})
