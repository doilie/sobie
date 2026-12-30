import { randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// RLS/trigger tests run against `supabase start`'s local Postgres directly (research.md "Testing
// strategy"): an admin connection seeds fixtures and bypasses RLS (table owner), while a second
// connection simulates an authenticated user per request by setting the same GUCs PostgREST sets
// from a verified JWT (request.jwt.claim.sub) and switching to the `authenticated` role.

const pool = new Pool({
  host: "127.0.0.1",
  port: 54322,
  user: "postgres",
  password: "postgres",
  database: "postgres",
});

async function asUser<T>(
  userId: string,
  run: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [
      userId,
    ]);
    await client.query("set local role authenticated");
    return await run(client);
  } finally {
    await client.query("rollback");
    client.release();
  }
}

async function insertUser(email: string): Promise<string> {
  const id = randomUUID();
  await pool.query(
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, '', now(), '{}', '{}')`,
    [id, email],
  );
  return id;
}

let userA: string;
let userB: string;
let householdA: string;
let householdB: string;
let bankA: string;

beforeAll(async () => {
  // Inserting into auth.users fires T023's first-sign-in trigger, which already creates each
  // user's households/profiles row - look those up rather than inserting them again.
  userA = await insertUser("a@example.test");
  userB = await insertUser("b@example.test");

  const householdOf = async (userId: string) => {
    const result = await pool.query<{ id: string }>(
      "select id from households where owner_user_id = $1",
      [userId],
    );
    return result.rows[0].id;
  };
  householdA = await householdOf(userA);
  householdB = await householdOf(userB);

  const bank = await pool.query<{ id: string }>(
    `insert into banks (household_id, name) values ($1, 'BDO') returning id`,
    [householdA],
  );
  bankA = bank.rows[0].id;
});

afterAll(async () => {
  await pool.query("delete from auth.users where id in ($1, $2)", [
    userA,
    userB,
  ]);
  await pool.end();
});

describe("current_household() and RLS (constitution VIII)", () => {
  it("resolves the caller's own household via profiles", async () => {
    const result = await asUser(userA, (client) =>
      client.query("select current_household() as id"),
    );
    expect(result.rows[0].id).toBe(householdA);
  });

  it("a household only sees its own households row", async () => {
    const result = await asUser(userA, (client) =>
      client.query("select id from households"),
    );
    expect(result.rows.map((r) => r.id)).toEqual([householdA]);
  });

  it("a household cannot read another household's rows", async () => {
    const asB = await asUser(userB, (client) =>
      client.query("select id from banks"),
    );
    expect(asB.rows).toHaveLength(0);

    const asA = await asUser(userA, (client) =>
      client.query("select id from banks"),
    );
    expect(asA.rows.map((r) => r.id)).toEqual([bankA]);
  });

  it("cannot insert a row into another household", async () => {
    await expect(
      asUser(userB, (client) =>
        client.query(
          "insert into banks (household_id, name) values ($1, 'Other')",
          [householdA],
        ),
      ),
    ).rejects.toThrow();
  });

  it("cannot re-parent a row to another household", async () => {
    await expect(
      asUser(userA, (client) =>
        client.query("update banks set household_id = $1 where id = $2", [
          householdB,
          bankA,
        ]),
      ),
    ).rejects.toThrow();
  });
});
