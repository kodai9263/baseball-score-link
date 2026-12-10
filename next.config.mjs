/** @type {import('next').NextConfig} */
const nextConfig = {
  typedRoutes: true,
  // iOSには画面と計算処理を同梱する。通常のWebビルドは従来どおり。
  ...(process.env.BUILD_TARGET === "ios" ? { output: "export", trailingSlash: true } : {})
};

export default nextConfig;
