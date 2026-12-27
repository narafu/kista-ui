'use client'

import { useRouter } from 'next/navigation'
import { EMPTY_ASSET_FILTERS, useAssetFilters } from '@domains/finance/ui/AssetFilterProvider'
import { AssetForm } from './AssetForm'
import type { AssetFormMode } from './AssetForm'
import type { AssetSnapshot } from '@domains/finance/model/types'

interface Props {
  mode: AssetFormMode
  initial?: AssetSnapshot
}

export function AssetFormPage({ mode, initial }: Props) {
  const router = useRouter()
  const { setFilters } = useAssetFilters()
  const handleDone = () => router.push('/finance')
  const handleSaved = () => {
    // 걸어 둔 필터에 새 기록이 가려 저장되지 않은 것처럼 보이지 않게 비운다(복제도 새 기록이다). 수정은 보던 목록으로 돌아간다
    if (mode !== 'edit') setFilters(EMPTY_ASSET_FILTERS)
    handleDone()
  }

  return (
    <AssetForm mode={mode} initial={initial} onSuccess={handleSaved} onCancel={handleDone} />
  )
}
