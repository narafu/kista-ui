/**
 * 주간 달력이 첫 화면에 그리는 3주(지난주~다음 주)의 조회 범위. 페이지가 같은 키로 미리 받는다.
 * 하나라도 빠지면 그 값이 화면이 뜬 뒤에 붙어 아래 내용이 밀린다
 */
export function calendarWindow(weekStartDate: string) {
  const day = (offset: number) => {
    const d = new Date(`${weekStartDate}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + offset)
    return d.toISOString().slice(0, 10)
  }
  const from = day(-7)
  const to = day(13)
  const months = [...new Set([from, weekStartDate, day(6), to].map((d) => d.slice(0, 7)))]
    .map((ym) => ({ year: Number(ym.slice(0, 4)), month: Number(ym.slice(5)) }))
  return { from, to, months }
}
