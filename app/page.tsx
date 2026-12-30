export default function Home() {
  return (
    <main className="min-h-screen bg-cream px-5 py-8">
      <div className="mx-auto flex max-w-md flex-col gap-5">
        <div className="flex items-center gap-2.5">
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
            <rect width="34" height="34" rx="10" fill="var(--color-gold)" />
            <path
              d="M9 12h16v11H9z M9 12l8 6 8-6"
              fill="none"
              stroke="var(--color-ink-strong)"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-heading text-[21px] font-bold text-ink">
            Sobie
          </span>
        </div>

        <div className="flex flex-col gap-1">
          <div className="text-[13px] font-semibold text-ink-muted">
            Payday in 9 days
          </div>
          <h1 className="font-heading text-[32px] font-semibold tracking-tight text-ink">
            Mon, Dec 21
          </h1>
        </div>

        <div className="flex flex-col gap-3 rounded-card bg-green p-5 text-white">
          <span className="text-[13px] font-semibold text-white/75">
            Spendable, today
          </span>
          <span className="flex items-baseline gap-1">
            <span className="font-heading text-[40px] font-semibold text-gold">
              ₱800.00
            </span>
            <span className="text-base font-bold text-white/75">/day</span>
          </span>
        </div>
      </div>
    </main>
  );
}
