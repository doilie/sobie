// AC-5: a deleted household can be restored by signing in within 30 days; after that it's
// purged for good (purge_deleted_households(), scheduled nightly).
export function isWithinGracePeriod({
  deletedAt,
  now,
}: {
  deletedAt: string | null;
  now: number;
}): boolean {
  if (!deletedAt) return false;
  return now - new Date(deletedAt).getTime() < 30 * 24 * 60 * 60 * 1000;
}
