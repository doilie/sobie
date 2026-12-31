// Constitution IV: undo is offered only right after the action. Server-side, the window is
// ~10s (contracts/server-actions.md); the toast's own on-screen window (ShellContext) is 6s,
// strictly inside this one so a click during the toast is never rejected as expired.
const UNDO_WINDOW_MS = 10_000;

export function isWithinUndoWindow(createdAt: Date, now: Date): boolean {
  return now.getTime() - createdAt.getTime() <= UNDO_WINDOW_MS;
}
