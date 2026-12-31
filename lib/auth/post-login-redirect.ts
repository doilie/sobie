// AC-1: a brand-new household (no banks yet) lands on the setup guide; everyone else lands on
// Spend, spec.md's "home screen" for US2.
export function decidePostLoginRedirect({
  bankCount,
}: {
  bankCount: number;
}): "/more/setup" | "/spend" {
  return bankCount === 0 ? "/more/setup" : "/spend";
}
