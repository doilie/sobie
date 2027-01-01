export type TabKey = "cards" | "budget" | "accounts" | "envelopes" | "more";

export type Tab = { key: TabKey; label: string; d: string };

// Icon paths copied from the prototype's `icons` map (project/Main.dc.html) so the shell
// matches it exactly, not an approximation - except "envelopes", which the prototype never had
// as its own tab (T103 split it out of the combined Money tab, originally labeled "Envelopes";
// T104 renamed it to "Stash"; T109 renamed it back to "Envelopes" once it grew to cover every
// envelope kind, not just funds; T114 retired the prototype's own Spend tab once everything it
// held moved onto Envelopes, Budget and History, leaving Envelopes as the app's home screen), so
// its icon is a plain envelope glyph in the same minimal outline style, not a prototype copy.
export const TABS: Tab[] = [
  { key: "cards", label: "Cards", d: "M3 6h18v12H3zM3 10h18M7 15h4" },
  {
    key: "budget",
    label: "Budget",
    d: "M21 12A9 9 0 1 1 12 3v9zM15 3.5A9 9 0 0 1 20.5 9H15z",
  },
  {
    key: "accounts",
    label: "Accounts",
    d: "M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18",
  },
  {
    key: "envelopes",
    label: "Envelopes",
    d: "M3 6h18v12H3zM3 7l9 6 9-6",
  },
  {
    key: "more",
    label: "More",
    d: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  },
];
