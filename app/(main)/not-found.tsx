import { ErrorDisplay } from '@screens/error/ErrorDisplay'

// 앱 셸 안의 notFound() — 루트 not-found는 전체 화면용이라 <main>과 로고가 겹친다
export default function MainNotFound() {
  return <ErrorDisplay code={404} standalone={false} />
}
