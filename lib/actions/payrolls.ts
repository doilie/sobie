"use server";

import { z } from "zod";
import { currentHouseholdId } from "@/lib/db/household";
import { createClient } from "@/lib/supabase/server";

const addPayrollDateSchema = z.object({
  payDate: z.string().trim().min(1, "Enter a payday."),
});

export type AddPayrollDateInput = z.infer<typeof addPayrollDateSchema>;

type AddPayrollDateResult =
  | { ok: true; payroll: { id: string; payDate: string } }
  | { ok: false; reason: string };

export async function addPayrollDate(
  input: AddPayrollDateInput,
): Promise<AddPayrollDateResult> {
  const parsed = addPayrollDateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { data, error } = await supabase
    .from("payrolls")
    .insert({ household_id: householdId, pay_date: parsed.data.payDate })
    .select("id, pay_date")
    .single();
  if (error) return { ok: false, reason: error.message };
  return { ok: true, payroll: { id: data.id, payDate: data.pay_date } };
}
