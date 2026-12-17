'use client'

import { useEffect } from 'react'
import { useTheme } from 'next-themes'
import { THEME_COLOR } from '@shared/lib/themeColor'

// layout의 themeColor는 media(prefers-color-scheme)로 OS 설정만 따른다 — 앱에서 테마를 직접 고르면 상단 바 색이 어긋난다.
// 고른 테마(resolvedTheme)로 두 meta의 content를 같은 색으로 덮는다. 첫 페인트는 여전히 OS 기준이라 잠깐 어긋날 수 있다
export function ThemeColorSync() {
  const { resolvedTheme } = useTheme()
  useEffect(() => {
    if (resolvedTheme !== 'light' && resolvedTheme !== 'dark') return
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      meta.setAttribute('content', THEME_COLOR[resolvedTheme])
    }
  }, [resolvedTheme])
  return null
}
