'use client'

import { Switch } from '@/components/ui/switch'
import { SettingRow } from '@domains/user/ui/SettingRow'
import { useAmountHiddenPreference } from '@shared/lib/hooks/use-amount-hidden'

export function HideAmountsToggle() {
  const { hidden, setAmountHidden } = useAmountHiddenPreference()

  return (
    <SettingRow title="금액 감추기" description="가계부·계좌·전략·통계 금액을 ●로 가림, 누르면 그 금액만 표시">
      <Switch checked={hidden === true} onCheckedChange={setAmountHidden} aria-label="금액 감추기" />
    </SettingRow>
  )
}
