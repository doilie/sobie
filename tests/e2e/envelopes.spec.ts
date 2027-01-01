import { expect, test } from "@playwright/test";
import {
  deleteTestUser,
  seedFundEnvelope,
  seedFundEnvelopePair,
  seedFundEnvelopeTwoAccounts,
  seedSpendableHousehold,
  signInNewUser,
} from "./helpers/household";

// EN-2: moving money between envelopes keeps the account's total unchanged - one envelope drops
// by the amount, the other rises by the same amount, both in the same account.
test("moving money between envelopes debits one and credits the other, same account (EN-2)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { accountId, fromEnvelopeId, toEnvelopeId } =
    await seedFundEnvelopePair(admin, householdId);

  try {
    await page.goto(`${baseURL}/envelopes`);
    await page.getByRole("button", { name: "Move money", exact: true }).click();

    const fromCombobox = page.getByRole("combobox", { name: "From envelope" });
    await fromCombobox.click();
    await fromCombobox.fill("Emergency");
    await page.getByRole("option", { name: "Emergency" }).click();

    const toCombobox = page.getByRole("combobox", { name: "To envelope" });
    await toCombobox.click();
    await toCombobox.fill("Travel");
    await page.getByRole("option", { name: "Travel" }).click();

    await page.getByRole("spinbutton", { name: "Amount" }).fill("1000");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Money moved.");

    const { data: rows } = await admin
      .from("transactions")
      .select("envelope_id, account_id, amount, kind")
      .eq("household_id", householdId)
      .eq("kind", "transfer");
    expect(rows).toHaveLength(2);
    expect(rows!.every((r) => r.account_id === accountId)).toBe(true);
    const fromRow = rows!.find((r) => r.envelope_id === fromEnvelopeId);
    const toRow = rows!.find((r) => r.envelope_id === toEnvelopeId);
    expect(fromRow?.amount).toBe(-100000);
    expect(toRow?.amount).toBe(100000);
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// EN-2: a move can't take more than the source envelope actually has in that account.
test("moving more than the source envelope holds is refused (EN-2)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  await seedFundEnvelopePair(admin, householdId);

  try {
    await page.goto(`${baseURL}/envelopes`);
    await page.getByRole("button", { name: "Move money", exact: true }).click();

    const fromCombobox = page.getByRole("combobox", { name: "From envelope" });
    await fromCombobox.click();
    await fromCombobox.fill("Emergency");
    await page.getByRole("option", { name: "Emergency" }).click();

    const toCombobox = page.getByRole("combobox", { name: "To envelope" });
    await toCombobox.click();
    await toCombobox.fill("Travel");
    await page.getByRole("option", { name: "Travel" }).click();

    await page.getByRole("spinbutton", { name: "Amount" }).fill("999999");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("dialog")).toContainText(
      "insufficient balance",
    );

    const { count } = await admin
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .eq("household_id", householdId)
      .eq("kind", "transfer");
    expect(count).toBe(0);
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// EN-1/SP-6: the Envelopes screen can add money to a fund envelope directly, no detour through
// Spend required (T100).
test("adding money from the Envelopes screen credits the chosen envelope and account (EN-1)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { accountId, envelopeId } = await seedFundEnvelope(admin, householdId);

  try {
    await page.goto(`${baseURL}/envelopes`);
    await page.getByRole("button", { name: "Add money", exact: true }).click();
    await page.getByRole("spinbutton", { name: "Amount" }).fill("25000");
    await page.getByRole("textbox", { name: "Description" }).fill("Bonus");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Money added.");

    const { data: transaction } = await admin
      .from("transactions")
      .select("kind, amount, envelope_id, account_id, description")
      .eq("household_id", householdId)
      .eq("kind", "add_money")
      .single();
    expect(transaction?.envelope_id).toBe(envelopeId);
    expect(transaction?.account_id).toBe(accountId);
    expect(transaction?.amount).toBe(2500000);
    expect(transaction?.description).toBe("Bonus");
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// EN-1: the Envelopes screen can also log an expense directly, no detour through Spend required
// (T106, the spend-side sibling of T100's Add money).
test("adding an expense from the Envelopes screen debits the chosen envelope and account (EN-1)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { accountId, envelopeId } = await seedFundEnvelope(admin, householdId);
  await admin
    .from("transactions")
    .insert({
      household_id: householdId,
      occurred_at: "2026-06-01",
      envelope_id: envelopeId,
      account_id: accountId,
      amount: 5_000_00,
      currency: "PHP",
      kind: "add_money",
      description: "Starting balance",
    })
    .throwOnError();

  try {
    await page.goto(`${baseURL}/envelopes`);
    await page
      .getByRole("button", { name: "Add expense", exact: true })
      .click();
    await page.getByRole("spinbutton", { name: "Amount" }).fill("1200");
    await page.getByRole("textbox", { name: "Description" }).fill("Car repair");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Spending logged.");

    const { data: transaction } = await admin
      .from("transactions")
      .select("kind, amount, envelope_id, account_id, description")
      .eq("household_id", householdId)
      .eq("kind", "spend")
      .single();
    expect(transaction?.envelope_id).toBe(envelopeId);
    expect(transaction?.account_id).toBe(accountId);
    expect(transaction?.amount).toBe(-120000);
    expect(transaction?.description).toBe("Car repair");
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// EN-1: a fund row on the Envelopes screen opens a pop-up with every transaction - money added in
// as well as money spent (T105 broadened T102's expenses-only list).
test("tapping a fund shows every transaction, including money added in (EN-1)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { accountId, envelopeId } = await seedFundEnvelope(admin, householdId);
  await admin
    .from("transactions")
    .insert([
      {
        household_id: householdId,
        occurred_at: "2026-06-01",
        envelope_id: envelopeId,
        account_id: accountId,
        amount: 5_000_00,
        currency: "PHP",
        kind: "add_money",
        description: "Starting balance",
      },
      {
        household_id: householdId,
        occurred_at: "2026-06-02",
        envelope_id: envelopeId,
        account_id: accountId,
        amount: -1_200_00,
        currency: "PHP",
        kind: "spend",
        description: "Car repair",
      },
    ])
    .throwOnError();

  try {
    await page.goto(`${baseURL}/envelopes`);
    await page
      .getByRole("button", { name: "View transactions \u00b7 Emergency" })
      .click();
    await expect(page.getByRole("dialog")).toContainText("Car repair");
    await expect(page.getByRole("dialog")).toContainText("Starting balance");
    await expect(page.getByRole("dialog")).not.toContainText("By account");
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// EN-1: T112 replaced the fund's per-account chip with an Add expense icon on its row, scoped
// to that envelope with an Account dropdown instead of a single pre-picked account.
test("the Add expense icon logs an expense for the chosen account (EN-1)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { accountId, envelopeId } = await seedFundEnvelope(admin, householdId);
  await admin
    .from("transactions")
    .insert({
      household_id: householdId,
      occurred_at: "2026-06-01",
      envelope_id: envelopeId,
      account_id: accountId,
      amount: 5_000_00,
      currency: "PHP",
      kind: "add_money",
      description: "Starting balance",
    })
    .throwOnError();

  try {
    await page.goto(`${baseURL}/envelopes`);
    await page
      .getByRole("button", { name: "Add expense \u00b7 Emergency" })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Add expense \u00b7 Emergency" }),
    ).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Account" })).toHaveValue(
      "BDO Optimum",
    );
    // T119: switching the tab re-titles the sheet, not just which tab is filled.
    await page.getByRole("tab", { name: "Add money" }).click();
    await expect(
      page.getByRole("dialog", { name: "Add money \u00b7 Emergency" }),
    ).toBeVisible();
    await page.getByRole("tab", { name: "Add expense" }).click();
    await page.getByRole("spinbutton", { name: "Amount" }).fill("1000");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Spending logged.");

    const { data: spendRow } = await admin
      .from("transactions")
      .select("envelope_id, account_id, amount, kind")
      .eq("household_id", householdId)
      .eq("kind", "spend")
      .single();
    expect(spendRow?.envelope_id).toBe(envelopeId);
    expect(spendRow?.account_id).toBe(accountId);
    expect(spendRow?.amount).toBe(-100000);
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// EN-1: T112 replaced the fund's per-account chip with an Add money icon on its row, scoped to
// that envelope with an Account dropdown - no need to open the detail sheet first.
test("the Add money icon credits the chosen account without opening the fund first (EN-1)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { accountId, envelopeId } = await seedFundEnvelope(admin, householdId);
  await admin
    .from("transactions")
    .insert({
      household_id: householdId,
      occurred_at: "2026-06-01",
      envelope_id: envelopeId,
      account_id: accountId,
      amount: 5_000_00,
      currency: "PHP",
      kind: "add_money",
      description: "Starting balance",
    })
    .throwOnError();

  try {
    await page.goto(`${baseURL}/envelopes`);
    await page
      .getByRole("button", { name: "Add money \u00b7 Emergency" })
      .click();
    await page.getByRole("spinbutton", { name: "Amount" }).fill("2000");
    await page.getByRole("textbox", { name: "Description" }).fill("Tax refund");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Money added.");

    const { data: addRows } = await admin
      .from("transactions")
      .select("envelope_id, account_id, amount, kind, description")
      .eq("household_id", householdId)
      .eq("kind", "add_money");
    expect(addRows).toHaveLength(2);
    const newRow = addRows!.find((r) => r.amount === 200000);
    expect(newRow?.envelope_id).toBe(envelopeId);
    expect(newRow?.account_id).toBe(accountId);
    expect(newRow?.description).toBe("Tax refund");
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// EN-6: the Move icon's "Between accounts" tab (new moveBetweenAccounts) moves money within the
// same envelope from one of its accounts to another, keeping the envelope's own total unchanged.
test("the Move icon's Between accounts tab moves money within the same envelope (EN-6)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { fromAccountId, toAccountId, envelopeId } =
    await seedFundEnvelopeTwoAccounts(admin, householdId);

  try {
    await page.goto(`${baseURL}/envelopes`);
    await page
      .getByRole("button", { name: "Move money \u00b7 Emergency" })
      .click();
    await expect(
      page.getByRole("tab", { name: "Between accounts" }),
    ).toHaveAttribute("aria-selected", "true");

    const toCombobox = page.getByRole("combobox", { name: "To account" });
    await toCombobox.click();
    await toCombobox.fill("BPI");
    await page.getByRole("option", { name: "BPI" }).click();

    await page.getByRole("spinbutton", { name: "Amount" }).fill("1000");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Money moved.");

    const { data: rows } = await admin
      .from("transactions")
      .select("envelope_id, account_id, amount, kind")
      .eq("household_id", householdId)
      .eq("kind", "transfer");
    expect(rows).toHaveLength(2);
    expect(rows!.every((r) => r.envelope_id === envelopeId)).toBe(true);
    const fromRow = rows!.find((r) => r.account_id === fromAccountId);
    const toRow = rows!.find((r) => r.account_id === toAccountId);
    expect(fromRow?.amount).toBe(-100000);
    expect(toRow?.amount).toBe(100000);
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// EN-6: moving more than the source account actually holds for that envelope is refused.
test("the Move icon's Between accounts tab refuses a move bigger than the source holds (EN-6)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  await seedFundEnvelopeTwoAccounts(admin, householdId);

  try {
    await page.goto(`${baseURL}/envelopes`);
    await page
      .getByRole("button", { name: "Move money \u00b7 Emergency" })
      .click();

    const toCombobox = page.getByRole("combobox", { name: "To account" });
    await toCombobox.click();
    await toCombobox.fill("BPI");
    await page.getByRole("option", { name: "BPI" }).click();

    await page.getByRole("spinbutton", { name: "Amount" }).fill("999999");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("dialog")).toContainText(
      "insufficient balance",
    );

    const { count } = await admin
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .eq("household_id", householdId)
      .eq("kind", "transfer");
    expect(count).toBe(0);
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// EN-6: with only one account, the Move icon's "Between accounts" tab has nothing to move
// between, so it's disabled and the sheet opens on "To envelope" instead.
test("the Move icon disables Between accounts when the fund holds only one account (EN-6)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  await seedFundEnvelopePair(admin, householdId);

  try {
    await page.goto(`${baseURL}/envelopes`);
    await page
      .getByRole("button", { name: "Move money \u00b7 Emergency" })
      .click();
    await expect(
      page.getByRole("tab", { name: "Between accounts" }),
    ).toBeDisabled();
    await expect(
      page.getByRole("tab", { name: "To envelope" }),
    ).toHaveAttribute("aria-selected", "true");
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// EN-1: a spendable envelope shows read-only on the Envelopes screen (T110) - its balance and
// per-account lines are visible, but it has no detail sheet or per-account action of its own.
test("a spendable envelope shows the same per-account balances as a fund envelope (EN-1)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { accountId, envelopeId } = await seedSpendableHousehold(
    admin,
    householdId,
  );
  await admin
    .from("transactions")
    .insert({
      household_id: householdId,
      occurred_at: "2026-06-01",
      envelope_id: envelopeId,
      account_id: accountId,
      amount: 1_650_00,
      currency: "PHP",
      kind: "add_money",
      description: "Starting balance",
    })
    .throwOnError();

  try {
    await page.goto(`${baseURL}/envelopes`);
    const dailyRow = page
      .locator("div")
      .filter({ hasText: "Daily" })
      .filter({ hasText: "Wallet" })
      .last();
    await expect(dailyRow).toContainText("\u20b11,650.00");
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// EN-1: T110 made the Spendable section read-only (no action icons); T117 gave its rows the
// same four icons fund rows already have, so a brand-new spendable envelope (no transactions
// yet) has a direct way to add to it instead of needing the screen-wide buttons above.
test("a brand-new spendable envelope's Add money icon credits it, same as a fund envelope (EN-1)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { accountId, envelopeId } = await seedSpendableHousehold(
    admin,
    householdId,
  );

  try {
    await page.goto(`${baseURL}/envelopes`);
    await page.getByRole("button", { name: "Add money \u00b7 Daily" }).click();
    await page.getByRole("spinbutton", { name: "Amount" }).fill("500");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Money added.");

    const { data: rows } = await admin
      .from("transactions")
      .select("envelope_id, account_id, amount, kind")
      .eq("household_id", householdId)
      .eq("kind", "add_money");
    expect(rows).toHaveLength(1);
    expect(rows![0].envelope_id).toBe(envelopeId);
    expect(rows![0].account_id).toBe(accountId);
    expect(rows![0].amount).toBe(50000);
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// SP-1: the per-day spendable forecast hero moved here from Spend (T111) - with no payroll set
// up yet, its empty state (Add payday) shows on Envelopes instead.
test("the Envelopes screen offers Add payday when no payroll is set up yet (SP-1)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  await seedSpendableHousehold(admin, householdId);

  try {
    await page.goto(`${baseURL}/envelopes`);
    await expect(
      page.getByText(
        "Add your next payday to see today\u2019s spendable allowance.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Add a payday" }),
    ).toBeVisible();
  } finally {
    await deleteTestUser(admin, userId);
  }
});
