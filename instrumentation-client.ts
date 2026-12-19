import { config } from 'zod/v4/core'

// hydration과 스키마 모듈보다 먼저 실행된다. zod는 객체 스키마를 만들 때 `new Function('')`으로 eval 가능 여부를 시험하는데,
// 실패를 삼켜도 CSP 위반(script-src eval)으로 잡혀 화면 로드마다 오류 로그가 쌓인다 — 시험과 JIT를 끈다
config({ jitless: true })
