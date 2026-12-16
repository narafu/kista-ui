import { Suspense } from 'react'
import type { Metadata } from 'next'
import { getMetaBundle } from '@domains/meta/api'
import { LoginPageContent } from '@screens/login/LoginPageContent'

export const metadata: Metadata = {
  title: '로그인',
}

// (auth) 그룹엔 MetaProvider가 없어 서버에서 meta를 받아 넘긴다. 조회 실패는 승인 안내를 숨긴다(필요하다고 단정하지 않는다)
export default async function LoginPage() {
  const approvalRequired = await getMetaBundle().then((meta) => meta.approvalRequired, () => false)
  return (
    <Suspense>
      <LoginPageContent approvalRequired={approvalRequired} />
    </Suspense>
  )
}
