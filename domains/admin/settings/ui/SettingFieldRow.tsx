import type { ReactNode } from 'react'

/** 운영 설정의 한 줄 — 왼쪽 이름(과 스위치), 오른쪽 값. 이름 줄 높이는 값 칸(PC 36px·모바일 40px)에 맞춘다. */
export function SettingFieldRow({ label, action, children }: { label: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-2 py-3 sm:grid-cols-[minmax(140px,1fr)_minmax(220px,1.5fr)] sm:items-start">
      <div className="flex min-h-10 items-center justify-between gap-3 sm:pr-4 lg:min-h-9">
        <span className="text-sm font-medium">{label}</span>
        {action}
      </div>
      {children}
    </div>
  )
}
