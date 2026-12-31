import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Runs against supabase start's local Postgres directly (same approach as
// tests/db/budget-lock.test.ts). Exercises the check/unique constraints added by T060's
// cards migration (CC-1..CC-9).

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
let cardId: string;
let chargeId: string;

beforeAll(async () => {
  userId = randomUUID();
  await pool.query(
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'cards-constraints@example.test', '', now(), '{}', '{}')`,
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
    "insert into envelopes (household_id, name, kind) values ($1, 'Groceries', 'fund') returning id",
    [householdId],
  );
  envelopeId = envelope.rows[0].id;

  const card = await pool.query<{ id: string }>(
    "insert into cards (household_id, bank_id, name, cutoff_day, due_offset_days) values ($1, $2, 'Miles+', 18, 20) returning id",
    [householdId, bank.rows[0].id],
  );
  cardId = card.rows[0].id;

  const charge = await pool.query<{ id: string }>(
    `insert into card_charges (household_id, card_id, charged_on, amount, description, pay_source, source_envelope_id, source_account_id)
     values ($1, $2, current_date, 100000, 'Groceries', 'envelope', $3, $4) returning id`,
    [householdId, cardId, envelopeId, accountId],
  );
  chargeId = charge.rows[0].id;
});

afterAll(async () => {
  await pool.query("delete from auth.users where id = $1", [userId]);
  await pool.end();
});

describe("cards.cutoff_day constraint (CC-1)", () => {
  it("refuses a cutoff_day outside 1-31", async () => {
    await expect(
      pool.query(
        "insert into cards (household_id, bank_id, name, cutoff_day) select household_id, bank_id, 'Bad card', 32 from cards where id = $1",
        [cardId],
      ),
    ).rejects.toThrow();
  });
});

describe("card_charges constraints (CC-2, CC-3, CC-4)", () => {
  it("refuses installments and repeat_monthly set together", async () => {
    await expect(
      pool.query(
        `insert into card_charges (household_id, card_id, charged_on, amount, description, pay_source, source_envelope_id, installments, repeat_monthly)
         values ($1, $2, current_date, 100000, 'Bad', 'envelope', $3, 6, true)`,
        [householdId, cardId, envelopeId],
      ),
    ).rejects.toThrow();
  });

  it("refuses pay_source envelope without source_envelope_id", async () => {
    await expect(
      pool.query(
        `insert into card_charges (household_id, card_id, charged_on, amount, description, pay_source, source_account_id)
         values ($1, $2, current_date, 100000, 'Bad', 'envelope', $3)`,
        [householdId, cardId, accountId],
      ),
    ).rejects.toThrow();
  });

  it("refuses pay_source envelope without source_account_id", async () => {
    await expect(
      pool.query(
        `insert into card_charges (household_id, card_id, charged_on, amount, description, pay_source, source_envelope_id)
         values ($1, $2, current_date, 100000, 'Bad', 'envelope', $3)`,
        [householdId, cardId, envelopeId],
      ),
    ).rejects.toThrow();
  });

  it("refuses pay_source card_budget without budget_item_id", async () => {
    await expect(
      pool.query(
        `insert into card_charges (household_id, card_id, charged_on, amount, description, pay_source)
         values ($1, $2, current_date, 100000, 'Bad', 'card_budget')`,
        [householdId, cardId],
      ),
    ).rejects.toThrow();
  });

  it("allows pay_source unallocated with no source fields", async () => {
    const result = await pool.query<{ id: string }>(
      `insert into card_charges (household_id, card_id, charged_on, amount, description, pay_source)
       values ($1, $2, current_date, 100000, 'Decide later', 'unallocated') returning id`,
      [householdId, cardId],
    );
    expect(result.rows).toHaveLength(1);
  });
});

describe("charge_allocations constraints (CC-7)", () => {
  it("refuses pay_source outside without source_account_id", async () => {
    await expect(
      pool.query(
        `insert into charge_allocations (household_id, charge_id, occurrence_index, pay_source)
         values ($1, $2, 0, 'outside')`,
        [householdId, chargeId],
      ),
    ).rejects.toThrow();
  });

  it("allows one allocation row per occurrence and refuses a second for the same occurrence", async () => {
    const result = await pool.query<{ id: string }>(
      `insert into charge_allocations (household_id, charge_id, occurrence_index, pay_source, source_envelope_id, source_account_id)
       values ($1, $2, 0, 'envelope', $3, $4) returning id`,
      [householdId, chargeId, envelopeId, accountId],
    );
    expect(result.rows).toHaveLength(1);

    await expect(
      pool.query(
        `insert into charge_allocations (household_id, charge_id, occurrence_index, pay_source, source_account_id)
         values ($1, $2, 0, 'outside', $3)`,
        [householdId, chargeId, accountId],
      ),
    ).rejects.toThrow();
  });
});

describe("statement_payments unique constraint (CC-8, CC-9)", () => {
  it("allows one payment per card/cutoff and refuses a duplicate", async () => {
    const result = await pool.query<{ id: string }>(
      "insert into statement_payments (household_id, card_id, cutoff_on, amount) values ($1, $2, current_date, 100000) returning id",
      [householdId, cardId],
    );
    expect(result.rows).toHaveLength(1);

    await expect(
      pool.query(
        "insert into statement_payments (household_id, card_id, cutoff_on, amount) values ($1, $2, current_date, 100000)",
        [householdId, cardId],
      ),
    ).rejects.toThrow();
  });
});
