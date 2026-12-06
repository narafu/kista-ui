import type { Metadata } from 'next'
import { BacktestPageContent } from '@screens/stats-backtest/backtest/BacktestPageContent'

export const metadata: Metadata = {
  title: '백테스트',
}

export default function BacktestPage() {
  return <BacktestPageContent />
}
