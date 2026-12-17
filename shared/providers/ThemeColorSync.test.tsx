import { render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { THEME_COLOR } from '@shared/lib/themeColor'
import { ThemeColorSync } from './ThemeColorSync'

let resolvedTheme: string | undefined
vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme }) }))

function addMeta(media: string, content: string) {
  const meta = document.createElement('meta')
  meta.name = 'theme-color'
  meta.media = media
  meta.content = content
  document.head.append(meta)
  return meta
}

describe('ThemeColorSync', () => {
  afterEach(() => {
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.remove()
  })

  it('앱에서 고른 테마 색으로 OS 기준 meta 둘을 모두 덮는다', () => {
    const light = addMeta('(prefers-color-scheme: light)', THEME_COLOR.light)
    const dark = addMeta('(prefers-color-scheme: dark)', THEME_COLOR.dark)

    resolvedTheme = 'dark'
    const { rerender } = render(<ThemeColorSync />)
    expect(light.content).toBe(THEME_COLOR.dark)
    expect(dark.content).toBe(THEME_COLOR.dark)

    resolvedTheme = 'light'
    rerender(<ThemeColorSync />)
    expect(light.content).toBe(THEME_COLOR.light)
    expect(dark.content).toBe(THEME_COLOR.light)
  })

  it('화면 이동으로 meta가 다시 그려지거나 값이 되돌아가도 앱 테마 색을 유지한다', async () => {
    const light = addMeta('(prefers-color-scheme: light)', THEME_COLOR.light)
    resolvedTheme = 'dark'
    render(<ThemeColorSync />)
    expect(light.content).toBe(THEME_COLOR.dark)

    // Next가 기존 meta의 값을 OS 기준으로 되돌린다
    light.setAttribute('content', THEME_COLOR.light)
    await waitFor(() => expect(light.content).toBe(THEME_COLOR.dark))

    // Next가 meta를 지우고 새로 그린다
    light.remove()
    const redrawnLight = addMeta('(prefers-color-scheme: light)', THEME_COLOR.light)
    const redrawnDark = addMeta('(prefers-color-scheme: dark)', THEME_COLOR.dark)
    await waitFor(() => {
      expect(redrawnLight.content).toBe(THEME_COLOR.dark)
      expect(redrawnDark.content).toBe(THEME_COLOR.dark)
    })
  })

  it('theme-color가 아닌 head 변화에는 다시 덮지 않는다', async () => {
    const light = addMeta('(prefers-color-scheme: light)', THEME_COLOR.light)
    resolvedTheme = 'dark'
    render(<ThemeColorSync />)
    // 관찰을 거치지 않고 값만 바꿔 둔 뒤, 다른 meta 추가가 다시 덮게 만드는지 본다
    const other = document.createElement('meta')
    other.name = 'description'
    light.removeAttribute('name')
    light.setAttribute('content', THEME_COLOR.light)
    light.setAttribute('name', 'theme-color')
    await new Promise((resolve) => setTimeout(resolve, 0))
    const before = light.content
    document.head.append(other)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(light.content).toBe(before)
    other.remove()
  })

  it('언마운트하면 더 이상 덮지 않는다', async () => {
    const light = addMeta('(prefers-color-scheme: light)', THEME_COLOR.light)
    resolvedTheme = 'dark'
    const { unmount } = render(<ThemeColorSync />)
    unmount()
    light.setAttribute('content', THEME_COLOR.light)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(light.content).toBe(THEME_COLOR.light)
  })

  it('테마를 아직 모르면(하이드레이션 전) 건드리지 않는다', () => {
    const light = addMeta('(prefers-color-scheme: light)', THEME_COLOR.light)
    resolvedTheme = undefined
    render(<ThemeColorSync />)
    expect(light.content).toBe(THEME_COLOR.light)
  })
})
