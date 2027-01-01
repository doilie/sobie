import { expect, test } from "@playwright/test";
import {
  deleteTestUser,
  seedFundEnvelope,
  seedFundEnvelopePair,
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
    await page.getByRole("button", { name: "Move money" }).click();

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
    await page.getByRole("button", { name: "Move money" }).click();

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
    await page.getByRole("button", { name: "Add money" }).click();
    await page.getByRole("spinbutton", { name: "Amount" }).fill("25000");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Money added.");

    const { data: transaction } = await admin
      .from("transactions")
      .select("kind, amount, envelope_id, account_id")
      .eq("household_id", householdId)
      .eq("kind", "add_money")
      .single();
    expect(transaction?.envelope_id).toBe(envelopeId);
    expect(transaction?.account_id).toBe(accountId);
    expect(transaction?.amount).toBe(2500000);
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// EN-1: a fund row on the Envelopes screen opens a list of its expenses (money that left it) - money
// added in isn't an expense, so it's left out (T102).
test("tapping a fund shows its expenses, not money added in (EN-1)", async ({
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
    await page.getByRole("button", { name: "Emergency" }).click();
    await expect(page.getByRole("dialog")).toContainText("Car repair");
    await expect(page.getByRole("dialog")).not.toContainText(
      "Starting balance",
    );
  } finally {
    await deleteTestUser(admin, userId);
  }
});
