import type { ReactNode } from 'react'
import { SectionTitle } from '@shared/ui/SectionTitle'

interface Props {
  title: string
  description: string
  // 오른쪽 위 "추가"류 버튼 — 구역마다 자리가 달라지지 않게 여기에만 둔다
  action?: ReactNode
}

/** 가계부 설정 구역의 머리 — 제목·설명은 왼쪽, 구역의 대표 버튼은 오른쪽 위. */
export function SettingsSectionHeader({ title, description, action }: Props) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <SectionTitle className="mb-0.5">{title}</SectionTitle>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  )
}
