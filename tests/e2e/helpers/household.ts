import { execSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";

export function localStatus(): {
  API_URL: string;
  SECRET_KEY: string;
  PUBLISHABLE_KEY: string;
} {
  return JSON.parse(
    execSync("npx supabase status -o json", { encoding: "utf-8" }),
  );
}

export type TestSession = {
  admin: SupabaseClient;
  userId: string;
  householdId: string;
};

// Signs a brand-new user in via Supabase's local admin API instead of driving a real Google
// consent screen (research.md's testing decision: avoid real Google OAuth in CI), handing the
// resulting session to the app's test-only /auth/test-session route - the same pattern
// tests/e2e/sign-in.spec.ts proved out for AC-1, generalised here for reuse by specs that need
// a signed-in household to seed data into.
export async function signInNewUser(
  page: Page,
  baseURL: string,
): Promise<TestSession> {
  const { API_URL, SECRET_KEY, PUBLISHABLE_KEY } = localStatus();
  const admin = createClient(API_URL, SECRET_KEY);
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (linkError) throw linkError;

  const anon = createClient(API_URL, PUBLISHABLE_KEY);
  const { data: verified, error: verifyError } = await anon.auth.verifyOtp({
    token_hash: link!.properties!.hashed_token,
    // GoTrue returns verification_type "signup" rather than "magiclink" for an email with no
    // existing user yet - match whatever it actually issued rather than assuming "magiclink".
    type: link!.properties!.verification_type as "signup",
  });
  if (verifyError) throw verifyError;
  const session = verified.session!;
  const userId = verified.user!.id;

  await page.goto(baseURL);
  const response = await page.request.post(`${baseURL}/auth/test-session`, {
    data: {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    },
  });
  if (!response.ok()) throw new Error("test-session rejected the session");

  // The first-sign-in trigger (T023) runs inside the same insert as auth.users, so it's usually
  // already there - but poll briefly rather than assume, since this runs over the network.
  let householdId: string | null = null;
  for (let i = 0; i < 20; i++) {
    const { data } = await admin
      .from("profiles")
      .select("household_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (data) {
      householdId = data.household_id;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (!householdId) throw new Error("household was not created in time");

  return { admin, userId, householdId };
}

export async function deleteTestUser(
  admin: SupabaseClient,
  userId: string,
): Promise<void> {
  await admin.auth.admin.deleteUser(userId);
}

export type SpendableHousehold = {
  bankId: string;
  accountId: string;
  envelopeId: string;
};

// Seeds the minimum a household needs to log spending or add money (SP-5, SP-6): a currency, a
// bank, an account, and one spendable envelope.
export async function seedSpendableHousehold(
  admin: SupabaseClient,
  householdId: string,
): Promise<SpendableHousehold> {
  await admin
    .from("currencies")
    .insert({
      household_id: householdId,
      code: "PHP",
      symbol: "\u20b1",
      rate_to_base_micro: 1_000_000,
      decimals: 2,
    })
    .throwOnError();

  const { data: bank } = await admin
    .from("banks")
    .insert({ household_id: householdId, name: "Test Bank" })
    .select("id")
    .single()
    .throwOnError();

  const { data: account } = await admin
    .from("accounts")
    .insert({
      household_id: householdId,
      bank_id: bank!.id,
      name: "Wallet",
      currency: "PHP",
      liquidity: "liquid",
    })
    .select("id")
    .single()
    .throwOnError();

  const { data: group } = await admin
    .from("envelope_groups")
    .insert({ household_id: householdId, name: "Everyday", sort: 1 })
    .select("id")
    .single()
    .throwOnError();

  const { data: envelope } = await admin
    .from("envelopes")
    .insert({
      household_id: householdId,
      group_id: group!.id,
      name: "Daily",
      kind: "spendable",
    })
    .select("id")
    .single()
    .throwOnError();

  return {
    bankId: bank!.id,
    accountId: account!.id,
    envelopeId: envelope!.id,
  };
}

// Seeds the minimum a household needs to test adding money to a fund envelope (EN-1): a
// currency, a bank, an account, and one fund envelope with no payroll anywhere in sight -
// T098 fixed addMoney reaching fund envelopes regardless of payroll setup.
export async function seedFundEnvelope(
  admin: SupabaseClient,
  householdId: string,
): Promise<SpendableHousehold> {
  await admin
    .from("currencies")
    .insert({
      household_id: householdId,
      code: "PHP",
      symbol: "\u20b1",
      rate_to_base_micro: 1_000_000,
      decimals: 2,
    })
    .throwOnError();

  const { data: bank } = await admin
    .from("banks")
    .insert({ household_id: householdId, name: "Test Bank" })
    .select("id")
    .single()
    .throwOnError();

  const { data: account } = await admin
    .from("accounts")
    .insert({
      household_id: householdId,
      bank_id: bank!.id,
      name: "BDO Optimum",
      currency: "PHP",
      liquidity: "liquid",
    })
    .select("id")
    .single()
    .throwOnError();

  const { data: group } = await admin
    .from("envelope_groups")
    .insert({ household_id: householdId, name: "Savings", sort: 1 })
    .select("id")
    .single()
    .throwOnError();

  const { data: envelope } = await admin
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

  return {
    bankId: bank!.id,
    accountId: account!.id,
    envelopeId: envelope!.id,
  };
}

export type FundEnvelopePair = {
  accountId: string;
  fromEnvelopeId: string;
  toEnvelopeId: string;
  fundedAmountMinor: number;
};

// Seeds two fund envelopes in the same account, one already funded (EN-2's moveBetweenEnvelopes
// needs an existing balance to move from) and one empty - the minimum to test both a successful
// move and the insufficient-balance refusal.
export async function seedFundEnvelopePair(
  admin: SupabaseClient,
  householdId: string,
): Promise<FundEnvelopePair> {
  const { accountId, envelopeId: fromEnvelopeId } = await seedFundEnvelope(
    admin,
    householdId,
  );

  const { data: group } = await admin
    .from("envelope_groups")
    .select("id")
    .eq("household_id", householdId)
    .single()
    .throwOnError();

  const { data: toEnvelope } = await admin
    .from("envelopes")
    .insert({
      household_id: householdId,
      group_id: group!.id,
      name: "Travel",
      kind: "fund",
    })
    .select("id")
    .single()
    .throwOnError();

  const fundedAmountMinor = 5_000_00;
  await admin
    .from("transactions")
    .insert({
      household_id: householdId,
      occurred_at: new Date().toISOString().slice(0, 10),
      envelope_id: fromEnvelopeId,
      account_id: accountId,
      amount: fundedAmountMinor,
      currency: "PHP",
      kind: "add_money",
      description: "Starting balance",
    })
    .throwOnError();

  return {
    accountId,
    fromEnvelopeId,
    toEnvelopeId: toEnvelope!.id,
    fundedAmountMinor,
  };
}

export type FundEnvelopeTwoAccounts = {
  fromAccountId: string;
  toAccountId: string;
  envelopeId: string;
  fundedAmountMinor: number;
};

// Seeds one fund envelope holding money in two different accounts - the minimum to test EN-6's
// moveBetweenAccounts (a successful move and the insufficient-balance refusal), mirroring
// seedFundEnvelopePair's shape but varying the account instead of the envelope.
export async function seedFundEnvelopeTwoAccounts(
  admin: SupabaseClient,
  householdId: string,
): Promise<FundEnvelopeTwoAccounts> {
  const { accountId: fromAccountId, envelopeId } = await seedFundEnvelope(
    admin,
    householdId,
  );

  const { data: bank } = await admin
    .from("banks")
    .select("id")
    .eq("household_id", householdId)
    .single()
    .throwOnError();

  const { data: toAccount } = await admin
    .from("accounts")
    .insert({
      household_id: householdId,
      bank_id: bank!.id,
      name: "BPI",
      currency: "PHP",
      liquidity: "liquid",
    })
    .select("id")
    .single()
    .throwOnError();

  const fundedAmountMinor = 5_000_00;
  await admin
    .from("transactions")
    .insert({
      household_id: householdId,
      occurred_at: new Date().toISOString().slice(0, 10),
      envelope_id: envelopeId,
      account_id: fromAccountId,
      amount: fundedAmountMinor,
      currency: "PHP",
      kind: "add_money",
      description: "Starting balance",
    })
    .throwOnError();

  return {
    fromAccountId,
    toAccountId: toAccount!.id,
    envelopeId,
    fundedAmountMinor,
  };
}

export type CardWithCharge = {
  cardId: string;
  cardName: string;
  cutoffOn: string;
};

// Seeds a card with a single unallocated charge inside its first statement, the minimum needed
// to exercise the per-statement CSV export route (CC-10) without wiring up envelopes/budgets.
export async function seedCardWithCharge(
  admin: SupabaseClient,
  householdId: string,
): Promise<CardWithCharge> {
  const { data: bank } = await admin
    .from("banks")
    .insert({ household_id: householdId, name: "Test Bank" })
    .select("id")
    .single()
    .throwOnError();

  const cardName = "Test Card";
  const { data: card } = await admin
    .from("cards")
    .insert({
      household_id: householdId,
      bank_id: bank!.id,
      name: cardName,
      cutoff_day: 28,
      due_offset_days: 20,
    })
    .select("id")
    .single()
    .throwOnError();

  await admin
    .from("card_charges")
    .insert({
      household_id: householdId,
      card_id: card!.id,
      charged_on: "2026-01-10",
      amount: 15000,
      description: "Test Charge",
      pay_source: "unallocated",
    })
    .throwOnError();

  return { cardId: card!.id, cardName, cutoffOn: "2026-01-28" };
}

// Seeds a single open (not-yet-moved) payroll, the minimum /budget needs to show a payday to
// change (PB-5) or move to actual (PB-2/PB-3).
export async function seedOpenPayroll(
  admin: SupabaseClient,
  householdId: string,
  payDate: string,
): Promise<{ payrollId: string }> {
  const { data: payroll } = await admin
    .from("payrolls")
    .insert({ household_id: householdId, pay_date: payDate })
    .select("id")
    .single()
    .throwOnError();

  return { payrollId: payroll!.id };
}

function isoDaysFromToday(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

export type PendingRollover = {
  fromEnvelopeId: string;
  toEnvelopeId: string;
  accountId: string;
  fundedAmountMinor: number;
  previousPeriodEnd: string;
};

// Seeds a just-ended spending period with one spendable envelope rolling its leftover into
// another (SP-3/SP-4) - three payroll dates (20 days ago, 5 days ago, 25 days from now) so
// "today" falls inside the current period and the previous one has already closed, the minimum
// the Budget screen's Rollover action (T113) needs to have something to offer.
export async function seedPendingRollover(
  admin: SupabaseClient,
  householdId: string,
): Promise<PendingRollover> {
  const { accountId, envelopeId: fromEnvelopeId } =
    await seedSpendableHousehold(admin, householdId);

  const { data: group } = await admin
    .from("envelope_groups")
    .select("id")
    .eq("household_id", householdId)
    .single()
    .throwOnError();

  const { data: toEnvelope } = await admin
    .from("envelopes")
    .insert({
      household_id: householdId,
      group_id: group!.id,
      name: "Next month",
      kind: "spendable",
    })
    .select("id")
    .single()
    .throwOnError();

  await admin
    .from("envelopes")
    .update({ rolls_into_envelope_id: toEnvelope!.id })
    .eq("id", fromEnvelopeId)
    .throwOnError();

  const previousPayDate = isoDaysFromToday(-20);
  const currentPayDate = isoDaysFromToday(-5);
  const nextPayDate = isoDaysFromToday(25);
  await admin
    .from("payrolls")
    .insert([
      { household_id: householdId, pay_date: previousPayDate },
      { household_id: householdId, pay_date: currentPayDate },
      { household_id: householdId, pay_date: nextPayDate },
    ])
    .throwOnError();

  const fundedAmountMinor = 1_000_00;
  await admin
    .from("transactions")
    .insert({
      household_id: householdId,
      occurred_at: previousPayDate,
      envelope_id: fromEnvelopeId,
      account_id: accountId,
      amount: fundedAmountMinor,
      currency: "PHP",
      kind: "add_money",
      description: "Starting balance",
    })
    .throwOnError();

  return {
    fromEnvelopeId,
    toEnvelopeId: toEnvelope!.id,
    accountId,
    fundedAmountMinor,
    previousPeriodEnd: isoDaysFromToday(-6),
  };
}

export type FutureSpendableBudget = {
  payrollId: string;
  futureSpendableEnvelopeId: string;
  dailyEnvelopeId: string;
  accountId: string;
  payDate: string;
};

// FS-1: a payroll with one budget item targeting a future_spendable envelope (release offset
// 15 days, releasing into the household's spendable "Daily"), ready to move to actual - inserted
// directly (bypassing upsertBudgetItem, which can't create a future_spendable item yet, T122)
// since this seeds T121's moveToActual wiring in isolation, ahead of the UI that will do this.
export async function seedFutureSpendableBudgetItem(
  admin: SupabaseClient,
  householdId: string,
): Promise<FutureSpendableBudget> {
  const { accountId, envelopeId: dailyEnvelopeId } =
    await seedSpendableHousehold(admin, householdId);

  const { data: futureSpendableEnvelope } = await admin
    .from("envelopes")
    .insert({
      household_id: householdId,
      name: "Future Spendable",
      kind: "future_spendable",
      release_target_envelope_id: dailyEnvelopeId,
      release_offset_days: 15,
    })
    .select("id")
    .single()
    .throwOnError();

  const payDate = isoDaysFromToday(-1);
  const { data: payroll } = await admin
    .from("payrolls")
    .insert({ household_id: householdId, pay_date: payDate })
    .select("id")
    .single()
    .throwOnError();

  await admin
    .from("payroll_income")
    .insert({
      household_id: householdId,
      payroll_id: payroll!.id,
      name: "Salary",
      amount: 1_000_00,
      account_id: accountId,
    })
    .throwOnError();

  const { data: section } = await admin
    .from("budget_sections")
    .insert({
      household_id: householdId,
      payroll_id: payroll!.id,
      name: "Staged",
      sort: 0,
      color: "Green",
    })
    .select("id")
    .single()
    .throwOnError();

  await admin
    .from("budget_items")
    .insert({
      household_id: householdId,
      section_id: section!.id,
      name: "Stage for later",
      amount: 750_00,
      target_kind: "future_spendable",
      target_envelope_id: futureSpendableEnvelope!.id,
      account_id: accountId,
    })
    .throwOnError();

  return {
    payrollId: payroll!.id,
    futureSpendableEnvelopeId: futureSpendableEnvelope!.id,
    dailyEnvelopeId,
    accountId,
    payDate,
  };
}

export type PayrollReadyForItems = {
  payrollId: string;
  accountId: string;
  dailyEnvelopeId: string;
  payDate: string;
};

// A payroll with income and an empty section, ready for budget items to be added through the
// UI itself - unlike seedFutureSpendableBudgetItem, this seeds nothing future_spendable-specific,
// so a test can drive creating that envelope and item through the UI (T122) rather than admin.
export async function seedPayrollReadyForItems(
  admin: SupabaseClient,
  householdId: string,
): Promise<PayrollReadyForItems> {
  const { accountId, envelopeId: dailyEnvelopeId } =
    await seedSpendableHousehold(admin, householdId);

  const payDate = isoDaysFromToday(-1);
  const { data: payroll } = await admin
    .from("payrolls")
    .insert({ household_id: householdId, pay_date: payDate })
    .select("id")
    .single()
    .throwOnError();

  await admin
    .from("payroll_income")
    .insert({
      household_id: householdId,
      payroll_id: payroll!.id,
      name: "Salary",
      amount: 1_000_00,
      account_id: accountId,
    })
    .throwOnError();

  await admin
    .from("budget_sections")
    .insert({
      household_id: householdId,
      payroll_id: payroll!.id,
      name: "Staged",
      sort: 0,
      color: "Green",
    })
    .throwOnError();

  return { payrollId: payroll!.id, accountId, dailyEnvelopeId, payDate };
}

export type FutureSpendableTwoAccounts = {
  envelopeId: string;
  targetEnvelopeId: string;
  account1Id: string;
  account1Name: string;
  account2Id: string;
  account2Name: string;
  balance1Minor: number;
  balance2Minor: number;
};

// FS-2: a Future Spendable envelope already holding a balance split across two accounts - the
// minimum to test the Release sheet's per-account routing without running a payroll cycle first.
export async function seedFutureSpendableTwoAccounts(
  admin: SupabaseClient,
  householdId: string,
): Promise<FutureSpendableTwoAccounts> {
  const { accountId: account1Id, envelopeId: targetEnvelopeId } =
    await seedSpendableHousehold(admin, householdId);

  // The Budget screen only renders past its "add a payday" empty state once a payroll exists -
  // matches real life, where a staged balance always came from moving some payroll to actual.
  await admin
    .from("payrolls")
    .insert({ household_id: householdId, pay_date: isoDaysFromToday(-16) })
    .throwOnError();

  const { data: bank } = await admin
    .from("banks")
    .select("id")
    .eq("household_id", householdId)
    .single()
    .throwOnError();
  const { data: account2 } = await admin
    .from("accounts")
    .insert({
      household_id: householdId,
      bank_id: bank!.id,
      name: "GCash",
      currency: "PHP",
      liquidity: "liquid",
    })
    .select("id")
    .single()
    .throwOnError();

  const { data: envelope } = await admin
    .from("envelopes")
    .insert({
      household_id: householdId,
      name: "Future Spendable",
      kind: "future_spendable",
      release_target_envelope_id: targetEnvelopeId,
      release_offset_days: 15,
    })
    .select("id")
    .single()
    .throwOnError();

  const balance1Minor = 5_000_00;
  const balance2Minor = 2_500_00;
  await admin
    .from("transactions")
    .insert([
      {
        household_id: householdId,
        occurred_at: isoDaysFromToday(-1),
        envelope_id: envelope!.id,
        account_id: account1Id,
        amount: balance1Minor,
        currency: "PHP",
        kind: "payroll_fill",
        description: "Staged",
      },
      {
        household_id: householdId,
        occurred_at: isoDaysFromToday(-1),
        envelope_id: envelope!.id,
        account_id: account2!.id,
        amount: balance2Minor,
        currency: "PHP",
        kind: "payroll_fill",
        description: "Staged",
      },
    ])
    .throwOnError();

  return {
    envelopeId: envelope!.id,
    targetEnvelopeId,
    account1Id,
    account1Name: "Wallet",
    account2Id: account2!.id,
    account2Name: "GCash",
    balance1Minor,
    balance2Minor,
  };
}
