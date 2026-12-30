#!/usr/bin/env bats
# 운영 compose의 권한 불변식 — kista-infra 앱 정책이 나중에 이 설정을 요구한다(kista-infra 전수조사 P8)

C="$BATS_TEST_DIRNAME/../../deploy/server/docker-compose.yml"

body() { grep -vE '^[[:space:]]*#' "$C"; }

@test "kista-ui: cap_drop ALL + no-new-privileges, cap_add·privileged 없음" {
  [ "$(body | grep -c 'cap_drop: \[ALL\]')" -eq 1 ]
  [ "$(body | grep -c -- '- no-new-privileges:true')" -eq 1 ]
  [ "$(body | grep -cE 'cap_add|privileged')" -eq 0 ]
}
