import { expect, test } from "@playwright/test";
import {
  deleteTestUser,
  seedFutureSpendableBudgetItem,
  seedPendingRollover,
  seedOpenPayroll,
  signInNewUser,
} from "./helpers/household";

// PB-5: a payroll's date can move until it's locked.

test("changing the payday updates the payroll's date (PB-5)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { payrollId } = await seedOpenPayroll(admin, householdId, "2026-01-15");

  try {
    await page.goto(`${baseURL}/budget`);
    await page.getByRole("button", { name: "Change payday" }).click();
    await page.getByRole("textbox", { name: "Payday" }).fill("2026-01-20");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Payday changed.");

    const { data: payroll } = await admin
      .from("payrolls")
      .select("pay_date")
      .eq("id", payrollId)
      .single();
    expect(payroll?.pay_date).toBe("2026-01-20");
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// SP-3/SP-4: the rollover action moved here from Spend (T113) - once the previous spending
// period has closed with a leftover to carry, Budget offers to roll it over and confirm-runs it.
test("rolling over a closed period moves its leftover into the target envelope (SP-4)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { fromEnvelopeId, toEnvelopeId, accountId, fundedAmountMinor } =
    await seedPendingRollover(admin, householdId);

  try {
    await page.goto(`${baseURL}/budget`);
    const rolloverButton = page.getByRole("button", { name: /^Roll over/ });
    await expect(rolloverButton).toBeVisible();
    await rolloverButton.click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByRole("status")).toContainText("Rolled over.");

    const { data: rows } = await admin
      .from("transactions")
      .select("envelope_id, account_id, amount, kind")
      .eq("household_id", householdId)
      .eq("kind", "rollover");
    expect(rows).toHaveLength(2);
    const fromRow = rows!.find((r) => r.envelope_id === fromEnvelopeId);
    const toRow = rows!.find((r) => r.envelope_id === toEnvelopeId);
    expect(fromRow?.amount).toBe(-fundedAmountMinor);
    expect(toRow?.amount).toBe(fundedAmountMinor);
    expect(toRow?.account_id).toBe(accountId);
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// FS-1: moving a payroll to actual stamps a future_spendable-targeting fill's planned release
// date (payroll's pay_date + the envelope's release_offset_days) - the forecast (FS-3, T124)
// reads this; release itself stays manual (T123), this transaction column is never a trigger.
test("moving to actual stamps a future_spendable fill's planned release date (FS-1)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { futureSpendableEnvelopeId, payDate } =
    await seedFutureSpendableBudgetItem(admin, householdId);

  try {
    await page.goto(`${baseURL}/budget`);
    await page.getByRole("button", { name: "Move to actual" }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByRole("status")).toContainText("Moved to actual.");

    const { data: fill } = await admin
      .from("transactions")
      .select("amount, release_on")
      .eq("household_id", householdId)
      .eq("envelope_id", futureSpendableEnvelopeId)
      .single();
    expect(fill?.amount).toBe(75_000);
    const expectedReleaseOn = new Date(
      new Date(payDate).getTime() + 15 * 86_400_000,
    )
      .toISOString()
      .slice(0, 10);
    expect(fill?.release_on).toBe(expectedReleaseOn);
  } finally {
    await deleteTestUser(admin, userId);
  }
});
