import { expect, test } from "@playwright/test";

// SC-004: bottom bar under 900px, sidebar at 900px and above - exercised by this file's two
// projects (mobile-390, desktop-1280; see playwright.config.ts). Screenshots are checked against
// the prototype (Design artifact "Envelope budget app prototype") by eye when this baseline is
// first recorded; afterwards these are a regression guard.

test("shell matches the prototype", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveScreenshot("shell.png");
});

test("toast-with-undo matches the prototype", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Show toast" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await expect(page).toHaveScreenshot("toast.png");
});

test("form-sheet matches the prototype", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open sheet" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveScreenshot("sheet.png");
});
