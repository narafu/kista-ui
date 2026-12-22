import type { ReactNode } from 'react'

interface Props {
  title: string
  description: string
  /** 오른쪽 조작(스위치 등) */
  children: ReactNode
}

/** 설정 화면의 한 줄 — 이름·설명과 오른쪽 스위치. 구분선은 묶는 쪽이 긋는다 */
export function SettingRow({ title, description, children }: Props) {
  return (
    <div className="flex items-center gap-3 py-3">
      <div className="flex-1">
        <div className="text-sm font-bold">{title}</div>
        <div className="mt-0.5 text-sm text-muted-foreground">{description}</div>
      </div>
      {children}
    </div>
  )
}
