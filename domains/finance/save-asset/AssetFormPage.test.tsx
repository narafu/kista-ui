import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRouter } from 'next/navigation'
import { describe, expect, it, vi } from 'vitest'
import { renderApp } from '@testing/renderApp'
import { AssetFilterProvider, useAssetFilters } from '@domains/finance/ui/AssetFilterProvider'
import type { AssetFormMode } from './AssetForm'
import { AssetFormPage } from './AssetFormPage'

vi.mock('./AssetForm', () => ({
  AssetForm: ({ onSuccess, onCancel }: { onSuccess: () => void; onCancel: () => void }) => (
    <>
      <button type="button" onClick={onSuccess}>저장</button>
      <button type="button" onClick={onCancel}>취소</button>
    </>
  ),
}))

function MemoFilter() {
  const { filters, setFilters } = useAssetFilters()
  return <button type="button" onClick={() => setFilters({ memoQuery: '연금' })}>{`필터:${filters.memoQuery}`}</button>
}

describe('AssetFormPage 저장 뒤 자산 목록 필터', () => {
  it.each<[AssetFormMode, string, string]>([
    ['create', '저장', '필터:'],
    ['duplicate', '저장', '필터:'],
    ['duplicate', '취소', '필터:연금'],
    ['edit', '저장', '필터:연금'],
  ])('%s에서 %s → "%s"', async (mode, action, expected) => {
    const user = userEvent.setup()
    renderApp(<AssetFilterProvider><MemoFilter /><AssetFormPage mode={mode} /></AssetFilterProvider>)
    await user.click(screen.getByRole('button', { name: '필터:' }))
    await user.click(screen.getByRole('button', { name: action }))
    expect(screen.getByRole('button', { name: expected })).toBeInTheDocument()
    expect(useRouter().push).toHaveBeenCalledWith('/finance')
  })
})
