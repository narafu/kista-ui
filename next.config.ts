import type {NextConfig} from "next";
import { ENFORCED_CSP } from "./shared/lib/csp";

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
  // 개발 서버는 eval·HMR 웹소켓을 쓰므로 CSP는 운영 빌드에만 붙인다. 공용 보안 헤더(HSTS·nosniff·Referrer-Policy·X-Frame-Options)는
  // kista-infra Caddy `(site-headers)` snippet 소유 — 여기에는 Caddy가 붙이지 않는 것만 둔다
  async headers() {
    if (process.env.NODE_ENV !== "production") return [];
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: ENFORCED_CSP },
        // 쓰지 않는 기기 권한은 닫는다(가계부 초대 코드 복사는 clipboard라 여기 없다)
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        // 다른 사이트 창과 window 참조를 나누지 않는다 — 카카오 로그인은 팝업이 아니라 페이지 이동이라 영향이 없다
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      ],
    }];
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
