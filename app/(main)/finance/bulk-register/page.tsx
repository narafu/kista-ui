import type { Metadata } from 'next'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { BulkRegisterForm } from '@screens/finance-bulk-register/BulkRegisterForm'

export const metadata: Metadata = {
  title: '가계부 일괄 등록',
  description: '지난달 자산·수입·소비·저축 기록을 이번 달로 한 번에 등록합니다',
}

export default function BulkRegisterPage() {
  return (
    <div>
      <PageHeader eyebrow="설정" eyebrowHref="/finance/settings" title="일괄 등록" />
      <BulkRegisterForm />
    </div>
  )
}
