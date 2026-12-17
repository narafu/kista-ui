'use client'

import { useSyncExternalStore } from 'react'
import { useTheme } from 'next-themes'
import { Sun, Moon } from 'lucide-react'
import { cn } from '@shared/lib/utils'

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, resolvedTheme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false)
  const isDark = mounted && resolvedTheme === 'dark'
  // 스위치는 라이트/다크만 고를 수 있어, 시스템 설정을 따르는 중이면 그 사실을 옆에 적어 둔다(설정 화면에서 되돌릴 수 있음)
  const followsSystem = mounted && theme === 'system'

  // 공용 Switch는 thumb에 아이콘(해·달)을 넣을 자리가 없어 raw button — 의미는 role="switch"로 맞춘다
  return (
    <span className="flex items-center gap-2">
      {followsSystem && <span className="text-xs text-muted-foreground">시스템</span>}
      <button
        type="button"
        role="switch"
        aria-checked={isDark}
        onClick={() => setTheme(isDark ? 'light' : 'dark')}
        aria-label={followsSystem ? '다크 모드 (지금은 시스템 설정을 따름)' : '다크 모드'}
        className={cn(
          'relative flex items-center w-11 h-6 rounded-full border border-border transition-colors cursor-pointer',
          isDark ? 'bg-rose-600' : 'bg-muted',
          className,
        )}
      >
        <span
          className={cn(
            'absolute size-[18px] rounded-full bg-background shadow-sm flex items-center justify-center transition-transform duration-200',
            isDark ? 'translate-x-[22px]' : 'translate-x-[2px]',
          )}
        >
          {isDark
            ? <Moon className="size-2.5 text-rose-600" />
            : <Sun className="size-2.5 text-warn" />
          }
        </span>
      </button>
    </span>
  )
}
