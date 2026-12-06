import { ErrorDisplay } from '@screens/error/ErrorDisplay'

export default function NotFound() {
  return <ErrorDisplay code={404} standalone={true} />
}
