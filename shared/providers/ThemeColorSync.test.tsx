import { render } from '@testing-library/react'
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

  it('테마를 아직 모르면(하이드레이션 전) 건드리지 않는다', () => {
    const light = addMeta('(prefers-color-scheme: light)', THEME_COLOR.light)
    resolvedTheme = undefined
    render(<ThemeColorSync />)
    expect(light.content).toBe(THEME_COLOR.light)
  })
})
