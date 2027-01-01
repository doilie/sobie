import { expect, test } from "@playwright/test";
import {
  deleteTestUser,
  seedSpendableHousehold,
  signInNewUser,
} from "./helpers/household";

// T114: the History screen's "Recent spending" digest (folded in from Spend) only covers
// spendable envelopes, same as it did there - the full searchable list below it still shows
// every envelope kind.
test("History's Recent spending digest covers spendable envelopes only", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { accountId, envelopeId: spendableId } = await seedSpendableHousehold(
    admin,
    householdId,
  );

  const { data: group } = await admin
    .from("envelope_groups")
    .insert({ household_id: householdId, name: "Savings", sort: 2 })
    .select("id")
    .single()
    .throwOnError();
  const { data: fundEnvelope } = await admin
    .from("envelopes")
    .insert({
      household_id: householdId,
      group_id: group!.id,
      name: "Emergency",
      kind: "fund",
    })
    .select("id")
    .single()
    .throwOnError();

  await admin
    .from("transactions")
    .insert([
      {
        household_id: householdId,
        occurred_at: "2026-06-01",
        envelope_id: spendableId,
        account_id: accountId,
        amount: -15000,
        currency: "PHP",
        kind: "spend",
        description: "Coffee run",
      },
      {
        household_id: householdId,
        occurred_at: "2026-06-01",
        envelope_id: fundEnvelope!.id,
        account_id: accountId,
        amount: 500000,
        currency: "PHP",
        kind: "add_money",
        description: "Opening balance",
      },
    ])
    .throwOnError();

  try {
    await page.goto(`${baseURL}/more/history`);
    const digest = page
      .getByRole("heading", { name: "Recent spending" })
      .locator("..");
    await expect(digest).toContainText("Coffee run");
    await expect(digest).not.toContainText("Opening balance");

    await page
      .getByRole("searchbox", { name: "Search history" })
      .fill("Opening");
    await expect(page.getByText("Opening balance")).toBeVisible();
  } finally {
    await deleteTestUser(admin, userId);
  }
});
