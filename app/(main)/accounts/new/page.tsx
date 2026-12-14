import type { Metadata } from 'next'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { CreateAccountStepper } from '@domains/account/create-account/CreateAccountStepper'

export const metadata: Metadata = {
  title: '계좌 등록',
  description: '증권사 계좌를 연결합니다',
}

export default function NewAccountPage() {
  return (
    <div className="max-w-lg mx-auto">
      <PageHeader eyebrow="계좌 목록" eyebrowHref="/accounts" title="계좌 등록" />
      <CreateAccountStepper />
    </div>
  )
}
