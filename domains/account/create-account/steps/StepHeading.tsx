import type { ReactNode, Ref } from 'react'

export type StepHeadingRef = Ref<HTMLHeadingElement>

interface Props {
  headingRef?: StepHeadingRef
  title: string
  children: ReactNode
}

// 단계 제목과 설명. 단계가 바뀌면 CreateAccountStepper가 이 제목으로 포커스를 옮긴다 —
// 누른 버튼이 사라져 포커스가 body로 빠지면 키보드·낭독기 사용자가 새 단계의 시작을 잃는다
export function StepHeading({ headingRef, title, children }: Props) {
  return (
    <div>
      <h2 ref={headingRef} tabIndex={-1} className="mb-1 text-lg font-bold outline-none">{title}</h2>
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  )
}
