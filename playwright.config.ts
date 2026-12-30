import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
  },
  use: {
    baseURL: "http://localhost:3000",
  },
  expect: {
    toHaveScreenshot: {
      // Font anti-aliasing differs slightly even between matching Linux environments (verified:
      // the committed baselines were generated in the same Docker image as CI's Playwright
      // version, yet ubuntu-latest's own runner still differed by ~1% of pixels). A real visual
      // regression changes far more than this.
      maxDiffPixelRatio: 0.02,
    },
  },
  projects: [
    {
      name: "mobile-390",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: "desktop-1280",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
});
