import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MetaProvider } from '@domains/meta/providers/MetaProvider'
import { CycleSeedSection } from './CycleSeedSection'
import { testMeta } from '@domains/meta/__fixtures__/testMeta'

describe('CycleSeedSection', () => {
  it('marks only the selected seed mode as selected', () => {
    render(
      <MetaProvider meta={testMeta}>
      <CycleSeedSection
        autoStart
        setAutoStart={vi.fn()}
        seedMode="MAX"
        setSeedMode={vi.fn()}
        loading={false}
      />
      </MetaProvider>,
    )

    expect(screen.getByRole('button', { name: /투자금 MAX/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /투자금 유지/ })).toHaveAttribute('aria-pressed', 'false')
  })
})
