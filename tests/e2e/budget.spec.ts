import { expect, test } from "@playwright/test";
import {
  deleteTestUser,
  seedFutureSpendableBudgetItem,
  seedFutureSpendableTwoAccounts,
  seedPayrollReadyForItems,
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

// FS-1: creating a Future Spendable envelope and a budget item targeting it, both through the
// Budget screen's own UI (T122), then moving to actual shows the envelope holding that item's
// amount with a Release button - proving the target picker and envelope form actually work.
test("creating a Future Spendable envelope and item stages a balance after moving to actual (FS-1)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  await seedPayrollReadyForItems(admin, householdId);

  try {
    await page.goto(`${baseURL}/budget`);
    await page.getByRole("button", { name: "New envelope" }).click();
    await page.getByRole("textbox", { name: "Name" }).fill("Future Fund");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Future Fund")).toBeVisible();

    await page.getByRole("button", { name: "Add item" }).click();
    await page.getByRole("textbox", { name: "Name" }).fill("Stash for later");
    await page.getByRole("spinbutton", { name: "Amount" }).fill("500");
    await page.getByLabel("Type").selectOption({ label: "Future Spendable" });
    await page.getByLabel("Envelope").selectOption({ label: "Future Fund" });
    await page.getByRole("button", { name: "Save" }).click();

    await page.getByRole("button", { name: "Move to actual" }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByRole("status")).toContainText("Moved to actual.");

    const futureFundRow = page
      .locator("div")
      .filter({ hasText: /^Future Fund/ })
      .last();
    await expect(futureFundRow).toContainText("₱500.00");
    await expect(
      futureFundRow.getByRole("button", { name: "Release" }),
    ).toBeVisible();
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// FS-2: releasing a Future Spendable envelope holding a balance in two accounts, routing one
// account's balance to a different target account than its own - the Release sheet's whole
// reason for being a line per account rather than one global target.
test("releasing a Future Spendable envelope routes each account's balance to its chosen target (FS-2)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { targetEnvelopeId, account1Id, account1Name, account2Id } =
    await seedFutureSpendableTwoAccounts(admin, householdId);

  try {
    await page.goto(`${baseURL}/budget`);
    await page.getByRole("button", { name: "Release" }).click();
    await page
      .getByTestId(`release-line-${account2Id}`)
      .getByRole("combobox", { name: "To account" })
      .selectOption({ label: account1Name });
    await page
      .getByRole("dialog", { name: "Release" })
      .getByRole("button", { name: "Release" })
      .click();
    await expect(page.getByRole("status")).toContainText("Released.");

    const { data: rows } = await admin
      .from("transactions")
      .select("account_id, amount")
      .eq("household_id", householdId)
      .eq("envelope_id", targetEnvelopeId)
      .eq("kind", "future_spendable_release");
    expect(rows).toHaveLength(2);
    expect(rows!.every((r) => r.account_id === account1Id)).toBe(true);
    expect(rows!.reduce((sum, r) => sum + r.amount, 0)).toBe(7_500_00);
  } finally {
    await deleteTestUser(admin, userId);
  }
});
