// AC-1: a brand-new household (no banks yet) lands on the setup guide; everyone else lands on
// Envelopes, spec.md's "home screen" for US2.
export function decidePostLoginRedirect({
  bankCount,
}: {
  bankCount: number;
}): "/more/setup" | "/envelopes" {
  return bankCount === 0 ? "/more/setup" : "/envelopes";
}
