import { ErrorDisplay } from '@screens/error'

export default function NotFound() {
  return <ErrorDisplay code={404} standalone={true} />
}
