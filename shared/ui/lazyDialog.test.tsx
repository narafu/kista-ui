import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import { lazyDialog } from './lazyDialog'

const FormStub = ({ open, title }: { open: boolean; onClose: () => void; title: string }) => (open ? <p>{title}</p> : null)

function setup(load: () => Promise<typeof FormStub>) {
  const [Dialog, usePreload] = lazyDialog(load)
  function Host() {
    const [open, setOpen] = useState(false)
    usePreload()
    return (
      <>
        <button onClick={() => setOpen(true)}>{open ? '열림' : '닫힘'}</button>
        <Dialog open={open} onClose={() => setOpen(false)} title="폼" />
      </>
    )
  }
  render(<Host />)
}

describe('lazyDialog', () => {
  it('미리 받기와 열 때 모두 실패하면 알리고 닫으며, 다시 누르면 새로 받아 연다', async () => {
    const load = vi.fn<() => Promise<typeof FormStub>>()
      .mockRejectedValueOnce(new Error('preload'))
      .mockRejectedValueOnce(new Error('open'))
      .mockResolvedValue(FormStub)
    setup(load)

    await userEvent.click(screen.getByRole('button'))
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1))
    expect(await screen.findByRole('button', { name: '닫힘' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button'))
    expect(await screen.findByText('폼')).toBeInTheDocument()
    expect(toast.error).toHaveBeenCalledTimes(1)
  })

  it('미리 받아 두면 열 때 다시 받지 않는다', async () => {
    const load = vi.fn(async () => FormStub)
    setup(load)
    await userEvent.click(screen.getByRole('button'))
    expect(await screen.findByText('폼')).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(1)
  })
})
