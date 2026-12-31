/**
 * 누른 버튼이나 쓰던 칸이 결과로 사라지면 포커스가 body로 빠진다 — 그 구역의 제목·목록·여는 버튼으로 옮긴다.
 * 버튼이 사라져 body로 빠졌거나 닫히는 다이얼로그에 남은 경우만 옮긴다. 사용자가 그새 다른 곳으로 옮겼으면 건드리지 않는다
 */
export function focusIfLost(target: HTMLElement | null): void {
  const active = document.activeElement
  if (active === null || active === document.body || active.closest('[role="alertdialog"]')) target?.focus()
}
