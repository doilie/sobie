import { expect, test } from "@playwright/test";
import {
  deleteTestUser,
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
