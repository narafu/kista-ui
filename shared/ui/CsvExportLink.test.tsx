import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { CsvExportLink, csvExportHref } from './CsvExportLink'

const HREF = '/api/finance/transactions/export?from=2026-11-01'
let fetchMock: ReturnType<typeof vi.fn>
const createObjectURL = vi.fn(() => 'blob:x')

beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('URL', Object.assign(globalThis.URL, { createObjectURL, revokeObjectURL: vi.fn() }))
  createObjectURL.mockClear()
})

afterEach(() => vi.unstubAllGlobals())

describe('csvExportHref', () => {
  it('값이 없는 키는 빼고 나머지는 쿼리로 싣는다', () => {
    expect(csvExportHref('/x', { a: '1', b: undefined, c: '', d: 2 })).toBe('/x?a=1&d=2')
    expect(csvExportHref('/x', {})).toBe('/x')
  })
})

describe('CsvExportLink', () => {
  // 파일 이름은 kista-api가 유형·기간을 담아 정한다(finance-transactions[-유형][-시작~종료].csv)
  it('성공하면 받은 파일을 서버 파일 이름으로 저장한다', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    fetchMock.mockResolvedValueOnce(new Response('a,b', { status: 200, headers: { 'Content-Disposition': 'attachment; filename="finance-transactions-expense-2026-01-01~2026-08-31.csv"' } }))
    render(<CsvExportLink href={HREF} />)

    await userEvent.click(screen.getByRole('link', { name: /CSV 내보내기/ }))

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1))
    expect(fetchMock).toHaveBeenCalledWith(HREF)
    const saved = click.mock.contexts.at(-1) as HTMLAnchorElement
    expect(saved.download).toBe('finance-transactions-expense-2026-01-01~2026-08-31.csv')
    expect(toast.error).not.toHaveBeenCalled()
    click.mockRestore()
  })

  it('서버가 거절하면 파일을 만들지 않고 서버 문구를 토스트로 알린다', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ detail: '기간을 확인하세요.' }, { status: 400 }))
    render(<CsvExportLink href={HREF} />)

    await userEvent.click(screen.getByRole('link', { name: /CSV 내보내기/ }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('기간을 확인하세요.'))
    expect(createObjectURL).not.toHaveBeenCalled()
  })
})
