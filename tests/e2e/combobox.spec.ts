import { expect, test } from "@playwright/test";
import {
  deleteTestUser,
  seedSpendableHousehold,
  signInNewUser,
} from "./helpers/household";

// UX-1: typing into an item-picker combobox narrows its options to the match.
test("typing into the envelope combobox narrows its options (UX-1)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { envelopeId: dailyId } = await seedSpendableHousehold(
    admin,
    householdId,
  );
  const { data: group } = await admin
    .from("envelope_groups")
    .select("id")
    .eq("household_id", householdId)
    .single();
  const { data: groceries } = await admin
    .from("envelopes")
    .insert({
      household_id: householdId,
      group_id: group!.id,
      name: "Groceries",
      kind: "spendable",
    })
    .select("id")
    .single()
    .throwOnError();

  try {
    await page.goto(`${baseURL}/envelopes`);
    await page
      .getByRole("button", { name: "Add expense", exact: true })
      .click();
    const envelopeCombobox = page.getByRole("combobox", { name: "Envelope" });
    await envelopeCombobox.click();
    await envelopeCombobox.fill("Gro");

    const listbox = page.getByRole("listbox");
    await expect(listbox.getByRole("option")).toHaveCount(1);
    await listbox.getByRole("option", { name: "Groceries" }).click();
    await page.getByRole("spinbutton", { name: "Amount" }).fill("100");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Spending logged.");

    const { data: transaction } = await admin
      .from("transactions")
      .select("envelope_id")
      .eq("household_id", householdId)
      .single();
    expect(transaction?.envelope_id).toBe(groceries!.id);
    expect(transaction?.envelope_id).not.toBe(dailyId);
  } finally {
    await deleteTestUser(admin, userId);
  }
});

// UX-2: a brand-new category name offers "Create "X""; an existing one (any case/spacing)
// resolves to the same category instead of creating a duplicate.
test("creating a category from the combobox reuses it next time regardless of case (UX-2)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  await seedSpendableHousehold(admin, householdId);

  try {
    await page.goto(`${baseURL}/envelopes`);

    await page
      .getByRole("button", { name: "Add expense", exact: true })
      .click();
    const categoryCombobox = page.getByRole("combobox", { name: "Category" });
    await categoryCombobox.click();
    await categoryCombobox.fill("Coffee");
    // Creating a category is async (createCategory round-trips to the DB via a server action
    // POST) - wait for that request to actually finish before moving on, rather than racing
    // handleSave against a still-pending formRef.current.categoryId update. The displayed query
    // text already reads "Coffee" the moment it's typed, so waiting on the combobox's value
    // would not catch this.
    const createCategoryResponse = page.waitForResponse(
      (response) => response.request().method() === "POST",
    );
    await page.getByRole("option", { name: 'Create "Coffee"' }).click();
    await createCategoryResponse;
    await page.getByRole("spinbutton", { name: "Amount" }).fill("100");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Spending logged.");
    // The toast sits where "Add expense" also is - let it clear (it lingers 6s) before
    // clicking there again.
    await expect(page.getByRole("status")).toHaveCount(0, { timeout: 7000 });

    const { data: categories } = await admin
      .from("categories")
      .select("id, name")
      .eq("household_id", householdId);
    expect(categories).toHaveLength(1);
    const categoryId = categories![0].id;

    await page
      .getByRole("button", { name: "Add expense", exact: true })
      .click();
    const secondCategoryCombobox = page.getByRole("combobox", {
      name: "Category",
    });
    await secondCategoryCombobox.click();
    await secondCategoryCombobox.fill("  coffee  ");
    await page.getByRole("option", { name: "Coffee", exact: true }).click();
    await expect(secondCategoryCombobox).toHaveValue("Coffee");
    await page.getByRole("spinbutton", { name: "Amount" }).fill("50");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("Spending logged.");

    const { data: categoriesAfter } = await admin
      .from("categories")
      .select("id")
      .eq("household_id", householdId);
    expect(categoriesAfter).toHaveLength(1);

    const { data: transactions } = await admin
      .from("transactions")
      .select("category_id")
      .eq("household_id", householdId);
    expect(transactions).toHaveLength(2);
    expect(transactions!.every((t) => t.category_id === categoryId)).toBe(true);
  } finally {
    await deleteTestUser(admin, userId);
  }
});
