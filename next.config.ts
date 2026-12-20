import type {NextConfig} from "next";

// CSP는 우선 Report-Only로 둔다 — 위반은 브라우저 콘솔에만 남고 막지 않는다. 운영에서 위반이 없음을 확인한 뒤
// Content-Security-Policy로 바꾼다. Next.js 부트스트랩 인라인 스크립트에 nonce가 없어 script-src에 'unsafe-inline'이 남는다.
// 개발 서버는 eval·HMR 웹소켓을 쓰므로 운영 빌드에만 붙인다. 공용 보안 헤더(HSTS 등)는 kista-infra Caddy `(site)` snippet 소유
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  // 서비스 워커가 importScripts로 받는 Firebase compat 스크립트
  "script-src 'self' 'unsafe-inline' https://www.gstatic.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  // FCM 토큰 발급(firebaseinstallations·fcmregistrations)
  "connect-src 'self' https://*.googleapis.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // 응답에 프레임워크 이름(X-Powered-By: Next.js)을 싣지 않는다
  poweredByHeader: false,
  /* 도커 빌드를 위한 standalone 설정 */
  output: "standalone",
  // 이미지는 public/의 작은 로고뿐이라 최적화 서버가 필요 없다. 최적화를 끄고 sharp·libvips(@img)를 standalone에서 빼
  // 컨테이너 이미지를 줄인다. 큰 원격 이미지를 next/image로 쓰게 되면 둘 다 되돌린다
  images: { unoptimized: true },
  outputFileTracingExcludes: { "*": ["node_modules/sharp/**", "node_modules/@img/**"] },
  // 배포 버전 — 빌드와 다른 서버를 만난 탭이 청크 404 대신 전체 새로고침으로 복구한다(로컬은 미설정)
  deploymentId: process.env.DEPLOYMENT_VERSION || undefined,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // `next dev`가 AGENTS.md를 만들지 않게 한다 — 에이전트 지침은 CLAUDE.md와 docs/agents/에 둔다
  agentRules: false,
  experimental: { agentUpgrade: false },
  async headers() {
    if (process.env.NODE_ENV !== "production") return [];
    return [{ source: "/:path*", headers: [{ key: "Content-Security-Policy-Report-Only", value: CSP_REPORT_ONLY }] }];
  },
  // /strategies는 /accounts로 병합됐다 — 설치된 PWA·북마크용
  async redirects() {
    return [
      { source: "/strategies", destination: "/accounts", permanent: true },
      { source: "/admin/pending", destination: "/admin/users?status=PENDING", permanent: true },
    ];
  },
};

export default nextConfig;
