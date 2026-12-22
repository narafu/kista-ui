import { CircleAlert } from 'lucide-react'

// 가입 승인 필수(meta.approvalRequired)일 때만 LoginPageContent가 렌더한다
export function ApprovalNotice() {
  return (
    <div className="mb-5 flex items-center justify-center gap-2 rounded-[10px] border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-center text-sm font-medium text-rose-700">
      <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
      가입 후 관리자 승인이 필요합니다.
    </div>
  )
}
