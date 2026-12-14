#!/usr/bin/env bats
# Dockerfile 베이스 이미지 고정 — 태그만 두면 같은 커밋도 빌드 시점마다 다른 이미지가 들어간다

F="$BATS_TEST_DIRNAME/../../Dockerfile"

@test "모든 FROM이 태그@sha256 digest로 고정되고 단계끼리 같은 이미지다" {
  froms=$(grep -E '^FROM ' "$F" | awk '{print $2}')
  [ "$(wc -l <<<"$froms")" -ge 1 ]
  while read -r img; do
    [[ "$img" =~ ^[a-z0-9./-]+:[A-Za-z0-9._-]+@sha256:[0-9a-f]{64}$ ]] || { echo "고정 안 됨: $img"; false; }
  done <<<"$froms"
  [ "$(sort -u <<<"$froms" | wc -l)" -eq 1 ]
}
