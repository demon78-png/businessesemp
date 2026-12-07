export function PageSkeleton() {
  return (
    <div
      data-testid="page-skeleton"
      aria-busy="true"
      aria-label="Loading view"
      className="space-y-6 animate-pulse"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-lg bg-[var(--surface-elevated)]" />
          <div className="h-4 w-80 max-w-full rounded bg-[var(--surface-card)]" />
        </div>
        <div className="h-9 w-64 max-w-full rounded-lg bg-[var(--surface-card)]" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-2.5"
          >
            <div className="h-3.5 w-24 rounded bg-[var(--surface-elevated)]" />
            <div className="h-6 w-32 rounded bg-[var(--surface-elevated)]" />
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4">
        <div className="h-5 w-48 rounded bg-[var(--surface-elevated)]" />
        <div className="space-y-3">
          <div className="h-16 w-full rounded-lg bg-[var(--bg-secondary)]" />
          <div className="h-16 w-full rounded-lg bg-[var(--bg-secondary)]" />
          <div className="h-16 w-full rounded-lg bg-[var(--bg-secondary)]" />
        </div>
      </div>
    </div>
  );
}
