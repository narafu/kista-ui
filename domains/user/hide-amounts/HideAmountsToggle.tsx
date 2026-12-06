'use client'

import { Switch } from '@/components/ui/switch'
import { useAmountHiddenPreference } from '@shared/lib/hooks/use-amount-hidden'

// 환경설정 섹션 안의 행 — 알림 토글 행(SettingsPageContent)과 같은 레이아웃
export function HideAmountsToggle() {
  const { hidden, setAmountHidden } = useAmountHiddenPreference()

  return (
    <div className="flex items-center gap-[14px] py-3 border-t border-border">
      <div className="flex-1">
        <div className="text-sm font-bold">금액 감추기</div>
        <div className="text-sm text-muted-foreground mt-0.5">
          가계부·계좌·전략·통계 금액을 ●로 가림, 누르면 그 금액만 표시
        </div>
      </div>
      <Switch checked={hidden === true} onCheckedChange={setAmountHidden} aria-label="금액 감추기" />
    </div>
  )
}
