import { NextResponse } from "next/server";
import { csvDocument } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

// AC-3: one row per transactions row for the caller's household (RLS scopes the query, so no
// household id is accepted as a parameter), oldest first, plus a header row.
export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse(null, { status: 401 });

  const [
    { data: transactions },
    { data: envelopes },
    { data: accounts },
    { data: categories },
    { data: currencies },
  ] = await Promise.all([
    supabase
      .from("transactions")
      .select(
        "occurred_at, envelope_id, account_id, amount, currency, description, category_id, created_at",
      )
      .order("occurred_at", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("envelopes").select("id, name"),
    supabase.from("accounts").select("id, name"),
    supabase.from("categories").select("id, name"),
    supabase.from("currencies").select("code, decimals"),
  ]);

  const envelopeNameById = new Map(
    (envelopes ?? []).map((e) => [e.id, e.name]),
  );
  const accountNameById = new Map((accounts ?? []).map((a) => [a.id, a.name]));
  const categoryNameById = new Map(
    (categories ?? []).map((c) => [c.id, c.name]),
  );
  const decimalsByCurrency = new Map(
    (currencies ?? []).map((c) => [c.code, c.decimals]),
  );
  const amountText = (minor: number, currency: string) => {
    const decimals = decimalsByCurrency.get(currency) ?? 2;
    return (minor / 10 ** decimals).toFixed(decimals);
  };

  const csvRows: (string | number)[][] = [
    [
      "occurred_at",
      "envelope",
      "account",
      "amount",
      "currency",
      "description",
      "category",
    ],
    ...(transactions ?? []).map((t) => [
      t.occurred_at,
      envelopeNameById.get(t.envelope_id) ?? "",
      accountNameById.get(t.account_id) ?? "",
      amountText(t.amount, t.currency),
      t.currency,
      t.description,
      t.category_id ? (categoryNameById.get(t.category_id) ?? "") : "",
    ]),
  ];

  const today = new Date().toISOString().slice(0, 10);
  return new NextResponse(csvDocument(csvRows), {
    status: 200,
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="sobie-export-${today}.csv"`,
    },
  });
}
