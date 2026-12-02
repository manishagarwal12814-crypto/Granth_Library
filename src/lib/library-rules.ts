/** Business rules of the library, shared by the UI and mirrored in the database functions. */
export const MAX_ACTIVE_LOANS = 3;
export const LOAN_DAYS = 14;
export const FINE_PER_DAY = 5;

const DAY_MS = 86_400_000;

/**
 * Fine in rupees: ₹5 for every started day past the due date.
 * @param dueAt - due date
 * @param returnedAt - return (or current) time
 * @returns fine in rupees
 */
export function computeFine(dueAt: Date, returnedAt: Date): number {
  const lateMs = returnedAt.getTime() - dueAt.getTime();
  if (lateMs <= 0) {
    return 0;
  }
  return Math.ceil(lateMs / DAY_MS) * FINE_PER_DAY;
}

/**
 * Whole days left until the due date; negative when overdue.
 * @param dueAt - due date
 * @param now - current time
 * @returns days left
 */
export function daysLeft(dueAt: Date, now: Date): number {
  return Math.ceil((dueAt.getTime() - now.getTime()) / DAY_MS);
}

export function canBorrow(activeLoans: number, availableCopies: number): boolean {
  return activeLoans < MAX_ACTIVE_LOANS && availableCopies > 0;
}
