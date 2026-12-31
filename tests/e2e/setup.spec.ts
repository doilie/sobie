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

// T101: Settings and the Setup guide merged into one "Setup" screen - a currency can be edited
// (not just added) and preferences (SP-7) live there too, so /more/settings is gone.
test("Setup can edit an existing currency (EN-3)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);

  try {
    await page.goto(`${baseURL}/more/setup`);
    await page.getByRole("button", { name: "+ Add currency" }).click();
    await page.getByRole("textbox", { name: "Code" }).fill("PHP");
    await page.getByRole("textbox", { name: "Symbol" }).fill("P");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Currency added.");

    await page.getByRole("button", { name: "P PHP" }).click();
    await page.getByRole("textbox", { name: "Symbol" }).fill("\u20b1");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Currency saved.");

    const { data: currency } = await admin
      .from("currencies")
      .select("symbol")
      .eq("household_id", householdId)
      .eq("code", "PHP")
      .single();
    expect(currency?.symbol).toBe("\u20b1");
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// SP-7: the low-daily-threshold/streak preferences also live on the merged Setup screen now.
test("Setup can edit preferences (SP-7)", async ({ page, baseURL }) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);

  try {
    await page.goto(`${baseURL}/more/setup`);
    await page.getByRole("button", { name: "Edit" }).click();
    await page
      .getByRole("spinbutton", { name: "Low daily threshold" })
      .fill("500");
    await page.getByRole("spinbutton", { name: "Streak target" }).fill("7");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Preferences saved.");

    const { data: settings } = await admin
      .from("settings")
      .select("low_daily_threshold, streak_target")
      .eq("household_id", householdId)
      .single();
    expect(settings?.low_daily_threshold).toBe(50000);
    expect(settings?.streak_target).toBe(7);
  } finally {
    await deleteTestUser(admin, userId);
  }
});
