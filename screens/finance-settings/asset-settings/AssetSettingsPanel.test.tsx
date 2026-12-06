import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { AssetSettingsPanel } from './AssetSettingsPanel'

vi.mock('@domains/finance/manage-categories', () => ({ CategoryManager: () => null }))
vi.mock('@domains/finance/manage-accounts', () => ({ AccountManager: () => null }))
vi.mock('@domains/finance/manage-strategy-suggestions', () => ({ StrategySuggestionManager: () => null }))
vi.mock('@domains/finance/manage-group', () => ({ GroupManager: () => null }))

describe('AssetSettingsPanel', () => {
  it('최상단에 일괄 등록 버튼이 /finance/bulk-register 로 연결된다', () => {
    render(<AssetSettingsPanel />)
    const link = screen.getByRole('link', { name: '일괄 등록' })
    expect(link).toHaveAttribute('href', '/finance/bulk-register')
  })
})
