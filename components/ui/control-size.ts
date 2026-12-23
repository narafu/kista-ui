// 입력칸·선택 상자 높이 SSOT — 호출부는 h-*를 적지 않고 size로 고른다.
// form: 폼 칸(44px), compact: 목록 위 필터·표 안 칸(PC 36px, 모바일은 터치 영역 40px)
export const CONTROL_SIZE_CLASS = {
  form: "h-11",
  compact: "h-9 max-lg:min-h-10",
} as const

export type ControlSize = keyof typeof CONTROL_SIZE_CLASS
