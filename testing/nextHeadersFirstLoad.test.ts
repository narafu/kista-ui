import { describe, expect, it, vi } from 'vitest'
import { setRequestCookies, setRequestHeaders } from './nextHeaders'

// 회귀: vi.resetModules() 뒤 next/headers를 처음 불러와도 테스트가 넣은 요청 쿠키·헤더가 읽힌다.
// vi.mock 팩토리가 대역을 동적으로 불러오면 resetModules 뒤 새 인스턴스를 만들어 값이 사라진다.
// 이 파일은 next/headers를 정적으로 import하지 않는다(정적 import가 있으면 팩토리가 먼저 돌아 재현되지 않는다)
describe('next/headers 전역 대역 첫 로딩', () => {
  it('resetModules 뒤 처음 불러온 next/headers가 넣어 둔 쿠키·헤더를 읽는다', async () => {
    vi.resetModules()
    setRequestCookies({ 'kista-token': 'y' })
    setRequestHeaders({ a: 'b' })

    const { cookies, headers } = await import('next/headers')

    expect((await cookies()).get('kista-token')?.value).toBe('y')
    expect((await headers()).get('a')).toBe('b')
  })
})
