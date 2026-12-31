import { expect, test } from "@playwright/test";
import {
  deleteTestUser,
  seedSpendableHousehold,
  signInNewUser,
} from "./helpers/household";

// SP-5, SP-6: logSpend debits the chosen envelope and account, addMoney credits both.

test("logging spending debits the chosen envelope and account (SP-5)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { accountId, envelopeId } = await seedSpendableHousehold(
    admin,
    householdId,
  );

  try {
    await page.goto(`${baseURL}/spend`);
    await page.getByRole("button", { name: "Add transaction" }).click();
    await page.getByRole("spinbutton", { name: "Amount" }).fill("240");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Spending logged.");

    const { data: transaction } = await admin
      .from("transactions")
      .select("kind, amount, envelope_id, account_id")
      .eq("envelope_id", envelopeId)
      .single();
    expect(transaction?.kind).toBe("spend");
    expect(transaction?.amount).toBe(-24000);
    expect(transaction?.account_id).toBe(accountId);
  } finally {
    await deleteTestUser(admin, userId);
  }
});

test("adding money credits the chosen envelope and account (SP-6)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { accountId, envelopeId } = await seedSpendableHousehold(
    admin,
    householdId,
  );

  try {
    await page.goto(`${baseURL}/spend`);
    await page.getByRole("button", { name: "Add transaction" }).click();
    await page.getByRole("tab", { name: "Add money" }).click();
    await page.getByRole("spinbutton", { name: "Amount" }).fill("500");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Money added.");

    const { data: transaction } = await admin
      .from("transactions")
      .select("kind, amount, envelope_id, account_id")
      .eq("envelope_id", envelopeId)
      .single();
    expect(transaction?.kind).toBe("add_money");
    expect(transaction?.amount).toBe(50000);
    expect(transaction?.account_id).toBe(accountId);
  } finally {
    await deleteTestUser(admin, userId);
  }
});
