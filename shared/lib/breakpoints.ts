// Tailwind 분기점(`sm`·`lg`·`xl`)과 같은 값 — CSS로 못 하는 JS 분기(차트 props·측정)에서만 쓴다. 나머지는 클래스로 분기한다.
export const SM_PX = 640
export const LG_PX = 1024
export const XL_PX = 1280

/** `lg` 미만 */
export const BELOW_LG_QUERY = `(max-width: ${LG_PX - 1}px)`
/** `xl` 이상 */
export const XL_UP_QUERY = `(min-width: ${XL_PX}px)`
