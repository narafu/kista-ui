import { HideAmountsToggle } from '@domains/user/hide-amounts/HideAmountsToggle'
import { ThemeCards } from '@domains/user/theme-select/ThemeCards'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Surface } from '@shared/ui/Surface'

export function PreferencesSection() {
  return (
    <Surface as="section" id="preferences">
      <SectionTitle className="mb-0.5">환경설정</SectionTitle>
      <div className="text-sm text-muted-foreground mb-4">테마와 금액 표시를 설정합니다.</div>
      <div className="text-sm font-semibold text-muted-foreground mb-2">테마</div>
      <ThemeCards />
      <div className="mt-4 border-t border-border"><HideAmountsToggle /></div>
    </Surface>
  )
}
