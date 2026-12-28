import dynamic from 'next/dynamic'
import { render, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { chartLoader } from './chartLoader'

it('차트 코드를 받지 못하면 화면은 두고 차트 자리에만 안내를 그린다', async () => {
  mockApi({ 'POST /api/client-errors': undefined })
  const Chart = dynamic(chartLoader(() => Promise.reject(new Error('chunk'))), { ssr: false })
  render(<section><h2>월별 추이</h2><Chart /></section>)
  expect(await screen.findByRole('alert')).toHaveTextContent('차트를 불러오지 못했습니다.')
  expect(screen.getByRole('heading', { name: '월별 추이' })).toBeInTheDocument()
})

it('받지 못한 오류를 오류 로그로 보낸다', async () => {
  const { requests } = mockApi({ 'POST /api/client-errors': undefined })
  await chartLoader(() => Promise.reject(new TypeError('chunk')))()
  await waitFor(() => expect(requests).toHaveLength(1))
  expect(requests[0].body).toMatchObject({ errorType: 'TypeError', message: 'chunk', context: { source: 'chart' } })
})

it('차트 코드를 받으면 그 차트를 그린다', async () => {
  const Chart = dynamic(chartLoader(async () => ({ title }: { title: string }) => <p>{title}</p>), { ssr: false })
  render(<Chart title="추이" />)
  expect(await screen.findByText('추이')).toBeInTheDocument()
})
