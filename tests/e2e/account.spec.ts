import { expect, test } from "@playwright/test";
import {
  deleteTestUser,
  seedSpendableHousehold,
  signInNewUser,
} from "./helpers/household";

// AC-2: updateProfile touches display name/time zone, never email - and there's no email field
// to edit in the first place. AC-4: nothing ever auto-imports transactions.
test("editing the profile saves the display name, and nothing auto-imports (AC-2, AC-4)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);

  try {
    await page.goto(`${baseURL}/more/account`);
    await page.getByText("Display name").first().click();
    await expect(page.getByLabel("Email")).toHaveCount(0);
    await page.getByRole("textbox", { name: "Display name" }).fill("Taylor");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Profile saved.");

    const { data: profile } = await admin
      .from("profiles")
      .select("display_name")
      .eq("user_id", userId)
      .single();
    expect(profile?.display_name).toBe("Taylor");

    const { count: importCount } = await admin
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .eq("household_id", householdId)
      .eq("kind", "import");
    expect(importCount).toBe(0);
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// AC-3: the export route has one row per transaction, plus a header row.
test("exporting data includes every transaction (AC-3)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { accountId, envelopeId } = await seedSpendableHousehold(
    admin,
    householdId,
  );
  const today = new Date().toISOString().slice(0, 10);
  await admin
    .from("transactions")
    .insert({
      household_id: householdId,
      occurred_at: today,
      envelope_id: envelopeId,
      account_id: accountId,
      amount: -5000,
      currency: "PHP",
      kind: "spend",
      description: "Export test",
    })
    .throwOnError();

  try {
    const response = await page.request.get(`${baseURL}/api/export`);
    expect(response.ok()).toBe(true);
    const rows = (await response.text()).trim().split("\r\n");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toBe(
      "occurred_at,envelope,account,amount,currency,description,category",
    );
    expect(rows[1]).toBe(`${today},Daily,Wallet,-50.00,PHP,Export test,`);
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// AC-5: deleting hides the household at once; past the 30-day grace period it's purged for good.
test("deleting an account hides it at once, and the purge job removes it after the grace period (AC-5)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);

  try {
    await page.goto(`${baseURL}/more/account`);
    await page.getByRole("button", { name: "Delete account" }).click();
    await page.getByRole("button", { name: "Delete my account" }).click();
    await page.waitForURL(`${baseURL}/sign-in`);

    const { data: justDeleted } = await admin
      .from("households")
      .select("deleted_at")
      .eq("id", householdId)
      .single();
    expect(justDeleted?.deleted_at).not.toBeNull();

    const thirtyOneDaysAgo = new Date(
      Date.now() - 31 * 24 * 60 * 60 * 1000,
    ).toISOString();
    await admin
      .from("households")
      .update({ deleted_at: thirtyOneDaysAgo })
      .eq("id", householdId)
      .throwOnError();
    await admin.rpc("purge_deleted_households").throwOnError();

    const { data: purged } = await admin
      .from("households")
      .select("id")
      .eq("id", householdId)
      .maybeSingle();
    expect(purged).toBeNull();
  } finally {
    await deleteTestUser(admin, userId);
  }
});
