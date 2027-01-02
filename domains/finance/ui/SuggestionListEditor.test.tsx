import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SuggestionListEditor } from './SuggestionListEditor'

const base = { id: 'test', label: '기관', adding: true, onAdd: vi.fn(), onCancel: vi.fn(), onDelete: vi.fn(), maxLength: 30, maxCount: 20 }

describe('SuggestionListEditor', () => {
  it('추가 칸은 열었을 때만 보이고 바로 포커스된다', () => {
    const { rerender } = render(<SuggestionListEditor {...base} values={[]} adding={false} />)
    expect(screen.queryByLabelText('기관 이름')).not.toBeInTheDocument()

    rerender(<SuggestionListEditor {...base} values={[]} />)
    expect(screen.getByLabelText('기관 이름')).toHaveFocus()
  })

  it.each([
    ['버튼', async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: '추가' }))],
    ['Enter', async (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Enter}')],
  ])('%s로 앞뒤 공백을 뺀 새 값을 추가한다', async (_name, submit) => {
    const user = userEvent.setup()
    const onAdd = vi.fn()
    render(<SuggestionListEditor {...base} values={['토스증권']} onAdd={onAdd} />)

    await user.type(screen.getByLabelText('기관 이름'), ' 카카오뱅크 ')
    await submit(user)

    expect(onAdd).toHaveBeenCalledExactlyOnceWith('카카오뱅크')
  })

  it.each([
    ['빈 값', '', 20, '값을 입력하세요.'],
    ['이미 있는 값', '토스증권', 20, '이미 추가된 값입니다.'],
    ['상한을 넘는 값', '카카오뱅크', 1, '최대 1개까지 추가할 수 있습니다.'],
  ])('%s은 거부하고 이유를 보여준다', async (_name, text, maxCount, message) => {
    const user = userEvent.setup()
    const onAdd = vi.fn()
    render(<SuggestionListEditor {...base} values={['토스증권']} onAdd={onAdd} maxCount={maxCount} />)

    await user.type(screen.getByLabelText('기관 이름'), `${text}{Enter}`)

    expect(onAdd).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(message)
  })

  it('Esc로 추가 칸을 닫는다', async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    render(<SuggestionListEditor {...base} values={[]} onCancel={onCancel} />)

    await user.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('저장 중에 열어도 포커스를 받고, 저장이 끝날 때까지 입력·추가·Esc를 잠근다', async () => {
    const user = userEvent.setup()
    const onAdd = vi.fn()
    const onCancel = vi.fn()
    const props = { ...base, values: [], onAdd, onCancel }
    const { rerender } = render(<SuggestionListEditor {...props} disabled />)
    const input = screen.getByLabelText('기관 이름')
    expect(input).toHaveFocus()

    await user.keyboard('토스{Enter}{Escape}')
    expect(input).toHaveValue('')
    expect(onAdd).not.toHaveBeenCalled()
    expect(onCancel).not.toHaveBeenCalled()

    rerender(<SuggestionListEditor {...props} />)
    await user.keyboard('토스{Enter}')
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('토스')
  })

  it.each([
    ['Enter', async (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Enter}')],
    ['버튼', async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: '추가' }))],
  ])('%s 제출로 추가한 저장이 거절되면 바로 고치거나 Esc로 닫을 수 있다', async (_name, submit) => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    const props = { ...base, values: [], onCancel }
    const { rerender } = render(<SuggestionListEditor {...props} />)
    await user.type(screen.getByLabelText('기관 이름'), '토스')
    await submit(user)
    rerender(<SuggestionListEditor {...props} disabled />)
    rerender(<SuggestionListEditor {...props} />)

    await user.keyboard('증권')
    expect(screen.getByLabelText('기관 이름')).toHaveValue('토스증권')
    await user.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('삭제를 저장하는 동안 누른 버튼이 포커스를 지키고 다시 눌러도 요청하지 않는다', async () => {
    const user = userEvent.setup()
    const onDelete = vi.fn()
    const props = { ...base, adding: false, onDelete, values: ['토스증권', '카카오뱅크'] }
    const { rerender } = render(<SuggestionListEditor {...props} />)
    const remove = screen.getByLabelText('토스증권 삭제')
    await user.click(remove)
    rerender(<SuggestionListEditor {...props} disabled />)

    expect(remove).toHaveFocus()
    expect(remove).toHaveAttribute('aria-disabled', 'true')
    await user.keyboard('{Enter}')
    await user.click(remove)
    expect(onDelete).toHaveBeenCalledExactlyOnceWith('토스증권')
  })

  it('지운 값이 사라지면 포커스를 목록으로 옮기고, 그새 다른 곳으로 옮겼으면 그대로 둔다', async () => {
    const user = userEvent.setup()
    const props = { ...base, adding: false }
    const view = (values: string[]) => <><SuggestionListEditor {...props} values={values} /><input aria-label="다른 칸" /></>
    const { rerender } = render(view(['가', '나', '다']))

    await user.click(screen.getByLabelText('가 삭제'))
    rerender(view(['나', '다']))
    expect(screen.getByRole('list', { name: '기관 목록' })).toHaveFocus()

    await user.click(screen.getByLabelText('나 삭제'))
    await user.click(screen.getByLabelText('다른 칸'))
    rerender(view(['다']))
    expect(screen.getByLabelText('다른 칸')).toHaveFocus()
  })

  it('입력 칸은 글자 수 상한을 둔다', () => {
    render(<SuggestionListEditor {...base} values={[]} />)
    expect(screen.getByLabelText('기관 이름')).toHaveAttribute('maxlength', '30')
  })

  it('값이 없으면 안내 문구를 보여준다', () => {
    render(<SuggestionListEditor {...base} values={[]} />)
    expect(screen.getByText('등록된 값이 없습니다.')).toBeInTheDocument()
  })
})
