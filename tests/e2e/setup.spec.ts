import { expect, test } from "@playwright/test";
import { deleteTestUser, signInNewUser } from "./helpers/household";

// EN-3: a new household starts with no currencies, so the Setup guide must offer adding one
// before an account (which needs an existing currency to reference) can be created.
test("a new household can add a currency from the Setup guide, unblocking account creation (EN-3)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);

  try {
    await page.goto(`${baseURL}/more/setup`);
    await expect(page.getByText("No currencies yet.")).toBeVisible();

    await page.getByRole("button", { name: "+ Add account" }).click();
    await expect(
      page.getByRole("button", { name: "Add a currency first" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Add a currency first" }).click();

    await page.getByRole("textbox", { name: "Code" }).fill("PHP");
    await page.getByRole("textbox", { name: "Symbol" }).fill("\u20b1");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Currency added.");
    await expect(page.getByText("\u20b1 PHP")).toBeVisible();

    await page.getByRole("button", { name: "+ Add account" }).click();
    await expect(
      page.getByRole("button", { name: "Add a bank first" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Add a bank first" }).click();
    await page.getByRole("textbox", { name: "Name" }).fill("Test Bank");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Bank added.");
    await expect(page.getByText("Test Bank")).toBeVisible();

    await page.getByRole("button", { name: "+ Add account" }).click();
    await page.getByRole("textbox", { name: "Name" }).fill("Wallet");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Account added.");

    const { data: account } = await admin
      .from("accounts")
      .select("currency")
      .eq("household_id", householdId)
      .eq("name", "Wallet")
      .single();
    expect(account?.currency).toBe("PHP");
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// Spec's UI table lists "currencies" among Settings' main actions; confirm the link exists.
test("Settings links to the Currencies page", async ({ page, baseURL }) => {
  const { admin, userId } = await signInNewUser(page, baseURL!);

  try {
    await page.goto(`${baseURL}/more/settings`);
    await page.getByRole("link", { name: "Currencies" }).click();
    await page.waitForURL(`${baseURL}/more/settings/currencies`);
    await expect(
      page.getByRole("heading", { name: "Currencies" }),
    ).toBeVisible();
  } finally {
    await deleteTestUser(admin, userId);
  }
});
