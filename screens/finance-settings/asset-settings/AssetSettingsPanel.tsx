import Link from 'next/link'
import { Plus } from 'lucide-react'
import { CategoryManager } from '@domains/finance/manage-categories/CategoryManager'
import { AccountManager } from '@domains/finance/manage-accounts/AccountManager'
import { StrategySuggestionManager } from '@domains/finance/manage-strategy-suggestions/StrategySuggestionManager'
import { GroupManager } from '@domains/finance/manage-group/GroupManager'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@shared/lib/utils'

// 자산 탭의 5번째 세그먼트("설정")를 조립 — SettingsPageContent와 동일하게
// 가계부 설정 컴포넌트(domains/finance/manage-*)를 Surface 카드로 묶어 나열한다. 카테고리·계좌는 서로 다른 리소스라
// AccountManager가 자체 카드(bg-card 배경)를 갖고 있어 이 컴포넌트가 다시 Surface로
// 감싸지 않는다 — CategoryManager/GroupManager는 카드 배경이 없어 Surface로 감싼다.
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
    <div className="flex flex-col gap-[18px]">
      <nav aria-label="가계부 설정 구역" className="flex flex-wrap gap-2">
        {SECTION_LINKS.map(({ id, label }) => (
          <a key={id} href={`#${id}`} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}>
            {label}
          </a>
        ))}
      </nav>

      <Surface as="section" className="flex items-center justify-between gap-4">
        <div>
          <SectionTitle className="mb-0.5">일괄 등록</SectionTitle>
          <div className="text-sm text-muted-foreground">지난달 자산·수입·소비·저축 기록을 이번 달로 한 번에 등록합니다.</div>
        </div>
        <Link
          href="/finance/bulk-register"
          className={cn(buttonVariants({ variant: 'brand-soft', size: 'sm' }), 'gap-1.5')}
        >
          <Plus className="size-3.5" />
          일괄 등록
        </Link>
      </Surface>

      <Surface as="section" id="finance-settings-categories" className="scroll-mt-4">
        <SectionTitle className="mb-0.5">카테고리</SectionTitle>
        <div className="text-sm text-muted-foreground mb-[18px]">자산·수입·소비·저축 카테고리를 관리합니다.</div>
        <CategoryManager />
      </Surface>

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
