'use client'

import { useEffect } from 'react'
import { useTheme } from 'next-themes'
import { THEME_COLOR } from '@shared/lib/themeColor'

// layout의 themeColor는 media(prefers-color-scheme)로 OS 설정만 따른다 — 앱에서 테마를 직접 고르면 상단 바 색이 어긋난다.
// 고른 테마(resolvedTheme)로 두 meta의 content를 같은 색으로 덮는다. 첫 페인트는 여전히 OS 기준이라 잠깐 어긋날 수 있다.
// 화면을 이동하면 Next가 viewport meta를 경로 변경보다 늦게 다시 그려 OS 색으로 되돌리므로, head를 지켜보다 바뀔 때마다 다시 덮는다
const SELECTOR = 'meta[name="theme-color"]'

// theme-color meta를 건드린 변화만 본다 — head의 다른 변화(title·스타일 등)에는 다시 덮지 않는다
function touchesThemeColor(mutation: MutationRecord) {
  if (mutation.type === 'attributes') return mutation.target instanceof Element && mutation.target.matches(SELECTOR)
  return [...mutation.addedNodes].some((node) => node instanceof Element && (node.matches(SELECTOR) || node.querySelector(SELECTOR) !== null))
}

export function ThemeColorSync() {
  const { resolvedTheme } = useTheme()
  useEffect(() => {
    if (resolvedTheme !== 'light' && resolvedTheme !== 'dark') return
    const color = THEME_COLOR[resolvedTheme]
    const apply = () => {
      for (const meta of document.querySelectorAll(SELECTOR)) {
        // 같은 값이면 쓰지 않는다 — 자기 쓰기도 다시 관찰되므로 이 비교가 무한 반복을 막는 유일한 장치다.
        // 다른 스크립트가 다른 색을 계속 쓰면 서로 덮으며 번갈아 바뀐다
        if (meta.getAttribute('content') !== color) meta.setAttribute('content', color)
      }
    }
    apply()
    const observer = new MutationObserver((mutations) => {
      if (mutations.some(touchesThemeColor)) apply()
    })
    observer.observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ['content'] })
    return () => observer.disconnect()
  }, [resolvedTheme])
  return null
}
