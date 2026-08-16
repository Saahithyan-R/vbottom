"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center bg-[var(--background)] px-6 text-center">
      <div className="max-w-md">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--muted-foreground)]">VBottom</p>
        <h1 className="mt-4 text-3xl font-bold text-[var(--foreground)]">Something went wrong</h1>
        <p className="mt-3 text-[var(--muted-foreground)]">Please try again. No account or VTOP details were exposed.</p>
        <button type="button" onClick={reset} className="mt-7 rounded-2xl bg-[var(--primary)] px-6 py-3 font-semibold text-white">
          Try again
        </button>
      </div>
    </main>
  );
}
