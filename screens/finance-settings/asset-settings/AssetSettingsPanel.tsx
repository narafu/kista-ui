import Link from 'next/link'
import { Plus } from 'lucide-react'
import { CategoryManager } from '@domains/finance/manage-categories/CategoryManager'
import { AccountManager } from '@domains/finance/manage-accounts/AccountManager'
import { StrategySuggestionManager } from '@domains/finance/manage-strategy-suggestions/StrategySuggestionManager'
import { SettingsSectionHeader } from '@domains/finance/ui/SettingsSectionHeader'
import { GroupManager } from '@domains/finance/manage-group/GroupManager'
import { Surface } from '@shared/ui/Surface'
import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@shared/lib/utils'

// 자산 탭의 5번째 세그먼트("설정")를 조립 — SettingsPageContent와 동일하게
// 가계부 설정 컴포넌트(domains/finance/manage-*)를 나열한다. 각 매니저가 자기 Surface 카드와 머리(SettingsSectionHeader)를
// 갖고 있어 여기서 다시 감싸지 않는다 — 여기 div는 구역 바로가기의 앵커다.
// StrategySuggestionManager는 유저별 설정(구 admin/settings 폼의 전역 설정을 2026-08 이관)이라
// ADMIN 게이트 없이 모든 로그인 유저에게 노출된다.
// 예산 관리는 수입/소비/저축 탭 상단 "예산 관리" 링크(/finance/budgets/[type] 라우트)로 이관됐다(2026-08, 라우트 전환 2026-10).
// 설정 구역이 한 페이지에 길게 이어져 원하는 구역까지 스크롤이 길다 — 맨 위에 구역 바로가기를 둔다
const SECTION_LINKS = [
  { id: 'finance-settings-categories', label: '카테고리' },
  { id: 'finance-settings-accounts', label: '가계부 계좌' },
  { id: 'finance-settings-strategies', label: '운용전략' },
  { id: 'finance-settings-group', label: '그룹' },
] as const

export function AssetSettingsPanel() {
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="가계부 설정 구역" className="flex flex-wrap gap-2">
        {SECTION_LINKS.map(({ id, label }) => (
          <a key={id} href={`#${id}`} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}>
            {label}
          </a>
        ))}
      </nav>

      <Surface as="section">
        <SettingsSectionHeader
          title="일괄 등록"
          description="지난달 자산·수입·소비·저축 기록을 이번 달로 한 번에 등록합니다."
          action={
            <Link href="/finance/bulk-register" className={cn(buttonVariants({ variant: 'brand-soft', size: 'sm' }), 'gap-1.5')}>
              <Plus className="size-3.5" />
              일괄 등록
            </Link>
          }
        />
      </Surface>

      <div id="finance-settings-categories" className="scroll-mt-4">
        <CategoryManager />
      </div>

      <div id="finance-settings-accounts" className="scroll-mt-4">
        <AccountManager />
      </div>

      <div id="finance-settings-strategies" className="scroll-mt-4">
        <StrategySuggestionManager />
      </div>

      <div id="finance-settings-group" className="scroll-mt-4">
        <GroupManager />
      </div>
    </div>
  )
}
