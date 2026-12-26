import { render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FcmAutoRegister } from './FcmAutoRegister'

const { ensurePushRegistered, hasPushPermission, toastMock } = vi.hoisted(() => ({
  hasPushPermission: vi.fn(),
  ensurePushRegistered: vi.fn(),
  toastMock: { info: vi.fn(), warning: vi.fn(), success: vi.fn(), error: vi.fn(), dismiss: vi.fn() },
}))
vi.mock('sonner', () => ({ toast: toastMock }))
vi.mock('../api', () => ({
  ensurePushRegistered: (...args: unknown[]) => ensurePushRegistered(...args),
  hasPushPermission: () => hasPushPermission(),
  pushFailureMessage: (result: string) => `msg:${result}`,
}))

describe('FcmAutoRegister', () => {
  beforeEach(() => {
    ensurePushRegistered.mockReset().mockResolvedValue('registered')
    hasPushPermission.mockReset().mockReturnValue(false)
    localStorage.clear()
  })
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('마운트되면 권한 팝업 없이(prompt=false) 등록을 시도하고, 성공하면 안내하지 않는다', async () => {
    render(<FcmAutoRegister />)
    expect(ensurePushRegistered).toHaveBeenCalledWith({ prompt: false })
    await Promise.resolve()
    expect(toastMock.info).not.toHaveBeenCalled()
    expect(toastMock.warning).not.toHaveBeenCalled()
  })

  it('등록되면 onRegistered를 부르고, 실패하면 부르지 않는다', async () => {
    const onRegistered = vi.fn()
    const { unmount } = render(<FcmAutoRegister onRegistered={onRegistered} />)
    await waitFor(() => expect(onRegistered).toHaveBeenCalledTimes(1))
    unmount()
    ensurePushRegistered.mockResolvedValue('denied')
    render(<FcmAutoRegister onRegistered={onRegistered} />)
    await waitFor(() => expect(toastMock.warning).toHaveBeenCalled())
    expect(onRegistered).toHaveBeenCalledTimes(1)
  })

  it('onRegistered가 렌더마다 새 함수여도 한 번만 등록한다', () => {
    const { rerender } = render(<FcmAutoRegister onRegistered={() => {}} />)
    rerender(<FcmAutoRegister onRegistered={() => {}} />)
    expect(ensurePushRegistered).toHaveBeenCalledTimes(1)
  })

  it('등록이 reject돼도 예외가 새지 않는다', async () => {
    ensurePushRegistered.mockRejectedValueOnce(new Error('x'))
    render(<FcmAutoRegister />)
    await Promise.resolve()
  })

  it('권한 미결정이면 켜기 버튼 토스트를 띄우고, 버튼은 prompt=true로 등록한다', async () => {
    ensurePushRegistered.mockResolvedValueOnce('needs-prompt').mockResolvedValueOnce('registered')
    const onRegistered = vi.fn()
    render(<FcmAutoRegister onRegistered={onRegistered} />)
    await waitFor(() => expect(toastMock.info).toHaveBeenCalled())
    const options = toastMock.info.mock.calls[0][1]
    options.action.onClick()
    expect(ensurePushRegistered).toHaveBeenLastCalledWith({ prompt: true })
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('푸시 알림을 등록했습니다'))
    expect(onRegistered).toHaveBeenCalledTimes(1)
  })

  it.each(['denied', 'unsupported'])('%s면 사유 문구로 경고한다', async (result) => {
    ensurePushRegistered.mockResolvedValueOnce(result)
    render(<FcmAutoRegister />)
    await waitFor(() => expect(toastMock.warning).toHaveBeenCalled())
    expect(toastMock.warning.mock.calls[0][1].description).toBe(`msg:${result}`)
  })

  it('언마운트(푸시 끔)되면 안내를 거두고 숨김 기간을 두지 않는다', async () => {
    ensurePushRegistered.mockResolvedValue('denied')
    const { unmount } = render(<FcmAutoRegister />)
    await waitFor(() => expect(toastMock.warning).toHaveBeenCalledTimes(1))
    unmount()
    expect(toastMock.dismiss).toHaveBeenCalledWith('fcm-auto-register')
    toastMock.warning.mock.calls[0][1].onDismiss()
    render(<FcmAutoRegister />)
    await waitFor(() => expect(toastMock.warning).toHaveBeenCalledTimes(2))
  })

  it('설정에서 이 기기를 등록해 안내를 거두면 숨김 기간을 두지 않는다', async () => {
    ensurePushRegistered.mockResolvedValue('needs-prompt')
    const { unmount } = render(<FcmAutoRegister />)
    await waitFor(() => expect(toastMock.info).toHaveBeenCalledTimes(1))
    hasPushPermission.mockReturnValue(true)
    toastMock.info.mock.calls[0][1].onDismiss() // sonner는 toast.dismiss()로 닫아도 부른다
    unmount()
    render(<FcmAutoRegister />)
    await waitFor(() => expect(toastMock.info).toHaveBeenCalledTimes(2))
  })

  it('켜기 버튼의 등록이 throw해도 실패 토스트를 띄운다', async () => {
    ensurePushRegistered.mockResolvedValueOnce('needs-prompt').mockRejectedValueOnce(new Error('x'))
    render(<FcmAutoRegister />)
    await waitFor(() => expect(toastMock.info).toHaveBeenCalled())
    toastMock.info.mock.calls[0][1].action.onClick()
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith('msg:token-failed'))
  })

  it('토큰 발급 실패는 다음 진입에서 다시 시도하므로 안내하지 않는다', async () => {
    ensurePushRegistered.mockResolvedValueOnce('token-failed')
    render(<FcmAutoRegister />)
    await Promise.resolve()
    await Promise.resolve()
    expect(toastMock.warning).not.toHaveBeenCalled()
  })

  it('안내를 닫으면 7일 동안 다시 띄우지 않는다', async () => {
    ensurePushRegistered.mockResolvedValue('denied')
    const { unmount } = render(<FcmAutoRegister />)
    await waitFor(() => expect(toastMock.warning).toHaveBeenCalledTimes(1))
    toastMock.warning.mock.calls[0][1].onDismiss()
    unmount()
    render(<FcmAutoRegister />)
    await waitFor(() => expect(ensurePushRegistered).toHaveBeenCalledTimes(2))
    await Promise.resolve()
    expect(toastMock.warning).toHaveBeenCalledTimes(1)
  })
})
