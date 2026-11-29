'use client'

import { useRouter } from 'next/navigation'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

const SIZES = ['10', '30', '50', '100']

interface Props {
  value: string
  /** 제공 시 직접 호출 (클라이언트 사이드). 미제공 시 URL의 sizeParamKey를 갱신. */
  onChange?: (size: string) => void
  sizeParamKey?: string
}

export function PageSizeSelector({ value, onChange, sizeParamKey = 'size' }: Props) {
  const router = useRouter()

  const handleChange = (size: string | null) => {
    if (!size) return
    if (onChange) {
      onChange(size)
      return
    }
    const params = new URLSearchParams(window.location.search)
    params.set(sizeParamKey, size)
    router.push(`?${params.toString()}`)
  }

  return (
    <Select value={value} onValueChange={handleChange}>
      <SelectTrigger aria-label="페이지당 표시 개수" className="w-24 h-8 text-sm">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {SIZES.map((s) => (
          <SelectItem key={s} value={s}>{s}개</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
