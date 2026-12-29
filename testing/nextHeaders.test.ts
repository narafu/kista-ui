import { describe, expect, it, vi } from 'vitest'
import { cookies } from 'next/headers'
import { setRequestCookies } from './nextHeaders'

// 회귀: vi.resetModules() 뒤에도 vitest.setup.ts의 afterEach가 테스트가 넣은 요청 쿠키를 비운다.
// setup이 대역을 동적으로 다시 불러오면 resetModules로 생긴 새 인스턴스만 비우고, 값을 넣은 원래 인스턴스는 남는다.
// 세 테스트는 순서대로 돈다(앞 테스트가 넣은 값이 뒤 테스트로 새지 않는지 본다)
describe('next/headers 전역 대역', () => {
  it('resetModules 뒤 넣은 쿠키를 다시 불러온 next/headers에서 읽는다', async () => {
    vi.resetModules()
    setRequestCookies({ 'kista-token': 'y' })

    const reloaded = await import('next/headers')

    expect((await reloaded.cookies()).get('kista-token')?.value).toBe('y')
  })

  it('앞 테스트의 쿠키가 처음 불러온 next/headers에 남지 않는다', async () => {
    expect((await cookies()).getAll()).toEqual([])
  })

  it('앞 테스트의 쿠키가 다시 불러온 next/headers에도 남지 않는다', async () => {
    const reloaded = await import('next/headers')

    expect((await reloaded.cookies()).getAll()).toEqual([])
  })
})
