import { expect, test } from "@playwright/test";
import {
  deleteTestUser,
  seedCardWithCharge,
  signInNewUser,
} from "./helpers/household";

// CC-10: the per-statement export has one row per charge occurrence plus a trailing total row.

test("exporting a statement includes the charge and a total row (CC-10)", async ({
  page,
  baseURL,
}) => {
  const { admin, userId, householdId } = await signInNewUser(page, baseURL!);
  const { cardId, cutoffOn } = await seedCardWithCharge(admin, householdId);

  try {
    const response = await page.request.get(
      `${baseURL}/api/cards/${cardId}/statements/${cutoffOn}/export`,
    );
    expect(response.ok()).toBe(true);

    const csv = await response.text();
    const rows = csv.trim().split("\r\n");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toBe("2026-01-10,Test Charge,150.00");
    expect(rows[1]).toBe("Total,,150.00");
  } finally {
    await deleteTestUser(admin, userId);
  }
});
