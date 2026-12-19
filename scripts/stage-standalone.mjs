// standalone 빌드를 로컬에서 띄울 수 있게 정적 파일을 넣는다 — Dockerfile이 이미지에서 하는 복사와 같다(public, .next/static)
import { cpSync, existsSync } from 'node:fs'

if (!existsSync('.next/standalone/server.js')) {
  console.error('.next/standalone이 없다 — 먼저 npm run build')
  process.exit(1)
}
cpSync('public', '.next/standalone/public', { recursive: true, force: true })
cpSync('.next/static', '.next/standalone/.next/static', { recursive: true, force: true })
