import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { AssetFormPage } from '@domains/finance/save-asset/AssetFormPage'
import { loadAssetSnapshotById } from '@domains/finance/save-asset/model/loadAssetFormContext'
import { getAuthToken } from '@shared/lib/auth/token'

interface Props {
  searchParams: Promise<{ duplicateFrom?: string; month?: string }>
}

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/

export const metadata: Metadata = {
  title: '자산 기록 등록',
  description: '자산·부채 기록을 등록합니다',
}

export default async function NewAssetPage({ searchParams }: Props) {
  const [{ duplicateFrom, month }, token] = await Promise.all([searchParams, getAuthToken()])

  if (!token) {
    return notFound()
  }

  // 복제 대상 조회 실패는 등록 자체를 막지 않는다 — 빈 등록 폼으로 그레이스풀 폴백한다
  const validMonth = month && MONTH_PATTERN.test(month) ? month : undefined
  const initial = duplicateFrom && validMonth ? await loadAssetSnapshotById(duplicateFrom, validMonth, token).catch(() => null) : null

  return (
    <div className="max-w-lg mx-auto">
      <PageHeader eyebrow="자산" eyebrowHref="/finance" title={initial ? '자산 기록 복제' : '자산 기록 등록'} description="기준일·카테고리·금액 등 자산 기록 입력" />
      <AssetFormPage mode={initial ? 'duplicate' : 'create'} initial={initial ?? undefined} />
    </div>
  )
}
