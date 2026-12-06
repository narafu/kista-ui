import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FcmAutoRegister } from './FcmAutoRegister'

const ensurePushRegistered = vi.fn().mockResolvedValue('registered')
vi.mock('../api', () => ({
  ensurePushRegistered: (...args: unknown[]) => ensurePushRegistered(...args),
}))

describe('FcmAutoRegister', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('FCM/ALL 채널이면 권한 팝업 없이(prompt=false) 등록을 시도한다', () => {
    render(<FcmAutoRegister notificationChannel="FCM" />)
    expect(ensurePushRegistered).toHaveBeenCalledWith({ prompt: false })
  })

  it('텔레그램 채널이면 등록하지 않는다', () => {
    render(<FcmAutoRegister notificationChannel="TELEGRAM" />)
    expect(ensurePushRegistered).not.toHaveBeenCalled()
  })

  it('등록이 reject돼도 예외가 새지 않는다', async () => {
    ensurePushRegistered.mockRejectedValueOnce(new Error('x'))
    render(<FcmAutoRegister notificationChannel="ALL" />)
    await Promise.resolve()
  })
})
