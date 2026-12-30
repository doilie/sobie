import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Runs against supabase start's local Postgres directly (same approach as
// tests/db/history-lock.test.ts). The trigger fires for every role, so fixtures are set up and
// exercised on the same admin connection - no need to simulate a specific authenticated user.

const pool = new Pool({
  host: "127.0.0.1",
  port: 54322,
  user: "postgres",
  password: "postgres",
  database: "postgres",
});

let userId: string;
let householdId: string;
let accountId: string;
let envelopeId: string;
let payrollId: string;
let sectionId: string;
let itemId: string;
let incomePayrollId: string;
let incomeId: string;

beforeAll(async () => {
  userId = randomUUID();
  await pool.query(
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'budget-lock@example.test', '', now(), '{}', '{}')`,
    [userId],
  );
  const household = await pool.query<{ id: string }>(
    "select id from households where owner_user_id = $1",
    [userId],
  );
  householdId = household.rows[0].id;

  await pool.query(
    "insert into currencies (household_id, code, symbol, rate_to_base_micro, decimals) values ($1, 'PHP', '₱', 1000000, 2)",
    [householdId],
  );
  const bank = await pool.query<{ id: string }>(
    "insert into banks (household_id, name) values ($1, 'BDO') returning id",
    [householdId],
  );
  const account = await pool.query<{ id: string }>(
    "insert into accounts (household_id, bank_id, name, currency, liquidity) values ($1, $2, 'Optimum', 'PHP', 'liquid') returning id",
    [householdId, bank.rows[0].id],
  );
  accountId = account.rows[0].id;
  const envelope = await pool.query<{ id: string }>(
    "insert into envelopes (household_id, name, kind) values ($1, 'Bills', 'fund') returning id",
    [householdId],
  );
  envelopeId = envelope.rows[0].id;

  const payroll = await pool.query<{ id: string }>(
    "insert into payrolls (household_id, pay_date) values ($1, current_date) returning id",
    [householdId],
  );
  payrollId = payroll.rows[0].id;

  const section = await pool.query<{ id: string }>(
    "insert into budget_sections (household_id, payroll_id, name, sort, color) values ($1, $2, 'Bills', 0, 'Green') returning id",
    [householdId, payrollId],
  );
  sectionId = section.rows[0].id;

  const item = await pool.query<{ id: string }>(
    `insert into budget_items (household_id, section_id, name, amount, target_kind, target_envelope_id, account_id)
     values ($1, $2, 'Electricity', 500000, 'envelope', $3, $4) returning id`,
    [householdId, sectionId, envelopeId, accountId],
  );
  itemId = item.rows[0].id;

  const incomePayroll = await pool.query<{ id: string }>(
    "insert into payrolls (household_id, pay_date) values ($1, current_date - 15) returning id",
    [householdId],
  );
  incomePayrollId = incomePayroll.rows[0].id;
  const income = await pool.query<{ id: string }>(
    "insert into payroll_income (household_id, payroll_id, name, amount, account_id) values ($1, $2, 'Salary', 9000000, $3) returning id",
    [householdId, incomePayrollId, accountId],
  );
  incomeId = income.rows[0].id;
});

afterAll(async () => {
  // The still-locked item cascades from deleting the household, which would hit the lock
  // trigger again; disable triggers for this cleanup only.
  await pool.query("set session_replication_role = replica");
  await pool.query("delete from auth.users where id = $1", [userId]);
  await pool.query("set session_replication_role = default");
  await pool.end();
});

describe("budget_items target_kind constraint (PB-1, PB-6)", () => {
  it("refuses an envelope item missing account_id", async () => {
    await expect(
      pool.query(
        `insert into budget_items (household_id, section_id, name, amount, target_kind, target_envelope_id)
         values ($1, $2, 'Bad item', 1000, 'envelope', $3)`,
        [householdId, sectionId, envelopeId],
      ),
    ).rejects.toThrow();
  });

  it("refuses a card_bill item with target_envelope_id also set", async () => {
    await expect(
      pool.query(
        `insert into budget_items (household_id, section_id, name, amount, target_kind, target_envelope_id, account_id)
         values ($1, $2, 'Card bill', 1000, 'card_bill', $3, $4)`,
        [householdId, sectionId, envelopeId, accountId],
      ),
    ).rejects.toThrow();
  });

  it("allows an envelope item with both target_envelope_id and account_id set", async () => {
    const result = await pool.query<{ id: string }>(
      `insert into budget_items (household_id, section_id, name, amount, target_kind, target_envelope_id, account_id)
       values ($1, $2, 'Water', 1000, 'envelope', $3, $4) returning id`,
      [householdId, sectionId, envelopeId, accountId],
    );
    expect(result.rows).toHaveLength(1);
  });

  it("allows a card_bill item with account_id set and no target_envelope_id", async () => {
    const result = await pool.query<{ id: string }>(
      `insert into budget_items (household_id, section_id, name, amount, target_kind, account_id)
       values ($1, $2, 'Card bill', 1000, 'card_bill', $3) returning id`,
      [householdId, sectionId, accountId],
    );
    expect(result.rows).toHaveLength(1);
  });
});

describe("budget_sections.color constraint (PB-1)", () => {
  it("refuses a color outside the fixed palette", async () => {
    await expect(
      pool.query(
        "insert into budget_sections (household_id, payroll_id, name, sort, color) values ($1, $2, 'Other', 1, 'Magenta')",
        [householdId, payrollId],
      ),
    ).rejects.toThrow();
  });
});

describe("budget items lock once moved to actual (PB-4, constitution VI)", () => {
  it("allows editing an item while the payroll is still open", async () => {
    await pool.query("update budget_items set amount = 600000 where id = $1", [
      itemId,
    ]);
    const result = await pool.query<{ amount: string }>(
      "select amount from budget_items where id = $1",
      [itemId],
    );
    expect(result.rows[0].amount).toBe("600000");
  });

  it("refuses to update an item once its payroll is moved to actual", async () => {
    await pool.query("update payrolls set moved_at = now() where id = $1", [
      payrollId,
    ]);
    await expect(
      pool.query("update budget_items set amount = 700000 where id = $1", [
        itemId,
      ]),
    ).rejects.toThrow();
  });

  it("refuses to delete an item once its payroll is moved to actual", async () => {
    await expect(
      pool.query("delete from budget_items where id = $1", [itemId]),
    ).rejects.toThrow();
  });
});

describe("payroll income locks once moved to actual (PB-4, constitution VI)", () => {
  it("allows editing an income line while the payroll is still open", async () => {
    await pool.query(
      "update payroll_income set amount = 9500000 where id = $1",
      [incomeId],
    );
    const result = await pool.query<{ amount: string }>(
      "select amount from payroll_income where id = $1",
      [incomeId],
    );
    expect(result.rows[0].amount).toBe("9500000");
  });

  it("refuses to update or delete an income line once its payroll is moved to actual", async () => {
    await pool.query("update payrolls set moved_at = now() where id = $1", [
      incomePayrollId,
    ]);
    await expect(
      pool.query("update payroll_income set amount = 1000000 where id = $1", [
        incomeId,
      ]),
    ).rejects.toThrow();
    await expect(
      pool.query("delete from payroll_income where id = $1", [incomeId]),
    ).rejects.toThrow();
  });
});
