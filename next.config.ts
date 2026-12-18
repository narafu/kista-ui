import type {NextConfig} from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  /* 도커 빌드를 위한 standalone 설정 */
  output: "standalone",
  // 이미지는 public/의 작은 로고뿐이라 최적화 서버가 필요 없다. 최적화를 끄고 sharp·libvips(@img)를 standalone에서 빼
  // 컨테이너 이미지를 줄인다. 큰 원격 이미지를 next/image로 쓰게 되면 둘 다 되돌린다
  images: { unoptimized: true },
  outputFileTracingExcludes: { "*": ["node_modules/sharp/**", "node_modules/@img/**"] },
  // 배포 버전 — 빌드와 다른 서버를 만난 탭이 청크 404 대신 전체 새로고침으로 복구한다(로컬은 미설정)
  deploymentId: process.env.DEPLOYMENT_VERSION || undefined,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // /strategies는 /accounts로 병합됐다 — 설치된 PWA·북마크용
  async redirects() {
    return [
      { source: "/strategies", destination: "/accounts", permanent: true },
      { source: "/admin/pending", destination: "/admin/users?status=PENDING", permanent: true },
    ];
  },
};

export default nextConfig;
