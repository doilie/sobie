import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Runs against supabase start's local Postgres directly (same approach as tests/db/rls.test.ts).
// The trigger fires for every role, including the table owner, so fixtures are set up and
// exercised on the same admin connection - no need to simulate a specific authenticated user here.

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
let recentTxId: string;
let oldTxId: string;

beforeAll(async () => {
  userId = randomUUID();
  await pool.query(
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'lock@example.test', '', now(), '{}', '{}')`,
    [userId],
  );
  // Inserting into auth.users fires T023's first-sign-in trigger, which already creates
  // this user's households row - look it up rather than inserting it again.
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
    "insert into envelopes (household_id, name, kind) values ($1, 'Daily', 'spendable') returning id",
    [householdId],
  );
  envelopeId = envelope.rows[0].id;

  const recent = await pool.query<{ id: string }>(
    `insert into transactions (household_id, occurred_at, envelope_id, account_id, amount, currency, kind, description)
     values ($1, current_date - interval '1 day', $2, $3, -500, 'PHP', 'spend', 'recent') returning id`,
    [householdId, envelopeId, accountId],
  );
  recentTxId = recent.rows[0].id;

  const old = await pool.query<{ id: string }>(
    `insert into transactions (household_id, occurred_at, envelope_id, account_id, amount, currency, kind, description)
     values ($1, current_date - interval '2 months', $2, $3, -500, 'PHP', 'spend', 'old') returning id`,
    [householdId, envelopeId, accountId],
  );
  oldTxId = old.rows[0].id;
});

afterAll(async () => {
  // The still-locked `oldTxId` row cascades from deleting the household, which would hit the
  // history-lock trigger again; disable triggers for this cleanup only.
  await pool.query("set session_replication_role = replica");
  await pool.query("delete from auth.users where id = $1", [userId]);
  await pool.query("set session_replication_role = default");
  await pool.end();
});

describe("history lock (constitution III)", () => {
  it("allows editing a transaction less than a month old", async () => {
    await pool.query(
      "update transactions set description = 'edited' where id = $1",
      [recentTxId],
    );
    const result = await pool.query(
      "select description from transactions where id = $1",
      [recentTxId],
    );
    expect(result.rows[0].description).toBe("edited");
  });

  it("refuses to update a transaction more than a month old", async () => {
    await expect(
      pool.query(
        "update transactions set description = 'edited' where id = $1",
        [oldTxId],
      ),
    ).rejects.toThrow();
  });

  it("refuses to delete a transaction more than a month old", async () => {
    await expect(
      pool.query("delete from transactions where id = $1", [oldTxId]),
    ).rejects.toThrow();
  });

  it("allows deleting a transaction less than a month old", async () => {
    await pool.query("delete from transactions where id = $1", [recentTxId]);
    const result = await pool.query(
      "select id from transactions where id = $1",
      [recentTxId],
    );
    expect(result.rows).toHaveLength(0);
  });
});
