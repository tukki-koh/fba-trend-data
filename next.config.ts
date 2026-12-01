import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next.js 16 で `eslint` の設定は廃止された（ビルド時に警告が出るだけで
  // 無視されていた）。lint は `npm run lint` で個別に走らせる。
  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
