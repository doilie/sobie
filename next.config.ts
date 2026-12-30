import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Keeps the dev-mode route indicator out of Playwright screenshots (tests/e2e/shell.spec.ts
  // runs against `npm run dev`, per playwright.config.ts's webServer).
  devIndicators: false,
};

export default nextConfig;
